-- M3-E4-S02: seasons + ranked-only leaderboard (architecture.md section 6).
-- Ranked split: three counters next to the existing ones, not a separate ranked row. `games`/`wins`/... stay "every
-- match" (the profile stats page); `ranked_*` count ranked quick-matches only and feed the leaderboard. One row per
-- (user, mode, season) keeps the upsert, the guest merge and the matview simple. Season rows (season_id not null) are
-- only ever written by ranked matches, so there ranked_* == games.
ALTER TABLE mode_stats ADD COLUMN ranked_games integer NOT NULL DEFAULT 0;
ALTER TABLE mode_stats ADD COLUMN ranked_wins integer NOT NULL DEFAULT 0;
ALTER TABLE mode_stats ADD COLUMN ranked_placement_sum integer NOT NULL DEFAULT 0;

-- Backfill the all-time ranked counters from already-recorded ranked matches (bots have no user_id).
UPDATE mode_stats s SET ranked_games = a.g, ranked_wins = a.w, ranked_placement_sum = a.p
FROM (SELECT mp.user_id, m.rule_mode, count(*)::int AS g, (count(*) FILTER (WHERE mp.placement = 1))::int AS w,
             COALESCE(sum(mp.placement), 0)::int AS p
      FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE m.ranked AND mp.user_id IS NOT NULL GROUP BY 1, 2) a
WHERE s.user_id = a.user_id AND s.rule_mode = a.rule_mode AND s.season_id IS NULL;

-- Seasons are calendar quarters in UTC (Jan/Apr/Jul/Oct 1). The app upserts the current one on ranked record;
-- unique starts_at makes that upsert race-free.
ALTER TABLE seasons ADD CONSTRAINT seasons_starts_at_key UNIQUE (starts_at);

DROP MATERIALIZED VIEW leaderboard;
-- Ranked-eligible rows only (10+ ranked games). Refreshed on a timer (main.ts) with REFRESH ... CONCURRENTLY.
CREATE MATERIALIZED VIEW leaderboard AS
SELECT user_id, rule_mode, season_id, ranked_games AS games, ranked_wins AS wins, ranked_placement_sum AS placement_sum,
       -- CONCURRENTLY needs a unique index on plain columns (no expressions); season_id may be null, so key on this.
       COALESCE(season_id, '00000000-0000-0000-0000-000000000000'::uuid) AS season_key
FROM mode_stats
WHERE ranked_games >= 10;
CREATE UNIQUE INDEX leaderboard_key_idx ON leaderboard (user_id, rule_mode, season_key);
CREATE INDEX leaderboard_rank_idx ON leaderboard (rule_mode, season_key, wins DESC);
