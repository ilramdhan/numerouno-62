# M4-E4-S01 sign-off: VPS hardening (prod compose, Postgres backups, monitoring + alerts)

Date 2026-12-06. Run locally in an isolated compose project (`m4e4`, torn down afterwards). Nothing was deployed to the VPS, and no external service was called. The offsite target was a local volume through rclone's local backend, and the webhook was a local HTTP catcher on :18099.

| Acceptance item | How verified | Evidence |
|---|---|---|
| Nightly `pg_dump` | `ops` sidecar `deploy/ops.sh loop` runs `backup` once a day at/after `BACKUP_AT` (UTC); `ops.sh backup` run in the stack: `pg_dump -Fc` written, exit 0 | `backup-restore-drill.log` §3 |
| Offsite | `rclone copy` to `BACKUP_REMOTE` (S3-compatible in `prod.env.example`; local dir in the drill); the restore was taken **from the offsite copy** | `backup-restore-drill.log` §4-5 |
| 14-day retention | dumps backdated 15 d and 13 d: 15 d deleted locally and offsite, 13 d kept | `retention.log` |
| Backup fails loudly | upload to an unwritable target -> `FIRING backup: offsite upload ... failed` alert, non-zero exit | `backup-upload-failure.log` |
| Alert RAM > 80 % | threshold lowered to 1 % via `ALERT_RAM_PCT` -> `FIRING ram` POST received | `alert-catcher.log`, `ops-loop.log` |
| Alert disk > 80 % | `ALERT_DISK_PCT=1` -> `FIRING disk` POST received | `alert-catcher.log` |
| Alert on WebSocket failures | new `/metrics` counters (`wsUpgradeFailures`, `wsErrors`); 5 bad upgrades with `ALERT_WS_FAILS=3` -> `FIRING ws`, then `RESOLVED ws` | `alert-catcher.log`; unit test `tests/unit/server/metrics.test.ts` |
| Game down (extra) | `game` stopped -> `FIRING game`, started -> `RESOLVED game` | `alert-catcher.log` |
| Restore drill documented | `docs/ops/restore-drill.md`; drill performed: dump -> new db -> `pg_restore` -> users=250 seasons=3 schema_migrations=4 + users md5 identical | `backup-restore-drill.log` §5-7 |
| Prod compose reviewed | restart, healthchecks, json-file log rotation, read-only/cap_drop/non-root, postgres internal only, secrets from env file; `ops` limited to 128m/0.25 CPU | `docs/ops/monitoring.md` "Prod compose notes"; `final-checks.log` (config -q) |
| Checks | lint, test:unit (892 passed), `tsc -p src/server`, prod `compose config -q`, docker build of game/caddy/ops | `final-checks.log` |

Notes:
- The RAM figure is host-wide (`/proc/meminfo` in a container shows the host's/VM's memory), which is what R4 needs. In the drill that was the Colima VM.
- Not exercised against real providers: S3/R2 upload and Slack/Discord/Telegram delivery. They need the user's bucket keys and webhook URL. Test them with `ops.sh alert` and `ops.sh backup` on staging.

Sign-off: devops-engineer (implementation and local verification). Lead/technical-director review pending.
