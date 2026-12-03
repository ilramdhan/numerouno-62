# ADR-001: Monorepo as pnpm workspaces under `src/*`

Status: Accepted (records the decision confirmed by the user on 2026-12-03, `architecture.md` §1)
Date: 2026-12-03 · Gates: M1-E1-S03 · Workflow tier: minimal

## Context

The game needs one pure rules engine that runs, unchanged, in three places: the client's
offline Web Worker, the bots, and the authoritative Node server. Package boundaries make that
purity checkable instead of a convention. CCGS's web row fixes the code root at `src/`
(hooks, specialists and skills route on it), and `tests/` stays at the repo root.

## Decision

pnpm workspaces, one package per folder under `src/`. `pnpm-workspace.yaml` at the repo root
lists `src/*`; `pnpm-lock.yaml` is the only lockfile.

| Package | Folder | Purpose | May import |
|---|---|---|---|
| `@numerouno/rules` | `src/rules` | Pure deterministic rules engine, seeded RNG injected. Zero runtime deps. | nothing |
| `@numerouno/bots` | `src/bots` | Difficulty tiers; pure decisions over `rules` legal moves. | `rules` |
| `@numerouno/protocol` | `src/protocol` | Wire message types, runtime validation, redacted-view types. | `rules` (types only), its validation lib |
| `@numerouno/client` | `src/client` | Vite app: three.js table, DOM UI, PWA, offline worker. | `rules`, `bots`, `protocol`, three.js |
| `@numerouno/server` | `src/server` | Node WS server: rooms, matchmaking, auth, persistence. | `rules`, `bots`, `protocol`, `ws`, `pg` |

Boundary rules:

1. `rules` imports no other package and no third-party runtime dependency.
2. `rules`, `bots` and `protocol` are environment-free: no DOM globals (`window`, `document`),
   no Node built-ins (`node:*`, `fs`, `net`, …), no `Date` or `Math.random` in `rules`.
3. Only `client` and `server` import `protocol`.
4. `client` never imports `server`, and `server` never imports `client`.
5. Packages import each other by package name (`@numerouno/rules`), never by relative path across
   folders.

## Rationale

- One engine, three hosts: purity is what lets the server replay what the client predicted.
- Real `package.json` boundaries make a forbidden import a dependency error, not a review note.
- `src/*` keeps the CCGS code root intact, so tooling that routes on `src/` keeps working.
- pnpm's strict `node_modules` stops a package using a dependency it did not declare.

## Consequences

- Client files move from the root into `src/client` (index.html, Vite config, entry).
- CI and `project.yaml` commands use pnpm; contributors need pnpm (pinned via `packageManager`).
- Shared dev tools (TypeScript, Vitest, Playwright) live in the root `package.json`.
- Root `tests/` imports packages by name; per-package test folders are not used.
- One more config surface per package (`package.json`, `tsconfig.json`).

## Enforcement

`pnpm lint` runs a boundary check script (no extra dependency) that scans each package's
imports against the table above and exits non-zero on any violation. It runs in CI before the
tests, so a violation blocks the merge. Proven at M1-E1-S03 by adding one forbidden import,
seeing the check fail, and reverting it.

## ADR Dependencies

None upstream. Downstream: ADR-005 (rules purity), ADR-003 (event-sourced rounds),
ADR-004 (redaction in `protocol`), ADR-010 (wire format isolated in `protocol`) rely on these
package boundaries.

## Engine Compatibility

Web row (Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1). pnpm 12.x with Node
`^22.12 || ^24 || >=26`. Vite builds `src/client`; workspace packages resolve through
pnpm symlinks, so no Vite alias is needed.

## GDD Requirements Addressed

Indirect: `design/gdd/rules-variants.md` AC-15 (identical seed + config + log ⇒ identical
state) depends on one pure `rules` package shared by client, bots and server.

## Alternatives considered

- Single package with folder conventions: no enforceable boundary; rejected.
- npm/yarn workspaces: work, but hoisting allows undeclared dependencies; pnpm chosen.
- Workspaces under `packages/`: breaks the CCGS `src/` code root; rejected.
