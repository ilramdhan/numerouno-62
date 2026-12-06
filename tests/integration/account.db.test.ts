// Real-Postgres check for account export + erasure (M4-E5-S01): FK cascade / SET NULL behaviour. Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('exportUser / deleteUser (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS account_test CASCADE; CREATE SCHEMA account_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Daccount_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS account_test CASCADE'); await sql.end(); });

  it('exports identities, stats, friends and matches, then deletes the user but keeps the match with an anonymous seat', async () => {
    const users = pgUsers(sql), now = Date.now();
    const a = await users.findOrCreateGuest('acct-key', 'Ana'), b = await users.findOrCreateGuest('bob-key', 'Bob');
    await users.createMagicLink('m1', 'ana@example.com', a.id, now + 60_000);
    await users.redeemMagicLink('m1', now);
    await sql`INSERT INTO mode_stats (user_id, rule_mode, season_id, games, wins) VALUES (${a.id}, 'noMercy', null, 4, 2)`;
    await sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (LEAST(${a.id}::uuid, ${b.id}::uuid), GREATEST(${a.id}::uuid, ${b.id}::uuid), 'accepted', ${a.id})`;
    const [m] = await sql<{ id: string }[]>`INSERT INTO matches (rule_mode, config_json, seed, ended_at) VALUES ('noMercy', '{}', 's', now()) RETURNING id`;
    await sql`INSERT INTO match_players (match_id, seat, user_id, placement, score) VALUES (${m!.id}, 0, ${a.id}, 1, 10)`;

    const ex = await users.exportUser(a.id);
    expect(ex!.identities).toEqual([{ provider: 'magic_link', email: 'ana@example.com' }]);
    expect(ex!.stats[0]).toMatchObject({ ruleMode: 'noMercy', games: 4, wins: 2 });
    expect(ex!.friends).toEqual([{ displayName: 'Bob', status: 'accepted' }]);
    expect(ex!.matches[0]).toMatchObject({ matchId: m!.id, placement: 1, score: 10 });

    expect(await users.deleteUser(a.id)).toBe(true);
    expect(await users.deleteUser(a.id)).toBe(false);
    expect(await users.getUser(a.id)).toBeNull();
    expect(await users.exportUser(a.id)).toBeNull();
    expect(await users.getUser(b.id)).not.toBeNull();
    const [c] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM mode_stats WHERE user_id = ${a.id}`;
    expect(c!.n).toBe(0);
    const [p] = await sql<{ user_id: string | null }[]>`SELECT user_id FROM match_players WHERE match_id = ${m!.id}`;
    expect(p!.user_id).toBeNull();
  });
});
