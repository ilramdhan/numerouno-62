// Room lifecycle (M2-E2-S02, arch §4): create/join by code, host controls, rematch. In-memory, transport-free:
// it only sees `Conn` and `ClientMessage`, so tests drive it without sockets.
//
// Semantics:
// - Seats: `config.players` (2–10) is the room's capacity; open seats are `null` holes so seat numbers never shift
//   under a host's kick/transfer. Start compacts the holes away and re-sends `joined` to anyone whose seat moved;
//   the round's `players` is the seated count.
// - Privacy: every room is joinable by code (the invite link is how private rooms are reached). `private` only keeps
//   it out of `publicRooms()` — the list quick-match backfill (M2-E4-S01) and spectating (M2-E4-S02) will read.
// - Leave: before start (and between rounds) the seat is freed; during a round a bot takes the seat over (below).
//   Host leaving ⇒ host passes to the next connected human after
//   them; no connected human left ⇒ room destroyed.
// - Kick: host only, not during a round, never self. The kicked seat's resume token and connection are banned from the
//   room. ponytail: a fresh socket + `join` still gets back in; real bans need identity (M3 accounts).
// - Reconnect (M2-E3-S01, arch §4, ADR-003): socket close ⇒ seat held `reconnecting` for `config.disconnectGraceSec`
//   (host role kept); in a round its turns run on the turn timer. `resume {token, lastSeq}` rebinds a new
//   socket to the seat, rotates the token, and sends `joined`, the redacted `events` after `lastSeq` from a bounded
//   per-room backlog, then a fresh `snapshot` (the snapshot is always the truth; a gap in the backlog ⇒ snapshot only).
//   Grace expiry ⇒ the leave semantics: lobby/postRound seat freed, in-round seat taken over by a bot; token dead.
// - Bot takeover (M2-E4-S03): a mid-round leaver (explicit `leave` OR grace expiry) hands its seat, hand and standing to a
//   `backfillBot` at once; it plays via the bot driver at `botDelayMs`, named "<name> (bot)" in `roomUpdate`, and the
//   seat is marked `leftEarly` (M3 persistence; standings rank it last). Never reclaimed: the token is dead, and a
//   returning leaver may only spectate (unranked rooms; ranked ones are closed to join). The bot keeps the seat for the
//   rest of the match (it counts toward the rematch like any bot); the seat is freed when the match ends. The 3-timeout forfeit stays a forfeit (eliminated, no mercyBonus), not a takeover.
//   Takeover seats are bots, so they never keep a room alive: no connected/held human left ⇒ room closed.
// - Rematch: after `roundOver`, seats + config stay; `ready` from a strict majority of connected humans starts the
//   next round. The host may also `start` it directly.
// - Game loop (M2-E2-S03, arch §3): intent → seat check → match against `legalActions` → apply → ack the sender →
//   one redacted `events` batch per applied action, `seq` = the round's applied-action count, same order for every
//   seat. Bots (and humans who left mid-round) then act one action per `botDelayMs` tick so clients can animate.
//   Round end ⇒ rules scoring, `roundEnd`, then `roundOver`. Every round's seed + action log is kept (ADR-003).
// - Timers (M2-E3-S02, arch §4): a human seat on turn (connected OR reconnecting) gets `turnTimerSec`; it restarts when
//   the turn passes or that seat acts. Expiry ⇒ rules `forcedAction` (accept stack/draw, else pass, else a forced play;
//   repeated while a drawn card must be played) and +1 to the seat's consecutive-timeout count; the 3rd consecutive
//   timeout applies `forfeit` instead (eliminated, no mercyBonus). Any accepted intent from the seat resets the count;
//   it carries across rounds and resets with a new match. An open catch window closes via `closeCatch` after
//   `catchWindowSec`; bot catches land on their `botDelayMs` tick, inside the window. Host-only actions go through the
//   same `apply` (logged, replayable). Snapshots carry `deadlines` (server `now` + epoch-ms ends) for countdowns.
// - Quick match (M2-E4-S01, ADR-007): in-memory FIFO queue per preset mode. `QUICK_MATCH_SEATS` queued ⇒ a room forms
//   and starts at once; else when the head has waited `waitMs`, the queued players (up to the seat count) are seated and
//   `backfillBot` bots fill the rest. `leave` or a socket close drops a queued player. Quick-match rooms are `ranked`
//   when a match starts with 2+ humans (a lone human vs bots is a bot game, PRD §3: never ranked); created rooms never
//   are. Ranked rooms are private, closed to join-by-code and have no host controls (no kick/bot farming).
import { MAX_NAME_LENGTH, PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, redactEvents, viewFor, type Viewer, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import {
  KNOBS, RULES_VERSION, applyAction, forcedAction, legalActions, matchWinner, roundScore, standings, startRound, targetPoints, validateConfig,
  type Action, type GameEvent, type GameState, type RoomConfig, type RoundRecord,
} from '@numerouno/rules';
import { roundMercyStats, type FinishedMatch, type Matches } from './matches';
import { botDecide, botOffTurn, kejamMemory, kejamObserve, type BotTier, type KejamMemory } from '@numerouno/bots';

import { newBucket, takeToken, type Bucket, type Conn } from './index';

export type BotLevel = BotTier;
type ErrorCode = Extract<ServerMessage, { type: 'error' }>['code'];

/** One occupied seat. `conn` null = a human who left mid-round, or a bot. */
export interface Seat {
  name: string;
  bot: BotLevel | null;
  conn: Conn | null;
  /** Session user id of the human who took the seat (ADR-009); null = anonymous seat or bot. */
  userId: string | null;
  ready: boolean;
  /** Opaque 128-bit resume token (humans only); rotated on every resume, null once the seat can no longer resume. */
  token: string | null;
  /** Set while the socket is gone and the grace timer runs; the timer only acts if this is still its own mark. */
  grace: object | null;
  /** A human who left mid-round and whose seat a bot took over (M2-E4-S03); M3 persistence reads it. */
  leftEarly: boolean;
  /** Turn timeouts in a row (reset by any accepted intent and by a new match); `TIMEOUTS_TO_FORFEIT` ⇒ forfeit. */
  timeouts: number;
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
  /** Kicked connection ids and resume tokens; they may not rejoin/resume. */
  readonly banned: Set<number | string>;
  /** Raw events of the live round's last `backlogSize` actions, for resume (redacted per seat on send). */
  log: { seq: number; events: readonly GameEvent[] }[];
  /** Rounds of the current match, oldest first; the last is live while `phase === 'playing'` (ADR-003, M3 persistence). */
  rounds: LiveRound[];
  /** Seats at the current match's first deal; sizes the match target. 0 = no match running. */
  matchPlayers: number;
  /** Kejam's inference memory for the live round (ADR-008). */
  memo: KejamMemory | null;
  /** Running turn timer; a fired timer acts only if it is still this object. */
  turnTimer: { seat: number; deadline: number } | null;
  /** Running catch-window timer, keyed by the state's `catchWindow` object (kept by identity until the window changes). */
  catchTimer: { window: object; deadline: number } | null;
  /** Counts for the M3 leaderboard. Only quick match sets it (ADR-007); cleared at a match start with < 2 humans. */
  ranked: boolean;
  /** Epoch ms of the current match's first deal (persistence). */
  matchStartedAt: number;
  /** Late joiners to a started, non-ranked room (M2-E4-S02): see the all-hands-hidden view, may emote, never act. No resume. */
  readonly spectators: Map<Conn, string>;
}

/** Emote knobs (data/config/emotes.json): `count` chips (wire id < count), a per-connection token bucket, a spectator cap. */
export interface EmoteOptions { count: number; burst: number; perSec: number; maxSpectators: number }
export const DEFAULT_EMOTES: EmoteOptions = { count: 12, burst: 3, perSec: 0.5, maxSpectators: 16 };

/** Modes with a fixed preset; `custom` has none, so it cannot be queued. */
export type QueueMode = Exclude<RoomConfig['mode'], 'custom'>;

/** Quick-match knobs (server config, ADR-007). */
export interface QuickMatchOptions {
  /** Room config per queueable mode, `players` = the table size. A mode without a preset rejects `queue`. */
  presets: Partial<Record<QueueMode, RoomConfig>>;
  /** Head-of-queue wait before bots backfill, ms (PRD §3: 30 s). */
  waitMs?: number;
  /** Tier of backfill bots. */
  backfillBot?: BotLevel;
}

/** arch §4: a quick-match room forms at 4 queued players. */
export const QUICK_MATCH_SEATS = 4;
export const DEFAULT_QUICK_MATCH_WAIT_MS = 30_000;
// ponytail: Lihai is the middle tier; make it per-mode or skill-based when ratings exist (M3).
export const DEFAULT_BACKFILL_BOT: BotLevel = 'lihai';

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
  /** Actions of event backlog kept per room for `resume`; an older `lastSeq` gets a snapshot only. */
  backlogSize?: number;
  /** Epoch ms for timer deadlines; defaults to Date.now. */
  now?: () => number;
  /** Quick-match queue; absent ⇒ every `queue` is rejected (no presets). */
  quickMatch?: QuickMatchOptions;
  /** Emote chip count, rate limit and spectator cap; defaults to `DEFAULT_EMOTES`. */
  emotes?: Partial<EmoteOptions>;
  /** Finished-match store (M3-E2-S02). Absent ⇒ nothing is persisted and anonymous players may queue (M2 behaviour). */
  matches?: Matches;
}

/** Default bot pacing: under Santai's ~1.2 s (arch §5) since the client animation adds its own beat. */
export const DEFAULT_BOT_DELAY_MS = 900;
export const DEFAULT_MAX_ILLEGAL_INTENTS = 20;
/** ~2 minutes of a 4-player table; a client away longer rebuilds from the snapshot. */
export const DEFAULT_BACKLOG_SIZE = 128;
/** arch §4 / GDD `turnTimerSec` row: the 3rd consecutive turn timeout eliminates. */
export const TIMEOUTS_TO_FORFEIT = 3;

const v = PROTOCOL_VERSION;
const DEFAULT_NAME = 'Player';
const BOT_NAMES: Record<BotLevel, string> = { santai: 'Bot Santai', lihai: 'Bot Lihai', kejam: 'Bot Kejam' };

/** Thrown inside handlers; `handle` turns it into an `error` message to the sender. */
/** Order-independent action identity (an intent's key order is the sender's, not the engine's). */
const actionKey = (a: Action) => JSON.stringify(a, Object.keys(a).sort());
const freshStanding = { points: 0, roundWins: 0, bestRound: 0, timeouts: 0, leftEarly: false };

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
  private readonly backlogSize: number;
  private readonly now: () => number;
  /** Live resume tokens (and kicked ones, until the room dies) → their room. */
  private readonly tokens = new Map<string, Room>();
  /** Quick-match queues, FIFO, one per mode; `at` = enqueue time (the head's backfill clock). */
  private readonly queues = new Map<QueueMode, { conn: Conn; at: number }[]>();
  private readonly queuedIn = new Map<Conn, QueueMode>();
  /** Per mode, the pending backfill timer's mark (for the current head); a fired timer acts only if still current. */
  private readonly backfill = new Map<QueueMode, { head: object; at: number }>();
  private readonly qm: Required<QuickMatchOptions>;
  private readonly emotes: EmoteOptions;
  private readonly emoteBuckets = new WeakMap<Conn, Bucket>();
  /** Merged guest id -> account id (M3-E1-S04). Sockets keep the id bound at connect; this resolves it. ponytail: grows by one entry per merge for the process lifetime. */
  private readonly mergedInto = new Map<string, string>();

  constructor(private readonly deps: RoomDeps) {
    this.maxCodeTries = deps.maxCodeTries ?? 20;
    this.botDelayMs = deps.botDelayMs ?? DEFAULT_BOT_DELAY_MS;
    this.schedule = deps.schedule ?? ((fn, ms) => { setTimeout(fn, ms).unref(); });
    this.maxIllegal = deps.maxIllegalIntents ?? DEFAULT_MAX_ILLEGAL_INTENTS;
    this.backlogSize = deps.backlogSize ?? DEFAULT_BACKLOG_SIZE;
    this.now = deps.now ?? Date.now;
    this.emotes = { ...DEFAULT_EMOTES, ...deps.emotes };
    this.qm = { presets: {}, waitMs: DEFAULT_QUICK_MATCH_WAIT_MS, backfillBot: DEFAULT_BACKFILL_BOT, ...deps.quickMatch };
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

  /** Socket closed: the seat is held `reconnecting` for `disconnectGraceSec`, then left (see header). */
  readonly disconnect = (conn: Conn): void => {
    this.dequeue(conn);
    const room = this.roomOf.get(conn);
    this.names.delete(conn);
    this.illegalRun.delete(conn);
    if (!room) return;
    this.roomOf.delete(conn);
    if (room.spectators.delete(conn)) return;
    const seat = room.seats[this.seatOf(room, conn)]!;
    const mark = {};
    seat.conn = null;
    seat.grace = mark;
    this.schedule(() => {
      if (seat.grace !== mark || this.rooms.get(room.code) !== room) return; // resumed, or room gone
      seat.grace = null;
      this.dropToken(seat);
      const i = room.seats.indexOf(seat);
      if (i < 0) return; // kicked meanwhile
      if (room.phase === 'playing') this.takeover(seat); else room.seats[i] = null;
      this.afterDeparture(room, i);
      if (this.live(room)) { this.arm(room); this.pump(room); } // the bot may be the one to move
    }, room.config.disconnectGraceSec * 1000);
    this.broadcast(room);
    // The held seat keeps its turn timer: no instant auto-play while it may come back.
  };

  /**
   * After guest `oldId` was merged into `newId` (M3-E1-S04): its seats now belong to `newId` (persistence writes the
   * surviving user), and sockets still bound to `oldId` (Conn.userId is fixed at connect) act as `newId`.
   */
  readonly rebindUser = (oldId: string, newId: string): void => {
    this.mergedInto.set(oldId, newId);
    for (const room of this.rooms.values()) for (const s of room.seats) if (s?.userId === oldId) s.userId = newId;
  };

  /** The session user of a socket, following merges. */
  private userOf(conn: Conn): string | null {
    const id = conn.userId ?? null;
    return id && (this.mergedInto.get(id) ?? id);
  }

  /** True when the user holds a seat in a room whose match is under way (friend presence). */
  inGame(userId: string): boolean {
    for (const r of this.rooms.values()) if (r.phase !== 'lobby' && r.seats.some(s => s?.userId === userId)) return true;
    return false;
  }

  get(code: string): Room | undefined { return this.rooms.get(code); }
  /** Code of the non-ranked lobby this user sits in (invite-to-room, M3-E3-S02), or null. */
  lobbyCodeOf(userId: string): string | null {
    for (const r of this.rooms.values()) if (!r.ranked && r.phase === 'lobby' && r.seats.some(s => s?.userId === userId)) return r.code;
    return null;
  }
  roomFor(conn: Conn): Room | undefined { return this.roomOf.get(conn); }
  /** Non-private lobbies with a free seat (quick-match backfill / spectate listing read this). */
  publicRooms(): Room[] { return [...this.rooms.values()].filter(r => !r.private && r.phase === 'lobby' && r.seats.includes(null)); }

  /** Called by the game loop (M2-E2-S03) when a round ends: opens the rematch vote. */
  roundOver(room: Room): void {
    room.phase = 'postRound';
    // Taken-over seats are freed once the match is over; bots, present and reconnecting humans keep theirs (same object:
    // a grace timer finds its seat by identity).
    room.seats = room.seats.map(s => {
      if (!s || (s.leftEarly && room.matchPlayers === 0) || !(s.bot || s.conn || s.grace)) { if (s) this.dropToken(s); return null; }
      s.ready = s.bot !== null;
      return s;
    });
    this.broadcast(room);
  }

  private dispatch(conn: Conn, msg: ClientMessage): void {
    switch (msg.type) {
      case 'hello':
        this.names.set(conn, msg.name);
        return conn.send({ v, type: 'welcome', rulesVersion: RULES_VERSION });
      case 'create': this.create(conn, msg.config, msg.private); return;
      case 'join': return this.join(conn, msg.code);
      case 'leave': return this.queuedIn.has(conn) ? this.dequeue(conn) : this.leave(conn);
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
      case 'resume': return this.resume(conn, msg.token, msg.lastSeq);
      case 'queue': return this.enqueue(conn, msg.mode);
      case 'emote': return this.emote(conn, msg.emote);
      case 'ping': return; // answered by the transport
    }
  }

  /**
   * Authoritative intent (arch §3): the action must be the sender's seat's and in its `legalActions` now. Illegal ⇒
   * `illegalAction` error echoing `id`, state untouched; `maxIllegalIntents` in a row closes the connection.
   */
  onIntent(room: Room, conn: Conn, msg: Extract<ClientMessage, { type: 'intent' }>): void {
    const seat = this.seatOf(room, conn);
    if (seat < 0) throw new RoomError('illegalAction', 'spectators cannot act');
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
    room.seats[seat]!.timeouts = 0;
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
    room.log.push({ seq: r.state.seq, events: r.events });
    if (room.log.length > this.backlogSize) room.log.shift();
    if (action.player === before.current || r.state.current !== before.current) room.turnTimer = null; // new turn, or it acted
    this.arm(room);
    // Events animate; the snapshot after them carries the seat's fresh `legal` (parity with the offline host's update).
    // ponytail: a full view per action (~1–2 KB/seat, turn-paced). Switch to events + legal-only if bandwidth matters.
    room.seats.forEach((s, i) => {
      if (!s?.conn) return;
      s.conn.send({ v, type: 'events', seq: r.state.seq, events: redactEvents(r.events, i) });
      s.conn.send(this.snapshot(room, i));
    });
    for (const c of room.spectators.keys()) { c.send({ v, type: 'events', seq: r.state.seq, events: redactEvents(r.events, 'spectator') }); c.send(this.snapshot(room, 'spectator')); }
    if (r.state.phase === 'roundOver') this.endRound(room);
    else this.pump(room);
  }

  /** Bot tier for a seat (a taken-over leaver's included); null for a connected or reconnecting human. */
  private tierOf(room: Room, i: number): BotTier | null { return room.seats[i]?.bot ?? null; }

  /** Mid-round leaver ⇒ bot at the same seat, hand and standing kept (see header). */
  private takeover(seat: Seat): void {
    const tag = ' (bot)';
    Object.assign(seat, { name: seat.name.slice(0, MAX_NAME_LENGTH - tag.length) + tag, bot: this.qm.backfillBot, conn: null, grace: null, ready: true, timeouts: 0, leftEarly: true });
  }

  private snapshot(room: Room, i: Viewer): ServerMessage {
    return { v, type: 'snapshot', view: viewFor(room.game!, i), deadlines: { now: this.now(), turn: room.turnTimer?.deadline ?? null, catch: room.catchTimer?.deadline ?? null } };
  }

  /** Starts the turn / catch-window timers that are due and not running; drops ones that no longer apply. */
  private arm(room: Room): void {
    const g = room.game;
    if (!g || g.phase !== 'playing') { room.turnTimer = room.catchTimer = null; return; }
    const seat = g.current, human = this.tierOf(room, seat) === null;
    if (room.turnTimer?.seat !== seat || !human) room.turnTimer = null;
    if (!room.turnTimer && human) {
      const t = room.turnTimer = { seat, deadline: this.now() + g.config.turnTimerSec * 1000 };
      this.schedule(() => { if (room.turnTimer === t && this.live(room)) this.timeout(room, seat); }, g.config.turnTimerSec * 1000);
    }
    if (room.catchTimer?.window !== g.catchWindow) room.catchTimer = null;
    if (!room.catchTimer && g.catchWindow) {
      const t = room.catchTimer = { window: g.catchWindow, deadline: this.now() + g.config.catchWindowSec * 1000 };
      const offender = g.catchWindow.offender;
      this.schedule(() => { if (room.catchTimer === t && this.live(room)) this.apply(room, { type: 'closeCatch', player: offender }); }, g.config.catchWindowSec * 1000);
    }
  }

  private live(room: Room): boolean { return this.rooms.get(room.code) === room && room.phase === 'playing'; }

  /** Turn timer expired: forced action(s) for this turn, or forfeit on the `TIMEOUTS_TO_FORFEIT`th in a row. */
  private timeout(room: Room, seat: number): void {
    const s = room.seats[seat]!;
    if (++s.timeouts >= TIMEOUTS_TO_FORFEIT) return this.apply(room, { type: 'forfeit', player: seat });
    // A draw can leave a drawn card that must be played: keep going while it is still this seat's turn with a drawn card.
    for (let a = forcedAction(room.game!, seat); a; a = this.live(room) && room.game!.drawn !== null ? forcedAction(room.game!, seat) : null) this.apply(room, a);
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
      : standings(seated.map((s, i) => ({ player: i, points: s.points, roundWins: s.roundWins, bestRound: s.bestRound, left: s.leftEarly })));
    const re: ServerMessage = { v, type: 'roundEnd', winner, score, totals, target, matchWinner: champ, standings: places };
    for (const s of seated) s.conn?.send(re);
    for (const c of room.spectators.keys()) c.send(re);
    // ponytail: a match abandoned before it finishes (all humans gone, room closed) is never persisted; add an
    // `ended_at null` partial row if history should show abandoned games.
    if (champ !== null) { this.persist(room, seated, places!); room.matchPlayers = 0; }
    this.roundOver(room);
  }

  /** Fire-and-forget: builds the FinishedMatch and records it; a failure is logged, never thrown into the room. */
  private persist(room: Room, seated: Seat[], places: { player: number; place: number }[]): void {
    const store = this.deps.matches;
    if (!store) return;
    try {
      const rounds = structuredClone(room.rounds.map(r => ({ ...r }))) as RoundRecord[];
      // Mercy knockouts, dealt attribution and stack survival per seat: see roundMercyStats for the rule.
      const mercy = seated.map(() => false), dealt = seated.map(() => 0), stack = seated.map(() => 0);
      for (const rec of rounds) {
        const r = roundMercyStats(rec, seated.length);
        seated.forEach((_, i) => { mercy[i] ||= r.mercy[i]!; dealt[i]! += r.dealt[i]!; stack[i] = Math.max(stack[i]!, r.stack[i]!); });
      }
      const m: FinishedMatch = {
        ruleMode: room.config.mode, config: room.config, ranked: room.ranked, startedAt: new Date(room.matchStartedAt), endedAt: new Date(this.now()),
        seed: String(rounds[0]!.seed), rounds,
        players: seated.map((s, i) => ({
          seat: i, userId: s.userId, displayName: s.name, botLevel: s.bot, placement: places.find(p => p.player === i)!.place,
          score: s.points, eliminationsDealt: dealt[i]!, eliminatedByMercy: mercy[i]!, leftEarly: s.leftEarly, largestStackSurvived: stack[i]!,
          ipHash: s.conn?.ipHash ?? null, // current socket; a seat left early has none
        })),
      };
      store.record(m).catch(e => console.error('match persist failed:', (e as Error).message));
    } catch (e) { console.error('match persist failed:', (e as Error).message); }
  }

  private create(conn: Conn, config: RoomConfig, isPrivate: boolean): Room {
    this.notInRoom(conn);
    const room: Room = {
      code: this.freshCode(), config, private: isPrivate, host: 0, phase: 'lobby', game: null, banned: new Set(), log: [], rounds: [], matchPlayers: 0, memo: null, turnTimer: null, catchTimer: null, ranked: false, matchStartedAt: 0, spectators: new Map(),
      seats: Array.from({ length: Math.min(config.players, KNOBS.players.max) }, () => null),
    };
    this.rooms.set(room.code, room);
    this.seatHuman(room, conn, 0);
    return room;
  }

  private enqueue(conn: Conn, mode: QueueMode | 'custom'): void {
    this.notInRoom(conn);
    if (this.deps.matches && !conn.userId) throw new RoomError('sessionRequired', 'sign in to queue'); // ADR-009: ranked needs a session
    const preset = mode === 'custom' ? undefined : this.qm.presets[mode];
    if (!preset) throw new RoomError('invalidRequest', `no quick match for mode ${mode}`);
    const q = this.queues.get(mode as QueueMode) ?? [];
    this.queues.set(mode as QueueMode, q);
    q.push({ conn, at: this.now() });
    this.queuedIn.set(conn, mode as QueueMode);
    this.queueChanged(mode as QueueMode);
  }

  /** Drops `conn` from its queue (no-op if not queued) and tells it so. */
  private dequeue(conn: Conn): void {
    const mode = this.queuedIn.get(conn);
    if (!mode) return;
    this.queuedIn.delete(conn);
    const q = this.queues.get(mode)!;
    q.splice(q.findIndex(e => e.conn === conn), 1);
    conn.send({ v, type: 'queueStatus', mode: null, position: 0, size: 0, backfillAt: null });
    this.queueChanged(mode);
  }

  /** Forms full tables, (re)arms the head's backfill timer, and sends every queued player its status. */
  private queueChanged(mode: QueueMode): void {
    const q = this.queues.get(mode)!;
    const seats = this.qm.presets[mode]!.players;
    while (q.length >= seats) this.formMatch(mode, seats);
    const head = q[0];
    if (!head) { this.backfill.delete(mode); this.queues.delete(mode); return; }
    if (this.backfill.get(mode)?.head !== head) {
      const mark = { head, at: head.at + this.qm.waitMs };
      this.backfill.set(mode, mark);
      this.schedule(() => {
        if (this.backfill.get(mode) !== mark) return; // head left or was seated meanwhile
        this.backfill.delete(mode);
        this.formMatch(mode, seats);
        if (this.queues.has(mode)) this.queueChanged(mode);
      }, Math.max(0, mark.at - this.now()));
    }
    // ponytail: O(n) sends per change, O(n²) per burst; fine for a one-process queue, batch per tick if queues grow large.
    const backfillAt = this.backfill.get(mode)!.at;
    q.forEach((e, i) => e.conn.send({ v, type: 'queueStatus', mode, position: i + 1, size: q.length, backfillAt }));
  }

  /** Seats the first (up to) `seats` queued players of `mode` in a new ranked room, backfills bots, and starts it. */
  private formMatch(mode: QueueMode, seats: number): void {
    const q = this.queues.get(mode)!;
    const taken = q.splice(0, seats);
    if (!taken.length) return;
    for (const e of taken) this.queuedIn.delete(e.conn);
    const room = this.create(taken[0]!.conn, this.qm.presets[mode]!, true);
    room.ranked = true;
    taken.slice(1).forEach((e, i) => this.seatHuman(room, e.conn, i + 1));
    for (let i = taken.length; i < room.seats.length; i++) {
      room.seats[i] = { name: BOT_NAMES[this.qm.backfillBot], bot: this.qm.backfillBot, conn: null, userId: null, ready: true, token: null, grace: null, ...freshStanding };
    }
    this.start(room);
  }

  private join(conn: Conn, code: string): void {
    this.notInRoom(conn);
    const room = this.rooms.get(code);
    if (!room || room.ranked) throw new RoomError('roomNotFound');
    if (room.banned.has(conn.id)) throw new RoomError('kicked', 'you were removed from this room');
    if (room.phase === 'playing') return this.spectate(room, conn); // ranked rooms never get here (roomNotFound above)
    const free = room.seats.indexOf(null);
    if (free < 0) throw new RoomError('roomFull');
    this.seatHuman(room, conn, free);
  }

  /** Late joiner: gets the room and the all-hands-hidden view (ADR-004 `'spectator'`), no seat, no `joined`/token. */
  private spectate(room: Room, conn: Conn): void {
    if (room.spectators.size >= this.emotes.maxSpectators) throw new RoomError('roomFull', 'too many spectators');
    room.spectators.set(conn, this.names.get(conn) ?? DEFAULT_NAME);
    this.roomOf.set(conn, room);
    this.broadcast(room);
    conn.send(this.snapshot(room, 'spectator'));
    this.broadcast(room); // again after the snapshot: the client's table adapter only starts listening once it has the snapshot
  }

  /** Broadcasts a chip to the room under the sender's seat (or spectator name); rate-limited per connection. */
  private emote(conn: Conn, emote: number): void {
    const room = this.memberRoom(conn);
    if (emote >= this.emotes.count) throw new RoomError('invalidRequest', 'unknown emote');
    const now = this.now(), { burst, perSec } = this.emotes;
    let b = this.emoteBuckets.get(conn);
    if (!b) this.emoteBuckets.set(conn, b = newBucket(burst, now));
    if (!takeToken(b, now, perSec, burst)) throw new RoomError('rateLimited', 'too many emotes');
    const seat = this.seatOf(room, conn);
    const m: ServerMessage = seat >= 0 ? { v, type: 'emote', seat, emote } : { v, type: 'emote', seat: null, name: room.spectators.get(conn)!, emote };
    for (const s of room.seats) s?.conn?.send(m);
    for (const c of room.spectators.keys()) c.send(m);
  }

  private seatHuman(room: Room, conn: Conn, i: number): void {
    const token = this.token();
    room.seats[i] = { name: this.names.get(conn) ?? DEFAULT_NAME, bot: null, conn, userId: this.userOf(conn), ready: false, token, grace: null, ...freshStanding };
    this.tokens.set(token, room);
    this.roomOf.set(conn, room);
    conn.send({ v, type: 'joined', code: room.code, seat: i, resumeToken: token });
    this.broadcast(room);
  }

  private leave(conn: Conn): void {
    const room = this.memberRoom(conn);
    const i = this.seatOf(room, conn);
    this.roomOf.delete(conn);
    if (i < 0) { room.spectators.delete(conn); return; }
    this.dropToken(room.seats[i]!); // an explicit leave is not resumable
    if (room.phase === 'playing') this.takeover(room.seats[i]!); else room.seats[i] = null;
    this.afterDeparture(room, i);
    if (room.phase === 'playing') { this.arm(room); this.pump(room); } // the left seat may be the one to move
  }

  private kick(conn: Conn, target: number): void {
    const room = this.hostRoom(conn);
    if (room.phase === 'playing') throw new RoomError('roomStarted', 'cannot kick during a round');
    const seat = room.seats[target];
    if (!seat || target === room.host) throw new RoomError('invalidRequest', 'no such seat to kick');
    room.seats[target] = null;
    seat.grace = null;
    if (seat.token) room.banned.add(seat.token); // stays in `tokens` so a resume gets `kicked`, not `resumeExpired`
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
    room.seats[free] = { name: BOT_NAMES[level], bot: level, conn: null, userId: null, ready: true, token: null, grace: null, ...freshStanding };
    this.broadcast(room);
  }

  private ready(conn: Conn): void {
    const room = this.memberRoom(conn);
    if (room.phase === 'playing') throw new RoomError('roomStarted');
    const i = this.seatOf(room, conn);
    if (i < 0) throw new RoomError('invalidRequest', 'spectators cannot ready up');
    room.seats[i]!.ready = true;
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
      if (seated.filter(s => !s.bot).length < 2) room.ranked = false; // a bot game never ranks (PRD §3)
      room.rounds = [];
      room.matchStartedAt = this.now();
      for (const s of seated) Object.assign(s, freshStanding);
    }
    const config = validateConfig({ ...room.config, players: n });
    const seed = this.u32(), firstPlayer = this.u32() % n;
    // ponytail: coins (expansion) are not declared online yet, so rounds start without them; add with the coin UI.
    const { state } = startRound(config, seed, firstPlayer);
    room.rounds.push({ rulesVersion: RULES_VERSION, config, seed, firstPlayer, actions: [] });
    room.memo = seated.some(s => s.bot === 'kejam') ? kejamMemory(n) : null;
    room.log = [];
    room.game = state;
    room.phase = 'playing';
    room.turnTimer = room.catchTimer = null;
    for (const s of seated) s.ready = s.bot !== null;
    this.arm(room);
    this.broadcast(room);
    seated.forEach((s, i) => s.conn?.send(this.snapshot(room, i)));
    for (const c of room.spectators.keys()) c.send(this.snapshot(room, 'spectator'));
    this.pump(room);
  }

  private afterDeparture(room: Room, seat: number): void {
    const connected = (i: number) => { const s = room.seats[i]; return !!s && !s.bot && !!s.conn; };
    const held = (i: number) => connected(i) || !!room.seats[i]?.grace;
    if (!room.seats.some((_, i) => held(i))) {
      this.rooms.delete(room.code);
      for (const c of room.spectators.keys()) this.roomOf.delete(c);
      for (const [t, r] of this.tokens) if (r === room) this.tokens.delete(t);
      return;
    }
    if (seat === room.host) {
      // Next connected human after the host; else a reconnecting one (it gets the role back on resume).
      const len = room.seats.length;
      const next = (ok: (i: number) => boolean) => { for (let k = 1; k <= len; k++) if (ok((seat + k) % len)) return (seat + k) % len; return -1; };
      const h = next(connected);
      room.host = h >= 0 ? h : next(held);
    }
    if (room.phase === 'postRound' && this.majorityReady(room) && room.seats.filter(Boolean).length >= KNOBS.players.min) return this.start(room);
    this.broadcast(room);
  }

  /** Sends `roomUpdate` to every connected human in the room. */
  private broadcast(room: Room): void {
    const m: ServerMessage = {
      v, type: 'roomUpdate', code: room.code, host: room.host, private: room.private, started: room.phase === 'playing', config: room.config,
      seats: room.seats.map(s => s && { name: s.name, bot: s.bot !== null, connected: s.bot !== null || s.conn !== null, reconnecting: s.grace !== null, ready: s.ready }),
    };
    for (const s of room.seats) s?.conn?.send(m);
    for (const c of room.spectators.keys()) c.send(m);
  }

  /**
   * Rebinds `conn` to the token's seat (closing a still-open old socket), rotates the token, then sends `joined`,
   * `roomUpdate`, the events after `lastSeq` when the backlog still holds all of them, and a fresh snapshot.
   */
  private resume(conn: Conn, token: string, lastSeq: number): void {
    this.notInRoom(conn);
    const room = this.tokens.get(token);
    if (room?.banned.has(token)) throw new RoomError('kicked', 'you were removed from this room');
    const i = room ? room.seats.findIndex(s => s?.token === token) : -1;
    if (!room || i < 0) throw new RoomError('resumeExpired');
    const seat = room.seats[i]!;
    // ADR-009: a signed-in seat resumes only on a socket of the same user; the token alone is not enough.
    if (seat.userId && seat.userId !== this.userOf(conn)) throw new RoomError('resumeExpired');
    if (seat.conn) { // half-open old socket: the new one wins
      this.roomOf.delete(seat.conn);
      seat.conn.close(4000, 'resumed elsewhere');
    }
    this.dropToken(seat);
    seat.token = this.token();
    this.tokens.set(seat.token, room);
    seat.conn = conn;
    seat.grace = null;
    this.roomOf.set(conn, room);
    conn.send({ v, type: 'joined', code: room.code, seat: i, resumeToken: seat.token });
    this.broadcast(room);
    const g = room.game;
    if (!g) return;
    const first = room.log[0]?.seq ?? g.seq + 1;
    if (lastSeq < g.seq && lastSeq + 1 >= first) {
      for (const e of room.log) if (e.seq > lastSeq) conn.send({ v, type: 'events', seq: e.seq, events: redactEvents(e.events, i) });
    }
    conn.send(this.snapshot(room, i));
  }

  private dropToken(seat: Seat): void {
    if (seat.token) this.tokens.delete(seat.token);
    seat.token = null;
  }

  private notInRoom(conn: Conn): void {
    if (this.roomOf.has(conn)) throw new RoomError('invalidRequest', 'already in a room; leave first');
    if (this.queuedIn.has(conn)) throw new RoomError('invalidRequest', 'in the quick-match queue; leave first');
  }
  private memberRoom(conn: Conn): Room {
    const room = this.roomOf.get(conn);
    if (!room) throw new RoomError('notInRoom');
    return room;
  }
  private hostRoom(conn: Conn): Room {
    const room = this.memberRoom(conn);
    if (room.seats[room.host]?.conn !== conn || room.ranked) throw new RoomError('notHost');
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
