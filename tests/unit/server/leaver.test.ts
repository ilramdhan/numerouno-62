// M2-E4-S03 mid-game leaver → bot takeover: explicit leave or grace expiry hands the seat (and hand) to a bot,
// marked `leftEarly`, named "<name> (bot)"; never reclaimed; all humans gone ⇒ room closed.
// Manual scheduler: bot ticks are 5 ms, grace/turn timers are config seconds.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { legalActions, replay, validateConfig, type RoomConfig } from '@numerouno/rules';
import { santai } from '@numerouno/bots';
import { type Conn } from '../../../src/server/index';
import { DEFAULT_BACKFILL_BOT, RoomManager } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const config = (players: number): RoomConfig => validateConfig({ ...preset, players, handSize: 5, baseTarget: 200 });
const BOT_MS = 5;
const GRACE_MS = preset.disconnectGraceSec * 1000;
const MAX_STEPS = 20_000;

function bytes(seed = 1) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}

type FakeConn = Conn & { of<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }>[] };
let nextId = 1;
function conn(): FakeConn {
  const inbox: ServerMessage[] = [];
  return { id: nextId++, send: (m) => inbox.push(m), close: () => {}, of: (t) => inbox.filter(m => m.type === t) as any };
}

/** Three humans (Host, Budi, Sari), started; `cs[1]` is Budi. */
function table() {
  const timers: { fn: () => void; ms: number }[] = [];
  const rooms = new RoomManager({ randomBytes: bytes(7), botDelayMs: BOT_MS, schedule: (fn, ms) => timers.push({ fn, ms }) });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const cs = ['Host', 'Budi', 'Sari'].map(name => { const c = conn(); send(c, { type: 'hello', name }); return c; });
  send(cs[0]!, { type: 'create', config: config(3), private: true });
  const code = cs[0]!.of('joined')[0]!.code;
  for (const c of cs.slice(1)) send(c, { type: 'join', code });
  send(cs[0]!, { type: 'start' });
  const room = () => rooms.get(code)!;
  const fire = (ms: number) => { const due = timers.filter(t => t.ms === ms); for (const t of due) timers.splice(timers.indexOf(t), 1); due.forEach(t => t.fn()); return due.length > 0; };
  let id = 0;
  /** A due bot tick, else the first connected human with a move plays Santai-style. */
  const step = () => {
    if (fire(BOT_MS)) return true;
    const g = room().game!;
    for (const c of cs) {
      const s = room().seats.findIndex(x => x?.conn === c);
      if (s < 0) continue;
      const legal = legalActions(g, s);
      const a = legal.find(x => x.type === 'call') ?? (g.current === s ? santai(legal) : undefined);
      if (a) { send(c, { type: 'intent', id: ++id, action: a }); return true; }
    }
    return false;
  };
  const playRound = () => { for (let n = 0; room().phase === 'playing'; n++) if (n > MAX_STEPS || !step()) throw new Error(`stalled at ${n}`); };
  return { rooms, send, cs, code, room, fire, step, playRound };
}

describe('mid-game leaver → bot', () => {
  it('explicit leave mid-round hands the seat to a bot that keeps the hand, is marked leftEarly and named with (bot)', () => {
    const t = table();
    const seat = t.room().seats.findIndex(s => s?.conn === t.cs[1]);
    const hand = t.room().game!.players[seat]!.hand;
    t.send(t.cs[1]!, { type: 'leave' });
    expect(t.room().seats[seat]).toMatchObject({ bot: DEFAULT_BACKFILL_BOT, conn: null, leftEarly: true, name: 'Budi (bot)' });
    expect(t.room().game!.players[seat]!.hand).toEqual(hand);
    expect(t.cs[0]!.of('roomUpdate').at(-1)!.seats[seat]).toMatchObject({ name: 'Budi (bot)', bot: true, connected: true });
  });

  it('the bot plays the seat on its turn at the bot delay (no turn timer, no timeouts)', () => {
    const t = table();
    const seat = t.room().seats.findIndex(s => s?.conn === t.cs[1]);
    t.send(t.cs[1]!, { type: 'leave' });
    const before = t.room().rounds.at(-1)!.actions.length;
    for (let n = 0; n < MAX_STEPS && t.room().phase === 'playing' && !t.room().rounds.at(-1)!.actions.slice(before).some(a => a.player === seat && a.type !== 'call'); n++) {
      expect(t.room().turnTimer?.seat).not.toBe(seat);
      expect(t.step()).toBe(true);
    }
    expect(t.room().rounds.at(-1)!.actions.slice(before).some(a => a.player === seat && a.type !== 'forfeit')).toBe(true);
    expect(t.room().seats[seat]!.timeouts).toBe(0);
  });

  it('grace expiry mid-round ⇒ bot takeover; the token is dead and a returning leaver can only spectate', () => {
    const t = table();
    const seat = t.room().seats.findIndex(s => s?.conn === t.cs[1]);
    const tok = t.cs[1]!.of('joined').at(-1)!.resumeToken;
    t.rooms.disconnect(t.cs[1]!);
    expect(t.room().seats[seat]).toMatchObject({ bot: null, leftEarly: false }); // held during grace
    expect(t.fire(GRACE_MS)).toBe(true);
    expect(t.room().seats[seat]).toMatchObject({ bot: DEFAULT_BACKFILL_BOT, leftEarly: true, name: 'Budi (bot)' });
    expect(t.cs[0]!.of('roomUpdate').at(-1)!.seats[seat]).toMatchObject({ name: 'Budi (bot)', bot: true, reconnecting: false });
    const back = conn();
    t.send(back, { type: 'resume', token: tok, lastSeq: 0 });
    expect(back.of('error').at(-1)).toMatchObject({ code: 'resumeExpired' });
    t.send(back, { type: 'join', code: t.code });
    expect(back.of('snapshot').at(-1)!.view.seat).toBeNull();
    expect(t.room().seats[seat]!.bot).toBe(DEFAULT_BACKFILL_BOT);
  });

  it('all humans gone (leave + grace expiry) ⇒ room closed, bots do not play on', () => {
    const t = table();
    t.send(t.cs[1]!, { type: 'leave' });
    t.send(t.cs[0]!, { type: 'leave' });
    expect(t.rooms.get(t.code)).toBeDefined();
    t.rooms.disconnect(t.cs[2]!);
    expect(t.rooms.get(t.code)).toBeDefined(); // held through grace
    t.fire(GRACE_MS);
    expect(t.rooms.get(t.code)).toBeUndefined();
  });

  it('round with a taken-over seat scores normally: replay matches, only the winner banks the round score', () => {
    const t = table();
    t.send(t.cs[1]!, { type: 'leave' });
    t.playRound();
    const end = t.cs[0]!.of('roundEnd').at(-1)!;
    const rec = t.room().rounds.at(-1)!;
    expect(replay(rec).state).toEqual(t.room().game);
    expect(end.totals).toEqual(end.totals.map((_, i) => (i === end.winner ? end.score : 0)));
  });
});

describe('mid-game leaver → bot, across rounds', () => {
  it('the takeover bot keeps the seat for the rest of the match and the seat is freed when the match ends', () => {
    const t = table();
    const seat = t.room().seats.findIndex(s => s?.conn === t.cs[1]);
    t.send(t.cs[1]!, { type: 'leave' });
    t.rooms.roundOver(t.room()); // round ends mid-match (matchPlayers still set)
    expect(t.room().seats[seat]).toMatchObject({ name: 'Budi (bot)', leftEarly: true, ready: true });
    t.room().matchPlayers = 0; // match over ⇒ the next roundOver frees the seat
    t.rooms.roundOver(t.room());
    expect(t.room().seats[seat]).toBeNull();
  });
});
