# Backups, monitoring and alerts (M4-E4-S01)

One small sidecar, the `ops` compose service (image target `ops` in `Dockerfile`: `postgres:17.6-alpine` + `rclone`), runs `deploy/ops.sh loop`. It uses about 10 MB of RAM and needs no agent, no Prometheus and no Grafana. Nothing depends on it; `restart: unless-stopped` brings it back after a crash.

| Every `CHECK_INTERVAL_SEC` (300) | Fires when | Env knob |
|---|---|---|
| Host RAM, `(MemTotal - MemAvailable) / MemTotal` from `/proc/meminfo` (the host's, not the container's) | > 80 % | `ALERT_RAM_PCT` |
| Disk use of the filesystem holding Docker volumes (`df /backups`) | > 80 % | `ALERT_DISK_PCT` |
| `GET http://game:8080/healthz` | not 200 within 5 s | — |
| WebSocket failures = increase of `wsUpgradeFailures + wsErrors` on `GET http://game:8080/metrics` since the previous check | >= 20 per interval | `ALERT_WS_FAILS` |
| **Once a day** at/after `BACKUP_AT` (UTC `HHMM`, default `0300`) | backup or upload fails, or `BACKUP_REMOTE` empty | — |

Each check sends `FIRING <name>` once when it starts failing and `RESOLVED <name>` once when it recovers. It does not repeat every interval. A game restart resets the WS counters; that round only re-baselines.

`/metrics` is JSON (`{"wsOpen":0,"wsConnects":0,"wsUpgradeFailures":0,"wsErrors":0}`). Caddy does not route it, so it is reachable only on the compose network. PRD §8's scale trigger (sustained RAM > 70 %) is read off the same RAM line: set `ALERT_RAM_PCT=70` if you want a page for it.

## Backups

`ops.sh backup`: `pg_dump -Fc` (custom format, already zlib-compressed, so there is no extra gzip step) into the `backups` volume as `<db>-YYYYMMDD-HHMMSS.dump`. Dumps older than `BACKUP_RETENTION_DAYS` (14) are deleted locally. Then `rclone copy` uploads to `BACKUP_REMOTE`, and `rclone delete --min-age 14d` applies the same retention offsite. Any failure sends an alert. A failed night is not retried until the next day; run it by hand:

```sh
docker compose --project-directory . -f docker-compose.yml -f compose.prod.yml --env-file deploy/env/prod.env run --rm ops backup
```

Offsite target: any rclone remote. `deploy/env/prod.env.example` defines a remote named `offsite` through `RCLONE_CONFIG_OFFSITE_*` env vars (S3-compatible: Cloudflare R2, Backblaze B2, Wasabi, ...), so no config file is needed. Use a key scoped to that one bucket, and turn on bucket versioning or object lock if the provider has it, so a compromised VPS cannot wipe old backups. Another rclone backend (SFTP to another box, for example) needs only different `RCLONE_CONFIG_OFFSITE_TYPE`/fields; see `rclone help backend <type>`.

Restoring: `docs/ops/restore-drill.md`.

## Webhook formats

`ALERT_WEBHOOK_URL` gets `POST` `Content-Type: application/json` with `{"text": "<msg>", "content": "<msg>"}`. Empty = alerts only go to the container log (`deploy/deploy.sh prod logs | grep ALERT`).

| Service | URL to put in `ALERT_WEBHOOK_URL` | Field it reads |
|---|---|---|
| Slack incoming webhook | `https://hooks.slack.com/services/T../B../..` | `text` |
| Discord channel webhook | `https://discord.com/api/webhooks/<id>/<token>` | `content` |
| Telegram bot | `https://api.telegram.org/bot<TOKEN>/sendMessage?chat_id=<CHAT_ID>` | `text` (+ `chat_id` from the query) |
| ntfy, generic catchers | any URL taking a JSON POST | raw body |

Test the route: `... run --rm ops alert "test from $(hostname)"`.

## Prod compose notes

- `game`, `caddy`, `ops`: `read_only`, `cap_drop: ALL`, `no-new-privileges`, `restart: unless-stopped`; `game` runs as `node`, `ops` as `postgres`. `postgres` stays writable (data dir) and is on the internal `db` network only, with no host port.
- Every service logs through json-file with `max-size: 10m`, `max-file: 3`, so logs cap at about 30 MB each.
- Healthchecks: `game` `/healthz`, `postgres` `pg_isready`, `caddy` admin API. `ops` has none (no port); its checks are its output.
- Limits in `compose.prod.yml` for a 2 vCPU / 4 GB VPS (PRD §8 minimum): game 512m, postgres 512m, caddy 256m, ops 128m. That leaves about 2.5 GB for the OS, page cache and growth.
- Secrets come only from `deploy/env/prod.env` (gitignored): DB password, `JWT_SECRET`, bucket keys, webhook URL. None are baked into images.
