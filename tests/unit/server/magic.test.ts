// M3-E1-S02 email magic link: request/verify routes, single use, expiry, guest upgrade, rate limits, transport guard.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createAuthApi, MAGIC_TTL_MS, normalizeEmail, SESSION_COOKIE } from '../../../src/server/auth';
import { mailerFromEnv, logMailer, type Mailer } from '../../../src/server/mailer';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

const SECRET = 'x'.repeat(32), KEY = 'AAAAAAAAAAAAAAAAAAAAAA';
let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start() {
  const users = memoryUsers();
  const sent: { email: string; url: string }[] = [];
  const mailer: Mailer = { async sendMagicLink(email, url) { sent.push({ email, url }); } };
  let now = 1_800_000_000_000;
  const auth = createAuthApi({ users, secret: SECRET, mailer, clientUrl: 'https://game.test/', now: () => now });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const tokenOf = (i = sent.length - 1) => new URL(sent[i]!.url).searchParams.get('magic')!;
  return { users, sent, post, tokenOf, advance: (ms: number) => { now += ms; } };
}
const cookieOf = (r: Response) => /nu_session=([^;]*)/.exec(r.headers.get('set-cookie') ?? '')?.[1];

describe('magic link', () => {
  it('request is 200 {ok:true} and mails a ?magic= link; stores only the hash', async () => {
    const s = await start();
    const r = await s.post('/api/auth/magic/request', { email: '  Ana@Example.COM ' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(s.sent[0]!.email).toBe('ana@example.com');
    expect(s.sent[0]!.url).toMatch(/^https:\/\/game\.test\/\?magic=[A-Za-z0-9_-]{43}$/);
    // The raw token is not what is stored: redeeming the raw token's hash works, redeeming the token as a hash does not.
    expect(await s.users.redeemMagicLink(s.tokenOf(), 0)).toBeNull();
    expect(await s.users.redeemMagicLink(createHash('sha256').update(s.tokenOf()).digest('hex'), 0)).not.toBeNull();
  });
  it('rejects bad emails with 400', async () => {
    const s = await start();
    for (const email of ['', 'a', 'a@b', 'a@@b.c', 'a b@c.d', 'x'.repeat(250) + '@b.cd', 5, null])
      expect((await s.post('/api/auth/magic/request', { email })).status).toBe(400);
    expect(s.sent).toHaveLength(0);
    expect(normalizeEmail('A@B.co')).toBe('a@b.co');
  });
  it('verify is single use', async () => {
    const s = await start();
    await s.post('/api/auth/magic/request', { email: 'a@b.co' });
    const t = s.tokenOf();
    const ok = await s.post('/api/auth/magic/verify', { token: t });
    expect(ok.status).toBe(200);
    expect((await ok.json()).user.isGuest).toBe(false);
    expect(ok.headers.get('set-cookie')).toMatch(/nu_session=/);
    expect((await s.post('/api/auth/magic/verify', { token: t })).status).toBe(400);
    expect((await s.post('/api/auth/magic/verify', { token: 'nope' })).status).toBe(400);
  });
  it('verify fails after 15 minutes', async () => {
    const s = await start();
    await s.post('/api/auth/magic/request', { email: 'a@b.co' });
    s.advance(MAGIC_TTL_MS);
    expect((await s.post('/api/auth/magic/verify', { token: s.tokenOf() })).status).toBe(400);
  });
  it('upgrades the requesting guest in place (same user id)', async () => {
    const s = await start();
    const g = await s.post('/api/guest', { deviceKey: KEY, name: 'Ana' });
    const guest = (await g.json()).user;
    await s.post('/api/auth/magic/request', { email: 'a@b.co' }, { cookie: `${SESSION_COOKIE}=${cookieOf(g)}` });
    const v = await s.post('/api/auth/magic/verify', { token: s.tokenOf() });
    expect((await v.json()).user).toEqual({ ...guest, isGuest: false });
    expect(await s.users.getUser(guest.id)).toMatchObject({ isGuest: false });
  });
  it('an existing identity signs into its own account', async () => {
    const s = await start();
    await s.post('/api/auth/magic/request', { email: 'a@b.co' });
    const first = (await (await s.post('/api/auth/magic/verify', { token: s.tokenOf() })).json()).user;
    const g = await s.post('/api/guest', { deviceKey: KEY });
    await s.post('/api/auth/magic/request', { email: 'a@b.co' }, { cookie: `${SESSION_COOKIE}=${cookieOf(g)}` });
    const second = (await (await s.post('/api/auth/magic/verify', { token: s.tokenOf() })).json()).user;
    expect(second.id).toBe(first.id); // the guest is merged into it (merge.test.ts)
  });
  it('rate limits: 4th request per email sends nothing but still 200; IP cap gives 429', async () => {
    const s = await start();
    for (let i = 0; i < 4; i++) expect((await s.post('/api/auth/magic/request', { email: 'a@b.co' })).status).toBe(200);
    expect(s.sent).toHaveLength(3);
    s.advance(15 * 60_000 + 1);
    await s.post('/api/auth/magic/request', { email: 'a@b.co' });
    expect(s.sent).toHaveLength(4);
    for (let i = 0; i < 4; i++) await s.post('/api/auth/magic/request', { email: `u${i}@b.co` });
    expect((await s.post('/api/auth/magic/request', { email: 'z@b.co' })).status).toBe(200); // 10th of the hour
    expect((await s.post('/api/auth/magic/request', { email: 'y@b.co' })).status).toBe(429);
  });
  it('GET is 405', async () => {
    const s = await start();
    expect((await fetch(`http://127.0.0.1:${server!.address.port}/api/auth/magic/verify`)).status).toBe(405);
  });
});

describe('MAIL_TRANSPORT', () => {
  it('unset or log is the dev logger; anything else refuses', () => {
    expect(mailerFromEnv({})).toBe(logMailer);
    expect(mailerFromEnv({ MAIL_TRANSPORT: 'log' })).toBe(logMailer);
    expect(() => mailerFromEnv({ MAIL_TRANSPORT: 'smtp' })).toThrow(/no email provider/);
  });
  it('logMailer prints the link marked DEV', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await logMailer.sendMagicLink('a@b.co', 'https://x/?magic=t');
    expect(spy.mock.calls[0]![0]).toMatch(/^\[DEV MAIL\].*https:\/\/x\/\?magic=t/);
    spy.mockRestore();
  });
});
