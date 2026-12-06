// M4-E5-S01: GET /api/account/export and POST /api/account/delete (PDP Law / GDPR access, portability, erasure).
import { afterEach, describe, expect, it } from 'vitest';
import { createAuthApi, SESSION_COOKIE } from '../../../src/server/auth';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start() {
  const users = memoryUsers();
  const auth = createAuthApi({ users, secret: 'x'.repeat(32) });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`, j = { 'content-type': 'application/json' };
  const login = async (k: string) => {
    const r = await fetch(`${base}/api/guest`, { method: 'POST', headers: j, body: JSON.stringify({ deviceKey: k.padEnd(22, '-') }) });
    const cookie = `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(r.headers.get('set-cookie')!)![1]}`;
    const id = ((await r.json()) as { user: { id: string } }).user.id;
    return { cookie, id };
  };
  const exp = (cookie: string | null) => fetch(`${base}/api/account/export`, { headers: cookie ? { cookie } : {} });
  const del = (cookie: string | null, body: unknown) => fetch(`${base}/api/account/delete`, { method: 'POST', headers: { ...j, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  return { users, login, exp, del, base };
}

describe('account export', () => {
  it('401 without a session', async () => {
    const s = await start();
    expect((await s.exp(null)).status).toBe(401);
  });
  it('returns the caller\'s own data as a JSON attachment, with email identity, stats and friends and no secrets', async () => {
    const s = await start(), ana = await s.login('ana'), bob = await s.login('bob');
    await s.users.createMagicLink('h1', 'ana@example.com', ana.id, Date.now() + 60_000);
    await s.users.redeemMagicLink('h1', Date.now());
    s.users.tables.modeStats.push({ userId: ana.id, ruleMode: 'noMercy', seasonId: null, games: 3, wins: 1, mercyDealt: 2, mercySuffered: 0, largestStackSurvived: 0, placementSum: 5 });
    s.users.tables.friendships.push({ userA: ana.id < bob.id ? ana.id : bob.id, userB: ana.id < bob.id ? bob.id : ana.id, status: 'accepted', requestedBy: ana.id });
    const r = await s.exp(ana.cookie);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain('attachment');
    const j = await r.json() as { profile: { id: string }; identities: unknown[]; stats: unknown[]; friends: unknown[] };
    expect(j.profile.id).toBe(ana.id);
    expect(j.identities).toEqual([{ provider: 'magic_link', email: 'ana@example.com' }]);
    expect(j.stats[0]).toMatchObject({ ruleMode: 'noMercy', games: 3, wins: 1 });
    expect(j.friends).toHaveLength(1);
    expect(JSON.stringify(j)).not.toContain(bob.id); // the other side of a friendship is a display name only
  });
});

describe('account delete', () => {
  it('401 without a session, 400 without confirm:true (the account survives)', async () => {
    const s = await start(), ana = await s.login('ana');
    expect((await s.del(null, { confirm: true })).status).toBe(401);
    expect((await s.del(ana.cookie, {})).status).toBe(400);
    expect((await s.del(ana.cookie, { confirm: 'yes' })).status).toBe(400);
    expect((await s.exp(ana.cookie)).status).toBe(200);
  });
  it('erases the user, its stats and friendships, keeps match seats anonymous, clears the cookie', async () => {
    const s = await start(), ana = await s.login('ana'), bob = await s.login('bob');
    s.users.tables.modeStats.push({ userId: ana.id, ruleMode: 'noMercy', seasonId: null, games: 1, wins: 0, mercyDealt: 0, mercySuffered: 0, largestStackSurvived: 0, placementSum: 2 });
    s.users.tables.friendships.push({ userA: ana.id < bob.id ? ana.id : bob.id, userB: ana.id < bob.id ? bob.id : ana.id, status: 'accepted', requestedBy: ana.id });
    s.users.tables.matchPlayers.push({ matchId: 'm1', seat: 0, userId: ana.id });
    const r = await s.del(ana.cookie, { confirm: true });
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect(await s.users.getUser(ana.id)).toBeNull();
    expect(s.users.tables.modeStats).toHaveLength(0);
    expect(s.users.tables.friendships).toHaveLength(0);
    expect(s.users.tables.matchPlayers[0]!.userId).toBeNull();
    expect(await s.users.getUser(bob.id)).not.toBeNull();
    expect((await s.exp(ana.cookie)).status).toBe(401); // the old cookie no longer resolves to a user
  });
  it('405 on GET', async () => {
    const s = await start(), ana = await s.login('ana');
    expect((await fetch(`${s.base}/api/account/delete`, { headers: { cookie: ana.cookie } })).status).toBe(405);
  });
});
