// M3-E4-S02: season quarter math, ranked vs casual counters, leaderboard eligibility and ordering (memory impl).
import { describe, expect, it } from 'vitest';
import { LEADERBOARD_MIN_GAMES, leaderboardHttp, memoryMatches, seasonOf, type FinishedMatch, type FinishedPlayer } from '../../../src/server/matches';

const NOW = new Date(Date.UTC(2026, 11, 5)); // Q4 2026
const p = (seat: number, userId: string | null, placement: number): FinishedPlayer => ({
  seat, userId, displayName: userId ?? 'Bot', botLevel: userId ? null : 'lihai', placement, score: 0, eliminationsDealt: 0, eliminatedByMercy: false, leftEarly: false, largestStackSurvived: 0,
});
const match = (players: FinishedPlayer[], ranked: boolean, endedAt = NOW, ruleMode = 'noMercy') =>
  ({ ruleMode, config: {}, ranked, startedAt: endedAt, endedAt, seed: '1', rounds: [], players }) as FinishedMatch;
const times = async (n: number, fn: () => Promise<void>) => { for (let i = 0; i < n; i++) await fn(); };

describe('seasonOf', () => {
  const at = (iso: string) => seasonOf(new Date(iso));
  it('calendar quarters in UTC, boundaries included at the start', () => {
    expect(at('2026-12-31T23:59:59.999Z')).toEqual({ startsAt: new Date('2026-10-01T00:00:00Z'), endsAt: new Date('2027-01-01T00:00:00Z') });
    expect(at('2027-01-01T00:00:00Z')).toEqual({ startsAt: new Date('2027-01-01T00:00:00Z'), endsAt: new Date('2027-04-01T00:00:00Z') });
    expect(at('2026-03-31T23:59:59Z').startsAt).toEqual(new Date('2026-01-01T00:00:00Z'));
    expect(at('2026-04-01T00:00:00Z').startsAt).toEqual(new Date('2026-04-01T00:00:00Z'));
    expect(at('2026-09-30T12:00:00Z').endsAt).toEqual(new Date('2026-10-01T00:00:00Z'));
    // Local-time offsets must not leak in: 2026-12-31 20:00 at UTC-5 is Jan 1 UTC.
    expect(at('2026-12-31T20:00:00-05:00').startsAt).toEqual(new Date('2027-01-01T00:00:00Z'));
  });
});

describe('memoryMatches leaderboard', () => {
  it('counts ranked games only: 9 ranked + 5 casual is not listed, 10 ranked is; bots never listed', async () => {
    const m = memoryMatches(() => NOW);
    await times(9, () => m.record(match([p(0, 'a', 1), p(1, null, 2)], true)));
    await times(5, () => m.record(match([p(0, 'a', 1), p(1, null, 2)], false)));
    expect((await m.stats('a'))[0]!.games).toBe(14); // profile stats count every match
    expect(await m.leaderboard('noMercy', 'all')).toEqual([]);
    expect(await m.leaderboard('noMercy', 'current')).toEqual([]);
    await m.record(match([p(0, 'a', 2), p(1, null, 1)], true));
    const row = { rank: 1, userId: 'a', displayName: 'a', games: LEADERBOARD_MIN_GAMES, wins: 9, winRate: 0.9, avgPlacement: 1.1 };
    expect(await m.leaderboard('noMercy', 'all')).toEqual([row]);
    expect(await m.leaderboard('noMercy', 'current')).toEqual([row]);
    expect(await m.leaderboard('normal', 'all')).toEqual([]);
  });

  it('a past season counts toward all-time but not the current season', async () => {
    const m = memoryMatches(() => NOW);
    await times(10, () => m.record(match([p(0, 'a', 1), p(1, 'b', 2)], true, new Date('2026-09-30T23:59:59Z'))));
    expect((await m.leaderboard('noMercy', 'all')).map(r => r.userId)).toEqual(['a', 'b']);
    expect(await m.leaderboard('noMercy', 'current')).toEqual([]);
  });

  it('orders wins desc, then win rate desc, then average placement asc', async () => {
    const m = memoryMatches(() => NOW);
    // w: 10 wins / 20 games. x: 10 wins / 10 games (better rate). y, z: 5/10, z places better on losses.
    await times(10, () => m.record(match([p(0, 'w', 1), p(1, 'x', 1)], true)));
    await times(10, () => m.record(match([p(0, 'w', 4)], true)));
    await times(5, () => m.record(match([p(0, 'y', 1), p(1, 'z', 1)], true)));
    await times(5, () => m.record(match([p(0, 'y', 4), p(1, 'z', 2)], true)));
    const rows = await m.leaderboard('noMercy', 'all');
    expect(rows.map(r => [r.rank, r.userId])).toEqual([[1, 'x'], [2, 'w'], [3, 'z'], [4, 'y']]);
    expect(await m.leaderboard('noMercy', 'all', 2)).toHaveLength(2);
  });
});

describe('GET /api/leaderboard', () => {
  const call = async (store: ReturnType<typeof memoryMatches> | null, url: string, method = 'GET') => {
    let status = 0, body = '';
    const res = { headersSent: false, writeHead: (s: number) => { status = s; }, end: (b: string) => { body = b; } };
    const handled = leaderboardHttp(store)({ url, method } as never, res as never);
    await new Promise(r => setTimeout(r, 0));
    return { handled, status, body: body ? JSON.parse(body) : null };
  };
  it('validates mode and season, 503 without a store, ignores other paths', async () => {
    expect((await call(null, '/api/leaderboard?mode=noMercy')).status).toBe(503);
    expect((await call(memoryMatches(), '/api/leaderboard?mode=custom')).status).toBe(400);
    expect((await call(memoryMatches(), '/api/leaderboard?mode=noMercy&season=2026')).status).toBe(400);
    expect((await call(memoryMatches(), '/api/leaderboard?mode=noMercy', 'POST')).status).toBe(405);
    expect(await call(memoryMatches(), '/api/leaderboard?mode=allWild&season=all')).toEqual({ handled: true, status: 200, body: { rows: [], me: null } });
    expect((await call(memoryMatches(), '/api/me')).handled).toBe(false);
  });
});
