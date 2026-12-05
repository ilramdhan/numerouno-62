// M3-E5-S02: avatar id validation, profanity filter, rename cooldown, POST /api/profile.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AVATAR_ACCS, AVATAR_FLAIRS, AVATAR_HAIRS, AVATAR_SKINS, AVATAR_TOPS, encodeAvatarId, parseAvatarId } from '@numerouno/protocol';
import palette from '../../../assets/m1/avatars/palette.json';
import { createAuthApi, SESSION_COOKIE } from '../../../src/server/auth';
import { isProfane, RENAME_COOLDOWN_MS } from '../../../src/server/profile';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

describe('avatar id', () => {
  it('lists match palette.json', () => {
    expect([...AVATAR_SKINS]).toEqual(palette.skin.map(s => s.id));
    expect([...AVATAR_HAIRS].sort()).toEqual(Object.entries(palette.hair).filter(([, v]) => Array.isArray(v) && v.length === 6 && 'uOffset' in v[0]!).map(([k]) => k).filter(k => k !== 'underHair').sort());
    expect([...AVATAR_TOPS]).toEqual(Object.keys(palette.tops));
    expect([...AVATAR_ACCS]).toEqual(palette.accessories.kinds);
    expect([...AVATAR_FLAIRS]).toEqual(palette.flair.kinds);
  });
  it('round-trips and rejects bad ids', () => {
    expect(encodeAvatarId(parseAvatarId('5.2.5.5.3.4.3.3')!)).toBe('5.2.5.5.3.4.3.3'); // hijab, koko, lollipop
    for (const bad of ['', '1.2.3', '6.0.0.0.0.0.0.0', '0.8.0.0.0.0.0.0', '0.0.6.0.0.0.0.0', '0.0.0.0.4.0.0.0', '0.0.0.0.0.0.0.4', '0.0.0.0.0.5.0.0', '01.0.0.0.0.0.0.0', 1, null, '0.0.0.0.0.0.0.0.0']) expect(parseAvatarId(bad), String(bad)).toBeNull();
    expect(parseAvatarId('0.4.0.0.0.2.0.0')).toBeNull(); // headphones + helm_ojek
  });
});

describe('profanity', () => {
  it('blocks ID and EN words through case, leet and separators', () => {
    for (const n of ['Anjing', 'a.n.j.1.n.g', 'FUCKer', 'sh1t', 'Si Goblok']) expect(isProfane(n), n).toBe(true);
    for (const n of ['Mas Bejo', 'Budi', 'Sari 99', 'Classic']) expect(isProfane(n), n).toBe(false);
  });
});

async function start() {
  let now = 1_700_000_000_000;
  const users = memoryUsers();
  const auth = createAuthApi({ users, secret: 'x'.repeat(32), now: () => now });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const j = { 'content-type': 'application/json' };
  const login = async (k: string) => {
    const r = await fetch(`${base}/api/guest`, { method: 'POST', headers: j, body: JSON.stringify({ deviceKey: k.padEnd(22, '-') }) });
    return `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(r.headers.get('set-cookie')!)![1]}`;
  };
  const post = (cookie: string | null, body: unknown) => fetch(`${base}/api/profile`, { method: 'POST', headers: { ...j, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const me = (cookie: string) => fetch(`${base}/api/me`, { headers: { cookie } }).then(r => r.json());
  return { users, login, post, me, tick: (ms: number) => { now += ms; }, now: () => now, hash: (k: string) => createHash('sha256').update(k.padEnd(22, '-')).digest('hex') };
}

describe('POST /api/profile', () => {
  it('401, 400 bad avatar / bad name / profane / empty', async () => {
    const s = await start(), c = await s.login('ana');
    expect((await s.post(null, { displayName: 'Ana' })).status).toBe(401);
    expect((await s.post(c, { avatarId: '9.9.9.9.9.9.9.9' })).status).toBe(400);
    expect((await s.post(c, { displayName: 'x'.repeat(25) })).status).toBe(400);
    expect((await s.post(c, { displayName: 'fuck you' })).status).toBe(400);
    expect((await s.post(c, {})).status).toBe(400);
  });
  it('200 sets avatar and name; /api/me reports them', async () => {
    const s = await start(), c = await s.login('ana');
    const r = await s.post(c, { displayName: ' Sari ', avatarId: '1.2.0.1.2.1.0.1' });
    expect(r.status).toBe(200);
    const m = await s.me(c);
    expect(m.user.displayName).toBe('Sari'); expect(m.avatarId).toBe('1.2.0.1.2.1.0.1'); expect(m.renameAvailableAt).toBeNull(); // guest: no cooldown
  });
  it('non-guest: cooldown rejects a second rename with `until`, same name is a no-op, avatar still saves, frees after 30 days', async () => {
    const s = await start(), c = await s.login('ana');
    const id = /nu_session=/.test(c) ? (await s.me(c)).user.id as string : '';
    const u = await s.users.getUser(id); u!.isGuest = false; // memory rows are copies: flip through the repo
    await s.users.signInGoogle({ subject: 'g', email: null, emailVerified: false }, id); // upgrades the guest in place
    expect((await s.post(c, { displayName: 'Budi' })).status).toBe(200);
    const m = await s.me(c);
    expect(m.renameAvailableAt).toBe(s.now() + RENAME_COOLDOWN_MS);
    const r = await s.post(c, { displayName: 'Cici' });
    expect(r.status).toBe(429); expect((await r.json()).until).toBe(m.renameAvailableAt);
    expect((await s.post(c, { displayName: 'Budi' })).status).toBe(200); // same name
    expect((await s.post(c, { avatarId: '0.0.0.0.0.0.0.0' })).status).toBe(200);
    s.tick(RENAME_COOLDOWN_MS + 1);
    expect((await s.post(await s.login('ana'), { displayName: 'Cici' })).status).toBe(200); // the 30-day session expired too: sign in again
  });
  it('30 days comes from data/config/profile.json', () => { expect(RENAME_COOLDOWN_MS).toBe(30 * 86_400_000); });
});
