// Matches repository (M3-E2-S02, ADR-003/005): one finished match = one `matches` row + one `match_players` row per seat.
// Postgres in production, in-memory for unit tests.
import type { RoundRecord } from '@numerouno/rules';
import type { Sql } from './db';

/** One seat's result. `userId` null = bot or anonymous seat. */
export interface FinishedPlayer {
  seat: number; userId: string | null; displayName: string; botLevel: string | null;
  placement: number; score: number; eliminationsDealt: number; eliminatedByMercy: boolean; leftEarly: boolean;
}

/** A completed match. `rounds` holds every round's ADR-003 record (rulesVersion, config, seed, firstPlayer, actions), oldest first. */
export interface FinishedMatch {
  ruleMode: string; config: unknown; ranked: boolean; startedAt: Date; endedAt: Date;
  /** First round's seed as text (the `seed` column); every round's seed is also inside `rounds`. */
  seed: string;
  rounds: RoundRecord[];
  players: FinishedPlayer[];
}

/** Storage for finished matches. */
export interface Matches {
  /** Persists the match atomically. Rejects on failure. */
  record(m: FinishedMatch): Promise<void>;
}

/** Postgres-backed matches: one transaction. `action_log_json` = the `rounds` array. */
export function pgMatches(sql: Sql): Matches {
  return {
    async record(m) {
      await sql.begin(async (tx) => {
        const [row] = await tx`
          INSERT INTO matches (rule_mode, config_json, ranked, season_id, started_at, ended_at, seed, action_log_json)
          VALUES (${m.ruleMode}, ${tx.json(m.config as never)}, ${m.ranked}, null, ${m.startedAt}, ${m.endedAt}, ${m.seed}, ${tx.json(m.rounds as never)})
          RETURNING id`;
        for (const p of m.players) {
          await tx`
            INSERT INTO match_players (match_id, seat, user_id, placement, score, eliminations_dealt, eliminated_by_mercy, left_early, display_name, bot_level)
            VALUES (${row!.id}, ${p.seat}, ${p.userId}, ${p.placement}, ${p.score}, ${p.eliminationsDealt}, ${p.eliminatedByMercy}, ${p.leftEarly}, ${p.displayName}, ${p.botLevel})`;
        }
      });
    },
  };
}

/** In-memory matches, for tests: `records` is every recorded match in order. */
export function memoryMatches(): Matches & { records: FinishedMatch[] } {
  const records: FinishedMatch[] = [];
  return { records, async record(m) { records.push(structuredClone(m)); } };
}
