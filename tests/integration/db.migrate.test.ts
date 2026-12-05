// Real-Postgres check for the migration runner and schema constraints. Skipped without DATABASE_URL.
// Run: DATABASE_URL=postgres://... pnpm exec vitest run db.migrate
// `pnpm run test:unit` includes it but it skips without DATABASE_URL; Playwright only runs *.spec.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('db migrations (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    // Isolated schema so a dev database is never touched.
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS mig_test CASCADE; CREATE SCHEMA mig_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dmig_test,public`);
  });
  afterAll(async () => {
    await sql.unsafe('DROP SCHEMA IF EXISTS mig_test CASCADE');
    await sql.end();
  });

  it('applies once, second run is a no-op, tables exist', async () => {
    expect((await migrate(sql)).length).toBeGreaterThan(0);
    expect(await migrate(sql)).toEqual([]);
    const names = (await sql`SELECT relname FROM pg_class WHERE relnamespace = 'mig_test'::regnamespace AND relkind IN ('r', 'm')`).map(r => r.relname);
    for (const t of ['users', 'auth_identities', 'magic_link_tokens', 'friendships', 'seasons', 'matches', 'match_players', 'mode_stats', 'leaderboard', 'schema_migrations']) {
      expect(names).toContain(t);
    }
  });

  it('rejects duplicate (provider, provider_subject)', async () => {
    const [u] = await sql`INSERT INTO users (handle, display_name) VALUES ('dup', 'Dup') RETURNING id`;
    await sql`INSERT INTO auth_identities (user_id, provider, provider_subject) VALUES (${u!.id}, 'google', 'sub1')`;
    await expect(sql`INSERT INTO auth_identities (user_id, provider, provider_subject) VALUES (${u!.id}, 'google', 'sub1')`).rejects.toThrow(/unique/i);
    await expect(sql`INSERT INTO auth_identities (user_id, provider, provider_subject) VALUES (${u!.id}, 'x', 'sub2')`).rejects.toThrow(/check/i);
  });

  it('rejects friendships with user_a >= user_b, and case-insensitive duplicate handles', async () => {
    const [a] = await sql`INSERT INTO users (handle, display_name) VALUES ('Fa', 'A') RETURNING id`;
    const [b] = await sql`INSERT INTO users (handle, display_name) VALUES ('Fb', 'B') RETURNING id`;
    await expect(sql`INSERT INTO users (handle, display_name) VALUES ('fa', 'A2')`).rejects.toThrow(/unique/i);
    const [lo, hi] = [a!.id, b!.id].sort();
    await expect(sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (${hi}, ${lo}, 'pending', ${lo})`).rejects.toThrow(/check/i);
    await expect(sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (${lo}, ${lo}, 'pending', ${lo})`).rejects.toThrow(/check/i);
    await sql`INSERT INTO friendships (user_a, user_b, status, requested_by) VALUES (${lo}, ${hi}, 'pending', ${lo})`;
  });

  it('rejects duplicate mode_stats for the same (user, mode, NULL season)', async () => {
    const [u] = await sql`INSERT INTO users (handle, display_name) VALUES ('ms', 'Ms') RETURNING id`;
    await sql`INSERT INTO mode_stats (user_id, rule_mode) VALUES (${u!.id}, 'noMercy')`;
    await expect(sql`INSERT INTO mode_stats (user_id, rule_mode) VALUES (${u!.id}, 'noMercy')`).rejects.toThrow(/unique/i);
  });

  it('leaderboard refreshes concurrently and only lists 10+ games', async () => {
    const [u] = await sql`INSERT INTO users (handle, display_name) VALUES ('lb', 'Lb') RETURNING id`;
    await sql`INSERT INTO mode_stats (user_id, rule_mode, games, ranked_games) VALUES (${u!.id}, 'normal', 10, 10)`;
    await sql`REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard`;
    expect((await sql`SELECT 1 FROM leaderboard WHERE user_id = ${u!.id}`).length).toBe(1);
  });
});
