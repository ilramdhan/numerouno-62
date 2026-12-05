// Real-Postgres check for the anti-abuse scan (M3-E4-S03): flag insert, open-flag dedupe, re-flag after review,
// ip_hash stored for ranked only and purged after the window. Skipped without DATABASE_URL. Isolated schema.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgMatches, type FinishedMatch, type FinishedPlayer } from '../../src/server/matches';
import { pgUsers } from '../../src/server/users';
import { scanAbuse, type AbuseConfig } from '../../src/server/abuse';

const url = process.env.DATABASE_URL;
const CFG = JSON.parse(readFileSync(new URL('../../data/config/abuse.json', import.meta.url), 'utf8')) as AbuseConfig;
const NOW = new Date(Date.UTC(2026, 11, 5));
const at = (min: number) => new Date(NOW.getTime() - 86_400_000 + min * 60_000);

describe.skipIf(!url)('abuse scan (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS abuse_test CASCADE; CREATE SCHEMA abuse_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dabuse_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS abuse_test CASCADE'); await sql.end(); });

  const p = (seat: number, userId: string | null, placement: number, ipHash: string | null = null): FinishedPlayer => ({
    seat, userId, displayName: 'x', botLevel: userId ? null : 'lihai', placement, score: 0, eliminationsDealt: 0, eliminatedByMercy: false, leftEarly: false, largestStackSurvived: 0, ipHash,
  });
  const match = (players: FinishedPlayer[], ranked: boolean, endedAt: Date) =>
    ({ ruleMode: 'noMercy', config: {}, ranked, startedAt: endedAt, endedAt, seed: '1', rounds: [], players }) as unknown as FinishedMatch;
  const flags = () => sql`SELECT kind, status, user_ids FROM abuse_flags ORDER BY created_at, kind`;

  it('win trading -> one open flag; rescan dedupes; dismissed + new evidence -> new flag', async () => {
    const users = pgUsers(sql), repo = pgMatches(sql, () => NOW);
    const a = await users.findOrCreateGuest('ab-a', 'A'), b = await users.findOrCreateGuest('ab-b', 'B');
    for (let i = 0; i < 5; i++) await repo.record(match([p(0, a.id, 1), p(1, b.id, 3), p(2, null, 2)], true, at(i)));
    for (let i = 0; i < 5; i++) await repo.record(match([p(0, a.id, 1), p(1, b.id, 2)], false, at(10 + i))); // casual: ignored
    expect(await scanAbuse(sql, CFG, NOW)).toBe(1);
    expect(await scanAbuse(sql, CFG, NOW)).toBe(0);
    const pair = [a.id, b.id].sort();
    expect(await flags()).toEqual([{ kind: 'win_trading', status: 'open', user_ids: pair }]);

    await sql`UPDATE abuse_flags SET status = 'dismissed', reviewed_at = ${at(20)}, note = 'friends, legit'`;
    expect(await scanAbuse(sql, CFG, NOW)).toBe(0); // same evidence after review: not re-raised
    await repo.record(match([p(0, a.id, 1), p(1, b.id, 3), p(2, null, 2)], true, at(30)));
    expect(await scanAbuse(sql, CFG, NOW)).toBe(1);
    expect(await flags()).toEqual([{ kind: 'win_trading', status: 'dismissed', user_ids: pair }, { kind: 'win_trading', status: 'open', user_ids: pair }]);
  });

  it('shared ip: hash stored for ranked humans only, pool flagged, hashes purged after the window', async () => {
    const users = pgUsers(sql), repo = pgMatches(sql, () => NOW);
    const c = await users.findOrCreateGuest('ab-c', 'C'), d = await users.findOrCreateGuest('ab-d', 'D');
    for (let i = 0; i < 3; i++) await repo.record(match([p(0, c.id, i % 2 ? 1 : 2, 'hh'), p(1, d.id, i % 2 ? 2 : 1, 'hh'), p(2, null, 3, 'hh')], true, at(100 + i)));
    await repo.record(match([p(0, c.id, 1, 'hh'), p(1, d.id, 2, 'hh')], false, at(110)));
    expect(await sql`SELECT m.ranked, mp.user_id IS NULL AS bot, mp.ip_hash FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE mp.user_id IN (${c.id}, ${d.id}) OR (mp.user_id IS NULL AND mp.ip_hash IS NOT NULL) GROUP BY 1, 2, 3 ORDER BY 1`).toEqual([
      { ranked: false, bot: false, ip_hash: null }, { ranked: true, bot: false, ip_hash: 'hh' }]);
    expect(await scanAbuse(sql, CFG, NOW)).toBe(1);
    expect((await flags()).filter(f => f.kind === 'shared_ip')).toEqual([{ kind: 'shared_ip', status: 'open', user_ids: [c.id, d.id].sort() }]);
    expect(JSON.stringify(await sql`SELECT evidence FROM abuse_flags`)).not.toContain('hh');

    await scanAbuse(sql, CFG, new Date(NOW.getTime() + 31 * 86_400_000));
    expect(await sql`SELECT 1 FROM match_players WHERE ip_hash IS NOT NULL`).toHaveLength(0);
  });
});
