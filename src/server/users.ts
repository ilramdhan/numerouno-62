// Users repository (M3-E1-S01, ADR-009): guest find-or-create by device key, lookup by id.
// Postgres in production, in-memory for unit tests and nothing else.
import { randomBytes, randomUUID } from 'node:crypto';
import type { Sql } from './db';

/** The public slice of a `users` row. */
export interface User { id: string; displayName: string; isGuest: boolean }

/** Storage for users. `deviceKeyHash` is the SHA-256 of the client's device key (the raw key is never stored). */
export interface Users {
  /** The guest row for this device key, created with `displayName` and a fresh handle if absent. Idempotent. */
  findOrCreateGuest(deviceKeyHash: string, displayName: string): Promise<User>;
  /** The user with this id, or null. */
  getUser(id: string): Promise<User | null>;
  /** Stores a magic-link token by its SHA-256 `tokenHash`. `userId` is the requesting guest to upgrade, if any. */
  createMagicLink(tokenHash: string, email: string, userId: string | null, expiresAtMs: number): Promise<void>;
  /**
   * Atomically consumes the token (single use, unexpired at `nowMs`) and returns the user to sign in, or null when the
   * token is unknown, used or expired. Existing `magic_link` identity for the email: that user. Otherwise the requesting
   * guest is upgraded (same id, is_guest=false) or, with no requester, a new non-guest user is created.
   */
  redeemMagicLink(tokenHash: string, nowMs: number): Promise<User | null>;
}

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

// ponytail: 40 random bits; a handle collision (~1 in a million at 1M guests) surfaces as a 500 on that one call.
// Retry on unique_violation if it ever shows up in logs.
/** A random guest handle, `tamu-` + 8 base32 chars. */
export function guestHandle(bytes: Uint8Array = randomBytes(5)): string {
  let n = 0n;
  for (const b of bytes.subarray(0, 5)) n = (n << 8n) | BigInt(b);
  let s = '';
  for (let i = 0; i < 8; i++, n >>= 5n) s = BASE32[Number(n & 31n)] + s;
  return `tamu-${s}`;
}

const DEFAULT_NAME = 'Player';
type Row = { id: string; display_name: string; is_guest: boolean };
const toUser = (r: Row): User => ({ id: r.id, displayName: r.display_name, isGuest: r.is_guest });

/** Postgres-backed users. */
export function pgUsers(sql: Sql): Users {
  return {
    async findOrCreateGuest(key, displayName) {
      // The no-op DO UPDATE makes RETURNING yield the existing row on conflict, in one race-free statement.
      const [r] = await sql<Row[]>`
        INSERT INTO users (handle, display_name, is_guest, guest_device_key)
        VALUES (${guestHandle()}, ${displayName}, true, ${key})
        ON CONFLICT (guest_device_key) DO UPDATE SET guest_device_key = EXCLUDED.guest_device_key
        RETURNING id, display_name, is_guest`;
      return toUser(r!);
    },
    async getUser(id) {
      const [r] = await sql<Row[]>`SELECT id, display_name, is_guest FROM users WHERE id = ${id}`;
      return r ? toUser(r) : null;
    },
    async createMagicLink(hash, email, userId, expiresAtMs) {
      await sql`INSERT INTO magic_link_tokens (token_hash, email, user_id, expires_at) VALUES (${hash}, ${email}, ${userId}, ${new Date(expiresAtMs)})`;
    },
    async redeemMagicLink(hash, nowMs) {
      return sql.begin(async (tx) => {
        const now = new Date(nowMs);
        const [t] = await tx<{ email: string; user_id: string | null }[]>`
          UPDATE magic_link_tokens SET consumed_at = ${now}
          WHERE token_hash = ${hash} AND consumed_at IS NULL AND expires_at > ${now}
          RETURNING email, user_id`;
        if (!t) return null;
        // Existing account for this email: sign into it. ponytail: a different requesting guest is merged by M3-E1-S04; until then it is left as is.
        const [ex] = await tx<Row[]>`
          SELECT u.id, u.display_name, u.is_guest FROM auth_identities i JOIN users u ON u.id = i.user_id
          WHERE i.provider = 'magic_link' AND i.provider_subject = ${t.email}`;
        if (ex) return toUser(ex);
        let [u] = t.user_id ? await tx<Row[]>`UPDATE users SET is_guest = false WHERE id = ${t.user_id} RETURNING id, display_name, is_guest` : [];
        u ??= (await tx<Row[]>`
          INSERT INTO users (handle, display_name, is_guest) VALUES (${guestHandle()}, ${DEFAULT_NAME}, false)
          RETURNING id, display_name, is_guest`)[0]!;
        await tx`INSERT INTO auth_identities (user_id, provider, provider_subject, email) VALUES (${u.id}, 'magic_link', ${t.email}, ${t.email})`;
        return toUser(u);
      });
    },
  };
}

type Tok = { email: string; userId: string | null; expiresAt: number; consumed: boolean };

/** In-memory users, for tests. */
export function memoryUsers(): Users {
  const byId = new Map<string, User>(), byKey = new Map<string, string>();
  const toks = new Map<string, Tok>(), idents = new Map<string, string>(); // email -> user id
  return {
    async findOrCreateGuest(key, displayName) {
      let id = byKey.get(key);
      if (!id) { id = randomUUID(); byKey.set(key, id); byId.set(id, { id, displayName, isGuest: true }); }
      return { ...byId.get(id)! };
    },
    async getUser(id) { const u = byId.get(id); return u ? { ...u } : null; },
    async createMagicLink(hash, email, userId, expiresAt) { toks.set(hash, { email, userId, expiresAt, consumed: false }); },
    async redeemMagicLink(hash, now) {
      const t = toks.get(hash);
      if (!t || t.consumed || t.expiresAt <= now) return null;
      t.consumed = true;
      const exId = idents.get(t.email);
      if (exId) return { ...byId.get(exId)! };
      let u = t.userId ? byId.get(t.userId) : undefined;
      if (u) u.isGuest = false;
      else { u = { id: randomUUID(), displayName: DEFAULT_NAME, isGuest: false }; byId.set(u.id, u); }
      idents.set(t.email, u.id);
      return { ...u };
    },
  };
}
