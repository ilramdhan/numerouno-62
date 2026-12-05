// M3-E3-S02 invite-to-room: route rules (401/404/409/429), push to every live socket, protocol shape.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, encodeServerMessage, type ServerMessage } from '@numerouno/protocol';
import { createAuthApi, INVITE_LIMIT, SESSION_COOKIE } from '../../../src/server/auth';
import { createPresence, memoryFriends } from '../../../src/server/friends';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start() {
  const users = memoryUsers(), friends = memoryFriends(users), presence = createPresence();
  const g = (k: string) => users.findOrCreateGuest(createHash('sha256').update(k.padEnd(22, '-')).digest('hex'), k);
  const [a, b] = [await g('Ana'), await g('Budi')];
  const room = { code: 'ABCDEF' as string | null };
  const sent: ServerMessage[][] = [[], []];
  const auth = createAuthApi({
    users, secret: 'x'.repeat(32), friends, presence: presence.get,
    invite: (from, to) => !room.code ? 'noRoom' : presence.push(to, { v: PROTOCOL_VERSION, type: 'invite', code: room.code, from: from.displayName }) ? 'ok' : 'offline',
  });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const login = async (name: string) => {
    const r = await fetch(`${base}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceKey: name.padEnd(22, '-') }) });
    return `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(r.headers.get('set-cookie')!)![1]}`;
  };
  const call = (cookie: string | null, path: string, body: unknown) =>
    fetch(base + path, { method: 'POST', headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ca = await login('Ana'), cb = await login('Budi');
  const conn = (i: number) => ({ send: (m: ServerMessage) => sent[i]!.push(m) });
  return { call, ca, cb, a, b, presence, room, sent, conn, friends, users };
}

describe('POST /api/friends/invite', () => {
  it('401, 404 not friends, 404 blocked, 409 offline, 409 no room', async () => {
    const s = await start();
    const body = { userId: s.b.id };
    expect((await s.call(null, '/api/friends/invite', body)).status).toBe(401);
    expect((await s.call(s.ca, '/api/friends/invite', body)).status).toBe(404);
    const h = s.users.profile(s.b.id)!.handle;
    await s.friends.request(s.a.id, h); await s.friends.accept(s.b.id, s.a.id);
    expect((await s.call(s.ca, '/api/friends/invite', body)).status).toBe(409); // friend, but offline
    s.presence.up(s.b.id, s.conn(0));
    s.room.code = null;
    expect((await s.call(s.ca, '/api/friends/invite', body)).status).toBe(409); // no room
    s.room.code = 'ABCDEF';
    await s.friends.block(s.b.id, s.a.id);
    expect((await s.call(s.ca, '/api/friends/invite', body)).status).toBe(404);
    expect((await s.call(s.ca, '/api/friends/invite', { userId: 'nope' })).status).toBe(400);
  });
  it('pushes the invite to every live socket of the friend, then rate limits', async () => {
    const s = await start();
    await s.friends.request(s.a.id, s.users.profile(s.b.id)!.handle); await s.friends.accept(s.b.id, s.a.id);
    s.presence.up(s.b.id, s.conn(0)); s.presence.up(s.b.id, s.conn(1));
    const r = await s.call(s.ca, '/api/friends/invite', { userId: s.b.id });
    expect(r.status).toBe(200);
    const want = { v: PROTOCOL_VERSION, type: 'invite', code: 'ABCDEF', from: s.a.displayName };
    expect(s.sent).toEqual([[want], [want]]);
    for (let i = 1; i < INVITE_LIMIT; i++) expect((await s.call(s.ca, '/api/friends/invite', { userId: s.b.id })).status).toBe(200);
    expect((await s.call(s.ca, '/api/friends/invite', { userId: s.b.id })).status).toBe(429);
  });
  it('wire encoding', () => {
    expect(JSON.parse(encodeServerMessage({ v: PROTOCOL_VERSION, type: 'invite', code: 'ABCDEF', from: 'Ana' }))).toEqual({ v: 1, type: 'invite', code: 'ABCDEF', from: 'Ana' });
  });
});
