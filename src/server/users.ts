// Users repository (M3-E1-S01, ADR-009): guest find-or-create by device key, lookup by id.
// Postgres in production, in-memory for unit tests and nothing else.
import { randomBytes, randomUUID } from 'node:crypto';
import type { Sql } from './db';

/** The public slice of a `users` row. */
export interface User { id: string; displayName: string; isGuest: boolean; avatarId?: string | null; /** Unix ms before which a non-guest cannot rename; null/absent = free. */ renameUntil?: number | null }

/** Storage for users. `deviceKeyHash` is the SHA-256 of the client's device key (the raw key is never stored). */
export interface Users {
  /** The guest row for this device key, created with `displayName` and a fresh handle if absent. Idempotent. */
  findOrCreateGuest(deviceKeyHash: string, displayName: string): Promise<User>;
  /** The user with this id, or null. */
  getUser(id: string): Promise<User | null>;
  /** Updates the given fields (M3-E5-S02); `renameUntil` (ms) sets the rename cooldown. Returns the updated user, or null when missing. */
  setProfile(id: string, p: { displayName?: string; avatarId?: string; renameUntil?: number }): Promise<User | null>;
  /** Stores a magic-link token by its SHA-256 `tokenHash`. `userId` is the requesting guest to upgrade, if any. */
  createMagicLink(tokenHash: string, email: string, userId: string | null, expiresAtMs: number): Promise<void>;
  /**
   * Atomically consumes the token (single use, unexpired at `nowMs`) and returns the user to sign in, or null when the
   * token is unknown, used or expired. Existing `magic_link` identity for the email: that user. Otherwise the requesting
   * guest is upgraded (same id, is_guest=false) or, with no requester, a new non-guest user is created.
   */
  redeemMagicLink(tokenHash: string, nowMs: number): Promise<Redeemed | null>;
  /**
   * Merges guest `guestId` into `targetId` in one transaction (M3-E1-S04, ADR-009): match seats, summed mode stats,
   * friendships, magic-link tokens and identities move to the target, then the guest row is deleted. No-op (false) when
   * the ids are equal, either user is missing, or the source is not a guest. Used by magic-link and Google sign-in.
   */
  mergeGuestInto(guestId: string, targetId: string): Promise<boolean>;
  /**
   * Signs in a Google identity (M3-E1-S03). Identity (google, subject) exists: that user. Else, with a verified email
   * matching a magic_link identity: that account, and the google identity is added to it. Else the requesting guest is
   * upgraded in place (or a new non-guest user is created) and gets the identity. The requesting guest is merged into
   * an existing account exactly as in redeemMagicLink (`mergedFrom`).
   */
  signInGoogle(g: { subject: string; email: string | null; emailVerified: boolean }, requesterId: string | null): Promise<Redeemed>;
  /**
   * Everything stored about the user (M4-E5-S01, PDP Law / GDPR access + portability): profile, sign-in identities (email),
   * stats, friendships (the other side as a display name only) and finished matches. Null when the user is missing.
   * Never includes the device-key hash, token hashes or other players' ids.
   */
  exportUser(id: string): Promise<UserExport | null>;
  /**
   * Erases the account (M4-E5-S01): the user row and, by FK cascade, identities, tokens, friendships and stats.
   * Match seats keep the match but lose the user (user_id SET NULL). False when the user does not exist.
   */
  deleteUser(id: string): Promise<boolean>;
}

/** The JSON a user downloads from `GET /api/account/export`. */
export interface UserExport {
  profile: { id: string; handle: string | null; displayName: string; avatarId: string | null; isGuest: boolean; createdAt: string | null };
  identities: { provider: string; email: string | null }[];
  stats: { ruleMode: string; season: string | null; games: number; wins: number; mercyDealt: number; mercySuffered: number }[];
  friends: { displayName: string; status: string }[];
  matches: { matchId: string; mode: string; ranked: boolean; placement: number | null; score: number; endedAt: string | null }[];
}

/** The user a magic link signs in; `mergedFrom` = the requesting guest that was merged into it (its id is gone). */
export type Redeemed = User & { mergedFrom?: string };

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
type Row = { id: string; display_name: string; is_guest: boolean; avatar_id?: string | null; rename_cooldown_until?: Date | null };
const toUser = (r: Row): User => ({ id: r.id, displayName: r.display_name, isGuest: r.is_guest, avatarId: r.avatar_id ?? null, renameUntil: r.rename_cooldown_until?.getTime() ?? null });

/** The merge body; runs inside the caller's transaction so redeem + merge commit together. */
async function mergeTx(tx: Sql, g: string, t: string): Promise<boolean> {
  if (g === t) return false;
  // Lock both rows in id order: two merges touching the same pair cannot deadlock.
  const rows = await tx<{ id: string; is_guest: boolean }[]>`SELECT id, is_guest FROM users WHERE id IN (${g}, ${t}) ORDER BY id FOR UPDATE`;
  if (rows.length !== 2 || !rows.find(r => r.id === g)!.is_guest) return false;
  await tx`UPDATE match_players SET user_id = ${t} WHERE user_id = ${g}`;
  await tx`
    INSERT INTO mode_stats (user_id, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum, ranked_games, ranked_wins, ranked_placement_sum)
    SELECT ${t}::uuid, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum, ranked_games, ranked_wins, ranked_placement_sum
    FROM mode_stats WHERE user_id = ${g}
    ON CONFLICT (user_id, rule_mode, season_id) DO UPDATE SET
      games = mode_stats.games + EXCLUDED.games, wins = mode_stats.wins + EXCLUDED.wins,
      mercy_dealt = mode_stats.mercy_dealt + EXCLUDED.mercy_dealt, mercy_suffered = mode_stats.mercy_suffered + EXCLUDED.mercy_suffered,
      largest_stack_survived = GREATEST(mode_stats.largest_stack_survived, EXCLUDED.largest_stack_survived),
      placement_sum = mode_stats.placement_sum + EXCLUDED.placement_sum,
      ranked_games = mode_stats.ranked_games + EXCLUDED.ranked_games, ranked_wins = mode_stats.ranked_wins + EXCLUDED.ranked_wins,
      ranked_placement_sum = mode_stats.ranked_placement_sum + EXCLUDED.ranked_placement_sum`;
  await tx`DELETE FROM mode_stats WHERE user_id = ${g}`;
  // Re-key to (least, greatest); guest<->target is dropped; on a clash the stronger status (blocked > accepted > pending) wins with its requester.
  await tx`
    INSERT INTO friendships (user_a, user_b, status, requested_by, created_at)
    SELECT LEAST(${t}::uuid, o), GREATEST(${t}::uuid, o), status, CASE WHEN requested_by = ${g} THEN ${t}::uuid ELSE requested_by END, created_at
    FROM (SELECT CASE WHEN user_a = ${g} THEN user_b ELSE user_a END AS o, status, requested_by, created_at
          FROM friendships WHERE user_a = ${g} OR user_b = ${g}) f
    WHERE o <> ${t}::uuid
    ON CONFLICT (user_a, user_b) DO UPDATE SET status = EXCLUDED.status, requested_by = EXCLUDED.requested_by
    WHERE array_position(ARRAY['pending','accepted','blocked'], EXCLUDED.status) > array_position(ARRAY['pending','accepted','blocked'], friendships.status)`;
  await tx`DELETE FROM friendships WHERE user_a = ${g} OR user_b = ${g}`;
  await tx`UPDATE magic_link_tokens SET user_id = ${t} WHERE user_id = ${g}`;
  await tx`UPDATE auth_identities SET user_id = ${t} WHERE user_id = ${g}`;
  // Everything referencing the guest has moved, so the CASCADE / SET NULL FKs have nothing left to drop. The device key goes with the row.
  await tx`DELETE FROM users WHERE id = ${g}`;
  return true;
}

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
      const [r] = await sql<Row[]>`SELECT id, display_name, is_guest, avatar_id, rename_cooldown_until FROM users WHERE id = ${id}`;
      return r ? toUser(r) : null;
    },
    async setProfile(id, p) {
      const [r] = await sql<Row[]>`
        UPDATE users SET display_name = COALESCE(${p.displayName ?? null}, display_name), avatar_id = COALESCE(${p.avatarId ?? null}, avatar_id),
          rename_cooldown_until = COALESCE(${p.renameUntil === undefined ? null : new Date(p.renameUntil)}, rename_cooldown_until)
        WHERE id = ${id} RETURNING id, display_name, is_guest, avatar_id, rename_cooldown_until`;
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
        // Existing account for this email: sign into it, merging the requesting guest (if it is one) into it.
        const [ex] = await tx<Row[]>`
          SELECT u.id, u.display_name, u.is_guest FROM auth_identities i JOIN users u ON u.id = i.user_id
          WHERE i.provider = 'magic_link' AND i.provider_subject = ${t.email}`;
        if (ex) return t.user_id && await mergeTx(tx as unknown as Sql, t.user_id, ex.id) ? { ...toUser(ex), mergedFrom: t.user_id } : toUser(ex);
        let [u] = t.user_id ? await tx<Row[]>`UPDATE users SET is_guest = false WHERE id = ${t.user_id} RETURNING id, display_name, is_guest` : [];
        u ??= (await tx<Row[]>`
          INSERT INTO users (handle, display_name, is_guest) VALUES (${guestHandle()}, ${DEFAULT_NAME}, false)
          RETURNING id, display_name, is_guest`)[0]!;
        await tx`INSERT INTO auth_identities (user_id, provider, provider_subject, email) VALUES (${u.id}, 'magic_link', ${t.email}, ${t.email})`;
        return toUser(u);
      });
    },
    mergeGuestInto: (g, t) => sql.begin(tx => mergeTx(tx as unknown as Sql, g, t)),
    async signInGoogle(g, requesterId) {
      const once = () => sql.begin(async (tx) => {
        let [ex] = await tx<Row[]>`
          SELECT u.id, u.display_name, u.is_guest FROM auth_identities i JOIN users u ON u.id = i.user_id
          WHERE i.provider = 'google' AND i.provider_subject = ${g.subject}`;
        let link = false;
        if (!ex && g.emailVerified && g.email) {
          [ex] = await tx<Row[]>`
            SELECT u.id, u.display_name, u.is_guest FROM auth_identities i JOIN users u ON u.id = i.user_id
            WHERE i.provider = 'magic_link' AND i.provider_subject = ${g.email}`;
          link = !!ex;
        }
        if (ex) {
          const merged = requesterId && await mergeTx(tx as unknown as Sql, requesterId, ex.id);
          if (link) await tx`INSERT INTO auth_identities (user_id, provider, provider_subject, email) VALUES (${ex.id}, 'google', ${g.subject}, ${g.email})`;
          return merged ? { ...toUser(ex), mergedFrom: requesterId! } : toUser(ex);
        }
        let [u] = requesterId ? await tx<Row[]>`UPDATE users SET is_guest = false WHERE id = ${requesterId} RETURNING id, display_name, is_guest` : [];
        u ??= (await tx<Row[]>`
          INSERT INTO users (handle, display_name, is_guest) VALUES (${guestHandle()}, ${DEFAULT_NAME}, false)
          RETURNING id, display_name, is_guest`)[0]!;
        await tx`INSERT INTO auth_identities (user_id, provider, provider_subject, email) VALUES (${u.id}, 'google', ${g.subject}, ${g.email})`;
        return toUser(u);
      });
      try { return await once(); } catch (e) {
        if ((e as { code?: string }).code !== '23505') throw e;
        return once(); // a concurrent sign-in created the identity first: the retry reads it
      }
    },
    async exportUser(id) {
      const [u] = await sql<{ id: string; handle: string; display_name: string; avatar_id: string | null; is_guest: boolean; created_at: Date }[]>`
        SELECT id, handle::text AS handle, display_name, avatar_id, is_guest, created_at FROM users WHERE id = ${id}`;
      if (!u) return null;
      const ids = await sql<{ provider: string; email: string | null }[]>`SELECT provider, email FROM auth_identities WHERE user_id = ${id} ORDER BY provider`;
      const st = await sql<{ rule_mode: string; season_id: string | null; games: number; wins: number; mercy_dealt: number; mercy_suffered: number }[]>`
        SELECT rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered FROM mode_stats WHERE user_id = ${id} ORDER BY rule_mode, season_id`;
      const fr = await sql<{ display_name: string; status: string }[]>`
        SELECT o.display_name, f.status FROM friendships f JOIN users o ON o.id = CASE WHEN f.user_a = ${id} THEN f.user_b ELSE f.user_a END
        WHERE f.user_a = ${id} OR f.user_b = ${id} ORDER BY o.display_name`;
      const ms = await sql<{ id: string; rule_mode: string; ranked: boolean; placement: number | null; score: number; ended_at: Date | null }[]>`
        SELECT m.id, m.rule_mode, m.ranked, mp.placement, mp.score, m.ended_at FROM match_players mp JOIN matches m ON m.id = mp.match_id
        WHERE mp.user_id = ${id} ORDER BY m.started_at DESC`;
      return {
        profile: { id: u.id, handle: u.handle, displayName: u.display_name, avatarId: u.avatar_id, isGuest: u.is_guest, createdAt: u.created_at.toISOString() },
        identities: ids.map(i => ({ provider: i.provider, email: i.email })),
        stats: st.map(r => ({ ruleMode: r.rule_mode, season: r.season_id, games: r.games, wins: r.wins, mercyDealt: r.mercy_dealt, mercySuffered: r.mercy_suffered })),
        friends: fr.map(f => ({ displayName: f.display_name, status: f.status })),
        matches: ms.map(m => ({ matchId: m.id, mode: m.rule_mode, ranked: m.ranked, placement: m.placement, score: m.score, endedAt: m.ended_at?.toISOString() ?? null })),
      };
    },
    async deleteUser(id) {
      const r = await sql`DELETE FROM users WHERE id = ${id}`;
      return r.count > 0;
    },
  };
}

type Tok = { email: string; userId: string | null; expiresAt: number; consumed: boolean };

/** Rows of the tables a merge touches that the memory repo otherwise has no use for; tests seed and inspect them. */
export interface MemoryTables {
  matchPlayers: { matchId: string; seat: number; userId: string | null }[];
  modeStats: { userId: string; ruleMode: string; seasonId: string | null; games: number; wins: number; mercyDealt: number; mercySuffered: number; largestStackSurvived: number; placementSum: number }[];
  /** userA < userB, as in Postgres. */
  friendships: { userA: string; userB: string; status: 'pending' | 'accepted' | 'blocked'; requestedBy: string }[];
}
const RANK = { pending: 0, accepted: 1, blocked: 2 } as const;

/** In-memory users, for tests. `tables` holds the merge-only tables; `identities` maps email -> user id. */
export function memoryUsers(): Users & { tables: MemoryTables; identities: Map<string, string>; profile(id: string): { id: string; handle: string; displayName: string } | null; byHandle(h: string): { id: string; handle: string; displayName: string } | null } {
  const byId = new Map<string, User>(), byKey = new Map<string, string>(), handles = new Map<string, string>(); // handles: lazy, friends tests only
  const toks = new Map<string, Tok>(), idents = new Map<string, string>(); // email -> user id
  const gids = new Map<string, string>(); // google subject -> user id
  const tables: MemoryTables = { matchPlayers: [], modeStats: [], friendships: [] };
  const merge = (g: string, t: string): boolean => {
    if (g === t || !byId.get(g)?.isGuest || !byId.has(t)) return false;
    for (const p of tables.matchPlayers) if (p.userId === g) p.userId = t;
    for (const s of tables.modeStats.filter(s => s.userId === g)) {
      const into = tables.modeStats.find(x => x.userId === t && x.ruleMode === s.ruleMode && x.seasonId === s.seasonId);
      if (!into) { s.userId = t; continue; }
      into.games += s.games; into.wins += s.wins; into.mercyDealt += s.mercyDealt; into.mercySuffered += s.mercySuffered;
      into.largestStackSurvived = Math.max(into.largestStackSurvived, s.largestStackSurvived); into.placementSum += s.placementSum;
      tables.modeStats.splice(tables.modeStats.indexOf(s), 1);
    }
    for (const f of tables.friendships.filter(f => f.userA === g || f.userB === g)) {
      tables.friendships.splice(tables.friendships.indexOf(f), 1);
      const o = f.userA === g ? f.userB : f.userA;
      if (o === t) continue;
      const moved = { userA: t < o ? t : o, userB: t < o ? o : t, status: f.status, requestedBy: f.requestedBy === g ? t : f.requestedBy };
      const ex = tables.friendships.find(x => x.userA === moved.userA && x.userB === moved.userB);
      if (!ex) tables.friendships.push(moved);
      else if (RANK[moved.status] > RANK[ex.status]) Object.assign(ex, moved);
    }
    for (const k of toks.values()) if (k.userId === g) k.userId = t;
    for (const [e, id] of idents) if (id === g) idents.set(e, t);
    for (const [e, id] of gids) if (id === g) gids.set(e, t);
    for (const [k, id] of byKey) if (id === g) byKey.delete(k);
    byId.delete(g);
    return true;
  };
  const profile = (id: string) => {
    const u = byId.get(id);
    if (!u) return null;
    if (!handles.has(id)) handles.set(id, guestHandle());
    return { id, handle: handles.get(id)!, displayName: u.displayName };
  };
  return {
    tables, identities: idents, profile,
    byHandle: (h) => { for (const id of byId.keys()) if (profile(id)!.handle.toLowerCase() === h.toLowerCase()) return profile(id); return null; },
    async mergeGuestInto(g, t) { return merge(g, t); },
    async signInGoogle(g, req) {
      let exId = gids.get(g.subject), link = false;
      if (!exId && g.emailVerified && g.email) { exId = idents.get(g.email); link = !!exId; }
      if (exId) {
        const merged = req && merge(req, exId);
        if (link) gids.set(g.subject, exId);
        return merged ? { ...byId.get(exId)!, mergedFrom: req! } : { ...byId.get(exId)! };
      }
      let u = req ? byId.get(req) : undefined;
      if (u) u.isGuest = false;
      else { u = { id: randomUUID(), displayName: DEFAULT_NAME, isGuest: false }; byId.set(u.id, u); }
      gids.set(g.subject, u.id);
      return { ...u };
    },
    async findOrCreateGuest(key, displayName) {
      let id = byKey.get(key);
      if (!id) { id = randomUUID(); byKey.set(key, id); byId.set(id, { id, displayName, isGuest: true }); }
      return { ...byId.get(id)! };
    },
    async getUser(id) { const u = byId.get(id); return u ? { ...u } : null; },
    async setProfile(id, p) {
      const u = byId.get(id);
      if (!u) return null;
      if (p.displayName !== undefined) u.displayName = p.displayName;
      if (p.avatarId !== undefined) u.avatarId = p.avatarId;
      if (p.renameUntil !== undefined) u.renameUntil = p.renameUntil;
      return { ...u };
    },
    async exportUser(id) {
      const u = byId.get(id);
      if (!u) return null;
      return {
        profile: { id, handle: handles.get(id) ?? null, displayName: u.displayName, avatarId: u.avatarId ?? null, isGuest: u.isGuest, createdAt: null },
        identities: [...idents].filter(([, i]) => i === id).map(([email]): { provider: string; email: string | null } => ({ provider: 'magic_link', email })).concat([...gids].filter(([, i]) => i === id).map(() => ({ provider: 'google', email: null }))),
        stats: tables.modeStats.filter(x => x.userId === id).map(x => ({ ruleMode: x.ruleMode, season: x.seasonId, games: x.games, wins: x.wins, mercyDealt: x.mercyDealt, mercySuffered: x.mercySuffered })),
        friends: tables.friendships.filter(f => f.userA === id || f.userB === id).map(f => ({ displayName: byId.get(f.userA === id ? f.userB : f.userA)?.displayName ?? '', status: f.status })),
        matches: tables.matchPlayers.filter(p => p.userId === id).map(p => ({ matchId: p.matchId, mode: '', ranked: false, placement: null, score: 0, endedAt: null })),
      };
    },
    async deleteUser(id) {
      if (!byId.delete(id)) return false;
      for (const [k, v] of byKey) if (v === id) byKey.delete(k);
      for (const m of [idents, gids]) for (const [k, v] of m) if (v === id) m.delete(k);
      for (const [k, t] of toks) if (t.userId === id) toks.delete(k);
      tables.modeStats = tables.modeStats.filter(x => x.userId !== id);
      tables.friendships = tables.friendships.filter(f => f.userA !== id && f.userB !== id);
      for (const p of tables.matchPlayers) if (p.userId === id) p.userId = null;
      return true;
    },
    async createMagicLink(hash, email, userId, expiresAt) { toks.set(hash, { email, userId, expiresAt, consumed: false }); },
    async redeemMagicLink(hash, now) {
      const t = toks.get(hash);
      if (!t || t.consumed || t.expiresAt <= now) return null;
      t.consumed = true;
      const exId = idents.get(t.email);
      const req = t.userId; // read before merge re-points this token too
      if (exId) return req && merge(req, exId) ? { ...byId.get(exId)!, mergedFrom: req } : { ...byId.get(exId)! };
      let u = t.userId ? byId.get(t.userId) : undefined;
      if (u) u.isGuest = false;
      else { u = { id: randomUUID(), displayName: DEFAULT_NAME, isGuest: false }; byId.set(u.id, u); }
      idents.set(t.email, u.id);
      return { ...u };
    },
  };
}
