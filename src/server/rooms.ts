// Room lifecycle (M2-E2-S02, arch §4): create/join by code, host controls, rematch. In-memory, transport-free:
// it only sees `Conn` and `ClientMessage`, so tests drive it without sockets.
//
// Semantics:
// - Seats: `config.players` (2–10) is the room's capacity; open seats are `null` holes so seat numbers never shift
//   under a host's kick/transfer. Start compacts the holes away and re-sends `joined` to anyone whose seat moved;
//   the round's `players` is the seated count.
// - Privacy: every room is joinable by code (the invite link is how private rooms are reached). `private` only keeps
//   it out of `publicRooms()` — the list quick-match backfill (M2-E4-S01) and spectating (M2-E4-S02) will read.
// - Leave: before start (and between rounds) the seat is freed; during a round the seat stays, marked disconnected
//   (bot takeover is M2-E4-S03, grace is M2-E3-S01). Host leaving ⇒ host passes to the next connected human after
//   them; no connected human left ⇒ room destroyed.
// - Kick: host only, not during a round, never self. The kicked connection cannot rejoin that room.
// - Rematch: after `roundOver`, seats + config stay; `ready` from a strict majority of connected humans starts the
//   next round. The host may also `start` it directly.
// - Game loop (M2-E2-S03, arch §3): intent → seat check → match against `legalActions` → apply → ack the sender →
//   one redacted `events` batch per applied action, `seq` = the round's applied-action count, same order for every
//   seat. Bots (and humans who left mid-round) then act one action per `botDelayMs` tick so clients can animate.
//   Round end ⇒ rules scoring, `roundEnd`, then `roundOver`. Every round's seed + action log is kept (ADR-003).
import { PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, redactEvents, viewFor, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import {
  KNOBS, RULES_VERSION, applyAction, legalActions, matchWinner, roundScore, standings, startRound, targetPoints, validateConfig,
  type Action, type GameState, type RoomConfig, type RoundRecord,
} from '@numerouno/rules';
import { botDecide, botOffTurn, kejamMemory, kejamObserve, type BotTier, type KejamMemory } from '@numerouno/bots';

import type { Conn } from './index';

export type BotLevel = BotTier;
type ErrorCode = Extract<ServerMessage, { type: 'error' }>['code'];

/** One occupied seat. `conn` null = a human who left mid-round, or a bot. */
export interface Seat {
  name: string;
  bot: BotLevel | null;
  conn: Conn | null;
  ready: boolean;
  /** Opaque 128-bit resume token (humans only); M2-E3-S01 consumes it. */
  token: string | null;
  /** Match standing so far (GDD §4); a seat that joins between rounds starts at zero. */
  points: number;
  roundWins: number;
  bestRound: number;
}

/** One round's ADR-003 record; `actions` grows as the round is played. */
export type LiveRound = RoundRecord & { readonly actions: Action[] };

export interface Room {
  readonly code: string;
  config: RoomConfig;
  private: boolean;
  host: number;
  seats: (Seat | null)[];
  phase: 'lobby' | 'playing' | 'postRound';
  game: GameState | null;
  /** Connection ids the host kicked; they may not rejoin. */
  readonly banned: Set<number>;
  /** Rounds of the current match, oldest first; the last is live while `phase === 'playing'` (ADR-003, M3 persistence). */
  rounds: LiveRound[];
  /** Seats at the current match's first deal; sizes the match target. 0 = no match running. */
  matchPlayers: number;
  /** Kejam's inference memory for the live round (ADR-008). */
  memo: KejamMemory | null;
}

export interface RoomDeps {
  /** Cryptographically random bytes (codes, seeds, tokens). Inject a fixed stream in tests. */
  randomBytes(n: number): Uint8Array;
  /** Attempts at a fresh room code before giving up (collisions are ~n/32^6 per try). */
  maxCodeTries?: number;
  /** Pause before each bot (or left-seat) action, ms; 0 in tests. */
  botDelayMs?: number;
  /** Runs `fn` after `ms`; defaults to setTimeout. Tests inject a manual queue. */
  schedule?: (fn: () => void, ms: number) => void;
  /** Illegal intents in a row before the connection is closed (legit races are not strikes, floods are). */
  maxIllegalIntents?: number;
}

/** Default bot pacing: under Santai's ~1.2 s (arch §5) since the client animation adds its own beat. */
export const DEFAULT_BOT_DELAY_MS = 900;
export const DEFAULT_MAX_ILLEGAL_INTENTS = 20;

const v = PROTOCOL_VERSION;
const DEFAULT_NAME = 'Player';
const BOT_NAMES: Record<BotLevel, string> = { santai: 'Bot Santai', lihai: 'Bot Lihai', kejam: 'Bot Kejam' };

/** Thrown inside handlers; `handle` turns it into an `error` message to the sender. */
/** Order-independent action identity (an intent's key order is the sender's, not the engine's). */
const actionKey = (a: Action) => JSON.stringify(a, Object.keys(a).sort());
const freshStanding = { points: 0, roundWins: 0, bestRound: 0 };

class RoomError extends Error {
  constructor(readonly code: ErrorCode, message?: string) { super(message ?? code); }
}

/** All rooms of one server process. */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly roomOf = new Map<Conn, Room>();
  private readonly names = new Map<Conn, string>();
  private readonly maxCodeTries: number;
  private readonly botDelayMs: number;
  private readonly schedule: (fn: () => void, ms: number) => void;
  private readonly maxIllegal: number;
  private readonly illegalRun = new Map<Conn, number>();
  private readonly pumpPending = new WeakSet<Room>();

  constructor(private readonly deps: RoomDeps) {
    this.maxCodeTries = deps.maxCodeTries ?? 20;
    this.botDelayMs = deps.botDelayMs ?? DEFAULT_BOT_DELAY_MS;
    this.schedule = deps.schedule ?? ((fn, ms) => { setTimeout(fn, ms); });
    this.maxIllegal = deps.maxIllegalIntents ?? DEFAULT_MAX_ILLEGAL_INTENTS;
  }

  /** Dispatch hook for `createServer({ onMessage })`. Errors go back to the sender only. */
  readonly handle = (conn: Conn, msg: ClientMessage): void => {
    try {
      this.dispatch(conn, msg);
    } catch (e) {
      if (!(e instanceof RoomError)) throw e;
      conn.send({ v, type: 'error', code: e.code, message: e.message.slice(0, 200), ...(msg.type === 'intent' ? { id: msg.id } : {}) });
    }
  };

  /** Socket closed. ponytail: immediate leave; M2-E3-S01 replaces this with a `disconnectGraceSec` hold. */
  readonly disconnect = (conn: Conn): void => {
    if (this.roomOf.has(conn)) this.leave(conn);
    this.names.delete(conn);
    this.illegalRun.delete(conn);
  };

  get(code: string): Room | undefined { return this.rooms.get(code); }
  roomFor(conn: Conn): Room | undefined { return this.roomOf.get(conn); }
  /** Non-private lobbies with a free seat (quick-match backfill / spectate listing read this). */
  publicRooms(): Room[] { return [...this.rooms.values()].filter(r => !r.private && r.phase === 'lobby' && r.seats.includes(null)); }

  /** Called by the game loop (M2-E2-S03) when a round ends: opens the rematch vote. */
  roundOver(room: Room): void {
    room.phase = 'postRound';
    // Humans who left mid-round give their seat back; bots and present humans keep theirs.
    room.seats = room.seats.map(s => s && (s.bot || s.conn) ? { ...s, ready: s.bot !== null } : null);
    this.broadcast(room);
  }

  private dispatch(conn: Conn, msg: ClientMessage): void {
    switch (msg.type) {
      case 'hello':
        this.names.set(conn, msg.name);
        return conn.send({ v, type: 'welcome', rulesVersion: RULES_VERSION });
      case 'create': return this.create(conn, msg.config, msg.private);
      case 'join': return this.join(conn, msg.code);
      case 'leave': return this.leave(conn);
      case 'start': return this.start(this.hostRoom(conn));
      case 'kick': return this.kick(conn, msg.seat);
      case 'transfer': return this.transfer(conn, msg.seat);
      case 'addBot': return this.addBot(conn, msg.level);
      case 'setPrivate': {
        const room = this.hostRoom(conn);
        room.private = msg.private;
        return this.broadcast(room);
      }
      case 'ready': return this.ready(conn);
      case 'intent': return this.onIntent(this.memberRoom(conn), conn, msg);
      case 'resume': throw new RoomError('notImplemented', 'resume lands in M2-E3-S01');
      case 'queue': throw new RoomError('notImplemented', 'quick match lands in M2-E4-S01');
      case 'emote': throw new RoomError('notImplemented', 'emotes land in M2-E4-S02');
      case 'ping': return; // answered by the transport
    }
  }

  /**
   * Authoritative intent (arch §3): the action must be the sender's seat's and in its `legalActions` now. Illegal ⇒
   * `illegalAction` error echoing `id`, state untouched; `maxIllegalIntents` in a row closes the connection.
   */
  onIntent(room: Room, conn: Conn, msg: Extract<ClientMessage, { type: 'intent' }>): void {
    const seat = this.seatOf(room, conn);
    const state = room.game;
    const key = actionKey(msg.action);
    const action = room.phase === 'playing' && state && msg.action.player === seat
      ? legalActions(state, seat).find(a => actionKey(a) === key) : undefined;
    if (!action) {
      const run = (this.illegalRun.get(conn) ?? 0) + 1;
      this.illegalRun.set(conn, run);
      if (run >= this.maxIllegal) conn.close(1008, 'too many illegal actions');
      throw new RoomError('illegalAction', room.phase !== 'playing' ? 'no round in progress' : msg.action.player !== seat ? 'not your seat' : 'not legal now');
    }
    this.illegalRun.delete(conn);
    conn.send({ v, type: 'ack', id: msg.id });
    this.apply(room, action);
  }

  /** Applies a legal action, logs it, broadcasts its events, then scores a finished round or keeps the bots going. */
  private apply(room: Room, action: Action): void {
    const before = room.game!;
    const r = applyAction(before, action);
    if (room.memo) room.memo = kejamObserve(room.memo, before, action, r.events);
    room.game = r.state;
    room.rounds.at(-1)!.actions.push(action);
    // Events animate; the snapshot after them carries the seat's fresh `legal` (parity with the offline host's update).
    // ponytail: a full view per action (~1–2 KB/seat, turn-paced). Switch to events + legal-only if bandwidth matters.
    room.seats.forEach((s, i) => {
      if (!s?.conn) return;
      s.conn.send({ v, type: 'events', seq: r.state.seq, events: redactEvents(r.events, i) });
      s.conn.send({ v, type: 'snapshot', view: viewFor(r.state, i) });
    });
    if (r.state.phase === 'roundOver') this.endRound(room);
    else this.pump(room);
  }

  /** Bot tier for a seat: its own, Santai for a human who left mid-round, null for a connected human. */
  private tierOf(room: Room, i: number): BotTier | null {
    const s = room.seats[i];
    // ponytail: a left/disconnected human plays as Santai; M2-E3-S02 (timeouts) and M2-E4-S03 (bot takeover) replace this.
    return s?.bot ?? (s && !s.conn ? 'santai' : null);
  }

  /** Schedules the next bot action, if any is due. One pending tick per room; the action is chosen when it fires. */
  private pump(room: Room): void {
    if (this.pumpPending.has(room) || !this.botMove(room)) return;
    this.pumpPending.add(room);
    this.schedule(() => {
      this.pumpPending.delete(room);
      if (this.rooms.get(room.code) !== room || room.phase !== 'playing') return; // room gone or round over meanwhile
      const a = this.botMove(room);
      if (a) this.apply(room, a);
    }, this.botDelayMs);
  }

  private botMove(room: Room): Action | null {
    const state = room.game;
    if (!state || state.phase !== 'playing') return null;
    const off = botOffTurn(state, i => this.tierOf(room, i));
    if (off) return off;
    const tier = this.tierOf(room, state.current);
    return tier && botDecide(tier, state, state.current, room.rounds.at(-1)!.seed, room.memo ?? undefined);
  }

  /** GDD §4: winner banks the round score; target reached ⇒ match over with standings, and the next start is a new match. */
  private endRound(room: Room): void {
    const state = room.game!, winner = state.winner!, score = roundScore(state);
    const seated = room.seats.slice(0, state.players.length) as Seat[];
    const w = seated[winner]!;
    w.points += score; w.roundWins++; w.bestRound = Math.max(w.bestRound, score);
    const totals = seated.map(s => s.points);
    const target = targetPoints(room.config.baseTarget, room.matchPlayers);
    const champ = matchWinner(totals, target);
    const places = champ === null ? null
      : standings(seated.map((s, i) => ({ player: i, points: s.points, roundWins: s.roundWins, bestRound: s.bestRound, left: !s.bot && !s.conn })));
    for (const s of seated) s.conn?.send({ v, type: 'roundEnd', winner, score, totals, target, matchWinner: champ, standings: places });
    if (champ !== null) room.matchPlayers = 0;
    this.roundOver(room);
  }

  private create(conn: Conn, config: RoomConfig, isPrivate: boolean): void {
    this.notInRoom(conn);
    const room: Room = {
      code: this.freshCode(), config, private: isPrivate, host: 0, phase: 'lobby', game: null, banned: new Set(), rounds: [], matchPlayers: 0, memo: null,
      seats: Array.from({ length: Math.min(config.players, KNOBS.players.max) }, () => null),
    };
    this.rooms.set(room.code, room);
    this.seatHuman(room, conn, 0);
  }

  private join(conn: Conn, code: string): void {
    this.notInRoom(conn);
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('roomNotFound');
    if (room.banned.has(conn.id)) throw new RoomError('kicked', 'you were removed from this room');
    if (room.phase === 'playing') throw new RoomError('roomStarted');
    const free = room.seats.indexOf(null);
    if (free < 0) throw new RoomError('roomFull');
    this.seatHuman(room, conn, free);
  }

  private seatHuman(room: Room, conn: Conn, i: number): void {
    const token = this.token();
    room.seats[i] = { name: this.names.get(conn) ?? DEFAULT_NAME, bot: null, conn, ready: false, token, ...freshStanding };
    this.roomOf.set(conn, room);
    conn.send({ v, type: 'joined', code: room.code, seat: i, resumeToken: token });
    this.broadcast(room);
  }

  private leave(conn: Conn): void {
    const room = this.memberRoom(conn);
    const i = this.seatOf(room, conn);
    this.roomOf.delete(conn);
    if (room.phase === 'playing') {
      // ponytail: seat stays empty-handed in the round; M2-E4-S03 hands it to a bot.
      room.seats[i]!.conn = null;
    } else {
      room.seats[i] = null;
    }
    this.afterDeparture(room, i);
    if (room.phase === 'playing') this.pump(room); // the left seat may be the one to move
  }

  private kick(conn: Conn, target: number): void {
    const room = this.hostRoom(conn);
    if (room.phase === 'playing') throw new RoomError('roomStarted', 'cannot kick during a round');
    const seat = room.seats[target];
    if (!seat || target === room.host) throw new RoomError('invalidRequest', 'no such seat to kick');
    room.seats[target] = null;
    if (seat.conn) {
      room.banned.add(seat.conn.id);
      this.roomOf.delete(seat.conn);
      seat.conn.send({ v, type: 'error', code: 'kicked', message: 'removed by the host' });
    }
    this.afterDeparture(room, target);
  }

  private transfer(conn: Conn, target: number): void {
    const room = this.hostRoom(conn);
    const seat = room.seats[target];
    if (!seat || seat.bot || !seat.conn || target === room.host) throw new RoomError('invalidRequest', 'host must go to another connected human');
    room.host = target;
    this.broadcast(room);
  }

  private addBot(conn: Conn, level: BotLevel): void {
    const room = this.hostRoom(conn);
    if (room.phase === 'playing') throw new RoomError('roomStarted');
    const free = room.seats.indexOf(null);
    if (free < 0) throw new RoomError('roomFull');
    room.seats[free] = { name: BOT_NAMES[level], bot: level, conn: null, ready: true, token: null, ...freshStanding };
    this.broadcast(room);
  }

  private ready(conn: Conn): void {
    const room = this.memberRoom(conn);
    if (room.phase === 'playing') throw new RoomError('roomStarted');
    room.seats[this.seatOf(room, conn)]!.ready = true;
    if (room.phase === 'postRound' && this.majorityReady(room)) return this.start(room);
    this.broadcast(room);
  }

  /** Strict majority of connected humans. */
  private majorityReady(room: Room): boolean {
    const humans = room.seats.filter(s => s && !s.bot && s.conn);
    return humans.filter(s => s!.ready).length * 2 > humans.length;
  }

  /** Compacts seats, deals with a server-side seed (ADR-005), sends each human its redacted snapshot (ADR-004). */
  private start(room: Room): void {
    if (room.phase === 'playing') throw new RoomError('roomStarted');
    const seated = room.seats.filter((s): s is Seat => s !== null);
    if (seated.length < KNOBS.players.min) throw new RoomError('invalidRequest', `need at least ${KNOBS.players.min} players`);
    const hostSeat = room.seats[room.host]!;
    // Open seats trail the seated ones so a postRound leaver's seat can be refilled for the rematch.
    room.seats = [...seated, ...Array.from({ length: room.seats.length - seated.length }, () => null)];
    room.host = seated.indexOf(hostSeat);
    seated.forEach((s, i) => { if (s.conn) s.conn.send({ v, type: 'joined', code: room.code, seat: i, resumeToken: s.token! }); });

    const n = seated.length;
    if (room.matchPlayers === 0) { // new match: fresh standings and log
      room.matchPlayers = n;
      room.rounds = [];
      for (const s of seated) Object.assign(s, freshStanding);
    }
    const config = validateConfig({ ...room.config, players: n });
    const seed = this.u32(), firstPlayer = this.u32() % n;
    // ponytail: coins (expansion) are not declared online yet, so rounds start without them; add with the coin UI.
    const { state } = startRound(config, seed, firstPlayer);
    room.rounds.push({ rulesVersion: RULES_VERSION, config, seed, firstPlayer, actions: [] });
    room.memo = seated.some(s => s.bot === 'kejam') ? kejamMemory(n) : null;
    room.game = state;
    room.phase = 'playing';
    for (const s of seated) s.ready = s.bot !== null;
    this.broadcast(room);
    seated.forEach((s, i) => s.conn?.send({ v, type: 'snapshot', view: viewFor(state, i) }));
    this.pump(room);
  }

  private afterDeparture(room: Room, seat: number): void {
    const connected = (i: number) => { const s = room.seats[i]; return !!s && !s.bot && !!s.conn; };
    if (!room.seats.some((_, i) => connected(i))) {
      this.rooms.delete(room.code);
      return;
    }
    if (seat === room.host) {
      const len = room.seats.length;
      for (let k = 1; k <= len; k++) if (connected((seat + k) % len)) { room.host = (seat + k) % len; break; }
    }
    if (room.phase === 'postRound' && this.majorityReady(room) && room.seats.filter(Boolean).length >= KNOBS.players.min) return this.start(room);
    this.broadcast(room);
  }

  /** Sends `roomUpdate` to every connected human in the room. */
  private broadcast(room: Room): void {
    const m: ServerMessage = {
      v, type: 'roomUpdate', code: room.code, host: room.host, private: room.private, started: room.phase === 'playing', config: room.config,
      seats: room.seats.map(s => s && { name: s.name, bot: s.bot !== null, connected: s.bot !== null || s.conn !== null, ready: s.ready }),
    };
    for (const s of room.seats) s?.conn?.send(m);
  }

  private notInRoom(conn: Conn): void {
    if (this.roomOf.has(conn)) throw new RoomError('invalidRequest', 'already in a room; leave first');
  }
  private memberRoom(conn: Conn): Room {
    const room = this.roomOf.get(conn);
    if (!room) throw new RoomError('notInRoom');
    return room;
  }
  private hostRoom(conn: Conn): Room {
    const room = this.memberRoom(conn);
    if (room.seats[room.host]?.conn !== conn) throw new RoomError('notHost');
    return room;
  }
  private seatOf(room: Room, conn: Conn): number {
    return room.seats.findIndex(s => s?.conn === conn);
  }

  private freshCode(): string {
    for (let t = 0; t < this.maxCodeTries; t++) {
      // Alphabet is 32 symbols, so `byte % 32` is unbiased.
      const code = Array.from(this.deps.randomBytes(ROOM_CODE_LENGTH), b => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join('');
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('internal', 'no free room code');
  }
  private token(): string { return Buffer.from(this.deps.randomBytes(16)).toString('base64url'); }
  private u32(): number { const b = this.deps.randomBytes(4); return ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0; }
}
