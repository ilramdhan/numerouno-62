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
import { PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, viewFor, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { KNOBS, RULES_VERSION, startRound, validateConfig, type GameState, type RoomConfig } from '@numerouno/rules';
import type { Conn } from './index';

export type BotLevel = 'santai' | 'lihai' | 'kejam';
type ErrorCode = Extract<ServerMessage, { type: 'error' }>['code'];

/** One occupied seat. `conn` null = a human who left mid-round, or a bot. */
export interface Seat {
  name: string;
  bot: BotLevel | null;
  conn: Conn | null;
  ready: boolean;
  /** Opaque 128-bit resume token (humans only); M2-E3-S01 consumes it. */
  token: string | null;
}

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
}

export interface RoomDeps {
  /** Cryptographically random bytes (codes, seeds, tokens). Inject a fixed stream in tests. */
  randomBytes(n: number): Uint8Array;
  /** Attempts at a fresh room code before giving up (collisions are ~n/32^6 per try). */
  maxCodeTries?: number;
}

const v = PROTOCOL_VERSION;
const DEFAULT_NAME = 'Player';
const BOT_NAMES: Record<BotLevel, string> = { santai: 'Bot Santai', lihai: 'Bot Lihai', kejam: 'Bot Kejam' };

/** Thrown inside handlers; `handle` turns it into an `error` message to the sender. */
class RoomError extends Error {
  constructor(readonly code: ErrorCode, message?: string) { super(message ?? code); }
}

/** All rooms of one server process. */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly roomOf = new Map<Conn, Room>();
  private readonly names = new Map<Conn, string>();
  private readonly maxCodeTries: number;

  constructor(private readonly deps: RoomDeps) {
    this.maxCodeTries = deps.maxCodeTries ?? 20;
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

  /** Hook for the authoritative loop (M2-E2-S03): validate → apply → broadcast. Not built in this story. */
  onIntent(room: Room, _conn: Conn, _msg: Extract<ClientMessage, { type: 'intent' }>): void {
    if (room.phase !== 'playing') throw new RoomError('illegalAction', 'no round in progress');
    throw new RoomError('notImplemented', 'game loop lands in M2-E2-S03');
  }

  private create(conn: Conn, config: RoomConfig, isPrivate: boolean): void {
    this.notInRoom(conn);
    const room: Room = {
      code: this.freshCode(), config, private: isPrivate, host: 0, phase: 'lobby', game: null, banned: new Set(),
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
    room.seats[i] = { name: this.names.get(conn) ?? DEFAULT_NAME, bot: null, conn, ready: false, token };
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
    room.seats[free] = { name: BOT_NAMES[level], bot: level, conn: null, ready: true, token: null };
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
    const r = this.u32();
    const { state } = startRound(validateConfig({ ...room.config, players: n }), r, this.u32() % n);
    room.game = state;
    room.phase = 'playing';
    for (const s of seated) s.ready = s.bot !== null;
    this.broadcast(room);
    seated.forEach((s, i) => s.conn?.send({ v, type: 'snapshot', view: viewFor(state, i) }));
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
