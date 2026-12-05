// Real-Postgres roundtrip for pgMatches (M3-E2-S02). Skipped without DATABASE_URL. Isolated schema.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgMatches, type FinishedMatch } from '../../src/server/matches';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('pgMatches (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS match_test CASCADE; CREATE SCHEMA match_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dmatch_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS match_test CASCADE'); await sql.end(); });

  const player = (seat: number, userId: string | null, placement: number) => ({
    seat, userId, displayName: userId ? 'Human' : 'Bot Lihai', botLevel: userId ? null : 'lihai', placement, score: 100 - seat,
    eliminationsDealt: 0, eliminatedByMercy: seat === 1, leftEarly: seat === 1, largestStackSurvived: 0,
  });

  it('writes the match and every seat, with a real user FK and a null bot user', async () => {
    const u = await pgUsers(sql).findOrCreateGuest('hash-1', 'Tamu');
    const rounds = [{ rulesVersion: 1, config: { mode: 'x' }, seed: 42, firstPlayer: 0, actions: [{ type: 'pass', player: 0 }] }];
    const m = { ruleMode: 'noMercy', config: { mode: 'noMercy' }, ranked: true, startedAt: new Date(1000), endedAt: new Date(2000), seed: '42', rounds, players: [player(0, u.id, 1), player(1, null, 2)] } as unknown as FinishedMatch;
    await pgMatches(sql).record(m);
    const [row] = await sql`SELECT * FROM matches`;
    expect(row).toMatchObject({ rule_mode: 'noMercy', ranked: true, seed: '42' });
    expect(row!.season_id).toEqual(expect.any(String)); // ranked -> current season (M3-E4-S02)
    expect(row!.action_log_json).toEqual(rounds);
    const ps = await sql`SELECT * FROM match_players ORDER BY seat`;
    expect(ps.map(p => [p.seat, p.user_id, p.placement, p.left_early, p.display_name, p.bot_level])).toEqual([
      [0, u.id, 1, false, 'Human', null], [1, null, 2, true, 'Bot Lihai', 'lihai'],
    ]);
  });

  it('is atomic: a bad seat rolls the match row back', async () => {
    const before = (await sql`SELECT count(*)::int AS n FROM matches`)[0]!.n;
    const m = { ruleMode: 'x', config: {}, ranked: false, startedAt: new Date(), endedAt: new Date(), seed: '1', rounds: [], players: [player(0, '00000000-0000-0000-0000-000000000000', 1)] } as unknown as FinishedMatch;
    await expect(pgMatches(sql).record(m)).rejects.toThrow();
    expect((await sql`SELECT count(*)::int AS n FROM matches`)[0]!.n).toBe(before);
  });
});
