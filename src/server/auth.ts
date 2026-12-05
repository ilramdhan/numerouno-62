// Guest sessions (M3-E1-S01, ADR-009): HS256 JWT in an httpOnly cookie, node:crypto only, and the /api/* routes.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MAX_NAME_LENGTH } from '@numerouno/protocol';
import type { User, Users } from './users';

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

export interface AuthDeps {
  /** Null (with secret null) = persistence off: /api/* answers 503 and every socket is anonymous. */
  users: Users | null;
  secret: string | null;
  /** Milliseconds clock; defaults to Date.now. */
  now?: () => number;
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
  const issue = (u: User) => sessionCookie(signJwt({ sub: u.id, guest: u.isGuest }, d.secret!, nowSec()), SESSION_TTL_SEC);

  async function route(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const users = d.users, secret = d.secret;
    if (!users || !secret) throw new HttpError(503, 'accounts unavailable');
    const post = req.method === 'POST';
    if ((path === '/api/guest' || path === '/api/logout') && !post) throw new HttpError(405, 'POST only');
    if (path === '/api/me' && req.method !== 'GET') throw new HttpError(405, 'GET only');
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
        return reply(res, 200, { user }, stale ? issue(user) : undefined);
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
