# Multi-stage build. `build` compiles the client and prunes the server to prod deps.
# Runtime targets: `game` (Node, non-root) and `caddy` (static client + TLS/proxy).
ARG NODE_IMAGE=node:22.23.2-alpine
ARG CADDY_IMAGE=caddy:2.10.2-alpine

FROM ${NODE_IMAGE} AS build
RUN corepack enable
WORKDIR /repo
COPY . .
# --ignore-scripts: pnpm 12 blocks esbuild's unapproved postinstall (ERR_PNPM_IGNORED_BUILDS). Its native
# binary comes via optionalDependencies, so skipping the script is expected to be safe; the runtime check proves it.
RUN pnpm install --frozen-lockfile --ignore-scripts
# Build-time WS URL for the client. Public by design: it ends up in the JS bundle, so no secrets here.
ARG VITE_WS_URL=wss://localhost
ENV VITE_WS_URL=${VITE_WS_URL}
# vite.config.ts writes the client to /repo/dist.
RUN pnpm --filter @numerouno/client build
RUN pnpm --filter @numerouno/server deploy --prod --ignore-scripts /out

FROM ${NODE_IMAGE} AS game
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
# main.ts reads ../../data/config relative to itself, so keep the repo layout: app in src/server, config in data/config.
WORKDIR /srv/app/src/server
COPY --from=build --chown=node:node /out ./
COPY --from=build --chown=node:node /repo/data/config /srv/app/data/config
USER node
EXPOSE 8080
# ponytail: tsx runs the TypeScript workspace packages (their package.json main is ./index.ts) and costs
# a few MB plus JIT startup. A tsc build of bots/protocol/rules would let us drop tsx and run plain node.
CMD ["./node_modules/.bin/tsx", "main.ts"]

FROM ${CADDY_IMAGE} AS caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/dist /srv

# Ops sidecar (M4-E4-S01): backups + checks + alerts, deploy/ops.sh. Same Postgres major as the db, so pg_dump matches.
FROM postgres:17.6-alpine AS ops
RUN apk add --no-cache rclone && install -d -o postgres -g postgres /backups
COPY --chmod=755 deploy/ops.sh /usr/local/bin/ops.sh
USER postgres
ENV HOME=/tmp RCLONE_CONFIG=/tmp/rclone.conf
ENTRYPOINT ["/usr/local/bin/ops.sh"]
CMD ["loop"]
