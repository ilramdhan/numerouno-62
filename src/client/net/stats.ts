// M3-E5-S01 stats + leaderboard client: same-origin GET /api/stats/me and /api/leaderboard.
import { apiUrl } from './magic';

export interface ModeStats { ruleMode: string; games: number; wins: number; winRate: number; mercyDealt: number; mercySuffered: number; largestStackSurvived: number; avgPlacement: number }
export interface LeaderboardRow { rank: number; userId: string; displayName: string; games: number; wins: number; winRate: number; avgPlacement: number }
/** `off` = no accounts here, `auth` = no session yet, `error` = try again. */
export type Result<T> = { kind: 'ok'; data: T } | { kind: 'off' } | { kind: 'auth' } | { kind: 'error' };

async function get<T>(path: string, pick: (j: never) => T): Promise<Result<T>> {
  const url = apiUrl(path);
  if (!url) return { kind: 'off' };
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 503) return { kind: 'off' };
    if (r.status === 401) return { kind: 'auth' };
    return r.ok ? { kind: 'ok', data: pick(await r.json() as never) } : { kind: 'error' };
  } catch { return { kind: 'error' }; }
}

/** The signed-in user's all-time per-mode stats (modes never played are absent). */
export const fetchStats = () => get('/api/stats/me', (j: { stats: ModeStats[] }) => j.stats);
/** Ranked leaderboard of one mode; `me` is the session user's row when listed. */
export const fetchLeaderboard = (mode: string, season: 'current' | 'all') =>
  get(`/api/leaderboard?mode=${encodeURIComponent(mode)}&season=${season}`, (j: { rows: LeaderboardRow[]; me: LeaderboardRow | null }) => j);
