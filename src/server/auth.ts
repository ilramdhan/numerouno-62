// Guest sessions (M3-E1-S01, ADR-009): HS256 JWT in an httpOnly cookie, node:crypto only, and the /api/* routes.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MAX_NAME_LENGTH, parseAvatarId } from '@numerouno/protocol';
import { isProfane, RENAME_COOLDOWN_MS } from './profile';
import type { User, Users } from './users';
import type { Mailer } from './mailer';
import type { History } from './history';
import type { Matches } from './matches';
import type { Friends, Presence } from './friends';
import { pkceChallenge, type OAuthProvider } from './oauth';

export const SESSION_COOKIE = 'nu_session';
/** Session lifetime; a session past half of it is re-issued on use. */
export const SESSION_TTL_SEC = 30 * 24 * 3600;
export const MIN_SECRET_LENGTH = 32;
/** Largest accepted /api request body, bytes. */
export const MAX_BODY_BYTES = 1024;
const DEFAULT_DISPLAY_NAME = 'Player';
const DEVICE_KEY_RE = /^(?:[A-Za-z0-9_-]{22,64})$/; // base64url or hex, 22-64 chars
const NAME_RE = new RegExp(`^[^\\p{C}]{1,${MAX_NAME_LENGTH}}$`, 'u'); // same rule as the wire `hello.name`

/** JWT claims. Times are unix seconds. */
export interface Claims { sub: string; guest: boolean; iat: number; exp: number }

const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const mac = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url');

/** Signs `{sub, guest}` with iat = nowSec and a 30-day exp. */
export function signJwt(c: { sub: string; guest: boolean }, secret: string, nowSec: number): string {
  const body = Buffer.from(JSON.stringify({ sub: c.sub, guest: c.guest, iat: nowSec, exp: nowSec + SESSION_TTL_SEC })).toString('base64url');
  return `${HEADER}.${body}.${mac(`${HEADER}.${body}`, secret)}`;
}

/** The claims of a well-formed, correctly signed, HS256, unexpired token; null otherwise. */
export function verifyJwt(token: string, secret: string, nowSec: number): Claims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts as [string, string, string];
  const want = Buffer.from(mac(`${h}.${p}`, secret)), got = Buffer.from(s);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    if (JSON.parse(Buffer.from(h, 'base64url').toString('utf8')).alg !== 'HS256') return null;
    const c = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (typeof c.sub !== 'string' || typeof c.guest !== 'boolean' || !Number.isInteger(c.iat) || !Number.isInteger(c.exp)) return null;
    if (c.exp <= nowSec) return null;
    return { sub: c.sub, guest: c.guest, iat: c.iat, exp: c.exp };
  } catch {
    return null;
  }
}

/** Parses a `Cookie` header. First occurrence of a name wins; quoted and %-encoded values are unwrapped. */
export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    let val = part.slice(i + 1).trim();
    if (val.length > 1 && val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    try { out[k] = decodeURIComponent(val); } catch { out[k] = val; }
  }
  return out;
}

/** A `Set-Cookie` value for the session. maxAgeSec 0 clears it. */
export function sessionCookie(value: string, maxAgeSec: number): string {
  return `${SESSION_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}

/**
 * The JWT secret from env, or null when persistence is off (no DATABASE_URL).
 * Throws when DATABASE_URL is set but JWT_SECRET is missing or shorter than 32 chars: the server must not start.
 */
export function loadJwtSecret(env: Record<string, string | undefined>): string | null {
  if (!env.DATABASE_URL) return null;
  const s = env.JWT_SECRET ?? '';
  if (s.length < MIN_SECRET_LENGTH) throw new Error(`JWT_SECRET must be set to ${MIN_SECRET_LENGTH}+ chars when DATABASE_URL is set`);
  return s;
}

/** Room invites per user per minute. */
export const INVITE_LIMIT = 10;
/** Friend requests per user per hour. */
export const FRIEND_REQUEST_LIMIT = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Profile edits per user per hour. */
export const PROFILE_LIMIT = 20;
const FRIEND_POSTS = new Set(['/api/friends/request', '/api/friends/accept', '/api/friends/remove', '/api/friends/block', '/api/friends/invite']);

/** Magic-link token lifetime. */
export const MAGIC_TTL_MS = 15 * 60_000;
/** Rate limits: requests per email per 15 min, per IP per hour. */
export const MAGIC_EMAIL_LIMIT = 3, MAGIC_IP_LIMIT = 10;
const MAGIC_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 bytes, base64url

/** Lowercased, trimmed address when it is plausible (<= 254 chars, exactly one @, non-empty parts, no whitespace); else null. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}

/** Sliding-window counter in memory. ponytail: per process and lost on restart; move to Postgres/Redis when running 2+ servers. */
function limiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now: number): boolean => {
    if (hits.size > 5000) for (const [k, v] of hits) if (v[v.length - 1]! <= now - windowMs) hits.delete(k);
    const v = (hits.get(key) ?? []).filter(t => t > now - windowMs);
    if (v.length >= limit) { hits.set(key, v); return false; }
    v.push(now); hits.set(key, v);
    return true;
  };
}

/** Short-lived cookie carrying the OAuth state + PKCE verifier across the redirect to the provider. */
export const OAUTH_COOKIE = 'nu_oauth';
export const OAUTH_TTL_SEC = 600;
const oauthCookie = (value: string, maxAgeSec: number) => `${OAUTH_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/api/auth/google; Max-Age=${maxAgeSec}`;
interface OAuthState { s: string; v: string; g: string | null; exp: number }
const safeEq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export interface AuthDeps {
  /** Null (with secret null) = persistence off: /api/* answers 503 and every socket is anonymous. */
  users: Users | null;
  secret: string | null;
  /** Milliseconds clock; defaults to Date.now. */
  now?: () => number;
  /** Sends magic links; absent = the /api/auth/magic/* routes answer 503. */
  mailer?: Mailer;
  /** The client app URL magic links point at (`?magic=<token>`). Required with `mailer`. */
  clientUrl?: string;
  /** Google sign-in (M3-E1-S03); absent = the /api/auth/google/* routes answer 503 and the client hides the button. */
  google?: OAuthProvider;
  /** Called after a guest was merged into an account (M3-E1-S04) so live rooms rebind the guest's seats. */
  onMerge?: (guestId: string, targetId: string) => void;
  /** Match history (M3-E2-S03); absent = GET /api/history answers 503. */
  history?: History;
  /** All-time stats (M3-E5-S01); absent = GET /api/stats/me answers 503. */
  matches?: Pick<Matches, 'stats'>;
  /** Friends (M3-E3-S01); absent = /api/friends* answers 503. */
  friends?: Friends;
  /** Delivers a room invite from `from` to friend `to` (M3-E3-S02). */
  invite?: (from: User, to: string) => 'ok' | 'noRoom' | 'offline';
  /** Live presence of a user id, for the friend list. */
  presence?: (userId: string) => Presence;
}

export interface AuthApi {
  /** Handles `/api/*` (returns true) or leaves the request alone (false). */
  http(req: IncomingMessage, res: ServerResponse): boolean;
  /** The session user id of a request (the WS upgrade), or null when absent, invalid or auth is off. */
  userIdOf(req: IncomingMessage): string | null;
}

class HttpError extends Error { constructor(readonly status: number, msg: string) { super(msg); } }

/** The `/api/guest`, `/api/me`, `/api/logout` routes and the session reader for WS upgrades. */
export function createAuthApi(d: AuthDeps): AuthApi {
  const nowSec = () => Math.floor((d.now ?? Date.now)() / 1000);
  const claimsOf = (req: IncomingMessage) => {
    const t = d.secret ? parseCookies(req.headers.cookie)[SESSION_COOKIE] : undefined;
    return t ? verifyJwt(t, d.secret!, nowSec()) : null;
  };
  const reply = (res: ServerResponse, status: number, body: unknown, cookie?: string) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) });
    res.end(JSON.stringify(body));
  };
  const friendLimit = limiter(FRIEND_REQUEST_LIMIT, 3600_000);
  const profileLimit = limiter(PROFILE_LIMIT, 3600_000);
  const inviteLimit = limiter(INVITE_LIMIT, 60_000);
  const emailLimit = limiter(MAGIC_EMAIL_LIMIT, 15 * 60_000), ipLimit = limiter(MAGIC_IP_LIMIT, 3600_000);
  // Behind Caddy the socket peer is Caddy; Caddy overwrites X-Forwarded-For with the real client. ponytail: if the
  // server is ever exposed directly the header is spoofable; then trust it only from known proxy addresses.
  const ipOf = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress || '?';
  const issue = (u: User) => sessionCookie(signJwt({ sub: u.id, guest: u.isGuest }, d.secret!, nowSec()), SESSION_TTL_SEC);

  /** When the user may rename next (unix ms), or null when free now / always (guests). */
  const renameAt = (u: User) => (!u.isGuest && u.renameUntil && u.renameUntil > (d.now ?? Date.now)() ? u.renameUntil : null);

  const redirectUri = () => new URL('api/auth/google/callback', d.clientUrl).href; // CLIENT_URL ends in "/" (or is origin-only)

  async function route(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const users = d.users, secret = d.secret;
    if (!users || !secret) throw new HttpError(503, 'accounts unavailable');
    const post = req.method === 'POST';
    if ((path === '/api/guest' || path === '/api/logout') && !post) throw new HttpError(405, 'POST only');
    if (path.startsWith('/api/auth/magic/') && !post) throw new HttpError(405, 'POST only');
    if ((path.startsWith('/api/auth/google/') || path === '/api/auth/providers') && req.method !== 'GET') throw new HttpError(405, 'GET only');
    if ((path === '/api/me' || path === '/api/history' || path === '/api/stats/me') && req.method !== 'GET') throw new HttpError(405, 'GET only');
    if (path === '/api/friends' && req.method !== 'GET') throw new HttpError(405, 'GET only');
    if (path === '/api/account/export' && req.method !== 'GET') throw new HttpError(405, 'GET only');
    if (path === '/api/account/delete' && !post) throw new HttpError(405, 'POST only');
    if (path === '/api/profile' && !post) throw new HttpError(405, 'POST only');
    if (FRIEND_POSTS.has(path) && !post) throw new HttpError(405, 'POST only');
    // CSRF (ADR-009): POSTs must be JSON, which a cross-site form cannot send without a CORS preflight.
    if (post && !/^application\/json\s*(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'application/json required');
    const claims = claimsOf(req);
    switch (path) {
      case '/api/guest': {
        const body = await readJson(req);
        const key = (body as { deviceKey?: unknown })?.deviceKey, rawName = (body as { name?: unknown })?.name;
        if (typeof key !== 'string' || !DEVICE_KEY_RE.test(key)) throw new HttpError(400, 'bad deviceKey');
        if (rawName !== undefined && typeof rawName !== 'string') throw new HttpError(400, 'bad name');
        const name = rawName?.trim() || DEFAULT_DISPLAY_NAME;
        if (!NAME_RE.test(name)) throw new HttpError(400, 'bad name');
        // A live session wins over the device key, so a signed-in account is never swapped for a guest row.
        const user = (claims && await users.getUser(claims.sub))
          ?? await users.findOrCreateGuest(createHash('sha256').update(key).digest('hex'), name);
        return reply(res, 200, { user }, issue(user));
      }
      case '/api/me': {
        const user = claims && await users.getUser(claims.sub);
        if (!user) return reply(res, 401, { error: 'not signed in' });
        const stale = nowSec() - claims!.iat > SESSION_TTL_SEC / 2;
        return reply(res, 200, { user, avatarId: user.avatarId ?? null, renameAvailableAt: renameAt(user) }, stale ? issue(user) : undefined);
      }
      case '/api/profile': {
        const me = claims && await users.getUser(claims.sub);
        if (!me) throw new HttpError(401, 'not signed in');
        const body = await readJson(req) as { displayName?: unknown; avatarId?: unknown };
        const { displayName, avatarId } = body ?? {};
        if (displayName === undefined && avatarId === undefined) throw new HttpError(400, 'nothing to change');
        if (avatarId !== undefined && !parseAvatarId(avatarId)) throw new HttpError(400, 'bad avatarId');
        let name: string | undefined;
        if (displayName !== undefined) {
          const n = typeof displayName === 'string' ? displayName.trim() : '';
          if (!NAME_RE.test(n)) throw new HttpError(400, 'bad name');
          if (isProfane(n)) throw new HttpError(400, 'name not allowed');
          if (n !== me.displayName) name = n; // the same name is a no-op: no cooldown, no write
        }
        const now = (d.now ?? Date.now)();
        if (!profileLimit(me.id, now)) throw new HttpError(429, 'too many requests');
        // Guests rename freely (the name is per-device anyway); accounts wait RENAME_COOLDOWN_MS between renames.
        const until = renameAt(me);
        if (name !== undefined && !me.isGuest && until !== null && until > now) return reply(res, 429, { error: 'rename cooldown', until });
        const user = await users.setProfile(me.id, {
          ...(name !== undefined ? { displayName: name } : {}), ...(avatarId !== undefined ? { avatarId: avatarId as string } : {}),
          ...(name !== undefined && !me.isGuest ? { renameUntil: now + RENAME_COOLDOWN_MS } : {}),
        });
        if (!user) throw new HttpError(401, 'not signed in');
        return reply(res, 200, { user, avatarId: user.avatarId ?? null, renameAvailableAt: renameAt(user) });
      }
      case '/api/account/export': {
        const me = claims && await users.getUser(claims.sub);
        if (!claims || !me) throw new HttpError(401, 'not signed in');
        if (!profileLimit(me.id, (d.now ?? Date.now)())) throw new HttpError(429, 'too many requests');
        const data = await users.exportUser(me.id);
        if (!data) throw new HttpError(401, 'not signed in');
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="numerouno-data.json"' });
        return void res.end(JSON.stringify({ exportedAt: new Date((d.now ?? Date.now)()).toISOString(), ...data }, null, 2));
      }
      case '/api/account/delete': {
        const me = claims && await users.getUser(claims.sub);
        if (!claims || !me) throw new HttpError(401, 'not signed in');
        const body = await readJson(req) as { confirm?: unknown };
        if (body?.confirm !== true) throw new HttpError(400, 'confirm required'); // a stray POST must not erase an account
        if (!await users.deleteUser(me.id)) throw new HttpError(401, 'not signed in');
        return reply(res, 200, { ok: true }, sessionCookie('', 0));
      }
      case '/api/history': {
        if (!d.history) throw new HttpError(503, 'history unavailable');
        if (!claims || !await users.getUser(claims.sub)) throw new HttpError(401, 'not signed in');
        const raw = Number(new URL(req.url!, 'http://x').searchParams.get('limit') ?? 50);
        const limit = Math.min(50, Math.max(1, Number.isFinite(raw) ? Math.floor(raw) : 50));
        return reply(res, 200, { matches: await d.history.recent(claims.sub, limit) });
      }
      case '/api/stats/me': {
        if (!d.matches) throw new HttpError(503, 'stats unavailable');
        if (!claims || !await users.getUser(claims.sub)) throw new HttpError(401, 'not signed in');
        return reply(res, 200, { stats: await d.matches.stats(claims.sub) });
      }
      case '/api/friends': case '/api/friends/request': case '/api/friends/accept': case '/api/friends/remove': case '/api/friends/block': case '/api/friends/invite': {
        const f = d.friends;
        if (!f) throw new HttpError(503, 'friends unavailable');
        const meUser = claims && await users.getUser(claims.sub);
        if (!claims || !meUser) throw new HttpError(401, 'not signed in');
        const me = claims.sub;
        if (path === '/api/friends') return reply(res, 200, await f.list(me, d.presence));
        const body = await readJson(req) as { handle?: unknown; userId?: unknown };
        if (path === '/api/friends/request') {
          if (typeof body?.handle !== 'string') throw new HttpError(400, 'bad handle');
          if (!friendLimit(me, (d.now ?? Date.now)())) throw new HttpError(429, 'too many requests');
          const r = await f.request(me, body.handle);
          // A block (either way) looks exactly like an unknown handle.
          if (r === 'unknown') throw new HttpError(404, 'no such user');
          if (r === 'self') throw new HttpError(400, 'that is you');
          return reply(res, 200, { result: r });
        }
        const other = body?.userId;
        if (typeof other !== 'string' || !UUID_RE.test(other)) throw new HttpError(400, 'bad userId');
        if (path === '/api/friends/invite') {
          if (!d.invite) throw new HttpError(503, 'invites unavailable');
          if (!inviteLimit(me, (d.now ?? Date.now)())) throw new HttpError(429, 'too many invites');
          if (!await f.areFriends(me, other)) throw new HttpError(404, 'no such friend');
          const r = d.invite(meUser, other);
          if (r !== 'ok') throw new HttpError(409, r === 'offline' ? 'offline' : 'not in a room');
          return reply(res, 200, { ok: true });
        }
        if (path === '/api/friends/accept') { if (!await f.accept(me, other)) throw new HttpError(404, 'no such request'); }
        else if (path === '/api/friends/remove') await f.remove(me, other);
        else if (!await f.block(me, other)) throw new HttpError(404, 'no such user');
        return reply(res, 200, { ok: true });
      }
      case '/api/auth/magic/request': {
        if (!d.mailer || !d.clientUrl) throw new HttpError(503, 'email sign-in unavailable');
        const email = normalizeEmail((await readJson(req) as { email?: unknown })?.email);
        if (!email) throw new HttpError(400, 'bad email');
        const t = (d.now ?? Date.now)();
        if (!ipLimit(ipOf(req), t)) throw new HttpError(429, 'too many requests');
        // Over the per-email limit: same 200 as success, nothing sent (no enumeration, no mail bombing).
        if (!emailLimit(email, t)) return reply(res, 200, { ok: true });
        const token = randomBytes(32).toString('base64url');
        const requester = claims && await users.getUser(claims.sub);
        await users.createMagicLink(createHash('sha256').update(token).digest('hex'), email, requester?.id ?? null, t + MAGIC_TTL_MS);
        const url = new URL(d.clientUrl); url.searchParams.set('magic', token);
        try { await d.mailer.sendMagicLink(email, url.href); } catch (e) { console.error('magic mail failed', (e as Error).message); }
        return reply(res, 200, { ok: true });
      }
      case '/api/auth/magic/verify': {
        const token = (await readJson(req) as { token?: unknown })?.token;
        const r = typeof token === 'string' && MAGIC_TOKEN_RE.test(token)
          ? await users.redeemMagicLink(createHash('sha256').update(token).digest('hex'), (d.now ?? Date.now)()) : null;
        if (!r) throw new HttpError(400, 'invalid or expired link');
        const { mergedFrom, ...user } = r;
        if (mergedFrom) d.onMerge?.(mergedFrom, user.id);
        return reply(res, 200, { user }, issue(user));
      }
      case '/api/auth/providers': return reply(res, 200, { google: !!(d.google && d.clientUrl), magic: !!(d.mailer && d.clientUrl) });
      case '/api/auth/google/start': {
        if (!d.google || !d.clientUrl) throw new HttpError(503, 'google sign-in unavailable');
        const st: OAuthState = { s: randomBytes(32).toString('base64url'), v: randomBytes(32).toString('base64url'), g: claims?.sub ?? null, exp: nowSec() + OAUTH_TTL_SEC };
        const body = Buffer.from(JSON.stringify(st)).toString('base64url');
        res.writeHead(302, { location: d.google.authUrl(st.s, pkceChallenge(st.v), redirectUri()), 'set-cookie': oauthCookie(`${body}.${mac(body, secret)}`, OAUTH_TTL_SEC), 'cache-control': 'no-store' });
        return void res.end();
      }
      case '/api/auth/google/callback': {
        if (!d.google || !d.clientUrl) throw new HttpError(503, 'google sign-in unavailable');
        const done = (ok: boolean, session?: string) => {
          const url = new URL(d.clientUrl!); url.searchParams.set('login', ok ? 'ok' : 'fail');
          res.writeHead(302, { location: url.href, 'cache-control': 'no-store', 'set-cookie': session ? [session, oauthCookie('', 0)] : [oauthCookie('', 0)] });
          res.end();
        };
        const q = new URL(req.url!, 'http://x').searchParams, code = q.get('code'), state = q.get('state');
        const raw = parseCookies(req.headers.cookie)[OAUTH_COOKIE] ?? '';
        const [body = '', sig = ''] = raw.split('.');
        let st: OAuthState | null = null;
        if (safeEq(sig, mac(body, secret))) try { st = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { /* tampered */ }
        if (!st || typeof st.s !== 'string' || typeof st.v !== 'string' || !(st.exp > nowSec()) || !code || !state || !safeEq(state, st.s)) return done(false);
        try {
          const id = await d.google.exchange(code, st.v, redirectUri());
          const requester = st.g ? await users.getUser(st.g) : null;
          // Sign-in is for whoever holds the session now; fall back to the one that started the flow.
          const { mergedFrom, ...user } = await users.signInGoogle(id, ((claims && await users.getUser(claims.sub)) || requester)?.id ?? null);
          if (mergedFrom) d.onMerge?.(mergedFrom, user.id);
          return done(true, issue(user));
        } catch (e) {
          console.error('google sign-in failed', (e as Error).message);
          return done(false);
        }
      }
      case '/api/logout': return reply(res, 200, { ok: true }, sessionCookie('', 0));
      default: throw new HttpError(404, 'not found');
    }
  }

  return {
    http(req, res) {
      const path = (req.url ?? '').split('?')[0]!;
      if (!path.startsWith('/api/')) return false;
      route(req, res, path).catch((e: unknown) => {
        if (res.headersSent) return void res.destroy();
        if (e instanceof HttpError) {
          if (e.status === 413) res.setHeader('connection', 'close'); // the unread rest of the body dies with the socket
          return reply(res, e.status, { error: e.message });
        }
        console.error('api error', path, (e as Error).message); // ponytail: unthrottled; rate-limit if it floods
        reply(res, 500, { error: 'internal' });
      });
      return true;
    },
    userIdOf: (req) => claimsOf(req)?.sub ?? null,
  };
}

/** Reads a JSON body of at most MAX_BODY_BYTES. */
function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { req.removeAllListeners('data'); req.pause(); reject(new HttpError(413, 'body too large')); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'bad JSON')); }
    });
    req.on('error', reject);
  });
}
