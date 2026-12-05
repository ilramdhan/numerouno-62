// Real-Postgres check for the guest -> account merge (M3-E1-S04): ON CONFLICT paths, FK-safe guest delete. Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('mergeGuestInto (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS merge_test CASCADE; CREATE SCHEMA merge_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dmerge_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS merge_test CASCADE'); await sql.end(); });

  const friend = (x: string, y: string, status: string, by: string) =>
    sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (LEAST(${x}::uuid, ${y}::uuid), GREATEST(${x}::uuid, ${y}::uuid), ${status}, ${by})`;
  const stats = (u: string, mode: string, n: number, stack: number) =>
    sql`INSERT INTO mode_stats (user_id, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum)
        VALUES (${u}, ${mode}, null, ${n}, ${n}, ${n}, ${n}, ${stack}, ${n})`;

  it('magic verify merges the requesting guest: stats, friends, seats, tokens moved; guest deleted', async () => {
    const users = pgUsers(sql), now = Date.now();
    const acct = await users.findOrCreateGuest('acct-key', 'A');
    await users.createMagicLink('m1', 'm@b.co', acct.id, now + 60_000);
    await users.redeemMagicLink('m1', now);
    const g = (await users.findOrCreateGuest('guest-key', 'G')).id, t = acct.id;
    const [x, y, z] = await Promise.all(['x', 'y', 'z'].map(k => users.findOrCreateGuest(`k-${k}`, k).then(u => u.id)));
    await stats(g, 'noMercy', 2, 30); await stats(t, 'noMercy', 5, 10); await stats(g, 'classic', 1, 4);
    await friend(g, t, 'accepted', g);
    await friend(g, x!, 'blocked', g); await friend(t, x!, 'accepted', x!);
    await friend(g, y!, 'pending', y!); await friend(t, y!, 'accepted', t);
    await friend(g, z!, 'pending', g);
    const [m] = await sql`INSERT INTO matches (rule_mode, config_json, seed) VALUES ('noMercy', '{}'::jsonb, '1') RETURNING id`;
    await sql`INSERT INTO match_players (match_id, seat, user_id) VALUES (${m!.id}, 0, ${g}), (${m!.id}, 1, ${t})`;
    await users.createMagicLink('m-pending', 'other@b.co', g, now + 60_000);

    await users.createMagicLink('m2', 'm@b.co', g, now + 60_000);
    const r = await users.redeemMagicLink('m2', now);

    expect(r).toMatchObject({ id: t, isGuest: false, mergedFrom: g });
    expect(await users.getUser(g)).toBeNull();
    expect(await sql`SELECT rule_mode, games, wins, largest_stack_survived AS s FROM mode_stats WHERE user_id = ${t} ORDER BY rule_mode`)
      .toEqual([{ rule_mode: 'classic', games: 1, wins: 1, s: 4 }, { rule_mode: 'noMercy', games: 7, wins: 7, s: 30 }]);
    const fr = await sql<{ o: string; status: string; by: string }[]>`
      SELECT CASE WHEN user_a = ${t} THEN user_b ELSE user_a END AS o, status, requested_by AS by FROM friendships WHERE ${t} IN (user_a, user_b)`;
    expect(Object.fromEntries(fr.map(f => [f.o, [f.status, f.by]]))).toEqual({ [x!]: ['blocked', t], [y!]: ['accepted', t], [z!]: ['pending', t] });
    expect((await sql`SELECT user_id FROM match_players WHERE match_id = ${m!.id} ORDER BY seat`).map(p => p.user_id)).toEqual([t, t]);
    expect((await sql`SELECT user_id FROM magic_link_tokens WHERE token_hash = 'm-pending'`)[0]!.user_id).toBe(t);
    expect((await sql`SELECT count(*)::int AS n FROM users WHERE guest_device_key = 'guest-key'`)[0]!.n).toBe(0);
  });

  it('is a no-op for the same id or a non-guest source', async () => {
    const users = pgUsers(sql);
    const a = await users.findOrCreateGuest('noop-a', 'A'), b = await users.findOrCreateGuest('noop-b', 'B');
    await sql`UPDATE users SET is_guest = false WHERE id = ${a.id}`;
    expect(await users.mergeGuestInto(b.id, b.id)).toBe(false);
    expect(await users.mergeGuestInto(a.id, b.id)).toBe(false);
    expect(await users.getUser(a.id)).not.toBeNull();
    expect(await users.mergeGuestInto(b.id, a.id)).toBe(true);
    expect(await users.getUser(b.id)).toBeNull();
  });
});
