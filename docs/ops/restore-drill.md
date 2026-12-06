# Restore drill (M4-E4-S01)

Run it once before launch and again each quarter. A backup that has never been restored is not a backup. Last run: 2026-12-06, locally, log in `production/qa/evidence/m4-e4-s01/backup-restore-drill.log`: 250 users, 3 seasons and 4 migrations, row counts and a users checksum identical after the restore.

All commands run from the repo root on the VPS. `dc` is shorthand:

```sh
dc() { docker compose --project-directory . -f docker-compose.yml -f compose.prod.yml --env-file deploy/env/prod.env "$@"; }
```

## 1. Drill (non-destructive: restores next to the live db)

```sh
dc run --rm ops backup                                  # fresh dump, uploaded offsite
dc run --rm --entrypoint sh ops -c 'rclone lsl "$BACKUP_REMOTE"'   # pick the newest
dc run --rm --entrypoint sh ops -c 'set -e
  f=/tmp/$(rclone lsf "$BACKUP_REMOTE" --include "*.dump" | sort | tail -1)
  rclone copyto "$BACKUP_REMOTE/$(basename "$f")" "$f"   # from OFFSITE, not the local copy
  dropdb --if-exists drill_restore; createdb drill_restore
  pg_restore --no-owner --exit-on-error -d drill_restore "$f" && echo RESTORE_OK'
Q="SELECT 'users='||(SELECT count(*) FROM users)||' matches='||(SELECT count(*) FROM matches)||' migrations='||(SELECT count(*) FROM schema_migrations);"
dc exec -T postgres sh -c "psql -U \$POSTGRES_USER -d \$POSTGRES_DB -tAc \"$Q\"; psql -U \$POSTGRES_USER -d drill_restore -tAc \"$Q\""
dc exec -T postgres sh -c 'dropdb -U $POSTGRES_USER drill_restore'
```

Pass: `RESTORE_OK`, and the two count lines match (the live db may be a few rows ahead if games ended after the dump).

## 2. Real restore (data loss or a new VPS)

```sh
deploy/deploy.sh prod up                                 # new VPS: stack up first (empty db, migrations run)
dc stop game                                             # no writes during the restore
dc run --rm --entrypoint sh ops -c 'set -e
  f=/tmp/$(rclone lsf "$BACKUP_REMOTE" --include "*.dump" | sort | tail -1)
  rclone copyto "$BACKUP_REMOTE/$(basename "$f")" "$f"
  pg_restore --clean --if-exists --no-owner --exit-on-error -d "$PGDATABASE" "$f" && echo RESTORE_OK'
dc start game                                            # logs "migrations applied: none" when the dump was current
```

To restore an older dump, replace the `f=` line with the file name from `rclone lsl "$BACKUP_REMOTE"`. Local copies (the last 14 days, while the host survives) are in the `backups` volume as `/backups/*.dump`. After a restore, players lose whatever happened after the dump (at most about 24 h). Sessions stay valid if `JWT_SECRET` is unchanged.

Also restore the Caddy cert volume on a new VPS (`docs/deploy.md`, "Backup") to avoid Let's Encrypt rate limits.
