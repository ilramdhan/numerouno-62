// M3-E1-S01 guest identity (ADR-009): JWT, cookies, users repo, /api routes over HTTP, WS session binding, resume by user.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { validateConfig } from '@numerouno/rules';
import { createAuthApi, loadJwtSecret, parseCookies, sessionCookie, signJwt, verifyJwt, SESSION_COOKIE, SESSION_TTL_SEC } from '../../../src/server/auth';
import { guestHandle, memoryUsers } from '../../../src/server/users';
import { createServer, type Conn, type RunningServer } from '../../../src/server/index';
import { RoomManager } from '../../../src/server/rooms';

// `ws` lives in the server package; Node's built-in WebSocket cannot set Cookie/Origin headers.
const WebSocket = createRequire(new URL('../../../src/server/package.json', import.meta.url))('ws') as typeof import('ws').default;
const SECRET = 'x'.repeat(32);
const NOW = 1_800_000_000;
const KEY = 'AAAAAAAAAAAAAAAAAAAAAA'; // 22 chars, the shortest valid device key

describe('jwt', () => {
  it('roundtrips sub/guest with a 30-day exp', () => {
    expect(verifyJwt(signJwt({ sub: 'u1', guest: true }, SECRET, NOW), SECRET, NOW + 1)).toEqual({ sub: 'u1', guest: true, iat: NOW, exp: NOW + SESSION_TTL_SEC });
  });
  it('rejects a tampered payload, a wrong secret, and an expired token', () => {
    const t = signJwt({ sub: 'u1', guest: true }, SECRET, NOW);
    const [h, , s] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', guest: false, iat: NOW, exp: NOW + 99 })).toString('base64url');
    expect(verifyJwt(`${h}.${forged}.${s}`, SECRET, NOW)).toBeNull();
    expect(verifyJwt(t.slice(0, -2) + 'AA', SECRET, NOW)).toBeNull();
    expect(verifyJwt(t, 'y'.repeat(32), NOW)).toBeNull();
    expect(verifyJwt(t, SECRET, NOW + SESSION_TTL_SEC)).toBeNull();
    expect(verifyJwt('a.b', SECRET, NOW)).toBeNull();
  });
  it('rejects alg none and any non-HS256 header even when the HMAC matches', () => {
    const body = Buffer.from(JSON.stringify({ sub: 'u1', guest: true, iat: NOW, exp: NOW + 99 })).toString('base64url');
    for (const alg of ['none', 'HS512']) {
      const h = Buffer.from(JSON.stringify({ alg, typ: 'JWT' })).toString('base64url');
      expect(verifyJwt(`${h}.${body}.`, SECRET, NOW)).toBeNull();
      const sig = createHmac('sha256', SECRET).update(`${h}.${body}`).digest('base64url');
      expect(verifyJwt(`${h}.${body}.${sig}`, SECRET, NOW)).toBeNull();
    }
  });
  it('secret: none without DATABASE_URL, throws when missing or short with it', () => {
    expect(loadJwtSecret({})).toBeNull();
    expect(() => loadJwtSecret({ DATABASE_URL: 'postgres://x' })).toThrow(/JWT_SECRET/);
    expect(() => loadJwtSecret({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(loadJwtSecret({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET })).toBe(SECRET);
  });
});

describe('cookies', () => {
  it('parses, first wins, unquotes, tolerates junk', () => {
    expect(parseCookies('a=1; b="two"; a=3; junk; c=%7Bx%7D; d=%E0')).toEqual({ a: '1', b: 'two', c: '{x}', d: '%E0' });
    expect(parseCookies(undefined)).toEqual({});
  });
  it('serializes with the ADR-009 attributes', () => {
    expect(sessionCookie('t', 60)).toBe(`${SESSION_COOKIE}=t; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=60`);
  });
});

describe('users repo', () => {
  it('findOrCreateGuest is idempotent per device key', async () => {
    const u = memoryUsers();
    const a = await u.findOrCreateGuest('k1', 'Ana'), b = await u.findOrCreateGuest('k1', 'Other'), c = await u.findOrCreateGuest('k2', 'Ana');
    expect(b).toEqual(a);
    expect(a).toMatchObject({ displayName: 'Ana', isGuest: true });
    expect(c.id).not.toBe(a.id);
    expect(await u.getUser(a.id)).toEqual(a);
    expect(await u.getUser('nope')).toBeNull();
  });
  it('guest handle is tamu- + 8 base32', () => {
    expect(guestHandle(new Uint8Array(5))).toBe('tamu-aaaaaaaa');
    expect(guestHandle(new Uint8Array([255, 255, 255, 255, 255]))).toBe('tamu-77777777');
  });
});

let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start(withDb = true, extra: Partial<Parameters<typeof createServer>[0]> = {}) {
  const auth = createAuthApi({ users: withDb ? memoryUsers() : null, secret: withDb ? SECRET : null });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf, ...extra });
  return `http://127.0.0.1:${server.address.port}`;
}
const post = (base: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const cookieOf = (r: Response) => /nu_session=([^;]*)/.exec(r.headers.get('set-cookie') ?? '')?.[1];

describe('/api', () => {
  it('guest → cookie → me; same key or same cookie keeps the user; logout clears', async () => {
    const base = await start();
    const r = await post(base, '/api/guest', { deviceKey: KEY, name: '  Ana  ' });
    expect(r.status).toBe(200);
    const { user } = await r.json();
    expect(user).toMatchObject({ displayName: 'Ana', isGuest: true });
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=2592000/);
    const tok = cookieOf(r)!;
    expect((await (await post(base, '/api/guest', { deviceKey: KEY })).json()).user.id).toBe(user.id);
    // A live session wins over a different device key.
    expect((await (await post(base, '/api/guest', { deviceKey: 'B'.repeat(22) }, { cookie: `${SESSION_COOKIE}=${tok}` })).json()).user.id).toBe(user.id);
    const me = await fetch(`${base}/api/me`, { headers: { cookie: `${SESSION_COOKIE}=${tok}` } });
    expect(me.status).toBe(200);
    expect((await me.json()).user.id).toBe(user.id);
    expect((await fetch(`${base}/api/me`)).status).toBe(401);
    const out = await post(base, '/api/logout', {});
    expect(out.headers.get('set-cookie')).toMatch(/nu_session=; .*Max-Age=0/);
  });
  it('validates key, name, content type, method and body size', async () => {
    const base = await start();
    expect((await post(base, '/api/guest', { deviceKey: 'short' })).status).toBe(400);
    expect((await post(base, '/api/guest', { deviceKey: 'a/b+'.repeat(8) })).status).toBe(400);
    expect((await post(base, '/api/guest', { deviceKey: KEY, name: 'x'.repeat(25) })).status).toBe(400);
    expect((await post(base, '/api/guest', { deviceKey: KEY, name: 'a\u0000b' })).status).toBe(400);
    expect((await post(base, '/api/guest', '{bad')).status).toBe(400);
    expect((await post(base, '/api/guest', { deviceKey: KEY }, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await fetch(`${base}/api/guest`)).status).toBe(405);
    expect((await post(base, '/api/guest', { deviceKey: KEY, pad: 'x'.repeat(2000) })).status).toBe(413);
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
  });
  it('without a DB every route is 503 and /healthz still works', async () => {
    const base = await start(false);
    expect((await post(base, '/api/guest', { deviceKey: KEY })).status).toBe(503);
    expect((await fetch(`${base}/api/me`)).status).toBe(503);
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
  });
  it('WS binds userId from the cookie only for the allowed origin', async () => {
    const seen: (string | null | undefined)[] = [];
    const base = await start(true, { allowedOrigin: 'https://game.test', onMessage: (c) => { seen.push(c.userId); c.send({ v, type: 'pong', t: 0 }); } });
    const r = await post(base, '/api/guest', { deviceKey: KEY });
    const { user } = await r.json();
    const ping = async (headers: Record<string, string>) => {
      const ws = new WebSocket(base.replace('http', 'ws'), { headers });
      await new Promise(res => ws.once('open', res));
      ws.send(JSON.stringify({ v, type: 'hello', name: 'A' }));
      await new Promise(res => ws.once('message', res));
      ws.close();
    };
    const cookie = `${SESSION_COOKIE}=${cookieOf(r)}`;
    await ping({ cookie, origin: 'https://game.test' });
    await ping({ cookie, origin: 'https://evil.test' });
    await ping({ cookie: `${SESSION_COOKIE}=garbage`, origin: 'https://game.test' });
    await ping({ origin: 'https://game.test' });
    expect(seen).toEqual([user.id, null, null, null]);
  });
});

describe('resume by user', () => {
  const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
  let id = 1;
  const conn = (userId: string | null) => {
    const inbox: ServerMessage[] = [];
    return { id: id++, userId, inbox, send: (m: ServerMessage) => inbox.push(m), close() {} } satisfies Conn & { inbox: ServerMessage[] };
  };
  const setup = (userId: string | null) => {
    let x = 7;
    const rooms = new RoomManager({ randomBytes: (n) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff), schedule: () => {} });
    const send = (c: Conn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
    const host = conn(userId);
    send(host, { type: 'create', config: validateConfig({ ...preset, players: 2 }), private: true });
    const joined = host.inbox.find(m => m.type === 'joined') as Extract<ServerMessage, { type: 'joined' }>;
    expect(rooms.get(joined.code)!.seats[0]!.userId).toBe(userId);
    rooms.disconnect(host);
    return { rooms, send, token: joined.resumeToken };
  };
  const lastOf = (c: { inbox: ServerMessage[] }) => c.inbox.at(-1)!;

  it('a signed-in seat rejects another user and an anonymous socket, accepts the same user', () => {
    const t = setup('u1');
    for (const other of [conn('u2'), conn(null)]) {
      t.send(other, { type: 'resume', token: t.token, lastSeq: 0 });
      expect(lastOf(other)).toMatchObject({ type: 'error', code: 'resumeExpired' });
    }
    const same = conn('u1');
    t.send(same, { type: 'resume', token: t.token, lastSeq: 0 });
    expect(same.inbox.some(m => m.type === 'joined')).toBe(true);
  });
  it('an anonymous seat resumes on the token alone, as in M2', () => {
    const t = setup(null);
    const c = conn('u9');
    t.send(c, { type: 'resume', token: t.token, lastSeq: 0 });
    expect(c.inbox.some(m => m.type === 'joined')).toBe(true);
  });
});
