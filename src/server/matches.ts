// Matches repository (M3-E2-S02, ADR-003/005): one finished match = one `matches` row + one `match_players` row per seat.
// Postgres in production, in-memory for unit tests.
import { applyAction, startRound, validateConfig, type Action, type GameState, type RoundRecord } from '@numerouno/rules';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { KNOBS } from '@numerouno/rules';
import type { Sql } from './db';

/** One seat's result. `userId` null = bot or anonymous seat. */
export interface FinishedPlayer {
  seat: number; userId: string | null; displayName: string; botLevel: string | null;
  placement: number; score: number; eliminationsDealt: number; eliminatedByMercy: boolean; leftEarly: boolean;
  /** Largest stacked draw this seat took and survived (M3-E4-S01). */
  largestStackSurvived: number;
  /** Keyed IP hash at match end (M3-E4-S03); stored for ranked matches only, null otherwise. */
  ipHash?: string | null;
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
  /**
   * Persists the match atomically. Every human seat updates its all-time mode_stats row; a ranked match also stamps
   * `matches.season_id` with the season of `endedAt` (created on first use) and updates that season's row. Rejects on failure.
   */
  record(m: FinishedMatch): Promise<void>;
  /** All-time per-mode stats for a user, derived rates included. */
  stats(userId: string): Promise<ModeStats[]>;
  /** Ranked leaderboard of one mode, best first (see LEADERBOARD_ORDER). Postgres reads the matview, so it lags by one refresh. */
  leaderboard(mode: string, season: 'current' | 'all', limit?: number): Promise<LeaderboardRow[]>;
}

/** Minimum ranked games in a (mode, season) to be listed (PRD §5). */
export const LEADERBOARD_MIN_GAMES = 10;
/**
 * Ordering rule: wins desc, then win rate desc, then average placement asc (lower = better), then userId for a stable
 * order. `rank` is the 1-based position in that order (no shared ranks).
 */
export const LEADERBOARD_ORDER = 'wins DESC, win_rate DESC, avg_placement ASC, user_id ASC'; // pgMatches.leaderboard inlines this

/** One leaderboard line. Counts are ranked games only. */
export interface LeaderboardRow {
  rank: number; userId: string; displayName: string; games: number; wins: number; winRate: number; avgPlacement: number;
}

/** Season = calendar quarter in UTC: [start, end) for the quarter containing `at`. */
export function seasonOf(at: Date): { startsAt: Date; endsAt: Date } {
  const y = at.getUTCFullYear(), q = Math.floor(at.getUTCMonth() / 3) * 3;
  return { startsAt: new Date(Date.UTC(y, q, 1)), endsAt: new Date(Date.UTC(y, q + 3, 1)) };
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
type Ranked = { ranked_games: number; ranked_wins: number; ranked_placement_sum: number };
/** This match's contribution to one mode_stats row; the ranked_* counters only move for a ranked match. */
const delta = (p: FinishedPlayer, ranked: boolean): Row & Ranked => ({
  games: 1, wins: p.placement === 1 ? 1 : 0, mercy_dealt: p.eliminationsDealt, mercy_suffered: p.eliminatedByMercy ? 1 : 0,
  largest_stack_survived: p.largestStackSurvived, placement_sum: p.placement,
  ranked_games: ranked ? 1 : 0, ranked_wins: ranked && p.placement === 1 ? 1 : 0, ranked_placement_sum: ranked ? p.placement : 0,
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

/** Postgres-backed matches: one transaction. `action_log_json` = the `rounds` array. `now` picks the "current" season. */
export function pgMatches(sql: Sql, now: () => Date = () => new Date()): Matches {
  return {
    async record(m) {
      await sql.begin(async (tx) => {
        let seasonId: string | null = null;
        if (m.ranked) {
          const s = seasonOf(m.endedAt);
          // The no-op DO UPDATE makes RETURNING yield the row on conflict too; unique starts_at serialises racing inserts.
          const [season] = await tx`
            INSERT INTO seasons (starts_at, ends_at) VALUES (${s.startsAt}, ${s.endsAt})
            ON CONFLICT (starts_at) DO UPDATE SET starts_at = EXCLUDED.starts_at RETURNING id`;
          seasonId = season!.id as string;
        }
        const [row] = await tx`
          INSERT INTO matches (rule_mode, config_json, ranked, season_id, started_at, ended_at, seed, action_log_json)
          VALUES (${m.ruleMode}, ${tx.json(m.config as never)}, ${m.ranked}, ${seasonId}, ${m.startedAt}, ${m.endedAt}, ${m.seed}, ${tx.json(m.rounds as never)})
          RETURNING id`;
        for (const p of m.players) {
          await tx`
            INSERT INTO match_players (match_id, seat, user_id, placement, score, eliminations_dealt, eliminated_by_mercy, left_early, display_name, bot_level, ip_hash)
            VALUES (${row!.id}, ${p.seat}, ${p.userId}, ${p.placement}, ${p.score}, ${p.eliminationsDealt}, ${p.eliminatedByMercy}, ${p.leftEarly}, ${p.displayName}, ${p.botLevel},
                    ${m.ranked && p.userId ? p.ipHash ?? null : null})`;
          if (p.userId) for (const sid of seasonId ? [null, seasonId] : [null]) {
            const d = delta(p, m.ranked);
            await tx`
              INSERT INTO mode_stats (user_id, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum,
                                      ranked_games, ranked_wins, ranked_placement_sum)
              VALUES (${p.userId}, ${m.ruleMode}, ${sid}, ${d.games}, ${d.wins}, ${d.mercy_dealt}, ${d.mercy_suffered}, ${d.largest_stack_survived}, ${d.placement_sum},
                      ${d.ranked_games}, ${d.ranked_wins}, ${d.ranked_placement_sum})
              ON CONFLICT (user_id, rule_mode, season_id) DO UPDATE SET
                games = mode_stats.games + EXCLUDED.games, wins = mode_stats.wins + EXCLUDED.wins,
                mercy_dealt = mode_stats.mercy_dealt + EXCLUDED.mercy_dealt, mercy_suffered = mode_stats.mercy_suffered + EXCLUDED.mercy_suffered,
                largest_stack_survived = GREATEST(mode_stats.largest_stack_survived, EXCLUDED.largest_stack_survived),
                placement_sum = mode_stats.placement_sum + EXCLUDED.placement_sum,
                ranked_games = mode_stats.ranked_games + EXCLUDED.ranked_games, ranked_wins = mode_stats.ranked_wins + EXCLUDED.ranked_wins,
                ranked_placement_sum = mode_stats.ranked_placement_sum + EXCLUDED.ranked_placement_sum`;
          }
        }
      });
    },
    async stats(userId) {
      const rows = await sql`SELECT rule_mode, games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum
        FROM mode_stats WHERE user_id = ${userId} AND season_id IS NULL ORDER BY rule_mode`;
      return rows.map(r => derive(r.rule_mode, r as unknown as Row));
    },
    async leaderboard(mode, season, limit = 50) {
      const where = season === 'all' ? sql`l.season_id IS NULL` : sql`l.season_id = (SELECT id FROM seasons WHERE starts_at = ${seasonOf(now()).startsAt})`;
      const rows = await sql`
        SELECT row_number() OVER (ORDER BY wins DESC, win_rate DESC, avg_placement ASC, user_id ASC)::int AS rank, user_id, display_name, games, wins, win_rate, avg_placement
        FROM (SELECT l.user_id, u.display_name, l.games, l.wins, l.wins::float8 / l.games AS win_rate, l.placement_sum::float8 / l.games AS avg_placement
              FROM leaderboard l JOIN users u ON u.id = l.user_id WHERE l.rule_mode = ${mode} AND ${where}) t
        ORDER BY rank LIMIT ${limit}`;
      return rows.map(r => ({ rank: r.rank, userId: r.user_id, displayName: r.display_name, games: r.games, wins: r.wins, winRate: r.win_rate, avgPlacement: r.avg_placement }));
    },
  };
}

/**
 * In-memory matches, for tests: `records` is every recorded match in order; stats mirror the SQL upsert, seasons are
 * keyed by quarter start. The leaderboard is live (no matview lag).
 */
export function memoryMatches(now: () => Date = () => new Date()): Matches & { records: FinishedMatch[] } {
  const records: FinishedMatch[] = [], table = new Map<string, Row & Ranked>(), names = new Map<string, string>();
  const key = (userId: string, mode: string, season: string) => `${userId}\u0000${mode}\u0000${season}`;
  return {
    records,
    async record(m) {
      records.push(structuredClone(m));
      const season = m.ranked ? seasonOf(m.endedAt).startsAt.toISOString() : null;
      for (const p of m.players) {
        if (!p.userId) continue;
        names.set(p.userId, p.displayName);
        for (const sk of season ? ['', season] : ['']) {
          const k = key(p.userId, m.ruleMode, sk), d = delta(p, m.ranked), r = table.get(k);
          table.set(k, !r ? d : {
            games: r.games + 1, wins: r.wins + d.wins, mercy_dealt: r.mercy_dealt + d.mercy_dealt, mercy_suffered: r.mercy_suffered + d.mercy_suffered,
            largest_stack_survived: Math.max(r.largest_stack_survived, d.largest_stack_survived), placement_sum: r.placement_sum + d.placement_sum,
            ranked_games: r.ranked_games + d.ranked_games, ranked_wins: r.ranked_wins + d.ranked_wins, ranked_placement_sum: r.ranked_placement_sum + d.ranked_placement_sum,
          });
        }
      }
    },
    async stats(userId) {
      return [...table].filter(([k]) => k.startsWith(`${userId}\u0000`) && k.endsWith('\u0000'))
        .map(([k, r]) => derive(k.split('\u0000')[1]!, r)).sort((a, b) => a.ruleMode.localeCompare(b.ruleMode));
    },
    async leaderboard(mode, season, limit = 50) {
      const sk = season === 'all' ? '' : seasonOf(now()).startsAt.toISOString();
      return [...table].map(([k, r]) => ({ k: k.split('\u0000'), r }))
        .filter(({ k, r }) => k[1] === mode && k[2] === sk && r.ranked_games >= LEADERBOARD_MIN_GAMES)
        .map(({ k, r }) => ({ rank: 0, userId: k[0]!, displayName: names.get(k[0]!) ?? '', games: r.ranked_games, wins: r.ranked_wins,
          winRate: r.ranked_wins / r.ranked_games, avgPlacement: r.ranked_placement_sum / r.ranked_games }))
        .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.avgPlacement - b.avgPlacement || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0))
        .slice(0, limit).map((x, i) => ({ ...x, rank: i + 1 }));
    },
  };
}

/** Modes a leaderboard exists for: every queueable mode (`custom` rooms are never ranked). */
const LEADERBOARD_MODES: readonly string[] = KNOBS.mode.values.filter(m => m !== 'custom');

/**
 * `GET /api/leaderboard?mode=<queue mode>&season=current|all` (default `current`) → `{ rows: LeaderboardRow[] (top 50), me: LeaderboardRow | null }` (`me` = the session user's row, if listed).
 * Returns true when it handled the request. `matches` null = persistence off → 503.
 */
export function leaderboardHttp(matches: Matches | null, userIdOf?: (req: IncomingMessage) => string | null) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const u = new URL(req.url ?? '/', 'http://x');
    if (u.pathname !== '/api/leaderboard') return false;
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    const mode = u.searchParams.get('mode') ?? '', season = u.searchParams.get('season') ?? 'current';
    if (req.method !== 'GET') send(405, { error: 'GET only' });
    else if (!matches) send(503, { error: 'leaderboard unavailable' });
    else if (!LEADERBOARD_MODES.includes(mode) || (season !== 'current' && season !== 'all')) send(400, { error: 'bad mode or season' });
    else matches.leaderboard(mode, season, 1000).then(all => {
      const uid = userIdOf?.(req); // own row pinned even beyond the top 50
      send(200, { rows: all.slice(0, 50), me: (uid && all.find(r => r.userId === uid)) || null });
    }, (e: unknown) => {
      console.error('leaderboard error', (e as Error).message);
      if (!res.headersSent) send(500, { error: 'internal' });
    });
    return true;
  };
}
