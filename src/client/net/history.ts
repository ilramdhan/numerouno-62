// Match history client (M3-E2-S03): same-origin GET /api/history. Accounts-off (503) and unreachable are told apart from "no session".
import { apiUrl } from './magic';

export interface HistoryEntry {
  matchId: string; mode: string; ranked: boolean; placement: number; score: number; durationSec: number; players: number; endedAt: string;
  opponents: { displayName: string; botLevel: string | null; placement: number | null; isYou: false }[];
}
/** `off` = no accounts here (hide the feature), `error` = try again, `none` = no session yet (empty list). */
export type HistoryResult = { kind: 'ok'; entries: HistoryEntry[] } | { kind: 'off' } | { kind: 'error' };

/** The signed-in user's last matches. 401 (no session) is an empty list; 503 or an off-origin server is `off`. */
export async function fetchHistory(): Promise<HistoryResult> {
  const url = apiUrl('/api/history?limit=50');
  if (!url) return { kind: 'off' };
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 503) return { kind: 'off' };
    if (r.status === 401) return { kind: 'ok', entries: [] };
    return r.ok ? { kind: 'ok', entries: (await r.json() as { matches: HistoryEntry[] }).matches } : { kind: 'error' };
  } catch { return { kind: 'error' }; }
}

/** True when the server has accounts: /api/me answers 200 or 401, not 503 (no DB), and is same-origin reachable. */
export async function accountsOn(): Promise<boolean> {
  const url = apiUrl('/api/me');
  try { const s = url ? (await fetch(url, { credentials: 'same-origin' })).status : 503; return s === 200 || s === 401; } catch { return false; }
}
