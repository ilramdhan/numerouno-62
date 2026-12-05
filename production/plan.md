# Production Plan — NumeroUno +62 (Phase 5)

Updated: 2026-12-03 · Owner: Producer · Status: Draft for user review
Inputs: `design/gdd/rules-variants.md` (ACs cited as AC-n, edge cases as EC-n), `design/prd.md`, `design/game-brief.md`, `docs/architecture/architecture.md` (§10 ADRs), `design/art-bible.md` + `design/assets/*`, `.claude/docs/coding-standards.md`.

## Summary

| Milestone | Goal | Epics | Stories | Model mix (O/S/H/F) |
|---|---|---:|---:|---|
| M1 Offline + bots | Play all 5 modes vs bots on the 3D Warung Kopi table, PWA | 5 | 30 | 17 / 7 / 3 / 3 |
| M2 Online rooms | Server-authoritative rooms, code/link, reconnect, quick match | 5 | 13 | 8 / 3 / 2 / 0 |
| M3 Accounts & social | Guest-first login, friends, history, stats, leaderboard | 5 | 14 | 2 / 10 / 2 / 0 |
| M4 Polish + launch | Arenas, juice, perf/a11y, VPS deploy, soft launch ID | 5 | 14 | 1 / 8 / 3 / 2 |
| **Total** | | **20** | **71** | **28 / 28 / 10 / 5** |

**Estimate scale** (used everywhere below): **S** ≤ 1 day · **M** 1–2 days · **L** 2–3 days. Nothing larger than L (sprint rule). **Model labels**: **opus** = rules engine, netcode/sync/reconnect, bot lookahead, event-sourcing, security/anti-cheat · **fable** = expertise-heavy visual look-dev that sets the game's feel: table lighting + camera rig, card shader/atlas, card animator, avatar pipeline, motion language (user decision 2026-12-03) · **sonnet** = UI/HUD, menus, follow-on arenas built against the fable look-dev reference, VFX, persistence/DB, auth flows · **haiku** = scaffolding, config, copy/i18n, mechanical wiring.

**Evidence by story type** (per `.claude/docs/coding-standards.md` — stated once, applies to every story):

| Type | Required evidence | Location | Gate |
|---|---|---|---|
| Logic | passing Vitest unit test | `tests/unit/[system]/` | BLOCKING |
| Integration | Playwright test OR documented playtest | `tests/integration/[system]/` | BLOCKING |
| Visual | retained screenshot + lead sign-off | `production/qa/evidence/` | BLOCKING |
| UI | retained screenshot of each screen | `production/qa/evidence/` | BLOCKING |
| Config | smoke check pass | `production/qa/smoke-[date].md` | ADVISORY |

Additionally, every player-observable story is run-and-observed with a retained screenshot before it closes (run-and-observe rule — not waived).

---

## ADR gates

Write each ADR (from `docs/architecture/architecture.md` §10) **before** the gated story starts. An unwritten gating ADR blocks the story.

| ADR | Decision | Gate: required before | Status |
|---|---|---|---|
| ADR-001 | Monorepo as pnpm workspaces under `src/*` | M1-E1-S03 | decided (arch §1) — write down |
| ADR-005 | Seeded-RNG purity contract + PRNG choice | M1-E2-S01 | decided (arch §2) — write down |
| ADR-003 | Event-sourced rounds (seed + action log) | M1-E2-S03 | decided (arch §2) — write down |
| ADR-008 | Determinized lookahead for Kejam (K, depth, ≤50 ms budget) | M1-E3-S03 | accepted (adr-008-kejam-lookahead.md) |
| ADR-006 | DOM overlay UI: vanilla DOM (`docs/architecture/adr-006-dom-hud.md`) | M1-E4-S04 | accepted 2026-12-04 |
| ADR-002 | Plain `ws` over Colyseus | M2-E1-S01 | accepted (adr-002-plain-ws.md) |
| ADR-010 | JSON wire format v1 (binary later, isolated in `protocol`) | M2-E1-S01 | accepted (adr-010-json-wire-v1.md) |
| ADR-004 | Redacted per-player views, redaction tested in CI | M2-E1-S02 | accepted (adr-004-redacted-views.md) |
| ADR-007 | Redis deferral & scale path | M2-E4-S01 | accepted (adr-007-redis-deferral.md) |
| ADR-009 | Auth: guest-first upgrade, JWT + resume-token split | M3-E1-S01 | accepted 2026-12-05 (`adr-009-auth-guest-first.md`) |

---

## M1 — Offline play vs bots (3D Warung Kopi table)

**Goal:** a visitor opens the PWA, picks any of the 5 rule modes, and finishes a full match against bots on the 3D Warung Kopi table — fully offline, rules provably correct.
**Exit criteria (demonstrable):** (1) all 15 GDD ACs pass as named Vitest tests; (2) fuzz suite green (invariants below); (3) complete match in each of the 5 modes vs 3 bot tiers, observed and screenshotted; (4) installable PWA plays with network off; (5) perf smoke: 60 fps on mid-range Android profile, main bundle ≤300 KB gz.
**Epics:** E1 Setup · E2 Rules engine · E3 Bots · E4 Client 3D table · E5 M1 QA.

**Fixed critical path (user decision):** `/setup-engine` + `/test-setup` → `@numerouno/rules` via TDD → `@numerouno/bots` → client 3D table. Every story below on the path is marked ⚑.

### M1-E1 Setup & tooling

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M1-E1-S01 ⚑ | `/setup-engine`: web, Vite + TS, pin versions | Config | S | haiku | — | `pnpm dev` serves a page; `project.yaml` engine=web; versions pinned |
| M1-E1-S02 ⚑ | `/test-setup`: Vitest + Playwright + fast-check + CI | Config | S | haiku | S01 | `pnpm test` runs a sample unit + integration test; CI green on push |
| M1-E1-S03 ⚑ | pnpm workspaces `src/*`: rules/bots/protocol/client/server stubs + lint boundary check | Config | S | haiku | S02, ADR-001 | each package builds; boundary rule (arch §1) fails the lint when violated |

### M1-E2 Rules engine `@numerouno/rules` — TDD, tests first

All stories are **Logic** type, evidence in `tests/unit/rules/`. Engine is pure: no I/O, no `Date`, no `Math.random` (ADR-005). GDD edge cases EC-1..20 are distributed into the matching story's tests.

| ID | Title | Est | Model | Deps | Acceptance criteria (GDD §8) |
|---|---|---|---|---|---|
| M1-E2-S01 ⚑ | `RoomConfig` schema, validation, 4 mode presets as JSON | M | opus | E1-S03, ADR-005 | **AC-14**: out-of-range knob rejected; presets load; seeded PRNG injected |
| M1-E2-S02 ⚑ | Deck builders for all modes | S | opus | S01 | **AC-1**: exactly 108/168/192/112 cards, per-type counts per GDD §3.1 |
| M1-E2-S03 ⚑ | Core reducer: state, `applyAction`, `legalActions`, event stream | L | opus | S02, ADR-003 | turn flow §3.2; matching rule per mode; draw rules (untilPlayable / drawOne / All Wild voluntary); EC-9, EC-14 |
| M1-E2-S04 ⚑ | Stacking (official/house/casual/none) | M | opus | S03 | **AC-2, AC-3**; EC-1, EC-4; Roulette never stacks (EC-6 part) |
| M1-E2-S05 ⚑ | Mercy elimination | M | opus | S04 | **AC-4, AC-5, AC-6**; per-card check, stack reset, 2p vs 3+ round end; EC-2, EC-3, EC-13 |
| M1-E2-S06 ⚑ | 7-swap / 0-rotate / Discard All / Skip Everyone | M | opus | S05 | **AC-9**; EC-10, EC-11; swap/rotate cap at 24 |
| M1-E2-S07 ⚑ | Wild Color Roulette | S | opus | S05 | **AC-7**; EC-6 (reshuffle, exhaustion, wilds never match) |
| M1-E2-S08 ⚑ | MERCY call + catch window | M | opus | S03 | **AC-8, AC-9**; EC-12; off-turn `legalActions` for catch/call |
| M1-E2-S09 ⚑ | All Wild mode | M | opus | S03 | **AC-10**; EC-8, EC-18; counts from [GH] behind `cardCounts` knob (see Open Q1) |
| M1-E2-S10 ⚑ | Expansion cards + coins (JJB29) | L | opus | S05 | EC-15, EC-16, EC-17, EC-20; GDD §9 engine defaults for coin timing + stack legality (see Open Q2) |
| M1-E2-S11 ⚑ | Scoring, match target, standings | M | opus | S05 | **AC-11, AC-12, AC-13**; mercy bonus 250; target round(base×N/6); tiebreak chain |
| M1-E2-S12 ⚑ | Determinism & replay | M | opus | S03–S11 | **AC-15**: identical seed+config+log ⇒ identical state; replay runner utility |
| M1-E2-S13 ⚑ | Property/fuzz suite (fast-check) | L | opus | S12, E3-S01 | random legal games to completion: card conservation, turn-order validity, non-eliminated hands < mercyLimit, every `legalActions` output applies cleanly, replay determinism on random logs |

> S13 needs the Santai bot as a driver — it closes after M1-E3-S01, but write the invariant harness here.

### M1-E3 Bots `@numerouno/bots`

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M1-E3-S01 ⚑ | Santai: first legal card, ~1.2 s pace | Logic | S | sonnet | E2-S03 | legal action for N random seeded states; completes full games |
| M1-E3-S02 ⚑ | Lihai: heuristic scoring | Logic | M | sonnet | S01 | hoard wilds, dump high points, target leader, color frequency, stack timing; always legal |
| M1-E3-S03 ⚑ | Kejam: determinized lookahead + hand inference | Logic | L | opus | S02, ADR-008 | ≤50 ms/decision on 2 vCPU profile (measured); beats Santai over M seeded games (sanity) |
| M1-E3-S04 ⚑ | Web Worker offline host (engine + bots off main thread) | Integration | M | opus | S03 | client plays vs 3 tiers through the worker; main thread never runs game logic |

### M1-E4 Client 3D table `@numerouno/client`

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M1-E4-S01 ⚑ | Scene: Warung Kopi table, lighting, camera rig | Visual | L | fable | E1-S03 | per `design/assets/table-arenas.md` A1 + §3 camera (FOV 40, portrait/landscape presets, DPR cap 1.5); art-director sign-off |
| M1-E4-S02 ⚑ | Card atlas (KTX2) + InstancedMesh cards | Visual | L | fable | S01 | all card faces per `design/assets/cards.md`; ≈2 draw calls for cards; suits readable per art bible CVD rules |
| M1-E4-S03 ⚑ | Event-queue animator | Integration | L | fable | S02, E2-S12 | GDD events → tween queue (arc, flip, stack pulse, elimination); UI never leads state; documented playtest |
| M1-E4-S09 ⚑ | Wire M1 asset pack (`assets/m1/`) into client, replacing draft scene/cards — **done 2026-12-04** (`production/qa/evidence/m1-e4-s09/signoff.md`) | Visual | L | opus | S03, asset pack 7132740 | KTX2+meshopt loader; cards from `card_atlas.json`; warung+table+stools+lightmap; bot avatars w/ palette/face swap + clips on events; ≤100 calls/≤150k tris at 10p; landscape+portrait screenshots; see `production/session-state/handover-h6.md` |
| M1-E4-S04 ⚑ | DOM HUD: hand, mercy meter, stack counter, AMPUN! button, timers | UI | L | sonnet | S03, ADR-006 | per `design/assets/ui-hud.md` §2–4; screenshots portrait + landscape |
| M1-E4-S05 ⚑ | Menus: mode select, Custom knob editor, settings | UI | M | sonnet | S04 | all 24 `RoomConfig` knobs editable with validation (AC-14 surfaced); screenshots per screen |
| M1-E4-S06 ⚑ | Offline match end-to-end vs bots | Integration | M | opus | S05, E3-S04 | Playwright: boot → menu ≤5 s budget check, start game, play a card, finish a round; screenshots retained |
| M1-E4-S07 | PWA shell: manifest, service worker, offline cache | Config | M | sonnet | S06 | installable; full offline match with network disabled; smoke check |
| M1-E4-S08 | i18n scaffold: `id` default + `en`, string table keyed by card type IDs | Config | S | haiku | S05 | no hardcoded strings in client; language switch works |

### M1-E5 M1 QA

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M1-E5-S01 | Perf smoke: fps, draw calls, bundle size | Config | M | sonnet | E4-S07 | ≤100 draw calls, ≤150k tris, main bundle ≤300 KB gz (CI check added), 60 fps on target profile; `production/qa/smoke-[date].md` |
| M1-E5-S02 | Structured playtest, all 5 modes | Integration | M | sonnet | E5-S01 | GDD experiential criteria: 4p No Mercy round 3–7 min (revised 2026-12-05 from 8–15); unplayable-card feedback <0.5 s; eliminations read clearly; findings documented |
| M1-E5-S03 | Unplayable-card feedback + `?seed=` on debug doors (from playtest F1/F2) | UI | S | sonnet | E5-S02 | click/tap/keyboard on unplayable card shows reason within 0.5 s; cards focusable; playtest spec `test.fail` removed and green; screenshot |

---

## M2 — Online rooms

**Goal:** two browsers play the same match through the server; rooms by 6-char code / invite link; server is the only authority; disconnects recover.
**Exit criteria:** (1) redaction tests prove no opponent-hand bytes in any serialized view; (2) kill a client mid-match → resume within grace restores seat and full view; (3) quick match forms a room and backfills bots after 30 s; (4) a full match between two real devices on a staging deploy, screenshotted.
**Epics:** E1 Protocol · E2 Server core · E3 Reconnect & timers · E4 Matchmaking & social room features · E5 Client online.

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M2-E1-S01 | `@numerouno/protocol`: message schemas + runtime validation (Zod) | Logic | M | opus | M1-E2-S12, ADR-002, ADR-010 | every schema rejects malformed input; discriminated unions per arch §4 |
| M2-E1-S02 | Redacted `PlayerView` + event redaction | Logic | M | opus | S01, ADR-004 | opponent hands/draw pile never serialized; `CardsDrawn` count-only; spectator view; regression tests in CI |
| M2-E2-S01 | ws server skeleton: connections, rate limits, max message size | Logic | M | opus | E1-S01 | token bucket (10 msg/s), oversize/malformed ⇒ reject + count ⇒ disconnect on abuse |
| M2-E2-S02 | Room lifecycle: create/join by code + `/r/{code}`, host controls | Integration | L | opus | S01 | 6-char unambiguous codes; start/kick/transfer/add-bot/privacy; rematch keeps seats+config, majority-ready |
| M2-E2-S03 | Authoritative game loop: intent → validate → apply → broadcast | Integration | L | opus | S02, E1-S02 | illegal action rejected; two clients see consistent event order; server-side RNG only |
| M2-E3-S01 | Reconnect: resume tokens, grace, snapshot + event backlog | Integration | L | opus | E2-S03 | kill/restore client → seat restored, view consistent; "reconnecting" badge broadcast (grace default: see Open Q3) |
| M2-E3-S02 | Server timers: turn, catch window, auto-play, 3-timeout elimination | Logic | M | opus | E2-S03 | timeout ⇒ forced legal action; 3 consecutive ⇒ eliminated; catch window server-owned (default: see Open Q3) |
| M2-E4-S01 | Quick match queue + bot backfill | Logic | M | opus | E2-S02, ADR-007 | FIFO per rule mode; room at 4+; bots after 30 s (server-configurable); ranked flag set only here |
| M2-E4-S02 | Spectate (eliminated + late joiners) + emotes | Integration | M | sonnet | E2-S03 | spectators see all-hands-hidden view, can emote, cannot act; ~12 emote chips ID/EN, rate-limited, per-player mute |
| M2-E4-S03 | Mid-game leaver → bot replacement | Logic | S | opus | S01 | leaver's seat plays on as bot; marked `left_early` for M3 |
| M2-E5-S01 | Lobby UI: create/join, room code entry, invite link, host panel | UI | M | sonnet | E2-S02 | screenshots per screen; join ≤2 s after click |
| M2-E5-S02 | Online events → animator + Playwright reconnect test | Integration | M | sonnet | E3-S01, M1-E4-S03 | same animation queue online/offline; automated reconnect flow against local server |
| M2-E5-S03 | Staging deploy: Docker Compose (caddy + game-server) | Config | M | haiku | E5-S02 | two real devices finish a match over TLS; smoke check |
| M2-E5-S04 | Real player names on HUD seats + reconnect badge fit | UI | S | sonnet | E5-S02 | online HUD plates, turn label and win banner use room names (offline keeps "Pemain N"/bot names); badge fits at 390 px; screenshots |

---

## M3 — Accounts, friends, history, stats, leaderboard

**Goal:** guest-first identity that upgrades in place; friends and presence; durable history/stats; seasonal ranked leaderboard.
**Exit criteria:** (1) guest → upgraded account keeps history/stats; (2) both login methods work end-to-end on staging; (3) a ranked quick match appears in history, stats, and (after 10 games) leaderboard; (4) private-room and bot games provably never affect ranking.
**Epics:** E1 Auth · E2 Persistence · E3 Friends · E4 Stats & leaderboard · E5 Profile UI.

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M3-E1-S01 | Guest identity: device key, `users` row, JWT session (httpOnly) | Logic | M | opus | M2-E5-S03, ADR-009 | zero-PII guest play; JWT separate from WS resume token |
| M3-E1-S02 | Email magic link | Integration | M | sonnet | S01 | single-use token, 15-min expiry; email send path on staging |
| M3-E1-S03 | Google OAuth (code flow) | Integration | M | sonnet | S01 | login + account linking; UNIQUE(provider, subject) enforced |
| M3-E1-S04 | Guest → account upgrade merge | Logic | M | opus | S02 or S03 | identity attaches to same user id; history/stats/friends survive; unit + integration test |
| M3-E2-S01 | Postgres schema + migrations (arch §6 tables) | Config | M | sonnet | M2-E5-S03 | migrations idempotent; constraints per arch §6; smoke check |
| M3-E2-S02 | Match persistence: seed + action log + placements | Logic | M | sonnet | S01, M2-E2-S03 | finished match replayable from stored seed+log (AC-15 reused as audit) |
| M3-E2-S03 | History API + UI (last 50) | UI | M | sonnet | S02 | mode, placement, score, duration, opponents; screenshot |
| M3-E3-S01 | Friends: request/accept/block + presence | Integration | L | sonnet | E1-S04 | PRD §3 flows; presence via in-memory map (ADR-007); block hides both ways |
| M3-E3-S02 | Invite-to-room from friend list | UI | S | sonnet | S01, M2-E2-S02 | invite lands friend in the room; screenshot |
| M3-E4-S01 | Per-mode stats aggregation | Logic | M | sonnet | E2-S02 | games, wins, win rate, mercy dealt/suffered, largest stack survived, avg placement — match GDD scoring outputs |
| M3-E4-S02 | Seasons + leaderboard materialized view | Logic | M | opus | S01 | 3-month seasons + all-time; ranked quick-match only; min 10 games; refresh on timer; private/bot games excluded (tested) |
| M3-E4-S03 | Anti-abuse anomaly flags | Logic | M | opus | S02 | win-trading patterns + shared-IP pools queue for review; no auto-ban |
| M3-E5-S01 | Profile, stats, leaderboard screens | UI | M | sonnet | E4-S02 | per `design/assets/ui-hud.md` §1 screen list; screenshots |
| M3-E5-S02 | Nickname + avatar picker (incl. hijab/peci options) | UI | S | sonnet | S01 | rename cooldown enforced; screenshot |

---

## M4 — Polish + launch

**Goal:** ship quality — remaining arenas and avatar set, motion/audio juice, perf and a11y budgets enforced, hardened VPS, soft launch in Indonesia.
**Exit criteria:** (1) all perf budgets green in CI and on-device; (2) a11y floor per `ui-hud.md` §5 verified; (3) production VPS runs with TLS, backups, monitoring + alerts; (4) release checklist 100 %, trademark/legal re-check done; (5) soft-launch build live.
**Epics:** E1 Arenas & avatars · E2 Juice (motion/VFX/audio) · E3 Perf & a11y · E4 Infra · E5 Launch.

| ID | Title | Type | Est | Model | Deps | Acceptance criteria |
|---|---|---|---|---|---|---|
| M4-E1-S00 | Arena asset pack A2–A4 (Pasar Malam, Rooftop, Pos Ronda) in `assets/m4/arenas/` - **done 2026-12-04** (`assets/m1/QA.md` "Arenas A2-A4" 73 PASS / 0 FAIL; `assets/m4/README.md`; art-director approved from previews) | Visual | L | fable (desktop, `production/asset-briefs/fable-prompts-m4.md` Prompt C) | M1 asset pack | per `table-arenas.md` A2–A4 + §4; same pipeline/contract as `assets/m1/env/`; budgets per arena; previews viewed; QA all PASS |
| M4-E1-S01 | Pasar Malam arena: integrate S00 pack | Visual | M | opus | S00, M1-E4-S09 | arena selectable; lightmap + tone match previews; budgets hold; sign-off + screenshot |
| M4-E1-S02 | Rooftop Jakarta arena: integrate S00 pack | Visual | S | sonnet | S01 | per A3 via S01's loader; sign-off + screenshot |
| M4-E1-S03 | Pos Ronda arena: integrate S00 pack | Visual | S | sonnet | S02 | per A4 via S01's loader; sign-off + screenshot |
| M4-E1-S04 | Avatar set (original script-built chibi; Quaternius not used) + emote animations — **done 2026-12-04** (`production/qa/evidence/m4-e1-s04/signoff.md`) | Visual | L | fable | M3-E5-S02 | per `avatars.md` slots/reactions/rig budget; sign-off |
| M4-E2-S01 | Motion language pass + Fable redo of S01–S03 look — **done 2026-12-04** (`production/qa/evidence/m4-e2-s01/signoff.md`) | Visual | M | fable | M1-E4-S03 | card arcs/flips/camera per `vfx-audio-cues.md` §Motion Language + `table-arenas.md` §3 numbers (tuned, not copied); sign-off |
| M4-E2-S02 | SFX/VO: audio sprites (ogg/opus), cue table | Integration | L | sonnet | S01 | per `vfx-audio-cues.md` §1; captions for voice lines; no 270-mp3 anti-pattern |
| M4-E2-S03 | VFX particles within budget + reduced-motion mode | Visual | M | sonnet | S01 | `vfx-audio-cues.md` §2–3; `prefers-reduced-motion` honored; sign-off |
| M4-E3-S01 | Perf pass: bundle, fps, quality tiers, GC hitches | Config | L | sonnet | E1, E2 done | all PRD §6 budgets measured on target device; quality tiers (DPR cap, shadows off, post off) switch correctly |
| M4-E3-S02 | A11y pass | UI | M | sonnet | E3-S01 | `ui-hud.md` §5 floor: CVD-safe suits (symbol+color), touch targets, contrast, captions; screenshots |
| M4-E3-S03 | Load-time pass | Config | M | sonnet | E3-S01 | first playable ≤5 s on 4G profile; lazy per-mode assets; smoke check |
| M4-E4-S01 | VPS hardening: prod compose, Postgres backups, monitoring + alerts | Config | L | opus | M3 done | nightly pg_dump offsite 14-day retention; alerts RAM/disk >80 %, WS failures; restore drill documented |
| M4-E4-S02 | CI/CD: deploy on tag, Cloudflare static front | Config | M | haiku | S01 | tag → build → compose pull+up; rollback path documented |
| M4-E5-S01 | Release checklist + legal/trademark re-check + privacy page | Config | M | haiku | E4-S02 | no "UNO"/"Mattel" strings anywhere (grep CI check); ID PDP/GDPR basics: export/delete, privacy page live |
| M4-E5-S02 | Soft launch ID + launch-week watch | Integration | M | haiku | S01 | build public; monitoring reviewed daily for a week; postmortem notes started |

---

## Handover points (session boundaries)

**Rule (restated from `active.md`):** when a session or subagent reaches **~15–20 % remaining context**, stop at the nearest story boundary, update `production/session-state/active.md`, and write a handover prompt in `production/session-state/` (e.g. `handover-[topic].md`). Never hand over mid-story.

Planned boundaries (end session here even with context to spare — these are the natural audit points):

| # | After | Handover carries |
|---|---|---|
| H1 | M1-E1 (setup) | toolchain state, pinned versions, workspace layout |
| H2 | M1-E2-S05 (mid-rules: core + stacking + mercy) | test inventory, which ACs green, engine API surface |
| H3 | M1-E2-S13 (rules complete) | full AC/EC coverage map, fuzz invariants, replay format |
| H4 | M1-E3 (bots) | tier benchmarks, Kejam budget measurements |
| H5 | M1 exit (E4+E5 done) | perf numbers, playtest findings, M1 retro |
| H6 | M2-E3 (server core + reconnect) | protocol version, redaction test list, resume-token design notes |
| H7 | M2 exit · then M3-E1 (auth) · M3 exit | staging URL/state, schema migration head, season config |
| H8 | M4-E3 (pre-launch) | budget measurements, release checklist state |

---

## Open questions & risks

| # | Item | Type | Owner | Blocks | Note / mitigation |
|---|---|---|---|---|---|
| Q1 | All Wild per-card counts still **[GH]** (Mattel HHL33 omits them) | question | user | final sign-off of M1-E2-S09 | build behind `cardCounts` knob; tests parameterized — correction is a data change |
| Q2 | GDD §9 engine defaults: Mercy-coin reaction timing; coin stack-legality (printed vs doubled value) | question | user | M1-E2-S10 close | RESOLVED 2026-12-03: user accepted both GDD defaults |
| Q3 | **Doc conflict — timers**: turn timer GDD default 120 s vs PRD 60 s; disconnect grace GDD knob 20 s vs PRD 45 s | question | user | M2-E3-S01/S02 config values | both host-tunable; only the *defaults* need a ruling |
| Q4 | **Doc conflict — arena scheduling**: `table-arenas.md` tags A2→M2, A3/A4→M3; this plan puts all non-M1 arenas in M4 (per approved phase-5 scope) | question | user | M4-E1 ordering only | pulling A2 into M2 adds ~3 days to M2; default = keep in M4 |
| Q5 | Hot-seat mode: stretch or cut (PRD open Q5) | question | user | nothing until M4 planning | decide at M1 exit review |
| Q6 | Kereta Ekonomi arena A5 (stretch) | question | user | nothing | only if M4 runs early |
| R1 | Bundle ≤300 KB gz with three.js | risk | tech-director | M1 exit | CI size check from M1-E5-S01 onward; tree-shaking + code-split per mode |
| R2 | Kejam bot CPU ≤50 ms on 2 vCPU | risk | tech-director | M1-E3-S03 | ADR-008 sets budget; measured in the story's tests; fallback = lower K/depth |
| R3 | Mattel trademark proximity | risk | producer | M4-E5-S01 (launch) | original name/art enforced since phase 4; grep CI check; legal re-check before launch |
| R4 | One VPS (2 vCPU/4 GB) capacity at launch | risk | producer | M4-E4-S01 | PRD §8 scale triggers monitored from soft launch; vertical upgrade is the planned first step |
| R5 | Mid-range Android 60 fps with 3D arenas | risk | art + tech | M4-E3-S01 | quality tiers designed in from M1-E4-S01; budgets per PRD §6 checked each arena story |
