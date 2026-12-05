-- M3-E4-S03: anti-abuse anomaly flags (PRD §5). Review queue only; nothing reads these to ban or block.
-- Keyed IP pseudonym per ranked human seat: HMAC-SHA256(ABUSE_SALT or JWT_SECRET, client ip), never the raw IP.
-- Retention: the abuse scan nulls it once the match is older than the scan window (data/config/abuse.json windowDays).
ALTER TABLE match_players ADD COLUMN ip_hash text;

CREATE TABLE abuse_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('win_trading', 'shared_ip')),
  user_ids uuid[] NOT NULL,
  -- kind + ':' + sorted user ids. One open flag per subject; a reviewed one does not block a later flag.
  subject_key text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb, -- counts and match ids only, never IPs or hashes
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'confirmed')),
  reviewed_at timestamptz,
  note text
);
CREATE UNIQUE INDEX abuse_flags_open_key ON abuse_flags (subject_key) WHERE status = 'open';
CREATE INDEX abuse_flags_subject_idx ON abuse_flags (subject_key);
CREATE INDEX matches_ranked_ended_idx ON matches (ended_at) WHERE ranked;
