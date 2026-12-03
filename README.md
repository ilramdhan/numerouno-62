# NumeroUno +62

A fast, brutal 3D browser card game: draw penalties stack until someone shouts
**AMPUN!** Play instantly against bots offline, or online with friends through a
room link. Indonesian first, English second.

> **Status:** early development, milestone M1 (offline game vs bots). Not playable
> yet: the client is still the engine scaffold. See [`production/plan.md`](production/plan.md).

## Modes (planned)

Normal, No Mercy, No Mercy + Expansion, All Wild, and Custom (host-tunable).
Stacking rules (Official / House / Casual) are a room option. Up to 10 players.
Full rules: [`design/gdd/rules-variants.md`](design/gdd/rules-variants.md).

## Stack

| Part | Tech |
|---|---|
| Client | Vite 8, TypeScript 7, three.js 0.186 (3D table), HTML/CSS overlay UI |
| Server | Node + plain `ws` room layer, Postgres |
| Rules | Pure deterministic engine shared by client, bots and server |
| Tests | Vitest 5 + fast-check (unit), Playwright 1.64 (integration) |

## Layout

pnpm workspaces under `src/*` ([ADR-001](docs/architecture/adr-001-pnpm-workspaces.md)):

```text
src/rules/     @numerouno/rules     pure rules engine, seeded RNG, zero deps
src/bots/      @numerouno/bots      bot difficulty tiers
src/protocol/  @numerouno/protocol  wire messages + redacted views
src/client/    @numerouno/client    Vite app (three.js table, UI, offline worker)
src/server/    @numerouno/server    WebSocket server
tests/         unit/ (Vitest), integration/ (Playwright)
data/          tuning config
```

Import boundaries are enforced by `pnpm lint`.

## Develop

Requires Node `^22.12 || ^24 || >=26` and pnpm 12 (`corepack enable`).

```sh
pnpm install
pnpm dev        # client dev server
pnpm build      # build every package
pnpm lint       # package boundary check
pnpm test       # unit + integration (builds the single-file client first)
pnpm smoke      # boot test only
```

## Docs

- Game brief and PRD: [`design/game-brief.md`](design/game-brief.md), [`design/prd.md`](design/prd.md)
- Architecture: [`docs/architecture/architecture.md`](docs/architecture/architecture.md)
- Art bible: [`design/art-bible.md`](design/art-bible.md)
- Plan: [`production/plan.md`](production/plan.md)

## Credits and license

All game names, art and assets are original. Built with the
[Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios)
framework (`.claude/`), MIT licensed — see [`LICENSE`](LICENSE).
