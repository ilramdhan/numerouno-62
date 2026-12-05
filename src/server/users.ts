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
  };
}

/** In-memory users, for tests. */
export function memoryUsers(): Users {
  const byId = new Map<string, User>(), byKey = new Map<string, string>();
  return {
    async findOrCreateGuest(key, displayName) {
      let id = byKey.get(key);
      if (!id) { id = randomUUID(); byKey.set(key, id); byId.set(id, { id, displayName, isGuest: true }); }
      return { ...byId.get(id)! };
    },
    async getUser(id) { const u = byId.get(id); return u ? { ...u } : null; },
  };
}
