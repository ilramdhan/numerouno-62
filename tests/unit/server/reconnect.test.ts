// M2-E3-S01 reconnect: grace hold, resume (token rotation, snapshot + backlog), kick ban, host during grace.
// Manual scheduler: bot ticks (5 ms) and grace timers (disconnectGraceSec × 1000) are told apart by their delay.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, encodeClientMessage, parseServerMessage, redactEvents, viewFor, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { applyAction, legalActions, replay, startRound, validateConfig, type RoomConfig } from '@numerouno/rules';
import { santai } from '@numerouno/bots';
import { createServer, type Conn, type RunningServer } from '../../../src/server/index';
import { RoomManager } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const config = (players: number, over: Partial<RoomConfig> = {}): RoomConfig => validateConfig({ ...preset, players, handSize: 5, baseTarget: 200, ...over });
const GRACE_MS = 45_000; // presets' disconnectGraceSec
const TURN_MS = 60_000; // presets' turnTimerSec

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

function setup(players = 3, backlogSize?: number) {
  const timers: { fn: () => void; ms: number }[] = [];
  const rooms = new RoomManager({ randomBytes: bytes(9), botDelayMs: 5, backlogSize, schedule: (fn, ms) => timers.push({ fn, ms }) });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const host = conn(), g = conn();
  send(host, { type: 'create', config: config(players), private: true });
  const code = host.of('joined')[0]!.code;
  send(g, { type: 'join', code });
  const room = () => rooms.get(code)!;
  const token = (c: FakeConn) => c.of('joined').at(-1)!.resumeToken;
  /** Fires every pending timer of the given kind (ones scheduled while firing wait for the next call). */
  const fire = (kind: 'bot' | 'grace' | 'turn') => {
    const ms = { bot: 5, grace: GRACE_MS, turn: TURN_MS }[kind];
    const due = timers.filter(t => t.ms === ms);
    for (const t of due) timers.splice(timers.indexOf(t), 1);
    due.forEach(t => t.fn());
    return due.length;
  };
  /** One human (connected) move, Santai-style. */
  let id = 0;
  const humanMove = (cs: FakeConn[]) => {
    const st = room().game!;
    for (const c of cs) {
      const s = room().seats.findIndex(x => x?.conn === c);
      if (s < 0) continue;
      const legal = legalActions(st, s);
      const a = legal.find(x => x.type === 'call') ?? (st.current === s ? santai(legal) : undefined);
      if (a) { send(c, { type: 'intent', id: ++id, action: a }); return true; }
    }
    return false;
  };
  return { rooms, send, host, g, code, room, token, fire, humanMove, timers };
}

describe('reconnect', () => {
  it('disconnect mid-round ⇒ reconnecting badge; resume in grace restores seat, snapshot = viewFor, backlog contiguous from lastSeq+1', () => {
    const t = setup();
    t.send(t.host, { type: 'addBot', level: 'santai' });
    t.send(t.host, { type: 'start' });
    for (let n = 0; n < 6; n++) if (!t.fire('bot')) t.humanMove([t.host, t.g]);
    const seatG = t.room().seats.findIndex(s => s?.conn === t.g);
    const lastSeq = t.g.of('events').at(-1)?.seq ?? 0;
    const oldToken = t.token(t.g);

    t.rooms.disconnect(t.g);
    expect(t.host.of('roomUpdate').at(-1)!.seats[seatG]).toMatchObject({ connected: false, reconnecting: true });
    // While away (in grace) its turns run on the turn timer: play on until the round has moved past lastSeq.
    for (let n = 0; n < 40 && t.room().game!.seq < lastSeq + 3 && t.room().phase === 'playing'; n++) if (!t.fire('bot') && !t.humanMove([t.host])) t.fire('turn');
    const seqNow = t.room().game!.seq;
    expect(seqNow).toBeGreaterThan(lastSeq);

    const c = conn();
    t.send(c, { type: 'resume', token: oldToken, lastSeq });
    const joined = c.of('joined')[0]!;
    expect(joined.seat).toBe(seatG);
    expect(joined.resumeToken).not.toBe(oldToken);
    expect(c.of('events').map(m => m.seq)).toEqual(Array.from({ length: seqNow - lastSeq }, (_, k) => lastSeq + 1 + k));
    expect(c.inbox.at(-1)).toMatchObject({ v, type: 'snapshot', view: viewFor(t.room().game!, seatG) });
    expect(t.host.of('roomUpdate').at(-1)!.seats[seatG]).toMatchObject({ connected: true, reconnecting: false });
    // Backlog is redacted for the resuming seat (ADR-004): same as what it would have been sent live.
    const rec = t.room().rounds.at(-1)!;
    let st = startRound(rec.config, rec.seed, rec.firstPlayer).state;
    const expected = rec.actions.map(a => { const r = applyAction(st, a); st = r.state; return { seq: r.state.seq, events: redactEvents(r.events, seatG) }; }).filter(e => e.seq > lastSeq);
    expect(c.of('events').map(({ seq, events }) => ({ seq, events }))).toEqual(expected);
    // The grace timer no longer acts on the resumed seat.
    t.fire('grace');
    expect(t.room().seats[seatG]!.conn).toBe(c);
    expect(replay(rec).state).toEqual(t.room().game);
  });

  it('lastSeq older than the backlog ⇒ snapshot only (client rebuilds)', () => {
    const t = setup(3, 2);
    t.send(t.host, { type: 'addBot', level: 'santai' });
    t.send(t.host, { type: 'start' });
    t.rooms.disconnect(t.g);
    for (let n = 0; n < 40 && t.room().game!.seq < 5; n++) if (!t.fire('bot') && !t.humanMove([t.host])) t.fire('turn');
    const c = conn();
    t.send(c, { type: 'resume', token: t.token(t.g), lastSeq: 0 });
    expect(c.of('events')).toEqual([]);
    expect(c.of('snapshot')).toHaveLength(1);
  });

  it('resume after grace ⇒ resumeExpired; in-round seat taken over by a bot', () => {
    const t = setup();
    t.send(t.host, { type: 'start' });
    t.rooms.disconnect(t.g);
    expect(t.fire('grace')).toBe(1);
    const c = conn();
    t.send(c, { type: 'resume', token: t.token(t.g), lastSeq: 0 });
    expect(c.of('error').at(-1)).toMatchObject({ code: 'resumeExpired' });
    expect(t.room().seats[1]).toMatchObject({ conn: null, grace: null, leftEarly: true });
    expect(t.host.of('roomUpdate').at(-1)!.seats[1]).toMatchObject({ bot: true, reconnecting: false });
  });

  it('token rotates: the old token is rejected after a resume; unknown token ⇒ resumeExpired', () => {
    const t = setup();
    const old = t.token(t.g);
    t.rooms.disconnect(t.g);
    const c = conn();
    t.send(c, { type: 'resume', token: old, lastSeq: 0 });
    expect(c.of('joined')).toHaveLength(1);
    expect(c.of('snapshot')).toEqual([]); // lobby: no round to show
    const d = conn();
    t.send(d, { type: 'resume', token: old, lastSeq: 0 });
    expect(d.of('error').at(-1)).toMatchObject({ code: 'resumeExpired' });
    t.send(d, { type: 'resume', token: 'A'.repeat(22), lastSeq: 0 });
    expect(d.of('error').at(-1)).toMatchObject({ code: 'resumeExpired' });
  });

  it('resume while the old socket is still open ⇒ old socket closed, new one bound', () => {
    const t = setup();
    const c = conn();
    t.send(c, { type: 'resume', token: t.token(t.g), lastSeq: 0 });
    expect((t.g as FakeConn).closed).toMatch(/resumed/);
    expect(t.room().seats[1]!.conn).toBe(c);
    t.rooms.disconnect(t.g); // its late close event is a no-op
    expect(t.room().seats[1]!.grace).toBeNull();
  });

  it('lobby: seat held during grace (not refilled), freed on expiry', () => {
    const t = setup(2);
    t.rooms.disconnect(t.g);
    const x = conn();
    t.send(x, { type: 'join', code: t.code });
    expect(x.of('error').at(-1)).toMatchObject({ code: 'roomFull' });
    t.fire('grace');
    expect(t.room().seats[1]).toBeNull();
    t.send(x, { type: 'join', code: t.code });
    expect(x.of('joined')[0]!.seat).toBe(1);
  });

  it('host disconnect: role kept during grace, transferred on expiry; last human expiring destroys the room', () => {
    const t = setup();
    t.rooms.disconnect(t.host);
    expect(t.g.of('roomUpdate').at(-1)!.host).toBe(0);
    t.fire('grace');
    expect(t.g.of('roomUpdate').at(-1)!.host).toBe(1);
    t.rooms.disconnect(t.g);
    expect(t.rooms.get(t.code)).toBeDefined(); // held, room lives through grace
    t.fire('grace');
    expect(t.rooms.get(t.code)).toBeUndefined();
  });

  it('host resumes within grace ⇒ still host', () => {
    const t = setup();
    t.rooms.disconnect(t.host);
    const c = conn();
    t.send(c, { type: 'resume', token: t.token(t.host), lastSeq: 0 });
    t.send(c, { type: 'addBot', level: 'santai' });
    expect(c.of('error')).toEqual([]);
    expect(t.room().seats[2]).toMatchObject({ bot: 'santai' });
  });

  it('kicked seat cannot resume with its token (and the conn cannot rejoin)', () => {
    const t = setup();
    const tok = t.token(t.g);
    t.send(t.host, { type: 'kick', seat: 1 });
    const c = conn();
    t.send(c, { type: 'resume', token: tok, lastSeq: 0 });
    expect(c.of('error').at(-1)).toMatchObject({ code: 'kicked' });
    t.send(t.g, { type: 'join', code: t.code });
    expect(t.g.of('error').at(-1)).toMatchObject({ code: 'kicked' });
  });

  it('explicit leave ⇒ token dead', () => {
    const t = setup();
    const tok = t.token(t.g);
    t.send(t.g, { type: 'leave' });
    const c = conn();
    t.send(c, { type: 'resume', token: tok, lastSeq: 0 });
    expect(c.of('error').at(-1)).toMatchObject({ code: 'resumeExpired' });
  });
});

describe('reconnect over ws', () => {
  let server: RunningServer;
  const sockets: WebSocket[] = [];
  afterEach(async () => { for (const s of sockets.splice(0)) s.close(); await server?.close(); });

  it('client kills its socket mid-round, resumes with its token, plays to round end with contiguous seq', async () => {
    const rooms = new RoomManager({ randomBytes: bytes(5), botDelayMs: 0 });
    server = await createServer({ port: 0, host: '127.0.0.1', limits: { ratePerSec: 1e6, burst: 1e6 }, onMessage: rooms.handle, onClose: rooms.disconnect });
    const tick = () => new Promise(r => setTimeout(r, 20));
    let ended = 0;
    const client = async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}`);
      sockets.push(ws);
      const c = { ws, inbox: [] as ServerMessage[], paused: false, id: 0, last: null as any, send: (m: Omit<ClientMessage, 'v'>) => ws.send(encodeClientMessage({ v, ...m } as ClientMessage)), act() {} };
      c.act = () => {
        const view = c.last;
        if (c.paused || !view || view.phase !== 'playing') return;
        const a = view.legal.find((x: any) => x.type === 'call') ?? (view.current === view.seat && view.legal.length ? santai(view.legal) : undefined);
        if (a) c.send({ type: 'intent', id: ++c.id, action: a });
      };
      ws.addEventListener('message', (e) => {
        const r = parseServerMessage(String(e.data));
        if (!r.ok) throw new Error(r.detail);
        c.inbox.push(r.msg);
        if (r.msg.type === 'roundEnd') ended++;
        if (r.msg.type === 'snapshot') { c.last = r.msg.view; c.act(); }
      });
      await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
      return c;
    };
    const seqs = (inbox: ServerMessage[]) => inbox.filter(m => m.type === 'events').map(m => (m as any).seq as number);

    const h = await client(), a = await client();
    h.send({ type: 'create', config: config(2), private: true });
    await tick();
    const code = (h.inbox.find(m => m.type === 'joined') as any).code;
    a.send({ type: 'join', code });
    await tick();
    const token = (a.inbox.find(m => m.type === 'joined') as any).resumeToken;
    // Pause both after a few actions so the kill lands mid-round.
    h.paused = a.paused = true;
    h.send({ type: 'start' });
    await tick();
    for (let n = 0; n < 4; n++) { h.paused = a.paused = false; h.act(); a.act(); h.paused = a.paused = true; await tick(); }
    expect(rooms.get(code)!.phase).toBe('playing');

    const before = seqs(a.inbox), lastSeq = before.at(-1) ?? 0;
    a.ws.close();
    await tick();
    expect(h.inbox.filter(m => m.type === 'roomUpdate').at(-1)).toMatchObject({ seats: [expect.anything(), { reconnecting: true }] });

    const b = await client();
    b.send({ type: 'resume', token, lastSeq });
    await tick();
    expect(b.inbox.find(m => m.type === 'joined')).toMatchObject({ seat: 1, resumeToken: expect.not.stringMatching(token) });
    h.paused = false; h.act(); b.act();
    for (let n = 0; n < 500 && ended < 2; n++) await new Promise(r => setTimeout(r, 5));
    expect(ended).toBe(2);
    const all = [...before, ...seqs(b.inbox)];
    expect(all).toEqual(Array.from({ length: all.length }, (_, k) => k + 1));
    expect(all).toEqual(seqs(h.inbox));
  });
});
