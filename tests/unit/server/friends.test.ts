// M3-E3-S01 friends: memory repo rules, presence, HTTP routes (401/503/CSRF/rate limit).
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createAuthApi, FRIEND_REQUEST_LIMIT, SESSION_COOKIE } from '../../../src/server/auth';
import { createPresence, memoryFriends } from '../../../src/server/friends';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

const mk = async () => {
  const users = memoryUsers(), friends = memoryFriends(users);
  const g = (k: string) => users.findOrCreateGuest(createHash('sha256').update(k).digest('hex'), k);
  const [a, b, c] = [await g('Ana'), await g('Budi'), await g('Cici')];
  const h = (u: { id: string }) => users.profile(u.id)!.handle;
  return { users, friends, a, b, c, h };
};

describe('friends repo (memory)', () => {
  it('request then accept; both see each other', async () => {
    const { friends, a, b, h } = await mk();
    expect(await friends.request(a.id, h(b))).toBe('pending');
    expect(await friends.request(a.id, h(b))).toBe('already');
    expect((await friends.list(b.id))!.incoming.map(p => p.id)).toEqual([a.id]);
    expect((await friends.list(a.id))!.outgoing.map(p => p.id)).toEqual([b.id]);
    expect(await friends.accept(a.id, b.id)).toBe(false); // requester cannot accept own request
    expect(await friends.accept(b.id, a.id)).toBe(true);
    expect((await friends.list(a.id))!.friends.map(p => p.id)).toEqual([b.id]);
    expect(await friends.request(b.id, h(a))).toBe('already');
  });
  it('mutual request auto-accepts; handle is case-insensitive and @ tolerant', async () => {
    const { friends, a, b, h } = await mk();
    await friends.request(a.id, h(b));
    expect(await friends.request(b.id, '@' + h(a).toUpperCase())).toBe('accepted');
    expect((await friends.list(b.id))!.friends).toHaveLength(1);
  });
  it('self and unknown', async () => {
    const { friends, a, h } = await mk();
    expect(await friends.request(a.id, h(a))).toBe('self');
    expect(await friends.request(a.id, 'nobody')).toBe('unknown');
    expect(await friends.request(a.id, '')).toBe('unknown');
  });
  it('block hides both ways; only the blocker can unblock', async () => {
    const { friends, a, b, h } = await mk();
    await friends.request(a.id, h(b)); await friends.accept(b.id, a.id);
    expect(await friends.block(a.id, b.id)).toBe(true);
    expect(await friends.request(b.id, h(a))).toBe('unknown');
    expect(await friends.request(a.id, h(b))).toBe('unknown');
    const lb = (await friends.list(b.id, () => ({ online: true, inGame: false })))!;
    expect([lb.friends, lb.incoming, lb.outgoing, lb.blocked].flat()).toEqual([]);
    const la = (await friends.list(a.id))!;
    expect(la.blocked.map(p => p.id)).toEqual([b.id]); expect(la.friends).toEqual([]);
    await friends.remove(b.id, a.id); // blocked one cannot lift it
    expect((await friends.list(a.id))!.blocked).toHaveLength(1);
    expect(await friends.block(b.id, a.id)).toBe(true); // cannot take over
    await friends.remove(a.id, b.id);
    expect((await friends.list(a.id))!.blocked).toEqual([]);
    expect(await friends.request(b.id, h(a))).toBe('pending');
  });
  it('remove deletes for both; decline deletes a request; presence only on friends', async () => {
    const { friends, a, b, c, h } = await mk();
    await friends.request(a.id, h(b)); await friends.accept(b.id, a.id); await friends.request(c.id, h(a));
    const l = (await friends.list(a.id, id => ({ online: id === b.id, inGame: false })))!;
    expect(l.friends[0]).toMatchObject({ id: b.id, online: true, inGame: false });
    expect(l.incoming[0]).not.toHaveProperty('online');
    await friends.remove(a.id, b.id); await friends.remove(a.id, c.id);
    expect(await friends.list(a.id)).toMatchObject({ friends: [], incoming: [] });
    expect(await friends.accept(a.id, c.id)).toBe(false);
  });
});

describe('presence', () => {
  it('counts sockets per user and reports inGame only while online', () => {
    let playing = true;
    const p = createPresence(() => playing);
    expect(p.get('u')).toEqual({ online: false, inGame: false });
    p.up('u'); p.up('u');
    expect(p.get('u')).toEqual({ online: true, inGame: true });
    p.down('u'); expect(p.get('u').online).toBe(true);
    p.down('u'); expect(p.get('u')).toEqual({ online: false, inGame: false });
    p.down('u'); playing = false; // stray close never goes negative
    p.up('u'); expect(p.get('u')).toEqual({ online: true, inGame: false });
  });
});

let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start(withFriends = true, now?: () => number) {
  const { users, friends, a, b, h } = await mk();
  const presence = createPresence();
  const auth = createAuthApi({ users, secret: 'x'.repeat(32), ...(now ? { now } : {}), ...(withFriends ? { friends, presence: presence.get } : {}) });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const login = async (name: string) => {
    const r = await fetch(`${base}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceKey: name.padEnd(22, '-') }) });
    return `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(r.headers.get('set-cookie')!)![1]}`;
  };
  const call = (cookie: string | null, path: string, body?: unknown, type = 'application/json') =>
    fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(cookie ? { cookie } : {}), 'content-type': type }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { call, login, users, presence, a, b, h };
}

describe('/api/friends', () => {
  it('401 without a session, 503 without friends, 415 for non-JSON POST', async () => {
    const s = await start();
    expect((await s.call(null, '/api/friends')).status).toBe(401);
    expect((await s.call(null, '/api/friends/request', { handle: 'x' })).status).toBe(401);
    expect((await s.call(await s.login('c1'), '/api/friends/request', { handle: 'x' }, 'text/plain')).status).toBe(415);
    await server!.close();
    expect((await (await start(false)).call(null, '/api/friends')).status).toBe(503);
  });
  it('request, accept, list with presence; block looks like unknown', async () => {
    const s = await start();
    const ca = await s.login('p-ana'), cb = await s.login('p-budi');
    const list = async (c: string) => (await s.call(c, '/api/friends')).json();
    const la = await list(ca), lb = await list(cb);
    expect(la.handle).toMatch(/^tamu-/);
    expect((await s.call(ca, '/api/friends/request', { handle: lb.handle })).status).toBe(200);
    const inc = (await list(cb)).incoming;
    expect(inc).toHaveLength(1);
    expect((await s.call(cb, '/api/friends/accept', { userId: 'not-a-uuid' })).status).toBe(400);
    expect((await s.call(cb, '/api/friends/accept', { userId: inc[0].id })).status).toBe(200);
    s.presence.up(inc[0].id);
    expect((await list(cb)).friends[0]).toMatchObject({ online: true });
    expect((await s.call(cb, '/api/friends/block', { userId: inc[0].id })).status).toBe(200);
    expect((await s.call(ca, '/api/friends/request', { handle: lb.handle })).status).toBe(404);
    expect((await s.call(ca, '/api/friends/request', { handle: 'nobody' })).status).toBe(404);
    expect((await s.call(ca, '/api/friends/request', { handle: la.handle })).status).toBe(400);
    expect((await list(ca)).friends).toEqual([]);
    expect((await s.call(cb, '/api/friends/remove', { userId: inc[0].id })).status).toBe(200);
  });
  it('rate limits requests per user', async () => {
    let t = 0;
    const s = await start(true, () => t);
    const c = await s.login('p-rate');
    for (let i = 0; i < FRIEND_REQUEST_LIMIT; i++) expect((await s.call(c, '/api/friends/request', { handle: 'nobody' })).status).toBe(404);
    expect((await s.call(c, '/api/friends/request', { handle: 'nobody' })).status).toBe(429);
    t += 3600_001;
    expect((await s.call(c, '/api/friends/request', { handle: 'nobody' })).status).toBe(404);
  });
});
