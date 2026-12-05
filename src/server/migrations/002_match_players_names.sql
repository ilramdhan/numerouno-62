-- M3-E2-S02: per-seat display name and bot level so match history can show opponents (bots and deleted accounts have no users row).
ALTER TABLE match_players ADD COLUMN display_name text NOT NULL DEFAULT '';
ALTER TABLE match_players ADD COLUMN bot_level text;
