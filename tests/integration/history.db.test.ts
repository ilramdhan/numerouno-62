// Real-Postgres check for pgHistory (M3-E2-S03). Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgHistory } from '../../src/server/history';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('pgHistory (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS history_test CASCADE; CREATE SCHEMA history_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dhistory_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS history_test CASCADE'); await sql.end(); });

  it('newest first, duration, opponents incl. bot, best placement when seated twice, unfinished skipped', async () => {
    const users = pgUsers(sql);
    const me = (await users.findOrCreateGuest('hist-me-key-0000000000', 'Me')).id, ann = (await users.findOrCreateGuest('hist-ann-key-000000000', 'Ann')).id;
    const match = async (mode: string, start: string, end: string | null) =>
      (await sql`INSERT INTO matches (rule_mode, config_json, seed, started_at, ended_at) VALUES (${mode}, '{}'::jsonb, '1', ${start}, ${end}) RETURNING id`)[0]!.id as string;
    const seat = (m: string, s: number, u: string | null, p: number, score: number, name: string, bot: string | null) =>
      sql`INSERT INTO match_players (match_id, seat, user_id, placement, score, display_name, bot_level) VALUES (${m}, ${s}, ${u}, ${p}, ${score}, ${name}, ${bot})`;
    const old = await match('normal', '2026-01-01T10:00:00Z', '2026-01-01T10:05:30Z');
    await seat(old, 0, me, 2, 40, 'Me', null); await seat(old, 1, ann, 1, 0, 'Ann', null);
    const recent = await match('noMercy', '2026-01-02T10:00:00Z', '2026-01-02T10:10:00Z');
    await seat(recent, 0, me, 3, 5, 'Me', null); await seat(recent, 1, me, 1, 9, 'Me', null); await seat(recent, 2, null, 2, 7, 'Bot Lihai', 'lihai');
    const open = await match('normal', '2026-01-03T10:00:00Z', null);
    await seat(open, 0, me, 1, 0, 'Me', null);

    const h = await pgHistory(sql).recent(me, 50);
    expect(h.map(e => e.mode)).toEqual(['noMercy', 'normal']);
    expect(h[0]).toMatchObject({ placement: 1, score: 9, durationSec: 600, players: 3, ranked: false });
    expect(h[0]!.opponents).toEqual([{ displayName: 'Bot Lihai', botLevel: 'lihai', placement: 2, isYou: false }]);
    expect(h[1]).toMatchObject({ placement: 2, score: 40, durationSec: 330, players: 2 });
    expect(h[1]!.opponents).toEqual([{ displayName: 'Ann', botLevel: null, placement: 1, isYou: false }]);
    expect(await pgHistory(sql).recent(me, 1)).toHaveLength(1);
  });
});
