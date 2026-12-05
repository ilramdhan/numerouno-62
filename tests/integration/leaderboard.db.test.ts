// Real-Postgres check for seasons + the ranked leaderboard matview (M3-E4-S02). Skipped without DATABASE_URL. Isolated schema.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgMatches, type FinishedMatch, type FinishedPlayer } from '../../src/server/matches';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;
const NOW = new Date(Date.UTC(2026, 11, 5));

describe.skipIf(!url)('leaderboard (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS leaderboard_test CASCADE; CREATE SCHEMA leaderboard_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dleaderboard_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS leaderboard_test CASCADE'); await sql.end(); });

  const p = (seat: number, userId: string | null, placement: number): FinishedPlayer => ({
    seat, userId, displayName: 'x', botLevel: userId ? null : 'lihai', placement, score: 0, eliminationsDealt: 0, eliminatedByMercy: false, leftEarly: false, largestStackSurvived: 0,
  });
  const match = (players: FinishedPlayer[], ranked: boolean) =>
    ({ ruleMode: 'noMercy', config: {}, ranked, startedAt: NOW, endedAt: NOW, seed: '1', rounds: [], players }) as unknown as FinishedMatch;

  it('season row created once under concurrent ranked records; casual matches get no season', async () => {
    const u = await pgUsers(sql).findOrCreateGuest('lb-race', 'R');
    const repo = pgMatches(sql, () => NOW);
    await Promise.all([repo.record(match([p(0, u.id, 1)], true)), repo.record(match([p(0, u.id, 2)], true))]);
    await repo.record(match([p(0, u.id, 1)], false));
    expect(await sql`SELECT starts_at, ends_at FROM seasons`).toEqual([{ starts_at: new Date('2026-10-01T00:00:00Z'), ends_at: new Date('2027-01-01T00:00:00Z') }]);
    expect(await sql`SELECT ranked, season_id IS NOT NULL AS has_season FROM matches ORDER BY ranked`).toEqual([
      { ranked: false, has_season: false }, { ranked: true, has_season: true }, { ranked: true, has_season: true }]);
    // all-time: 3 games, 2 ranked; season: 2 ranked games.
    expect(await sql`SELECT season_id IS NULL AS all_time, games, ranked_games, ranked_wins FROM mode_stats WHERE user_id = ${u.id} ORDER BY 1`).toEqual([
      { all_time: false, games: 2, ranked_games: 2, ranked_wins: 1 }, { all_time: true, games: 3, ranked_games: 2, ranked_wins: 1 }]);
  });

  it('10 ranked -> listed; 9 ranked + 5 casual -> not; bots absent; REFRESH CONCURRENTLY', async () => {
    const users = pgUsers(sql), repo = pgMatches(sql, () => NOW);
    const ten = await users.findOrCreateGuest('lb-ten', 'Ten'), nine = await users.findOrCreateGuest('lb-nine', 'Nine');
    for (let i = 0; i < 10; i++) await repo.record(match([p(0, ten.id, 1), p(1, null, 2)], true));
    for (let i = 0; i < 9; i++) await repo.record(match([p(0, nine.id, 1), p(1, null, 2)], true));
    for (let i = 0; i < 5; i++) await repo.record(match([p(0, nine.id, 1), p(1, null, 2)], false));
    expect(await repo.leaderboard('noMercy', 'all')).toEqual([]); // matview not refreshed yet
    await sql.unsafe('REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard');
    const row = { rank: 1, userId: ten.id, displayName: 'Ten', games: 10, wins: 10, winRate: 1, avgPlacement: 1 };
    expect(await repo.leaderboard('noMercy', 'all')).toEqual([row]);
    expect(await repo.leaderboard('noMercy', 'current')).toEqual([row]);
    expect(await sql`SELECT 1 FROM leaderboard WHERE user_id IS NULL`).toHaveLength(0);
    await sql.unsafe('REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard'); // a second concurrent refresh over a populated view
  });
});
