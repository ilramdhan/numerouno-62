// M2-E2-S02 room lifecycle. Pure RoomManager with fake conns + a deterministic byte stream; then two real ws clients.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, ROOM_CODE_ALPHABET, encodeClientMessage, parseServerMessage, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { validateConfig, type RoomConfig } from '@numerouno/rules';
import { createServer, type Conn, type RunningServer } from '../../../src/server/index';
import { RoomManager } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const config = (players: number): RoomConfig => validateConfig({ ...preset, players });

/** Deterministic byte stream (LCG) standing in for crypto.randomBytes. */
function bytes(seed = 1) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}

type FakeConn = Conn & { inbox: ServerMessage[]; last(type: ServerMessage['type']): any; lastError(): any };
let nextId = 1;
function conn(): FakeConn {
  const inbox: ServerMessage[] = [];
  return {
    id: nextId++, inbox, send: (m) => inbox.push(m), close: () => {},
    last: (type) => inbox.filter(m => m.type === type).at(-1),
    lastError: () => inbox.filter(m => m.type === 'error').at(-1),
  };
}

function setup(players = 4) {
  const rooms = new RoomManager({ randomBytes: bytes(), schedule: () => {} }); // bots idle: the loop is game-loop.test.ts
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const host = conn();
  send(host, { type: 'hello', name: 'Host' });
  send(host, { type: 'create', config: config(players), private: false });
  const code: string = host.last('joined').code;
  const join = (name = 'Guest') => { const c = conn(); send(c, { type: 'hello', name }); send(c, { type: 'join', code }); return c; };
  return { rooms, send, host, code, join, room: () => rooms.get(code)! };
}

describe('RoomManager', () => {
  it('create: 6-char code from the unambiguous alphabet, host seat 0, resume token, roomUpdate', () => {
    const { host, code } = setup();
    expect(code).toMatch(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
    expect(code).not.toMatch(/[01OI]/);
    expect(host.last('joined')).toMatchObject({ seat: 0, resumeToken: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/) });
    expect(host.last('roomUpdate')).toMatchObject({ code, host: 0, started: false, seats: [{ name: 'Host', bot: false }, null, null, null] });
  });

  it('code collision ⇒ retried; exhausted ⇒ internal error', () => {
    const same = () => Uint8Array.from([0, 1, 2, 3, 4, 5]); // 'ABCDEF'
    let calls = 0;
    const rooms = new RoomManager({ randomBytes: (n) => n === 6 ? (calls++ < 2 ? same() : Uint8Array.from([9, 9, 9, 9, 9, 9])) : new Uint8Array(n), maxCodeTries: 3 });
    const a = conn(), b = conn();
    rooms.handle(a, { v, type: 'create', config: config(2), private: false });
    rooms.handle(b, { v, type: 'create', config: config(2), private: false });
    expect(a.last('joined').code).toBe('ABCDEF');
    expect(b.last('joined').code).toBe('KKKKKK');
    const tight = new RoomManager({ randomBytes: (n) => n === 6 ? same() : new Uint8Array(n), maxCodeTries: 2 });
    const c = conn(), d = conn();
    tight.handle(c, { v, type: 'create', config: config(2), private: false });
    tight.handle(d, { v, type: 'create', config: config(2), private: false });
    expect(d.lastError()).toMatchObject({ code: 'internal' });
  });

  it('join: every member sees the roomUpdate; unknown code / full / started rejected', () => {
    const { host, join, send, code } = setup(2);
    const g = join('Budi');
    expect(g.last('joined')).toMatchObject({ code, seat: 1 });
    for (const c of [host, g]) expect(c.last('roomUpdate').seats.map((s: any) => s?.name)).toEqual(['Host', 'Budi']);
    expect(join().lastError()).toMatchObject({ code: 'roomFull' });
    const x = conn();
    send(x, { type: 'join', code: 'ZZZZZZ' });
    expect(x.lastError()).toMatchObject({ code: 'roomNotFound' });
    send(host, { type: 'start' });
    send(g, { type: 'leave' }); // mid-round: seat kept (disconnected), not freed
    const spec = join(); expect(spec.lastError()).toBeUndefined(); expect(spec.last('snapshot').view.seat).toBeNull(); // late joiner of a started room spectates (M2-E4-S02)
  });

  it('already in a room ⇒ cannot create/join another', () => {
    const { host, send, code } = setup();
    send(host, { type: 'join', code });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
  });

  it('non-host commands ⇒ notHost; non-member ⇒ notInRoom', () => {
    const { join, send } = setup();
    const g = join();
    for (const m of [{ type: 'start' }, { type: 'kick', seat: 0 }, { type: 'transfer', seat: 1 }, { type: 'addBot', level: 'santai' }, { type: 'setPrivate', private: true }] as const) {
      g.inbox.length = 0;
      send(g, m);
      expect(g.lastError(), m.type).toMatchObject({ code: 'notHost' });
    }
    const x = conn();
    send(x, { type: 'start' });
    expect(x.lastError()).toMatchObject({ code: 'notInRoom' });
  });

  it('kick: seat freed, kicked conn told and cannot rejoin; host cannot kick self', () => {
    const { host, join, send, code, room } = setup();
    const g = join();
    send(host, { type: 'kick', seat: 1 });
    expect(g.lastError()).toMatchObject({ code: 'kicked' });
    expect(room().seats[1]).toBeNull();
    send(g, { type: 'join', code });
    expect(g.lastError()).toMatchObject({ code: 'kicked' });
    send(host, { type: 'kick', seat: 0 });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
  });

  it('transfer: host moves to another connected human; bots / empty seats refused', () => {
    const { host, join, send } = setup();
    const g = join();
    send(host, { type: 'addBot', level: 'kejam' });
    send(host, { type: 'transfer', seat: 2 });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
    send(host, { type: 'transfer', seat: 3 });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
    send(host, { type: 'transfer', seat: 1 });
    expect(g.last('roomUpdate').host).toBe(1);
    send(host, { type: 'start' });
    expect(host.lastError()).toMatchObject({ code: 'notHost' });
  });

  it('addBot: bot seat with tier, full ⇒ roomFull', () => {
    const { host, send, room } = setup(2);
    send(host, { type: 'addBot', level: 'lihai' });
    expect(room().seats[1]).toMatchObject({ bot: 'lihai', conn: null });
    expect(host.last('roomUpdate').seats[1]).toMatchObject({ bot: true, connected: true });
    send(host, { type: 'addBot', level: 'santai' });
    expect(host.lastError()).toMatchObject({ code: 'roomFull' });
  });

  it('privacy: private rooms are joinable by code but not listed', () => {
    const { host, send, rooms, join } = setup();
    expect(rooms.publicRooms()).toHaveLength(1);
    send(host, { type: 'setPrivate', private: true });
    expect(host.last('roomUpdate').private).toBe(true);
    expect(rooms.publicRooms()).toHaveLength(0);
    expect(join().last('joined')).toBeTruthy();
  });

  it('host leaves ⇒ next human becomes host; last human leaves ⇒ room destroyed (bots do not keep it)', () => {
    const { host, join, send, rooms, code } = setup();
    send(host, { type: 'addBot', level: 'santai' });
    const g = join();
    send(host, { type: 'leave' });
    expect(g.last('roomUpdate').host).toBe(2);
    send(g, { type: 'leave' });
    expect(rooms.get(code)).toBeUndefined();
  });

  it('socket close holds the seat (reconnecting) and keeps the host role; grace is reconnect.test.ts', () => {
    const { host, join, rooms } = setup();
    const g = join();
    rooms.disconnect(host);
    expect(g.last('roomUpdate')).toMatchObject({ host: 0, seats: [{ name: 'Host', connected: false, reconnecting: true }, expect.anything(), null, null] });
  });

  it('start: needs ≥2 seats; compacts holes; each human gets only its own hand', () => {
    const { host, send, join, room } = setup(5);
    send(host, { type: 'start' });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
    const a = join('A');
    send(host, { type: 'addBot', level: 'santai' });
    const b = join('B');
    send(host, { type: 'kick', seat: 1 }); // hole at seat 1
    send(host, { type: 'start' });
    expect(room().phase).toBe('playing');
    expect(room().game!.players).toHaveLength(3);
    expect(b.last('joined').seat).toBe(2);
    const g = room().game!;
    for (const [c, seat] of [[host, 0], [b, 2]] as const) {
      const view = c.last('snapshot').view;
      expect(view.seat).toBe(seat);
      expect(view.hand).toEqual(g.players[seat]!.hand);
      expect(JSON.stringify(c.inbox)).not.toContain('"drawPile"');
    }
    expect(a.last('snapshot')).toBeUndefined();
    send(host, { type: 'start' });
    expect(host.lastError()).toMatchObject({ code: 'roomStarted' });
    send(host, { type: 'addBot', level: 'santai' });
    expect(host.lastError()).toMatchObject({ code: 'roomStarted' });
  });

  it('queue from inside a room ⇒ invalidRequest', () => {
    const { host, send, join } = setup();
    join();
    send(host, { type: 'start' });
    send(host, { type: 'queue', mode: 'noMercy' });
    expect(host.lastError()).toMatchObject({ code: 'invalidRequest' });
  });

  it('rematch: keeps seats + config; starts on strict majority of humans ready', () => {
    const { host, send, join, room, rooms } = setup(4);
    const a = join('A'), b = join('B');
    send(host, { type: 'addBot', level: 'kejam' });
    send(host, { type: 'start' });
    const before = { config: room().config, names: room().seats.map(s => s!.name) };
    rooms.roundOver(room());
    expect(host.last('roomUpdate').started).toBe(false);
    send(host, { type: 'ready' });
    expect(room().phase).toBe('postRound'); // 1 of 3 humans
    host.inbox.length = 0;
    send(a, { type: 'ready' }); // 2 of 3 ⇒ majority (bot does not vote)
    expect(room().phase).toBe('playing');
    expect(room().config).toBe(before.config);
    expect(room().seats.map(s => s!.name)).toEqual(before.names);
    expect(host.last('snapshot').view.seat).toBe(0);
    expect(b.last('snapshot').view.seat).toBe(2);
  });

  it('rematch: 2 humans need both (1 of 2 is not a majority); leaver gives the seat back', () => {
    const { host, send, join, room, rooms } = setup(3);
    const a = join('A');
    send(host, { type: 'start' });
    rooms.roundOver(room());
    send(host, { type: 'ready' });
    expect(room().phase).toBe('postRound');
    send(a, { type: 'leave' });
    expect(room().phase).toBe('postRound'); // 1 seated < 2 players
    const c = join('C');
    expect(c.last('joined').seat).toBe(1);
    send(c, { type: 'ready' });
    expect(room().phase).toBe('playing');
  });
});

describe('ws integration', () => {
  let server: RunningServer;
  const sockets: WebSocket[] = [];
  afterEach(async () => { for (const s of sockets.splice(0)) s.close(); await server?.close(); });

  const graceTimers: (() => void)[] = [];
  async function boot() {
    const rooms = new RoomManager({ randomBytes: bytes(7), schedule: (fn) => { graceTimers.push(fn); } });
    server = await createServer({
      port: 0, host: '127.0.0.1', onMessage: rooms.handle, onClose: rooms.disconnect,
      inviteRedirect: (code) => rooms.get(code) ? `http://client.test/?room=${code}` : null,
    });
    return rooms;
  }
  async function client() {
    const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}`);
    sockets.push(ws);
    const inbox: ServerMessage[] = [];
    const waiters: (() => void)[] = [];
    ws.addEventListener('message', (e) => { const r = parseServerMessage(String(e.data)); if (!r.ok) throw new Error(r.detail); inbox.push(r.msg); waiters.splice(0).forEach(w => w()); });
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    const send = (m: Omit<ClientMessage, 'v'>) => ws.send(encodeClientMessage({ v, ...m } as ClientMessage));
    /** Resolves with the first queued message of `type`, dropping the ones before it. */
    const next = async <T extends ServerMessage['type']>(type: T): Promise<Extract<ServerMessage, { type: T }>> => {
      for (;;) {
        const i = inbox.findIndex(m => m.type === type);
        if (i >= 0) return inbox.splice(0, i + 1).at(-1) as any;
        await new Promise<void>(r => waiters.push(r));
      }
    };
    return { ws, send, next };
  }

  it('create + join over ws; both see roomUpdate; start ⇒ each snapshot carries only its own hand', async () => {
    const rooms = await boot();
    const h = await client(), g = await client();
    h.send({ type: 'hello', name: 'Host' });
    h.send({ type: 'create', config: config(2), private: true });
    const { code } = await h.next('joined');
    g.send({ type: 'hello', name: 'Guest' });
    g.send({ type: 'join', code });
    expect((await g.next('joined')).seat).toBe(1);
    for (const c of [h, g]) {
      let u = await c.next('roomUpdate');
      while (u.seats[1] === null) u = await c.next('roomUpdate');
      expect(u.seats.map(s => s?.name)).toEqual(['Host', 'Guest']);
    }
    h.send({ type: 'start' });
    const [hv, gv] = [(await h.next('snapshot')).view, (await g.next('snapshot')).view];
    const game = rooms.get(code)!.game!;
    expect([hv.seat, gv.seat]).toEqual([0, 1]);
    expect(hv.hand).toEqual(game.players[0]!.hand);
    expect(gv.hand).toEqual(game.players[1]!.hand);
    expect(hv.hand.some(id => gv.hand.includes(id))).toBe(false);
  });

  it('GET /r/{code} ⇒ 302 to client ?room=CODE; unknown ⇒ 404', async () => {
    await boot();
    const h = await client();
    h.send({ type: 'create', config: config(2), private: false });
    const { code } = await h.next('joined');
    const base = `http://127.0.0.1:${server.address.port}`;
    const ok = await fetch(`${base}/r/${code.toLowerCase()}`, { redirect: 'manual' });
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toBe(`http://client.test/?room=${code}`);
    expect((await fetch(`${base}/r/ZZZZZZ`, { redirect: 'manual' })).status).toBe(404);
  });

  it('closing the socket holds the seat for the grace, then leaves (room destroyed when empty)', async () => {
    const rooms = await boot();
    const h = await client();
    h.send({ type: 'create', config: config(2), private: false });
    const { code } = await h.next('joined');
    h.ws.close();
    for (let i = 0; i < 50 && rooms.get(code)!.seats[0]!.conn; i++) await new Promise(r => setTimeout(r, 10));
    expect(rooms.get(code)!.seats[0]!.grace).not.toBeNull();
    graceTimers.splice(0).forEach(fn => fn());
    expect(rooms.get(code)).toBeUndefined();
  });
});
