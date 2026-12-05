-- M3-E2-S01: persistence schema (architecture.md section 6, ADR-009). Plain SQL, applied in filename order by db.ts.
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handle citext NOT NULL UNIQUE,
  display_name text NOT NULL,
  avatar_id text,
  is_guest boolean NOT NULL DEFAULT true,
  guest_device_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  rename_cooldown_until timestamptz
);

CREATE TABLE auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('magic_link', 'google')),
  provider_subject text NOT NULL,
  email text,
  UNIQUE (provider, provider_subject)
);
CREATE INDEX auth_identities_user_idx ON auth_identities (user_id);

-- Single-use, hashed (SHA-256), 15-minute expiry (ADR-009).
CREATE TABLE magic_link_tokens (
  token_hash text PRIMARY KEY,
  email text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);

CREATE TABLE friendships (
  user_a uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
  requested_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b),
  CHECK (requested_by IN (user_a, user_b))
);
CREATE INDEX friendships_user_b_idx ON friendships (user_b);

CREATE TABLE seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  CHECK (ends_at > starts_at)
);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_mode text NOT NULL,
  config_json jsonb NOT NULL,
  ranked boolean NOT NULL DEFAULT false,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  seed text NOT NULL,
  action_log_json jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX matches_season_idx ON matches (season_id);

CREATE TABLE match_players (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seat integer NOT NULL CHECK (seat >= 0),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL, -- null for bots (and deleted accounts)
  placement integer,
  score integer NOT NULL DEFAULT 0,
  eliminations_dealt integer NOT NULL DEFAULT 0,
  eliminated_by_mercy boolean NOT NULL DEFAULT false,
  left_early boolean NOT NULL DEFAULT false,
  PRIMARY KEY (match_id, seat)
);
CREATE INDEX match_players_user_idx ON match_players (user_id);

-- season_id null = all-time. NULLS NOT DISTINCT so all-time rows are unique too.
CREATE TABLE mode_stats (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_mode text NOT NULL,
  season_id uuid REFERENCES seasons(id) ON DELETE CASCADE,
  games integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  mercy_dealt integer NOT NULL DEFAULT 0,
  mercy_suffered integer NOT NULL DEFAULT 0,
  largest_stack_survived integer NOT NULL DEFAULT 0,
  placement_sum integer NOT NULL DEFAULT 0,
  UNIQUE NULLS NOT DISTINCT (user_id, rule_mode, season_id)
);

-- Ranked-eligible rows only (10+ games). Refreshed on a timer with REFRESH MATERIALIZED VIEW CONCURRENTLY.
-- ponytail: mode_stats has no ranked split yet; the caller keeps ranked-only counts here. Add a column if casual stats join.
CREATE MATERIALIZED VIEW leaderboard AS
SELECT user_id, rule_mode, season_id, games, wins, mercy_dealt, mercy_suffered,
       largest_stack_survived, placement_sum,
       -- CONCURRENTLY needs a unique index on plain columns (no expressions); season_id may be null, so key on this.
       COALESCE(season_id, '00000000-0000-0000-0000-000000000000'::uuid) AS season_key
FROM mode_stats
WHERE games >= 10;
CREATE UNIQUE INDEX leaderboard_key_idx ON leaderboard (user_id, rule_mode, season_key);
CREATE INDEX leaderboard_rank_idx ON leaderboard (rule_mode, season_key, wins DESC);
