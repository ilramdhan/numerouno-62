// Match history (M3-E2-S03): a user's last finished matches with placement, score, duration and opponents.
import type { Sql } from './db';

/** Most entries one request may return. */
export const MAX_HISTORY = 50;

export interface HistoryOpponent { displayName: string; botLevel: string | null; placement: number | null; isYou: false }
export interface HistoryEntry {
  matchId: string; mode: string; ranked: boolean; placement: number; score: number;
  /** ended_at - started_at, whole seconds. */
  durationSec: number; players: number; endedAt: string; opponents: HistoryOpponent[];
}

export interface History {
  /** The user's newest `limit` finished matches (clamped to 1..MAX_HISTORY), newest first. */
  recent(userId: string, limit: number): Promise<HistoryEntry[]>;
}

const clamp = (n: number) => Math.min(MAX_HISTORY, Math.max(1, Math.floor(n) || MAX_HISTORY));

/** Postgres history: one query. A user who sat twice in a match counts once, with their best placement. */
export function pgHistory(sql: Sql): History {
  return {
    async recent(userId, limit) {
      const rows = await sql<{ id: string; mode: string; ranked: boolean; placement: number; score: number; dur: number; players: number; ended: Date; opps: HistoryOpponent[] }[]>`
        SELECT m.id, m.rule_mode AS mode, m.ranked, me.placement, me.score,
               round(extract(epoch FROM m.ended_at - m.started_at))::int AS dur, m.ended_at AS ended,
               (SELECT count(*)::int FROM match_players a WHERE a.match_id = m.id) AS players,
               COALESCE((SELECT json_agg(json_build_object('displayName', o.display_name, 'botLevel', o.bot_level, 'placement', o.placement, 'isYou', false) ORDER BY o.placement NULLS LAST, o.seat)
                         FROM match_players o WHERE o.match_id = m.id AND o.user_id IS DISTINCT FROM ${userId}::uuid), '[]'::json) AS opps
        FROM (SELECT DISTINCT ON (match_id) match_id, placement, score FROM match_players
              WHERE user_id = ${userId}::uuid AND placement IS NOT NULL ORDER BY match_id, placement, seat) me
        JOIN matches m ON m.id = me.match_id
        WHERE m.ended_at IS NOT NULL
        ORDER BY m.ended_at DESC, m.id LIMIT ${clamp(limit)}`;
      return rows.map(r => ({ matchId: r.id, mode: r.mode, ranked: r.ranked, placement: r.placement, score: r.score, durationSec: r.dur, players: r.players, endedAt: r.ended.toISOString(), opponents: r.opps }));
    },
  };
}

/** In-memory history for unit tests: `seed` maps user id to entries in any order. */
export function memoryHistory(seed: Record<string, HistoryEntry[]> = {}): History {
  return { async recent(userId, limit) { return [...(seed[userId] ?? [])].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, clamp(limit)); } };
}
