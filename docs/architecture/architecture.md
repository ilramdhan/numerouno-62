# Architecture Blueprint — NumeroUno +62

Updated: 2026-12-03 · Status: Draft for user review · Owner: Technical Director
Inputs: `design/prd.md`, `design/gdd/rules-variants.md`, `production/session-state/active.md`
Stack: Vite + TypeScript, three.js, Node WebSocket server, Postgres, PWA. All library versions: **pin at setup**.

## 1. Monorepo layout (pnpm workspaces)

CCGS's web row sets the code root to `src/`. A monorepo needs multiple packages, so **the workspaces live under `src/`** — `pnpm-workspace.yaml` at the repo root lists `src/*`. This keeps the CCGS code root intact (hooks, specialists and skills that route on `src/` keep working) while giving pnpm real package boundaries. `tests/` stays at the repo root per the web row.

```text
pnpm-workspace.yaml          # packages: ["src/*"]
src/
├── rules/      @numerouno/rules
├── bots/       @numerouno/bots
├── protocol/   @numerouno/protocol
├── client/     @numerouno/client   (Vite app)
└── server/     @numerouno/server   (Node app)
tests/                       # Vitest unit + Playwright integration (web row)
```

| Package | Purpose | Dependencies |
|---|---|---|
| `@numerouno/rules` | Pure deterministic rules engine. Seeded RNG injected. **Zero runtime deps.** No I/O, no `Date`, no `Math.random`. | — |
| `@numerouno/bots` | Difficulty tiers; pure decision functions over `rules` legal moves. | `rules` |
| `@numerouno/protocol` | Client↔server message types + runtime validation (Zod, pin at setup) + redacted-view types. | `rules` (types only) |
| `@numerouno/client` | three.js table, DOM UI, PWA, Web Worker hosting bots offline. | `rules`, `bots`, `protocol`, three.js |
| `@numerouno/server` | WS server: rooms, matchmaking, auth, persistence. | `rules`, `bots`, `protocol`, `ws`, `pg` |

Dependency rule (enforced by review + a lint boundary check): `rules` imports nothing; nothing but `client`/`server` imports `protocol`; `client` never imports `server` or vice versa.

## 2. Rules engine API (`@numerouno/rules`)

A reducer with an event stream. The GDD's §7 `RoomConfig` is the single config type; the four fixed modes are JSON presets in `data/config/modes/*.json`, Custom is a validated user-edited preset (GDD AC-14).

```ts
type GameState = {
  config: RoomConfig;              // frozen at round start
  seed: RngState;                  // serializable PRNG state (e.g. xoshiro)
  phase: 'playing' | 'roundOver' | 'matchOver';
  players: PlayerState[];          // hand: CardId[], eliminated, calledMercy, coins, score
  currentPlayer: number; direction: 1 | -1;
  drawPile: CardId[]; discardPile: CardId[];
  activeColor: Color; pendingDraw: { total: number; lastValue: number } | null;
  catchWindow: { offender: number; closesAfterSeq: number } | null;
  seq: number;                     // action counter, drives determinism checks
};

function applyAction(state: GameState, action: Action): { state: GameState; events: GameEvent[] };
function legalActions(state: GameState, playerIndex: number): Action[];
function buildDeck(config: RoomConfig): CardId[];       // AC-1
function validateConfig(config: unknown): RoomConfig;    // AC-14, shared with protocol
```

- **Actions** (player intents): `playCard`, `drawCard`, `pass`, `chooseColor`, `callMercy`, `catchCall`, `chooseSwapTarget`, `useCoin`, `startRound`. Timers are *not* in the engine — server/offline-host translate a timeout into a forced legal action (auto-play).
- **Events** (facts, append-only): `CardPlayed`, `CardsDrawn{count,who}`, `StackGrew{total}`, `StackResolved`, `PlayerEliminated`, `TurnChanged`, `ColorChosen`, `HandsSwapped`, `HandsRotated`, `MercyCalled`, `CallCaught`, `RoundEnded{scores}`, `DeckReshuffled`. Events carry everything animation needs; the client never diffs state to infer what happened.
- **Determinism**: same seed + config + action log ⇒ identical state (GDD AC-15). This is the anti-cheat audit trail, the replay format, and the bot-lookahead substrate.
- Off-turn actions (`catchCall`, `callMercy` at ≤2 cards, coin reaction at knockout) are legal for non-current players; `legalActions` encodes this so bots, UI hints, and server validation share one truth.

## 3. Hidden information & anti-cheat

- **Server-authoritative**: the server holds the only full `GameState`. Clients send intents; the server validates with `legalActions`, applies, and broadcasts.
- **Redacted views**: per player, the server derives `PlayerView = { yourHand, publicState (counts, discard top, pending stack, turn, timers), events[] }`. Opponent hands and the draw pile are **never serialized to any client** (PRD §6). Events are redacted too: an opponent's `CardsDrawn` carries count only. Spectators get the all-hands-hidden view.
- **Input validation**: every inbound message parsed by `protocol` schemas (reject on failure), then checked against `legalActions`. Illegal ⇒ rejected + counted; repeated abuse ⇒ disconnect.
- **Rate limits**: per-connection token bucket (e.g. 10 msgs/s, emotes stricter) + max message size. RNG is server-side only.

## 4. Netcode (`@numerouno/server`)

**Decision: plain `ws` + a thin room layer, not Colyseus.** Colyseus's core value is automatic delta state sync — which we cannot use, because our protocol is redacted per-player views + an event stream, and the rules engine already is the state model. What remains (rooms, reconnect tokens, matchmaking) is a few hundred lines on `ws` for a turn-based game, versus adopting Colyseus's Schema types, room lifecycle, and upgrade cadence as a framework dependency. The PRD §7 named Colyseus; this supersedes it pending user confirmation (ADR-002). Reversibility: the room layer is ~small and sits behind `protocol`, so swapping later is contained.

| Concern | Design |
|---|---|
| Room lifecycle | `createRoom(config)` → 6-char code (unambiguous alphabet, no 0/O/1/I) + invite URL `/r/{code}`. Host: start, kick, transfer, add bot, privacy. Rematch keeps seats + config, majority-ready starts. Rooms are in-memory (PRD: restart-survival not required in v1); finished matches persist to Postgres. |
| Quick match | In-memory FIFO queue per rule mode; forms a room at 4+, backfills with bots after 30 s (server-configurable). Ranked flag set only here. |
| Reconnect | On join, server issues an opaque resume token (random 128-bit, maps to seat). Disconnect ⇒ `disconnectGraceSec` grace (PRD: 45 s online), badge broadcast, auto-play covers turns; token restores the seat with full `PlayerView` snapshot + event backlog since last ack. |
| Turn timer / auto-play | Server-owned timers (turn, catch window, grace). Timeout ⇒ server applies forced legal action (draw / forced play per mode); 3 consecutive timeouts ⇒ eliminated. |
| Spectators | Eliminated players + late joiners (private rooms): subscribed to the spectator view, may emote, cannot act. |
| Message schema | `protocol` defines discriminated unions: client→server `{type, roomCode?, action?, ...}` (join, create, action, emote, resume, queue); server→client `{type, view?, events?, error?}` (viewSnapshot, events, roomUpdate, error, pong). JSON in v1 (turn-based traffic is tiny — PRD §8); binary encoding is a later optimization, isolated inside `protocol`. |

## 5. Bots (`@numerouno/bots`)

One decision function per tier: `decide(view: PlayerView | GameState, legal: Action[], rng) → Action` — bots consume the same `legalActions` as everyone. Offline they run in a **Web Worker** (keeps the render loop clean; the worker hosts the full engine as the authoritative offline "server"); online they run **in-process** on the server with human-paced delays.

| Tier | Approach |
|---|---|
| **Santai** | First legal card, ~1.2 s pace. Baseline + fuzz-test driver. |
| **Lihai** | Heuristic scoring of each legal action: hoard wilds, dump high-point cards, target the leader with draws/7-swap, color frequency, stack-timing rules. |
| **Kejam** | Lihai heuristics + **determinized lookahead**: sample K determinizations of hidden hands (consistent with observed counts/draws), shallow expectimax over 1–2 plies using the pure engine's `applyAction`; plus hand inference from play history. Budgeted (e.g. ≤50 ms per decision) so 10-bot server rooms stay cheap. |

## 6. Persistence (Postgres)

| Table | Key columns |
|---|---|
| `users` | id, handle (unique, citext), display_name, avatar_id, is_guest, guest_device_key, created_at, rename_cooldown_until |
| `auth_identities` | id, user_id FK, provider (`magic_link`/`google`), provider_subject, email, UNIQUE(provider, provider_subject) |
| `friendships` | user_a, user_b (a<b), status (`pending`/`accepted`/`blocked`), requested_by, created_at |
| `matches` | id, rule_mode, config_json, ranked bool, season_id FK null, started_at, ended_at, seed, action_log_json (replay/audit) |
| `match_players` | match_id, user_id (null for bots), seat, placement, score, eliminations_dealt, eliminated_by_mercy bool, left_early bool |
| `mode_stats` | user_id, rule_mode, season_id (null = all-time), games, wins, mercy_dealt, mercy_suffered, largest_stack_survived, placement_sum |
| `seasons` | id, starts_at, ends_at (3-month cadence) |
| `leaderboard` | materialized view over `mode_stats` WHERE ranked games ≥ 10, per (season, mode); refreshed on a timer |

- **Auth flow**: guest-first — client generates a device key, server issues a guest `users` row + session JWT; upgrade attaches an `auth_identities` row to the *same* user id, so history/stats migrate for free. Magic link = single-use token emailed, 15-min expiry. Google = OAuth code flow. Sessions: signed JWT (httpOnly cookie) + the WS resume token is separate and short-lived.
- **Presence**: in-memory map in the single server process. Redis deferred until multi-process (PRD §8 scale path, ADR-007).

## 7. Client architecture (`@numerouno/client`)

| Concern | Design |
|---|---|
| Scene graph | One `Table` scene: table mesh, per-seat hand anchors, discard/draw piles, camera rig (fixed orbit presets, portrait + landscape). Render loop = fixed `requestAnimationFrame`; game logic never runs in it — it only consumes the animation queue. |
| Event-queue animator | Rules `GameEvent[]` append to a queue; the animator pops sequentially (or in declared-parallel groups) and emits tweens (card arcs, flips, stack pulses, elimination). State text/UI updates fire when the corresponding tween lands, so what you see never leads what happened. Offline and online feed the same queue — the client cannot tell the difference. |
| Cards | **One InstancedMesh** for all cards (≤192), per-instance UV offset into a **KTX2 texture atlas** of card faces. Draw calls for cards ≈ 2 (faces + backs), well inside the ≤100 budget. meshopt/Draco for the table set. |
| DOM overlay UI | All UI (menus, lobby, hand fan optional-DOM, emotes, MERCY button, timers, settings) is DOM/CSS over the canvas — free a11y, i18n, and layout. three.js renders only the table. No UI framework decision forced here; keep it small (ADR-006). |
| i18n | `id` default, `en` complete; all strings in locale JSON; card names come from one string table keyed by stable card type IDs (GDD §6). |
| PWA / offline | Service worker precaches app shell + per-mode assets (lazy per PRD); offline mode runs engine+bots in the Web Worker; installable manifest. Online-only features (accounts, quick match) degrade with clear messaging. |
| Perf budgets (PRD §6) | 60 fps on 2022 Snapdragon 6-class; ≤100 draw calls; ≤150k tris; ≤64 MB GPU textures (KTX2); JS main bundle ≤300 KB gz (three.js tree-shaken, rules/bots shared not duplicated); no GC hitches in play (pre-allocated tween/event pools); quality tiers: DPR cap, shadows off, post off. First playable ≤5 s on 4G. |

## 8. Testing strategy

| Layer | Tooling | What |
|---|---|---|
| Rules unit | Vitest (`tests/unit/rules/`) | GDD §8 acceptance criteria 1–15 become named deterministic tests (seeded RNG), one file per rules area (deck, stacking, mercy, call, scoring, config). |
| Property/fuzz | Vitest + fast-check (pin at setup) | Random legal games to completion (Santai bots as drivers): invariants hold at every step — card conservation (every card in exactly one zone), hand size < `mercyLimit` for non-eliminated players, `legalActions` output always applies cleanly, replay determinism (AC-15) on random logs. |
| Protocol | Vitest | Every schema rejects malformed input; redaction tests assert no opponent-hand bytes in any serialized view (regression-critical). |
| Bots | Vitest | Each tier returns a legal action for N random states; Kejam beats Santai over M seeded games (sanity, not blocking). |
| Client smoke | Playwright (`tests/integration/`) | Boot → menu interactive, start offline game, play one card, reconnect flow against a local server. Screenshots retained per CCGS visual-evidence rule. |

## 9. Deployment — one VPS

Per PRD §8 (authoritative for sizing, capacity math, and scale triggers — not restated). Docker Compose: `caddy` (auto-TLS, static files, WS reverse proxy) · `game-server` (1 Node process) · `postgres` (named volume) · nightly `pg_dump` → offsite object storage, 14-day retention · monitoring `node-exporter` + Grafana Cloud free tier (alerts: RAM/disk >80%, WS connect failures). Cloudflare free tier fronts static assets (PRD open question 8). CI: GitHub Actions — typecheck, Vitest, Playwright, image build; deploy = compose pull + up on tag.

## 10. Candidate ADRs

| ADR | One-liner |
|---|---|
| ADR-001 Monorepo under `src/` | pnpm workspaces as `src/*` to reconcile CCGS code root with package boundaries. |
| ADR-002 Plain `ws` over Colyseus | Event-stream protocol + redacted views make Colyseus's state sync dead weight; supersedes PRD §7. **Needs user confirmation.** |
| ADR-003 Event-sourced rounds | `seed + action log` as replay, audit, and reconnect-backlog format. |
| ADR-004 Redacted per-player views | Hidden hands never serialized; redaction tested in CI. |
| ADR-005 Seeded-RNG purity contract | Engine purity rules and the PRNG choice. |
| ADR-006 DOM overlay UI (framework or vanilla) | Decide vanilla/lit/preact for the overlay before M1 UI work. |
| ADR-007 Redis deferral & scale path | In-memory presence/queue now; triggers and path per PRD §8. |
| ADR-008 Determinized lookahead for Kejam | Sampling + budget parameters for the top bot tier. |
| ADR-009 Auth: guest-first upgrade | Device-key guests, identity attach, JWT + resume-token split. |
| ADR-010 JSON wire format v1 | JSON now, binary later isolated in `protocol`. |
