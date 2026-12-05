// M3-E1-S03 Google sign-in: state/PKCE cookie checks, identity logic against the memory repo, providers + 503.
import { afterEach, describe, expect, it } from 'vitest';
import { createAuthApi, signJwt, SESSION_COOKIE, type AuthDeps } from '../../../src/server/auth';
import { googleProvider, pkceChallenge, type OAuthIdentity, type OAuthProvider } from '../../../src/server/oauth';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

const SECRET = 'x'.repeat(32), CLIENT = 'https://game.test/';
let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start(over: Partial<AuthDeps> = {}) {
  const users = memoryUsers();
  const merges: [string, string][] = [];
  const calls: { code: string; verifier: string; redirect: string }[] = [];
  let next: OAuthIdentity = { subject: 'g-1', email: 'a@x.co', emailVerified: true };
  const google: OAuthProvider = {
    authUrl: (state, ch, redirect) => `https://idp.test/auth?state=${state}&cc=${ch}&r=${encodeURIComponent(redirect)}`,
    async exchange(code, verifier, redirect) { calls.push({ code, verifier, redirect }); if (code === 'bad') throw new Error('nope'); return next; },
  };
  const auth = createAuthApi({ users, secret: SECRET, clientUrl: CLIENT, google, onMerge: (g, t) => merges.push([g, t]), ...over });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const get = (path: string, cookie?: string) => fetch(base + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
  /** Runs /start (optionally as a session) and returns the nu_oauth cookie plus the state sent to the provider. */
  const begin = async (session?: string) => {
    const r = await get('/api/auth/google/start', session ? `${SESSION_COOKIE}=${session}` : undefined);
    const loc = new URL(r.headers.get('location')!);
    return { r, loc, cookie: /(nu_oauth=[^;]*)/.exec(r.headers.get('set-cookie')!)![1]!, state: loc.searchParams.get('state')! };
  };
  const guestSession = async (key: string) => { const u = await users.findOrCreateGuest(key, 'G'); return { u, jwt: signJwt({ sub: u.id, guest: true }, SECRET, Math.floor(Date.now() / 1000)) }; };
  const callback = async (code = 'c', cookie?: string, state?: string, session?: string) =>
    get(`/api/auth/google/callback?code=${code}&state=${state}`, [cookie, session && `${SESSION_COOKIE}=${session}`].filter(Boolean).join('; ') || undefined);
  return { users, merges, calls, get, begin, callback, guestSession, setIdentity: (i: OAuthIdentity) => { next = i; } };
}
const loc = (r: Response) => new URL(r.headers.get('location')!);
const sessionOf = (r: Response) => /nu_session=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1];

describe('google sign-in', () => {
  it('start: 302 to the provider with state + S256 challenge, HttpOnly Lax cookie, redirect_uri from CLIENT_URL', async () => {
    const s = await start();
    const { r, loc: l } = await s.begin();
    expect(r.status).toBe(302);
    expect(l.searchParams.get('r')).toBe('https://game.test/api/auth/google/callback');
    expect(r.headers.get('set-cookie')).toMatch(/nu_oauth=.*HttpOnly.*SameSite=Lax.*Max-Age=600/);
  });
  it('PKCE challenge = base64url(sha256(verifier)) and the verifier reaches exchange', async () => {
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'); // RFC 7636 B
    const s = await start();
    const b = await s.begin();
    await s.callback('c', b.cookie, b.state);
    expect(pkceChallenge(s.calls[0]!.verifier)).toBe(b.loc.searchParams.get('cc'));
  });
  it('new user: signed in non-guest, login=ok, cookie cleared', async () => {
    const s = await start();
    const b = await s.begin();
    const r = await s.callback('c', b.cookie, b.state);
    expect(loc(r).href).toBe(`${CLIENT}?login=ok`);
    expect(sessionOf(r)).toBeTruthy();
    expect(r.headers.getSetCookie().some(c => /^nu_oauth=;.*Max-Age=0/.test(c))).toBe(true);
  });
  it('state mismatch, missing cookie, tampered cookie, provider failure: login=fail and no session', async () => {
    const s = await start();
    const b = await s.begin();
    const [body, sig] = b.cookie.slice('nu_oauth='.length).split('.');
    const forged = Buffer.from(JSON.stringify({ s: 'evil', v: 'v', g: null, exp: 9e9 })).toString('base64url');
    for (const r of [
      await s.callback('c', b.cookie, 'wrong'),
      await s.callback('c', undefined, b.state),
      await s.callback('c', `nu_oauth=${forged}.${sig}`, 'evil'),
      await s.callback('c', `nu_oauth=${body}.${sig}x`, b.state),
      await s.callback('bad', b.cookie, b.state),
    ]) { expect(loc(r).href).toBe(`${CLIENT}?login=fail`); expect(sessionOf(r)).toBeUndefined(); }
  });
  it('guest is upgraded in place (same id, is_guest=false)', async () => {
    const s = await start();
    const g = await s.guestSession('k1');
    const b = await s.begin(g.jwt);
    const r = await s.callback('c', b.cookie, b.state, g.jwt);
    expect(loc(r).search).toBe('?login=ok');
    expect(await s.users.getUser(g.u.id)).toMatchObject({ id: g.u.id, isGuest: false });
  });
  it('existing google identity: signs in and merges the guest (onMerge called)', async () => {
    const s = await start();
    const b1 = await s.begin();
    await s.callback('c', b1.cookie, b1.state); // creates the account for g-1
    const acct = [...s.merges]; expect(acct).toEqual([]);
    const g = await s.guestSession('k2');
    const b = await s.begin(g.jwt);
    const r = await s.callback('c', b.cookie, b.state, g.jwt);
    expect(loc(r).search).toBe('?login=ok');
    expect(s.merges).toHaveLength(1);
    expect(s.merges[0]![0]).toBe(g.u.id);
    expect(await s.users.getUser(g.u.id)).toBeNull();
    expect(await s.users.getUser(s.merges[0]![1])).toMatchObject({ isGuest: false });
  });
  it('verified email links to the magic_link account; unverified does not', async () => {
    const s = await start();
    await s.users.createMagicLink('h', 'a@x.co', null, Date.now() + 1e5);
    const magic = (await s.users.redeemMagicLink('h', Date.now()))!;
    const b = await s.begin();
    await s.callback('c', b.cookie, b.state);
    expect((s.users.identities.get('a@x.co'))).toBe(magic.id);
    // The google identity now resolves to the magic account: a guest merged into it proves it.
    const g = await s.guestSession('k3');
    const b2 = await s.begin(g.jwt);
    await s.callback('c', b2.cookie, b2.state, g.jwt);
    expect(s.merges[0]![1]).toBe(magic.id);

    const s2 = await start();
    await s2.users.createMagicLink('h', 'a@x.co', null, Date.now() + 1e5);
    const m2 = (await s2.users.redeemMagicLink('h', Date.now()))!;
    s2.setIdentity({ subject: 'g-2', email: 'a@x.co', emailVerified: false });
    const g2 = await s2.guestSession('k4');
    const b3 = await s2.begin(g2.jwt);
    await s2.callback('c', b3.cookie, b3.state, g2.jwt);
    expect(s2.merges).toEqual([]);
    expect(await s2.users.getUser(g2.u.id)).toMatchObject({ isGuest: false });
    expect(await s2.users.getUser(m2.id)).not.toBeNull();
  });
  it('providers reflects config; routes 503 when google is not configured', async () => {
    const on = await start();
    expect(await (await on.get('/api/auth/providers')).json()).toEqual({ google: true, magic: false });
    await server!.close();
    const off = await start({ google: undefined });
    expect(await (await off.get('/api/auth/providers')).json()).toEqual({ google: false, magic: false });
    expect((await off.get('/api/auth/google/start')).status).toBe(503);
    expect((await off.get('/api/auth/google/callback?code=c&state=s')).status).toBe(503);
  });
});

describe('googleProvider.exchange', () => {
  const idTok = (c: object) => `h.${Buffer.from(JSON.stringify(c)).toString('base64url')}.s`;
  const prov = (claims: object, status = 200) => googleProvider('cid', 'sec', (async () => new Response(JSON.stringify({ id_token: idTok(claims) }), { status })) as typeof fetch, () => 1_000_000);
  const ok = { iss: 'https://accounts.google.com', aud: 'cid', exp: 2000, sub: '42', email: 'A@X.co', email_verified: true };
  it('accepts a valid token and rejects bad iss/aud/exp', async () => {
    expect(await prov(ok).exchange('c', 'v', 'r')).toEqual({ subject: '42', email: 'a@x.co', emailVerified: true });
    await expect(prov({ ...ok, iss: 'evil' }).exchange('c', 'v', 'r')).rejects.toThrow();
    await expect(prov({ ...ok, aud: 'other' }).exchange('c', 'v', 'r')).rejects.toThrow();
    await expect(prov({ ...ok, exp: 900 }).exchange('c', 'v', 'r')).rejects.toThrow();
    await expect(prov(ok, 400).exchange('c', 'v', 'r')).rejects.toThrow();
  });
  it('authUrl carries PKCE S256 and the openid email scope', () => {
    const u = new URL(prov(ok).authUrl('st', 'ch', 'https://r/cb'));
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect([u.searchParams.get('code_challenge_method'), u.searchParams.get('scope'), u.searchParams.get('client_id')]).toEqual(['S256', 'openid email', 'cid']);
  });
});
