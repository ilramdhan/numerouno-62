// M3-E1-S04 guest -> account merge: repo rules (memory impl), magic verify wiring, device key after merge, live-room rebind.
import { afterEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { validateConfig } from '@numerouno/rules';
import { readFileSync } from 'node:fs';
import { createAuthApi, SESSION_COOKIE } from '../../../src/server/auth';
import type { Mailer } from '../../../src/server/mailer';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type Conn, type RunningServer } from '../../../src/server/index';
import { RoomManager } from '../../../src/server/rooms';

const stat = (userId: string, ruleMode: string, seasonId: string | null, n: number, stack: number) =>
  ({ userId, ruleMode, seasonId, games: n, wins: n, mercyDealt: n, mercySuffered: n, largestStackSurvived: stack, placementSum: n });

async function seeded() {
  const users = memoryUsers();
  const guest = await users.findOrCreateGuest('gkey', 'G');
  const acct = await users.findOrCreateGuest('akey', 'A');
  await users.createMagicLink('h', 'a@b.co', acct.id, Date.now() + 60_000);
  await users.redeemMagicLink('h', Date.now()); // acct is now a non-guest with an identity
  return { users, g: guest.id, t: acct.id };
}
const pair = (x: string, y: string) => (x < y ? { userA: x, userB: y } : { userA: y, userB: x });

describe('mergeGuestInto (memory)', () => {
  it('sums stats per (mode, season) with GREATEST for the largest stack and moves unmatched rows', async () => {
    const { users, g, t } = await seeded();
    users.tables.modeStats.push(stat(g, 'noMercy', null, 2, 30), stat(t, 'noMercy', null, 5, 10), stat(g, 'classic', 's1', 1, 4));
    expect(await users.mergeGuestInto(g, t)).toBe(true);
    expect(users.tables.modeStats).toEqual([
      { ...stat(t, 'noMercy', null, 7, 30) },
      stat(t, 'classic', 's1', 1, 4),
    ]);
  });
  it('re-keys friendships: self-friend dropped, stronger status wins, requester re-pointed', async () => {
    const { users, g, t } = await seeded();
    const [x, y, z] = ['00000000-x', 'ffffffff-y', '77777777-z'];
    users.tables.friendships.push(
      { ...pair(g, t), status: 'accepted', requestedBy: g },
      { ...pair(g, x), status: 'blocked', requestedBy: g }, // beats target's accepted
      { ...pair(t, x), status: 'accepted', requestedBy: x },
      { ...pair(g, y), status: 'pending', requestedBy: y }, // loses to target's accepted
      { ...pair(t, y), status: 'accepted', requestedBy: t },
      { ...pair(g, z), status: 'pending', requestedBy: g }, // no clash: moves
    );
    await users.mergeGuestInto(g, t);
    const f = users.tables.friendships;
    expect(f).toHaveLength(3);
    expect(f.every(r => r.userA < r.userB && r.userA !== g && r.userB !== g)).toBe(true);
    expect(f.find(r => r.userA === pair(t, x).userA && r.userB === pair(t, x).userB)).toMatchObject({ status: 'blocked', requestedBy: t });
    expect(f.find(r => r.userA === pair(t, y).userA && r.userB === pair(t, y).userB)).toMatchObject({ status: 'accepted', requestedBy: t });
    expect(f.find(r => r.userA === pair(t, z).userA && r.userB === pair(t, z).userB)).toMatchObject({ status: 'pending', requestedBy: t });
  });
  it('moves match seats (both seats of one match kept) and retires the guest and its device key', async () => {
    const { users, g, t } = await seeded();
    users.tables.matchPlayers.push({ matchId: 'm1', seat: 0, userId: g }, { matchId: 'm1', seat: 1, userId: t }, { matchId: 'm2', seat: 2, userId: null });
    await users.mergeGuestInto(g, t);
    expect(users.tables.matchPlayers.map(p => p.userId)).toEqual([t, t, null]);
    expect(await users.getUser(g)).toBeNull();
    expect((await users.findOrCreateGuest('gkey', 'G')).id).not.toBe(g); // the old key no longer maps to the deleted row
  });
  it('is a no-op for the same id, a non-guest source, or a missing user', async () => {
    const { users, g, t } = await seeded();
    users.tables.modeStats.push(stat(g, 'noMercy', null, 1, 1));
    expect(await users.mergeGuestInto(g, g)).toBe(false);
    expect(await users.mergeGuestInto(t, g)).toBe(false); // source is an account
    expect(await users.mergeGuestInto(g, 'nobody')).toBe(false);
    expect(await users.getUser(g)).not.toBeNull();
    expect(users.tables.modeStats[0]!.userId).toBe(g);
  });
});

const SECRET = 'x'.repeat(32), KEY = 'AAAAAAAAAAAAAAAAAAAAAA', KEY2 = 'BBBBBBBBBBBBBBBBBBBBBB';
let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });
const cookieOf = (r: Response) => `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(r.headers.get('set-cookie') ?? '')?.[1]}`;

describe('magic verify merges the requesting guest', () => {
  it('signs into the existing account, merges the guest, reports it, and the device key does not shadow the account', async () => {
    const users = memoryUsers(), sent: string[] = [], merges: [string, string][] = [];
    const mailer: Mailer = { async sendMagicLink(_e, url) { sent.push(new URL(url).searchParams.get('magic')!); } };
    const auth = createAuthApi({ users, secret: SECRET, mailer, clientUrl: 'https://game.test/', onMerge: (a, b) => merges.push([a, b]) });
    server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
    const base = `http://127.0.0.1:${server.address.port}`;
    const post = (path: string, body: unknown, cookie?: string) =>
      fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

    await post('/api/auth/magic/request', { email: 'a@b.co' });
    const acct = (await (await post('/api/auth/magic/verify', { token: sent[0] })).json()).user;
    const g = await post('/api/guest', { deviceKey: KEY2, name: 'Guest' });
    const guest = (await g.json()).user;
    users.tables.modeStats.push(stat(guest.id, 'noMercy', null, 3, 9));
    await post('/api/auth/magic/request', { email: 'a@b.co' }, cookieOf(g));
    const vr = await post('/api/auth/magic/verify', { token: sent[1] });
    const body = await vr.json();

    expect(body.user).toEqual(acct); // no mergedFrom on the wire
    expect(merges).toEqual([[guest.id, acct.id]]);
    expect(await users.getUser(guest.id)).toBeNull();
    expect(users.tables.modeStats[0]!.userId).toBe(acct.id);
    // Same device, new account cookie: /api/guest keeps the account instead of making a fresh guest.
    const again = await (await post('/api/guest', { deviceKey: KEY2 }, cookieOf(vr))).json();
    expect(again.user).toEqual(acct);
  });
});

describe('RoomManager.rebindUser', () => {
  const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
  const conn = (id: number, userId: string | null): Conn & { inbox: ServerMessage[] } => {
    const inbox: ServerMessage[] = [];
    return { id, userId, inbox, send: (m) => inbox.push(m), close: () => {} };
  };
  it('rewrites seats of the merged guest and lets its old-bound socket act as the account', () => {
    const rooms = new RoomManager({ randomBytes: (n) => new Uint8Array(n).fill(3), schedule: () => {} });
    const send = (c: Conn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
    const host = conn(1, 'guest-1'), other = conn(2, 'u-2');
    send(host, { type: 'create', config: validateConfig({ ...preset, players: 3 }), private: true });
    const joined = host.inbox.find(m => m.type === 'joined') as Extract<ServerMessage, { type: 'joined' }>;
    send(other, { type: 'join', code: joined.code });

    rooms.rebindUser('guest-1', 'acct-1');
    const room = rooms.get(joined.code)!;
    expect(room.seats.map(s => s?.userId ?? null)).toEqual(['acct-1', 'u-2', null]);

    // The guest's socket drops; a reconnect still bound to the guest id (cookie read at connect) may resume.
    rooms.disconnect(host);
    const back = conn(3, 'guest-1');
    send(back, { type: 'resume', token: joined.resumeToken, lastSeq: 0 });
    expect(back.inbox.some(m => m.type === 'error')).toBe(false);
    expect(room.seats[0]!.conn).toBe(back);
  });
});
