// M2-E2-S03 authoritative loop: intent → validate → apply → broadcast. Manual scheduler + deterministic bytes; then real ws.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, encodeClientMessage, parseServerMessage, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { legalActions, replay, validateConfig, type Action, type RoomConfig } from '@numerouno/rules';
import { santai } from '@numerouno/bots';
import { createServer, type Conn, type RunningServer } from '../../../src/server/index';
import { RoomManager, type BotLevel } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
/** Small fast table: 5-card hands, lowest target. */
const config = (players: number, over: Partial<RoomConfig> = {}): RoomConfig => validateConfig({ ...preset, players, handSize: 5, baseTarget: 200, ...over });
const MAX_STEPS = 20_000;

function bytes(seed = 1) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}

type FakeConn = Conn & { inbox: ServerMessage[]; closed: string | null; of<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }>[] };
let nextId = 1;
function conn(): FakeConn {
  const inbox: ServerMessage[] = [];
  const c: FakeConn = {
    id: nextId++, inbox, closed: null, send: (m) => inbox.push(m), close: (_code, reason) => { c.closed = reason; },
    of: (t) => inbox.filter(m => m.type === t) as any,
  };
  return c;
}

/** Room with `humans` fake conns + bots; bot ticks queue in `ticks` (delays recorded). */
function table(humans: number, bots: BotLevel[], cfg = config(humans + bots.length), seed = 3) {
  const ticks: { fn: () => void; ms: number }[] = [];
  const rooms = new RoomManager({ randomBytes: bytes(seed), botDelayMs: 5, schedule: (fn, ms) => ticks.push({ fn, ms }) });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const cs = Array.from({ length: humans }, conn);
  send(cs[0]!, { type: 'create', config: cfg, private: true });
  const code = (cs[0]!.of('joined')[0]!).code;
  for (const c of cs.slice(1)) send(c, { type: 'join', code });
  for (const b of bots) send(cs[0]!, { type: 'addBot', level: b });
  const room = () => rooms.get(code)!;
  /** Seat of a human conn (after start's compaction). */
  const seatOf = (c: FakeConn) => room().seats.findIndex(s => s?.conn === c);
  /** Fires the first pending timer with delay `ms` (bot ticks are 5 ms; turn/catch timers are config seconds). */
  const fire = (ms: number) => { const i = ticks.findIndex(t => t.ms === ms); if (i < 0) return false; ticks.splice(i, 1)[0]!.fn(); return true; };
  /** One step: a due bot tick, else the first human with a legal action plays Santai-style. False when nothing moves. */
  let intentId = 0;
  function step(): boolean {
    if (fire(5)) return true;
    const g = room().game;
    if (room().phase !== 'playing' || !g) return false;
    for (const c of cs) {
      const s = seatOf(c);
      if (s < 0) continue;
      const legal = legalActions(g, s);
      const a = legal.find(x => x.type === 'call') ?? (g.current === s ? santai(legal) : undefined);
      if (a) { send(c, { type: 'intent', id: ++intentId, action: a }); return true; }
    }
    return false;
  }
  /** Plays until the round is over (phase leaves 'playing'). */
  function playRound() {
    for (let n = 0; room().phase === 'playing'; n++) {
      if (n > MAX_STEPS || !step()) throw new Error(`stalled at step ${n}`);
    }
  }
  return { rooms, send, cs, code, room, seatOf, ticks, playRound, step, fire };
}

describe('game loop', () => {
  it('illegal intents (wrong seat, card not held, not your turn) ⇒ illegalAction with id, state and log unchanged', () => {
    const t = table(2, []);
    t.send(t.cs[0]!, { type: 'start' });
    const g = t.room().game!, cur = g.current, other = 1 - cur;
    const [me, them] = [t.cs.find(c => t.seatOf(c) === cur)!, t.cs.find(c => t.seatOf(c) === other)!];
    const notHeld = g.players[other]!.hand[0]!;
    const bad: [FakeConn, Action][] = [
      [me, { type: 'draw', player: other }],                  // someone else's seat
      [me, { type: 'play', player: cur, card: notHeld }],     // card not in hand
      [them, { type: 'draw', player: other }],                // not your turn
    ];
    bad.forEach(([c, action], i) => {
      const before = c.inbox.length;
      t.send(c, { type: 'intent', id: 100 + i, action });
      expect(c.inbox.slice(before)).toEqual([expect.objectContaining({ type: 'error', code: 'illegalAction', id: 100 + i })]);
    });
    expect(t.room().game).toBe(g);
    expect(t.room().rounds[0]!.actions).toEqual([]);
    expect(me.closed).toBeNull(); // a few races are not abuse
  });

  it('a flood of illegal intents closes the connection', () => {
    const t = table(2, []);
    t.send(t.cs[0]!, { type: 'start' });
    const c = t.cs[0]!;
    for (let i = 0; i < 20; i++) t.send(c, { type: 'intent', id: i, action: { type: 'draw', player: 9 } });
    expect(c.closed).toMatch(/illegal/);
  });

  it('legal intent ⇒ ack to sender; both seats get the same seq order (1..n, contiguous) and identical events modulo hidden cards', () => {
    const t = table(2, ['lihai', 'kejam']);
    t.send(t.cs[0]!, { type: 'start' });
    t.playRound();
    const strip = (c: FakeConn) => c.of('events').map(m => ({ seq: m.seq, events: m.events.map(e => e.type === 'CardsDrawn' ? { ...e, cards: undefined } : e) }));
    const [a, b] = t.cs.map(strip);
    expect(a).toEqual(b);
    expect(a!.map(m => m.seq)).toEqual(Array.from({ length: a!.length }, (_, i) => i + 1));
    expect(a!.length).toBe(t.room().rounds[0]!.actions.length);
    expect(t.cs.every(c => c.of('ack').length > 0)).toBe(true);
    // Hidden info: seat 0 never sees seat 1's drawn cards.
    const s1 = t.seatOf(t.cs[1]!);
    expect(t.cs[0]!.of('events').flatMap(m => m.events).some(e => e.type === 'CardsDrawn' && e.player === s1 && e.cards)).toBe(false);
  });

  it('bots are paced: one action per scheduled tick with botDelayMs', () => {
    const t = table(1, ['santai', 'santai', 'santai']);
    t.send(t.cs[0]!, { type: 'start' });
    for (let n = 0; n < 200 && t.room().phase === 'playing'; n++) {
      const tick = t.ticks.find(x => x.ms === 5);
      const before = t.cs[0]!.of('events').length;
      if (!t.step()) break;
      if (tick) { expect(tick.ms).toBe(5); expect(t.cs[0]!.of('events').length - before).toBeLessThanOrEqual(1); }
      expect(t.ticks.filter(x => x.ms === 5).length).toBeLessThanOrEqual(1);
    }
  });

  it('2 humans + 2 bots: round end ⇒ roundEnd with score/totals, rematch; match ends at target with standings', () => {
    const t = table(2, ['santai', 'lihai']);
    t.send(t.cs[0]!, { type: 'start' });
    let end: Extract<ServerMessage, { type: 'roundEnd' }> | undefined;
    for (let round = 1; round <= 40; round++) {
      t.playRound();
      expect(t.room().phase).toBe('postRound');
      end = t.cs[0]!.of('roundEnd').at(-1)!;
      expect(t.cs[1]!.of('roundEnd').at(-1)).toEqual(end);
      expect(t.cs[0]!.of('roundEnd')).toHaveLength(round);
      expect(end.target).toBe(133); // round(200 × 4 / 6)
      expect(end.totals[end.winner]).toBeGreaterThanOrEqual(end.score);
      expect(t.room().rounds).toHaveLength(round);
      if (end.matchWinner !== null) break;
      expect(end.standings).toBeNull();
      for (const c of t.cs) t.send(c, { type: 'ready' });
      expect(t.room().phase).toBe('playing');
    }
    expect(end!.matchWinner).not.toBeNull();
    expect(end!.totals[end!.matchWinner!]).toBeGreaterThanOrEqual(133);
    expect(end!.standings![0]).toEqual({ player: end!.matchWinner, place: 1 });
    // Next start is a new match: standings and log reset.
    for (const c of t.cs) t.send(c, { type: 'ready' });
    expect(t.room().rounds).toHaveLength(1);
    expect(t.room().seats.every(s => !s || s.points === 0)).toBe(true);
  });

  it('every recorded round replays to the exact final state (ADR-003, AC-15)', () => {
    const t = table(2, ['kejam', 'lihai'], undefined, 11);
    t.send(t.cs[0]!, { type: 'start' });
    t.playRound();
    const rec = t.room().rounds[0]!;
    expect(rec).toMatchObject({ rulesVersion: expect.any(Number), seed: expect.any(Number), firstPlayer: expect.any(Number) });
    expect(replay(rec).state).toEqual(t.room().game);
  });

  it('a human who leaves mid-round is played as Santai (stopgap) so the round still ends', () => {
    const t = table(2, ['santai']);
    t.send(t.cs[0]!, { type: 'start' });
    t.send(t.cs[1]!, { type: 'leave' });
    t.playRound();
    expect(t.cs[0]!.of('roundEnd')).toHaveLength(1);
  });
});

describe('game loop over ws', () => {
  let server: RunningServer;
  const sockets: WebSocket[] = [];
  afterEach(async () => { for (const s of sockets.splice(0)) s.close(); await server?.close(); });

  it('two clients play a full round from their snapshots; identical seq order; roundEnd to both', async () => {
    const rooms = new RoomManager({ randomBytes: bytes(5), botDelayMs: 0 });
    server = await createServer({ port: 0, host: '127.0.0.1', limits: { ratePerSec: 1e6, burst: 1e6 }, onMessage: rooms.handle, onClose: rooms.disconnect });
    const client = async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}`);
      sockets.push(ws);
      const inbox: ServerMessage[] = [];
      let id = 0, done: () => void;
      const ended = new Promise<void>(r => { done = r; });
      const send = (m: Omit<ClientMessage, 'v'>) => ws.send(encodeClientMessage({ v, ...m } as ClientMessage));
      ws.addEventListener('message', (e) => {
        const r = parseServerMessage(String(e.data));
        if (!r.ok) throw new Error(r.detail);
        inbox.push(r.msg);
        if (r.msg.type === 'roundEnd') done();
        if (r.msg.type !== 'snapshot' || r.msg.view.phase !== 'playing') return;
        const view = r.msg.view, legal = view.legal;
        const a = legal.find(x => x.type === 'call') ?? (view.current === view.seat && legal.length ? santai(legal) : undefined);
        if (a) send({ type: 'intent', id: ++id, action: a });
      });
      await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
      return { send, inbox, ended };
    };
    const h = await client(), g = await client();
    h.send({ type: 'create', config: config(3), private: true });
    await new Promise(r => setTimeout(r, 20));
    const code = (h.inbox.find(m => m.type === 'joined') as any).code;
    g.send({ type: 'join', code });
    h.send({ type: 'addBot', level: 'lihai' });
    await new Promise(r => setTimeout(r, 20));
    h.send({ type: 'start' });
    await Promise.all([h.ended, g.ended]);
    const seqs = (c: typeof h) => c.inbox.filter(m => m.type === 'events').map(m => (m as any).seq);
    expect(seqs(h)).toEqual(seqs(g));
    expect(seqs(h)).toEqual(Array.from({ length: seqs(h).length }, (_, i) => i + 1));
    expect(h.inbox.find(m => m.type === 'roundEnd')).toEqual(g.inbox.find(m => m.type === 'roundEnd'));
    expect(rooms.get(code)!.phase).toBe('postRound');
  }, 20_000);
});
