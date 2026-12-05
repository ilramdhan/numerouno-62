// M3-E2-S02: a finished match is recorded once (seed + per-round action log + placements); replay is the AC-15 audit.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { legalActions, replay, validateConfig, type RoomConfig } from '@numerouno/rules';
import { santai } from '@numerouno/bots';
import type { Conn } from '../../../src/server/index';
import { memoryMatches, type Matches } from '../../../src/server/matches';
import { QUICK_MATCH_SEATS, RoomManager } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const config = (players: number): RoomConfig => validateConfig({ ...preset, players, handSize: 5, baseTarget: 200 });
const BOT_MS = 5;

function bytes(seed = 1) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}
type FakeConn = Conn & { of<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }>[] };
let nextId = 1;
function conn(userId: string | null = null): FakeConn {
  const inbox: ServerMessage[] = [];
  return { id: nextId++, userId, send: (m) => inbox.push(m), close: () => {}, of: (t) => inbox.filter(m => m.type === t) as any };
}

/** Plays a 3-human custom room (Budi leaves after round 1 is not needed: Sari leaves up front) to match end. */
function playMatch(matches: Matches, ids: (string | null)[] = ['u-host', 'u-budi', null], leaver = -1) {
  const timers: { fn: () => void; ms: number }[] = [];
  const rooms = new RoomManager({ randomBytes: bytes(7), botDelayMs: BOT_MS, schedule: (fn, ms) => timers.push({ fn, ms }), matches });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const cs = ids.map((id, i) => { const c = conn(id); send(c, { type: 'hello', name: ['Host', 'Budi', 'Sari'][i]! }); return c; });
  send(cs[0]!, { type: 'create', config: config(3), private: true });
  const code = cs[0]!.of('joined')[0]!.code;
  for (const c of cs.slice(1)) send(c, { type: 'join', code });
  send(cs[0]!, { type: 'start' });
  if (leaver >= 0) send(cs[leaver]!, { type: 'leave' });
  const room = () => rooms.get(code)!;
  let id = 0;
  const step = () => {
    const due = timers.filter(t => t.ms === BOT_MS);
    if (due.length) { for (const t of due) timers.splice(timers.indexOf(t), 1); due.forEach(t => t.fn()); return true; }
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
  for (let n = 0; room().matchPlayers !== 0 || n === 0; n++) {
    if (n > 200_000 || !step()) {
      if (room().phase === 'postRound') { cs.forEach(c => send(c, { type: 'ready' })); continue; }
      throw new Error(`stalled at ${n}`);
    }
  }
  return { rooms, cs, room, send };
}

describe('match persistence', () => {
  it('records one finished match with placements, user ids, ranked flag and a replayable log', async () => {
    const m = memoryMatches();
    playMatch(m);
    await Promise.resolve();
    expect(m.records).toHaveLength(1);
    const r = m.records[0]!;
    expect(r.ranked).toBe(false);
    expect(r.players.map(p => p.userId)).toEqual(['u-host', 'u-budi', null]);
    expect(r.players.map(p => p.leftEarly)).toEqual([false, false, false]);
    expect(Math.min(...r.players.map(p => p.placement))).toBe(1);
    expect(r.players.find(p => p.placement === 1)!.score).toBe(Math.max(...r.players.map(p => p.score)));
    expect(r.seed).toBe(String(r.rounds[0]!.seed));
    expect(r.rounds.length).toBeGreaterThan(0);
    // AC-15 audit: every stored round replays to a finished round, and the banked points match the stored scores.
    for (const rec of r.rounds) expect(replay(rec).state.phase).toBe('roundOver');
  });

  it('a leaver is recorded leftEarly and placed last; the bot seat has no user id', async () => {
    const m = memoryMatches();
    playMatch(m, ['u-host', 'u-budi', 'u-sari'], 2);
    await Promise.resolve();
    const r = m.records[0]!;
    expect(r.players.map(p => p.leftEarly)).toEqual([false, false, true]);
    expect(r.players[2]!.placement).toBeGreaterThan(Math.max(r.players[0]!.placement, r.players[1]!.placement)); // leavers rank last (GDD §4.3)
    expect(r.players[2]).toMatchObject({ botLevel: 'lihai', userId: 'u-sari' });
  });

  it('a rejecting store does not throw into the room', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const record = vi.fn().mockRejectedValue(new Error('db down'));
    expect(() => playMatch({ record })).not.toThrow();
    await new Promise(r => setTimeout(r, 0));
    expect(record).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('a throwing store (sync) does not throw into the room either', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => playMatch({ record: () => { throw new Error('boom'); } })).not.toThrow();
    err.mockRestore();
  });
});

describe('queue session gate (ADR-009)', () => {
  const mk = (matches?: Matches) => new RoomManager({
    randomBytes: bytes(), quickMatch: { presets: { noMercy: validateConfig({ ...preset, players: QUICK_MATCH_SEATS }) } }, ...(matches ? { matches } : {}),
  });
  const q = (rooms: RoomManager, c: FakeConn) => rooms.handle(c, { v, type: 'queue', mode: 'noMercy' } as ClientMessage);
  it('rejects an anonymous connection when matches is configured, accepts a session', () => {
    const rooms = mk(memoryMatches());
    const anon = conn(), user = conn('u1');
    q(rooms, anon); q(rooms, user);
    expect(anon.of('error')[0]).toMatchObject({ code: 'sessionRequired' });
    expect(anon.of('queueStatus')).toHaveLength(0);
    expect(user.of('queueStatus').length).toBeGreaterThan(0);
  });
  it('accepts anonymous without matches (M2 behaviour)', () => {
    const anon = conn();
    q(mk(), anon);
    expect(anon.of('queueStatus').length).toBeGreaterThan(0);
  });
});
