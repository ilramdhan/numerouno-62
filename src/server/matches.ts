// Matches repository (M3-E2-S02, ADR-003/005): one finished match = one `matches` row + one `match_players` row per seat.
// Postgres in production, in-memory for unit tests.
import { applyAction, startRound, validateConfig, type Action, type GameState, type RoundRecord } from '@numerouno/rules';
import type { Sql } from './db';

/** One seat's result. `userId` null = bot or anonymous seat. */
export interface FinishedPlayer {
  seat: number; userId: string | null; displayName: string; botLevel: string | null;
  placement: number; score: number; eliminationsDealt: number; eliminatedByMercy: boolean; leftEarly: boolean;
  /** Largest stacked draw this seat took and survived (M3-E4-S01). */
  largestStackSurvived: number;
}

/** A completed match. `rounds` holds every round's ADR-003 record (rulesVersion, config, seed, firstPlayer, actions), oldest first. */
export interface FinishedMatch {
  ruleMode: string; config: unknown; ranked: boolean; startedAt: Date; endedAt: Date;
  /** First round's seed as text (the `seed` column); every round's seed is also inside `rounds`. */
  seed: string;
  rounds: RoundRecord[];
  players: FinishedPlayer[];
  /** Season row to also update; null/absent = all-time only. ponytail: seasons are M3-E4-S02, nothing sets this yet. */
  seasonId?: string | null;
}

/** Storage for finished matches. */
export interface Matches {
  /** Persists the match atomically. Rejects on failure. */
  record(m: FinishedMatch): Promise<void>;
  /** All-time per-mode stats for a user, derived rates included. */
  stats(userId: string): Promise<ModeStats[]>;
}

/** One mode's all-time line. winRate/avgPlacement are 0 with no games. */
export interface ModeStats {
  ruleMode: string; games: number; wins: number; winRate: number; mercyDealt: number; mercySuffered: number;
  largestStackSurvived: number; avgPlacement: number;
}

type Row = { games: number; wins: number; mercy_dealt: number; mercy_suffered: number; largest_stack_survived: number; placement_sum: number };
const derive = (ruleMode: string, r: Row): ModeStats => ({
  ruleMode, games: r.games, wins: r.wins, winRate: r.games ? r.wins / r.games : 0, mercyDealt: r.mercy_dealt, mercySuffered: r.mercy_suffered,
  largestStackSurvived: r.largest_stack_survived, avgPlacement: r.games ? r.placement_sum / r.games : 0,
});
/** This match's contribution to one mode_stats row. */
const delta = (p: FinishedPlayer): Row => ({
  games: 1, wins: p.placement === 1 ? 1 : 0, mercy_dealt: p.eliminationsDealt, mercy_suffered: p.eliminatedByMercy ? 1 : 0,
  largest_stack_survived: p.largestStackSurvived, placement_sum: p.placement,
});

/**
 * Per-seat mercy stats from one round record (GDD stats: mercy dealt/suffered, largest stack survived).
 * Attribution rule: a mercy knockout (PlayerEliminated, not a forfeit) is dealt by
 *  - a stack victim's `draw` while a stack is pending: the last seat that added to that stack (StackGrew);
 *  - a victim of a card/catch action (single penalty, target draw, final attack, roulette, catch): the acting seat;
 *  - own draw knockouts and self-hits (dealer == victim): nobody.
 * Largest stack survived = biggest StackResolved total (a stack drawn without elimination) per seat.
 */
export function roundMercyStats(rec: RoundRecord, seats: number) {
  return foldMercyStats(startRound(validateConfig(rec.config), rec.seed, rec.firstPlayer, rec.coins).state, rec.actions, seats);
}

/** The fold behind roundMercyStats, from any start state (tests use hand-built ones). */
export function foldMercyStats(start: GameState, actions: readonly Action[], seats: number): { dealt: number[]; mercy: boolean[]; stack: number[] } {
  const dealt = Array<number>(seats).fill(0), mercy = Array<boolean>(seats).fill(false), stack = Array<number>(seats).fill(0);
  let state = start, adder = -1;
  for (const a of actions) {
    const pending = state.pendingDraw !== null;
    const r = applyAction(state, a);
    state = r.state;
    for (const e of r.events) {
      if (e.type === 'StackGrew') adder = a.player;
      else if (e.type === 'StackResolved') { stack[e.player] = Math.max(stack[e.player]!, e.total); adder = -1; }
      else if (e.type === 'PlayerEliminated' && !state.players[e.player]!.forfeited) {
        mercy[e.player] = true;
        const dealer = a.type === 'draw' ? (pending ? adder : -1) : a.player;
        if (dealer >= 0 && dealer !== e.player) dealt[dealer]!++;
        if (pending) adder = -1;
      }
    }
  }
  return { dealt, mercy, stack };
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
          if (p.userId) for (const sid of m.seasonId ? [null, m.seasonId] : [null]) {
            const d = delta(p);
            await tx`
              INSERT INTO mode_stats (user_id, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum)
              VALUES (${p.userId}, ${m.ruleMode}, ${sid}, ${d.games}, ${d.wins}, ${d.mercy_dealt}, ${d.mercy_suffered}, ${d.largest_stack_survived}, ${d.placement_sum})
              ON CONFLICT (user_id, rule_mode, season_id) DO UPDATE SET
                games = mode_stats.games + EXCLUDED.games, wins = mode_stats.wins + EXCLUDED.wins,
                mercy_dealt = mode_stats.mercy_dealt + EXCLUDED.mercy_dealt, mercy_suffered = mode_stats.mercy_suffered + EXCLUDED.mercy_suffered,
                largest_stack_survived = GREATEST(mode_stats.largest_stack_survived, EXCLUDED.largest_stack_survived),
                placement_sum = mode_stats.placement_sum + EXCLUDED.placement_sum`;
          }
        }
      });
    },
    async stats(userId) {
      const rows = await sql`SELECT rule_mode, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum
        FROM mode_stats WHERE user_id = ${userId} AND season_id IS NULL ORDER BY rule_mode`;
      return rows.map(r => derive(r.rule_mode, r as unknown as Row));
    },
  };
}

/** In-memory matches, for tests: `records` is every recorded match in order; stats mirror the SQL upsert (all-time rows only). */
export function memoryMatches(): Matches & { records: FinishedMatch[] } {
  const records: FinishedMatch[] = [], table = new Map<string, Row>();
  return {
    records,
    async record(m) {
      records.push(structuredClone(m));
      for (const p of m.players) {
        if (!p.userId) continue;
        const k = `${p.userId}\u0000${m.ruleMode}`, d = delta(p), r = table.get(k);
        table.set(k, !r ? d : {
          games: r.games + 1, wins: r.wins + d.wins, mercy_dealt: r.mercy_dealt + d.mercy_dealt, mercy_suffered: r.mercy_suffered + d.mercy_suffered,
          largest_stack_survived: Math.max(r.largest_stack_survived, d.largest_stack_survived), placement_sum: r.placement_sum + d.placement_sum,
        });
      }
    },
    async stats(userId) {
      return [...table].filter(([k]) => k.startsWith(`${userId}\u0000`)).map(([k, r]) => derive(k.split('\u0000')[1]!, r)).sort((a, b) => a.ruleMode.localeCompare(b.ruleMode));
    },
  };
}
