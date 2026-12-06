# Deploying NumeroUno

One Docker Compose stack runs everywhere: `game` (the WebSocket and HTTP server, internal only) and `caddy` (serves the client, terminates TLS, proxies to `game`). Files:

- `docker-compose.yml`: base stack
- `compose.staging.yml`, `compose.prod.yml`: per-environment overrides
- `deploy/Caddyfile`: routing, headers, caching
- `deploy/env/<env>.env.example`: placeholders, tracked. The real `deploy/env/<env>.env` is gitignored and never committed.
- `deploy/deploy.sh`: wrapper for every command below

## Local

Needs Docker with Compose v2.

```sh
cp deploy/env/local.env.example deploy/env/local.env
deploy/deploy.sh local update      # build and start
deploy/deploy.sh local logs
deploy/deploy.sh local down
```

Or directly: `docker compose --env-file deploy/env/local.env.example --profile local up -d --wait`.

Local mail goes to Mailpit (`mailpit` service, profile `local`, never in staging/prod): open http://localhost:8025 to read magic-link emails. Its UI is published on 127.0.0.1 only; SMTP (1025) is reachable from the compose network only. If 8025 is taken on your machine, set `MAILPIT_UI_PORT` (for example `MAILPIT_UI_PORT=18025`).

Caddy uses its internal CA for `localhost`, so browsers warn. Use `curl -k` or trust the Caddy root.

## Staging and prod

Prerequisites on the VPS:

- Docker with the Compose plugin, and a non-root deploy user in the `docker` group.
- Firewall open on 22 (SSH), 80 and 443 only. Everything else closed, and game port 8080 is never published.
- An A record for the domain pointing at the VPS IP. Let's Encrypt needs port 80 or 443 reachable to issue a certificate.
- Your own values in `deploy/env/staging.env` or `deploy/env/prod.env` (copy from the `.example` file). `DOMAIN` is required in prod.

First deploy:

```sh
git clone <repo> && cd <repo>
cp deploy/env/staging.env.example deploy/env/staging.env   # edit the domain
deploy/deploy.sh staging update
```

Staging uses the Let's Encrypt staging CA (certificates are untrusted, but no rate limits). Switch to prod only after staging works: `deploy/deploy.sh prod update`.

## Update and rollback

`update` tags images with the current git short SHA, rebuilds, and recreates the containers:

```sh
git pull
deploy/deploy.sh prod update
```

Rollback recreates the stack from an earlier tag. Its images must still exist on the VPS, so keep the last few builds:

```sh
docker images | grep numerouno        # find the tag to return to
deploy/deploy.sh prod rollback <tag>
```

Games in progress are cut when containers are recreated. The game container has a 60 s stop grace period, so players get time to finish or reconnect.

## Postgres

- Service `postgres` (`postgres:17.6-alpine`, volume `pg_data`) sits on the internal `db` network only; no host port.
- Env: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and a matching `DATABASE_URL` (host `postgres`). Set a real password in staging/prod.
- The game applies `src/server/migrations/NNN_*.sql` at start (advisory lock, one transaction per file, recorded in `schema_migrations`). A restart with nothing new logs `migrations applied: none`. Without `DATABASE_URL` the server runs in-memory (unit tests, e2e, bare dev).
- DB test: publish the port for the session with an override file containing
  `services: {postgres: {networks: [db, default], ports: ["127.0.0.1:55432:5432"]}}`, `up -d --wait` with both `-f docker-compose.yml -f <override>`, then
  `DATABASE_URL=postgres://numerouno:numerouno@127.0.0.1:55432/numerouno pnpm exec vitest run db.migrate`. It works in a throwaway `mig_test` schema.
- `JWT_SECRET` (32+ chars, `openssl rand -base64 48`) is required: compose refuses to start without it, and the server refuses to start with `DATABASE_URL` but no valid secret. Rotating it logs everyone out.
- `MAIL_TRANSPORT`: unset or `log` prints magic links in the game log (`docker compose ... logs game | grep 'magic link'`; never for real users). `smtp` sends real mail through `nodemailer` and needs `SMTP_HOST`, `MAIL_FROM` (the server refuses to start without them), optional `SMTP_PORT` (default 587, 465 with `SMTP_SECURE=true`), `SMTP_USER`/`SMTP_PASS`. Any other value stops the server at start. The staging/prod provider is chosen with the server setup; any SMTP provider works.
- Database backups (nightly `pg_dump`, 14-day retention local + offsite), RAM/disk/game/WebSocket alerts: `docs/ops/monitoring.md`. Restore: `docs/ops/restore-drill.md`.

## Abuse review

Ranked anomaly flags (M3-E4-S03) are a review queue only: nothing bans, blocks or changes stats automatically. There is no admin role, so review happens in psql (`docker compose ... exec postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB"`).

- The game scans once at start and every `ABUSE_SCAN_SEC` (default 3600) over the last `windowDays` of ranked matches. Thresholds live in `data/config/abuse.json`: `win_trading` = a pair in `winTrading.minMatches`+ ranked matches together where one is 1st and the other last in `firstLastRatio`+ of them, or wins alternate `alternatingRun`+ times in a row; `shared_ip` = `sharedIp.minUsers`+ users on one IP hash in the same match, `sharedIp.minMatches`+ times. Shared IPs are weak evidence (mobile carrier NAT, families, net cafes), so judge them together with play patterns.
- IPs are never stored. Each ranked human seat keeps `match_players.ip_hash` = HMAC-SHA256 of the client IP keyed with `ABUSE_SALT` (falls back to `JWT_SECRET`; set a separate 32+ char value with `openssl rand -base64 48` so rotating sessions does not reset IP grouping). The scan nulls hashes older than `windowDays`. Changing the key only splits old and new hashes.
- One open flag per kind + user set. A dismissed or confirmed flag is raised again only when a ranked match newer than the review adds evidence.

```sql
-- Open queue, with names
SELECT f.id, f.kind, f.created_at, f.evidence, array_agg(u.display_name ORDER BY u.id) AS players
FROM abuse_flags f JOIN users u ON u.id = ANY (f.user_ids)
WHERE f.status = 'open' GROUP BY f.id ORDER BY f.created_at;
-- Matches behind a flag (replayable: matches.seed + action_log_json)
SELECT m.id, m.ended_at, mp.user_id, mp.placement FROM matches m JOIN match_players mp ON mp.match_id = m.id
WHERE m.id::text IN (SELECT jsonb_array_elements_text(evidence->'matchIds') FROM abuse_flags WHERE id = '<flag id>') ORDER BY m.ended_at, mp.placement;
-- Close it
UPDATE abuse_flags SET status = 'dismissed', reviewed_at = now(), note = '<why>' WHERE id = '<flag id>'; -- or 'confirmed'
```

## Google sign-in

Off until you create an OAuth client yourself (Google Cloud console, APIs and Services, Credentials, "OAuth client ID", type Web application). Register the redirect URI `${CLIENT_URL}api/auth/google/callback` (for example `https://example.com/api/auth/google/callback`; `CLIENT_URL` must end in `/`). Then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the env file and recreate the game container. With either empty the routes answer 503 and the lobby hides the button (`GET /api/auth/providers`). Scope is `openid email`; a Google account with a verified email that matches an email sign-in account is linked to it.

## Backup

Postgres: the `ops` service (`docs/ops/monitoring.md`, restore in `docs/ops/restore-drill.md`). TLS certificates and ACME account keys live in the `caddy_data` volume. Back it up so a rebuilt VPS does not hit Let's Encrypt rate limits:

```sh
docker run --rm -v <project>_caddy_data:/data -v "$PWD":/backup alpine tar czf /backup/caddy_data.tgz -C /data .
```

## Notes

- The server runs TypeScript directly with `tsx`, because the workspace packages are TypeScript-only. A `tsc` build of those packages would remove the dependency (see the `ponytail:` comment in `Dockerfile`).
- The image build uses `pnpm install --ignore-scripts`. pnpm 12 blocks esbuild's postinstall (`ERR_PNPM_IGNORED_BUILDS`). Its native binary comes from optional dependencies. Confirm this still holds after any esbuild upgrade by running a client build in the image.
- Image digests are not pinned. Tags are pinned (`node:22.23.2-alpine`, `caddy:2.10.2-alpine`). To pin digests, copy them from `docker buildx imagetools inspect`.
