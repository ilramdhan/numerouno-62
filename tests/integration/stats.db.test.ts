// Real-Postgres check for mode_stats upsert (M3-E4-S01). Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgMatches, type FinishedMatch, type FinishedPlayer } from '../../src/server/matches';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('mode_stats (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS stats_test CASCADE; CREATE SCHEMA stats_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dstats_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS stats_test CASCADE'); await sql.end(); });

  const p = (seat: number, userId: string | null, placement: number, o: Partial<FinishedPlayer> = {}): FinishedPlayer => ({
    seat, userId, displayName: 'x', botLevel: userId ? null : 'lihai', placement, score: 0, eliminationsDealt: 0, eliminatedByMercy: false, leftEarly: false, largestStackSurvived: 0, ...o,
  });
  const match = (players: FinishedPlayer[]) =>
    ({ ruleMode: 'noMercy', config: {}, ranked: false, startedAt: new Date(0), endedAt: new Date(1), seed: '1', rounds: [], players }) as unknown as FinishedMatch;

  it('two records fold into one all-time row; GREATEST stack; bots skipped', async () => {
    const u = await pgUsers(sql).findOrCreateGuest('stats-key', 'S');
    const repo = pgMatches(sql);
    await repo.record(match([p(0, u.id, 1, { eliminationsDealt: 2, largestStackSurvived: 8 }), p(1, null, 2)]));
    await repo.record(match([p(0, u.id, 3, { eliminatedByMercy: true, largestStackSurvived: 4 }), p(1, null, 1)]));
    expect(await sql`SELECT 1 FROM mode_stats WHERE user_id IS NULL`).toHaveLength(0);
    expect(await sql`SELECT count(*)::int AS n FROM mode_stats`).toEqual([{ n: 1 }]);
    expect(await repo.stats(u.id)).toEqual([
      { ruleMode: 'noMercy', games: 2, wins: 1, winRate: 0.5, mercyDealt: 2, mercySuffered: 1, largestStackSurvived: 8, avgPlacement: 2 },
    ]);
  });
});
