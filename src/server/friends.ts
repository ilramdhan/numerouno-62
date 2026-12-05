// Friends (M3-E3-S01, PRD §3): request/accept/block over `friendships` (user_a < user_b) + in-memory presence (ADR-007).
// One rules implementation (`friendsOver`) on a tiny row store; Postgres and memory differ only in the store.
import type { ServerMessage } from '@numerouno/protocol';
import type { Sql } from './db';

export type FriendStatus = 'pending' | 'accepted' | 'blocked';
export interface Profile { id: string; handle: string; displayName: string }
export interface Presence { online: boolean; inGame: boolean }
export interface FriendRow { status: FriendStatus; requestedBy: string }
/** A friend as listed; `online`/`inGame` only on accepted friends. */
export type FriendEntry = Profile & Partial<Presence>;
export interface FriendList { handle: string; friends: FriendEntry[]; incoming: Profile[]; outgoing: Profile[]; blocked: Profile[] }
/** `already` = already friends or already requested by me; `unknown` also covers a block either way (no leak). */
export type RequestResult = 'pending' | 'accepted' | 'self' | 'unknown' | 'already';

export interface Friends {
  request(from: string, toHandle: string): Promise<RequestResult>;
  /** Accepts a pending request `other` sent to `me`. False when there is none. */
  accept(me: string, other: string): Promise<boolean>;
  /** Declines, cancels or unfriends (deletes the row). Un-blocks only when `me` is the blocker. */
  remove(me: string, other: string): Promise<void>;
  /** Blocks `other` (replacing any friendship/request). No-op when `other` already blocked `me`. False for self/unknown. */
  block(me: string, other: string): Promise<boolean>;
  /** `presence` decorates accepted friends only; blocked users never get it. */
  /** True only for an accepted friendship (pending/blocked/none = false). */
  areFriends(a: string, b: string): Promise<boolean>;
  list(me: string, presence?: (id: string) => Presence): Promise<FriendList | null>;
}

/** Row store: ids may come in any order, the store orders them. */
export interface FriendStore {
  byHandle(handle: string): Promise<Profile | null>;
  profile(id: string): Promise<Profile | null>;
  get(a: string, b: string): Promise<FriendRow | null>;
  /** Upsert. */
  put(a: string, b: string, row: FriendRow): Promise<void>;
  del(a: string, b: string): Promise<void>;
  /** Every row touching `me` with the other side's profile. */
  rows(me: string): Promise<(FriendRow & Profile)[]>;
}

export function friendsOver(s: FriendStore): Friends {
  return {
    async request(from, raw) {
      const handle = raw.trim().replace(/^@/, '');
      const to = handle && handle.length <= 64 ? await s.byHandle(handle) : null;
      if (!to) return 'unknown';
      if (to.id === from) return 'self';
      const row = await s.get(from, to.id);
      if (row?.status === 'blocked') return 'unknown';
      if (row?.status === 'accepted') return 'already';
      if (row) { // pending
        if (row.requestedBy === from) return 'already';
        await s.put(from, to.id, { status: 'accepted', requestedBy: row.requestedBy });
        return 'accepted';
      }
      await s.put(from, to.id, { status: 'pending', requestedBy: from });
      return 'pending';
    },
    async accept(me, other) {
      const row = await s.get(me, other);
      if (row?.status !== 'pending' || row.requestedBy !== other) return false;
      await s.put(me, other, { status: 'accepted', requestedBy: other });
      return true;
    },
    async remove(me, other) {
      const row = await s.get(me, other);
      if (row && (row.status !== 'blocked' || row.requestedBy === me)) await s.del(me, other);
    },
    async block(me, other) {
      if (me === other || !await s.profile(other)) return false;
      const row = await s.get(me, other);
      if (row?.status === 'blocked' && row.requestedBy !== me) return true; // theirs stays theirs
      await s.put(me, other, { status: 'blocked', requestedBy: me });
      return true;
    },
    async areFriends(a, b) { return (await s.get(a, b))?.status === 'accepted'; },
    async list(me, presence) {
      const self = await s.profile(me);
      if (!self) return null;
      const out: FriendList = { handle: self.handle, friends: [], incoming: [], outgoing: [], blocked: [] };
      for (const { status, requestedBy, ...p } of await s.rows(me)) {
        if (status === 'blocked') { if (requestedBy === me) out.blocked.push(p); } // blocked by them: invisible
        else if (status === 'pending') (requestedBy === me ? out.outgoing : out.incoming).push(p);
        else out.friends.push(presence ? { ...p, ...presence(p.id) } : p);
      }
      for (const l of [out.friends, out.incoming, out.outgoing, out.blocked]) l.sort((x, y) => x.displayName.localeCompare(y.displayName));
      return out;
    },
  };
}

const order = (a: string, b: string) => (a < b ? [a, b] as const : [b, a] as const);

/** Postgres store. ponytail: read-then-write without a lock; two simultaneous opposite requests can both land as pending
 * (last writer's requested_by wins). Wrap in a transaction with FOR UPDATE if that ever shows up. */
export function pgFriends(sql: Sql): Friends {
  const one = async (q: Promise<Profile[]>) => (await q)[0] ?? null;
  return friendsOver({
    byHandle: (h) => one(sql<Profile[]>`SELECT id, handle, display_name AS "displayName" FROM users WHERE handle = ${h}`),
    profile: (id) => one(sql<Profile[]>`SELECT id, handle, display_name AS "displayName" FROM users WHERE id = ${id}`),
    async get(x, y) {
      const [a, b] = order(x, y);
      const [r] = await sql<{ status: FriendStatus; requestedBy: string }[]>`SELECT status, requested_by AS "requestedBy" FROM friendships WHERE user_a = ${a}::uuid AND user_b = ${b}::uuid`;
      return r ?? null;
    },
    async put(x, y, r) {
      const [a, b] = order(x, y);
      await sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (${a}::uuid, ${b}::uuid, ${r.status}, ${r.requestedBy}::uuid)
        ON CONFLICT (user_a, user_b) DO UPDATE SET status = EXCLUDED.status, requested_by = EXCLUDED.requested_by`;
    },
    async del(x, y) { const [a, b] = order(x, y); await sql`DELETE FROM friendships WHERE user_a = ${a}::uuid AND user_b = ${b}::uuid`; },
    rows: (me) => sql<(FriendRow & Profile)[]>`
      SELECT u.id, u.handle, u.display_name AS "displayName", f.status, f.requested_by AS "requestedBy"
      FROM friendships f JOIN users u ON u.id = CASE WHEN f.user_a = ${me}::uuid THEN f.user_b ELSE f.user_a END
      WHERE f.user_a = ${me}::uuid OR f.user_b = ${me}::uuid`,
  });
}

/** What the memory store needs from `memoryUsers()`. */
export interface MemoryDirectory {
  tables: { friendships: { userA: string; userB: string; status: FriendStatus; requestedBy: string }[] };
  profile(id: string): Profile | null;
  byHandle(handle: string): Profile | null;
}

/** In-memory friends over `memoryUsers()`' friendships table, so merge tests see the same rows. */
export function memoryFriends(dir: MemoryDirectory): Friends {
  const find = (x: string, y: string) => { const [a, b] = order(x, y); return dir.tables.friendships.find(f => f.userA === a && f.userB === b); };
  return friendsOver({
    byHandle: async (h) => dir.byHandle(h),
    profile: async (id) => dir.profile(id),
    get: async (x, y) => { const f = find(x, y); return f ? { status: f.status, requestedBy: f.requestedBy } : null; },
    async put(x, y, r) {
      const f = find(x, y), [a, b] = order(x, y);
      if (f) Object.assign(f, r); else dir.tables.friendships.push({ userA: a, userB: b, ...r });
    },
    async del(x, y) { const f = find(x, y); if (f) dir.tables.friendships.splice(dir.tables.friendships.indexOf(f), 1); },
    async rows(me) {
      return dir.tables.friendships.filter(f => f.userA === me || f.userB === me)
        .map(f => ({ ...dir.profile(f.userA === me ? f.userB : f.userA)!, status: f.status, requestedBy: f.requestedBy }));
    },
  });
}

/** Live-socket counts per user (ADR-007: one process, no Redis). `inGame` is asked of the rooms on read. */
export function createPresence(inGame: (userId: string) => boolean = () => false) {
  const live = new Map<string, number>();
  const socks = new Map<string, Set<{ send(m: ServerMessage): void }>>(); // sockets by user, for invite pushes
  return {
    up(id: string, conn?: { send(m: ServerMessage): void }) {
      live.set(id, (live.get(id) ?? 0) + 1);
      if (conn) { const s = socks.get(id) ?? new Set(); s.add(conn); socks.set(id, s); }
    },
    down(id: string, conn?: { send(m: ServerMessage): void }) {
      const n = (live.get(id) ?? 0) - 1; if (n > 0) live.set(id, n); else live.delete(id);
      if (conn) { const s = socks.get(id); s?.delete(conn); if (!s?.size) socks.delete(id); }
    },
    /** Sends `m` to every live socket of the user; returns how many got it. */
    push(id: string, m: ServerMessage): number { const s = socks.get(id); s?.forEach(c => c.send(m)); return s?.size ?? 0; },
    get: (id: string): Presence => { const online = live.has(id); return { online, inGame: online && inGame(id) }; },
  };
}
