# ADR-011: Deployment with Docker Compose and Caddy

## Status

Accepted (2026-12-05, local Docker verification passed; staging/prod VPS deploy pending).

## Context

The game needs one reproducible way to run locally, on staging and on a production VPS. The VPS and domain are not provisioned yet. The server is a Node WebSocket and HTTP process; the client is a static Vite build that connects to the server's WebSocket.

## Decision

- **Two services, one base file.** `docker-compose.yml` defines `game` (not published to the host) and `caddy` (ports 80 and 443). `compose.staging.yml` and `compose.prod.yml` override ACME CA, limits and HSTS only.
- **Caddy serves the client and proxies the server.** The client connects to the site root, so Caddy routes WebSocket upgrades on `/` by the `Connection: Upgrade` header. `/healthz` and `/r/*` go to the game.
- **Multi-stage Dockerfile.** One build stage (`pnpm install --frozen-lockfile --ignore-scripts`, client build, `pnpm deploy --prod`), a `game` target and a `caddy` target.
- **Server runs under `tsx`.** The workspace packages export TypeScript (`main: ./index.ts`), so plain `node` cannot run them yet. Accepted cost: tsx in the runtime image. Upgrade path: a `tsc` build of `bots`, `protocol` and `rules`.
- **Hardening.** Non-root user, read-only root filesystem with tmpfs `/tmp`, all capabilities dropped (Caddy adds `NET_BIND_SERVICE` only), `no-new-privileges`, no secrets baked into images.
- **Operations.** Healthchecks, `restart: unless-stopped`, 60 s stop grace on the game (above the 30 s heartbeat), json-file log rotation, memory and CPU limits in prod. Caddy `stream_timeout 24h` and `stream_close_delay 60s` so reloads do not cut live games.
- **Environment files.** Placeholders are tracked under `deploy/env/*.env.example`. Real values live in `deploy/env/<env>.env`, are gitignored, and are passed with `--env-file`.
- **Versioning.** Images are tagged with the git short SHA (`IMAGE_TAG`). Rollback recreates the stack from an earlier tag.
- **CI.** The GitHub Actions workflow builds images on push and pull request. It does not push to a registry and does not deploy.

## Alternatives considered

- **Kubernetes or a managed PaaS.** Rejected: far more to run than one VPS needs.
- **Serving the client from the game server.** Rejected: Caddy handles TLS and static caching better than Node.
- **Compiling the workspace packages now.** Deferred: it needs build wiring across four packages. The tsx cost is small.

## Consequences

- The runtime image is larger and starts slower than a compiled build.
- `--ignore-scripts` skips esbuild's postinstall. Its native binary must come from optional dependencies. Any esbuild upgrade must be checked with a client build in the image.
- Image digests are not pinned. Tags are pinned.
- Games in progress are cut on container recreation. The 60 s grace period limits this.

## Verification

Passed locally 2026-12-05 (Docker 29.9.3, Compose v5.7.0): `config -q` for base, staging and prod; image build
(game 260 MB, caddy 107 MB); `up --wait` with both services healthy; `/healthz` → `ok`; `/` → 200 `no-cache` with
security headers; `/assets/*.js` → `immutable`, zstd; WebSocket on `wss://localhost/` → `welcome`; `/r/ABCDEF` → 404;
game runs as uid 1000 on a read-only rootfs; a quick match against bots played in a browser through Caddy
(`production/qa/evidence/m2-e5-s03/`). Still open: a real deploy on a VPS with two devices (story AC).

## ADR Dependencies

- Depends on ADR-010 (JSON wire protocol v1): the WebSocket and `/healthz` contract the proxy routes.
- Depends on the workspace layout in `pnpm-workspace.yaml` (`src/*`).

## Engine Compatibility

Web (Vite 8.3.4, TypeScript 7.0.2, Node `^22.12 || ^24 || >=26`). Node image is `node:22.23.2-alpine`. Caddy is `caddy:2.10.2-alpine`. No engine-specific APIs are used.

## GDD Requirements Addressed

None. This is infrastructure. It serves Milestone 2 story M2-E5-S03 (deployment), not a game design requirement. No TR-registry IDs apply.
