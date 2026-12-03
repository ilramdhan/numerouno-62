# PRD — Project Mercy (codename)

Updated: 2026-12-03 · Status: Draft for user review · Owner: Producer
Companion: `design/game-brief.md` (vision, names) · `design/gdd/rules-variants.md` (all card rules — not restated here)

## 1. Goals, non-goals, target players

| Goals (v1) | Non-goals (v1) |
|---|---|
| Original 3D browser card game mirroring No Mercy rules | Native iOS/Android apps |
| Instant guest play; offline vs bots without a server (PWA) | Free-text chat (moderation cost — emotes only) |
| Online private rooms + quick match, up to 10 players | 20-player/2-deck lobbies (phase 2) |
| Accounts, friends, stats, seasonal leaderboard | Monetization, cosmetics store |
| 60fps on mid-range mobile; runs on one VPS | Spectator-only public streams, tournaments |

**Target players:** Indonesian casual/social mobile-browser players first (friend groups 3–6, sessions 10–25 min); global EN second. i18n: `id` default, `en` complete at launch; all strings externalized.

## 2. Game modes

### Play modes

| Mode | v1 | Notes |
|---|---|---|
| Offline vs bots | Yes | Works fully offline (PWA). Bot tiers: **Santai** (plays first legal card, paced ~1.2s), **Lihai** (greedy heuristics: hoard wilds, target leader), **Kejam** (probabilistic hand inference, stack timing). Bots also fill empty online seats at host's option. |
| Online private room | Yes | Invite link + 6-char code; host-driven start. |
| Quick match | Yes | One-click public matchmaking; fills with bots after 30s wait (configurable server-side). |
| Local hot-seat | **Stretch** | Pass-one-phone. Cheap on top of offline engine, but hidden-hand UX (hand-off screen) is real work — build only if M1 lands early. |

### Rule modes (host picks per room; full rules in `design/gdd/rules-variants.md`)

Normal · No Mercy · No Mercy + Expansion (192 cards) · All Wild (112) · **Custom** (host-tunable: stacking mode Official/House/Casual, timer length, mercy limit, 7/0 toggle, draw-one rule, card counts, action-card scoring 20/10). Custom is our headline edge: the reference site exposes none of these.

## 3. Accounts and social

| Feature | Proposal |
|---|---|
| Login | **Guest-first**: play instantly with device-local identity; upgrade in place (history/stats migrate). Sign-in methods: **email magic link + Google OAuth**. No passwords stored. |
| Nickname | Unique handle + display name; profanity filter (ID+EN lists); rename cooldown 30 days. |
| Profile/avatar | Preset avatar gallery (original art) + color. No image upload in v1 (moderation cost). |
| Friends | Request/accept/block; online presence; invite-to-room from friend list. |
| Game history | Last 50 matches: mode, placement, score, duration, opponents. |
| Statistics | Per rule mode: games, wins, win rate, mercy-eliminations dealt/suffered, largest stack survived, avg placement. |
| Leaderboard | **Seasonal (3 months) + all-time**, per rule mode. **Anti-abuse: only ranked quick-match games count** — private rooms and bot games never award ranking (friend-farming is otherwise trivial). Minimum 10 ranked games to appear; server-side anomaly flags (win-trading patterns, shared IP pools) queue for review. |

## 4. Room features

| Feature | Spec |
|---|---|
| Host controls | Start, rule mode + Custom settings, kick, transfer host, fill seat with bot, room privacy. |
| Rematch | One-tap rematch keeps seats and settings; majority-ready starts. |
| Spectate | Eliminated players spectate (hands stay hidden until round end); late joiners may spectate in private rooms. |
| Turn timer | Default 60s (host-tunable 15s–2min in Custom). Reference uses a fixed 2min — too slow. |
| Timeout auto-play | Auto-draw/forced legal play on timeout; 3 consecutive timeouts = eliminated (matches open-mercy). |
| Disconnect | 45s grace with visible "reconnecting" badge to other players; auto-play covers missed turns; reconnect restores seat via session resume token. Reference gives only 20s then auto-draw with no visible state. |
| Emotes / quick chat | ~12 emote chips + preset phrases (ID/EN), per-player mute, rate-limited. **No free chat in v1** (moderation cost). |

## 5. Improvements over reference sites

1. **Custom rule mode** — timer, mercy limit, stacking mode, 7/0, draw-one, card counts all host-tunable (open-mercy exposes none).
2. **Reconnect done right** — session resume token, visible reconnect state, longer grace (refs: best idea in jackerle/uno; invisible on open-mercy).
3. **Bots as seat fillers** anywhere (quick match backfill, host-added, mid-game replacement of leavers) with human-paced moves.
4. **Offline PWA play** — full game vs bots with no server at all.
5. **Social layer** — friends, presence, invite-to-room; refs have either accounts or rooms, rarely both.
6. **Performance discipline** — meshopt/Draco + KTX2 textures, ogg/opus audio sprites vs the reference's 270 mp3s; quality tiers; `prefers-reduced-motion`.
7. **Accessibility** — colorblind-safe card suits (symbol + color), large touch targets, captions for voice lines.
8. **Mercy-call UX** — off-turn MERCY button with catch window as a first-class, satisfying moment (big button, haptics, VO).

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | 60fps on mid-range Android (e.g. 2022 Snapdragon 6-series, Mali-G57). Budgets: ≤100 draw calls/frame (instanced cards), ≤150k triangles in view, ≤64MB GPU textures (KTX2/Basis), JS main bundle ≤300KB gz, no GC-visible hitches during play. Quality tiers: DPR cap, shadows off, post off. |
| Load time | First playable (menu interactive) ≤5s on 4G / mid-range device; room join ≤2s after click. Lazy-load per-mode assets. |
| Offline | PWA: installable, offline bots mode fully functional without server; service-worker cached assets. |
| Anti-cheat | **Server-authoritative**: server holds the only true game state; clients receive only their own hand + public info (counts, discard). Hidden hands are **never serialized to any client**. All plays validated server-side by the shared rules engine. Server-side RNG. |
| Privacy | Minimal PII (email only, for login). Guest play needs zero PII. No third-party trackers in v1. Comply with ID PDP Law + GDPR basics: data export/delete on request, privacy page. COPPA-adjacent caution: no chat, preset avatars. |
| Reliability | Rooms survive server restart is **not** required in v1 (in-memory rooms acceptable); accounts/stats are durable (Postgres). Nightly backups. |

## 7. Tech stack summary

| Layer | Choice |
|---|---|
| Client | Vite + TypeScript, three.js (3D table), PWA |
| Rules | **Shared pure rules-engine package** (`packages/rules-engine`): no I/O, fully deterministic, unit-tested; imported by client (offline/bots) and server (authority) |
| Server | Node + plain `ws` + thin room layer (rooms, redacted views, reconnect tokens, matchmaking) — see docs/architecture/architecture.md (ADR-002; supersedes earlier Colyseus pick) |
| Persistence | Postgres (accounts, friends, history, stats, leaderboard). Redis **optional, deferred** — add only for multi-process presence/matchmaking; one process doesn't need it |
| Infra | Single VPS, Docker Compose, Caddy (auto-TLS) — see §8 |

## 8. Hosting — one VPS

### Sizing reasoning

Per room (10 players max, typical 4–6): authoritative state ≈ a few KB; with room-layer overhead, buffers, timers budget **~1–2MB RAM/room**. Turn-based traffic is tiny: ~1 action/2–5s/room, broadcast to ≤10 clients → **~5–10 msgs/sec/room**, messages <1KB. CPU per action is trivial (rules-engine validation); the real costs are WebSocket connection count and Node's per-connection memory (~50–100KB each).

| | Minimum | Recommended |
|---|---|---|
| vCPU | 2 | 4 |
| RAM | 4 GB | 8 GB |
| Disk | 40 GB NVMe | 80 GB NVMe |
| Bandwidth | 2 TB/mo | 4 TB/mo |
| Est. capacity | ~150 concurrent rooms / ~600 players | ~500 concurrent rooms / ~2,500 players |

(Capacity bound by RAM: e.g. recommended = 8GB − ~2.5GB for OS/Postgres/Caddy ≈ 5.5GB → 500 rooms × 2MB + 2,500 conns × 100KB ≈ 1.25GB, leaving ample headroom — CPU on a turn-based game will not be the limit. Static assets served via Cloudflare free tier in front, so game traffic is WebSocket-only.)

### Software layout

Docker Compose: `caddy` (TLS, static files, WS reverse proxy) · `game-server` (Node/ws, 1 process; scale to 1-per-core later) · `postgres` (named volume) · `backup` (nightly `pg_dump` → offsite object storage, 14-day retention) · monitoring: `node-exporter` + Grafana Cloud free tier (or Uptime Kuma minimum) — alert on RAM >80%, disk >80%, WS connect failures.

### When to scale beyond one VPS

Trigger: sustained RAM >70%, p95 action→broadcast latency >150ms, or >~2,000 concurrent players. Path, in order: (1) bigger VPS (vertical — cheapest), (2) split Postgres to managed DB, (3) multiple game-server processes with room-id sticky routing in Caddy + Redis presence, (4) second region for latency. v1 architecture (stateless-ish rooms, Postgres for durable data) makes each step additive.

## 9. Milestones (high level — detail later in `production/plan.md`)

| M | Deliverable | Proves |
|---|---|---|
| M1 | Offline + bots: 3D table, all 5 rule modes vs bots, PWA | Rules engine correct & fun; perf budget met |
| M2 | Online rooms: private room + code/link, quick match, timers, reconnect, spectate, emotes | Netcode + server authority |
| M3 | Accounts/social: login, profiles, friends, history, stats, leaderboard | Retention layer |
| M4 | Polish + launch: VO/SFX, juice, a11y pass, load-time pass, VPS hardening, soft launch ID | Ship quality |

## 10. Open questions for the user

1. **Name**: AMPUN! / Tanpa Ampun / Kartu Sadis — or counter-propose? (Brief has rationale.)
2. **Login methods**: confirm email magic link + Google OAuth (adding Apple/Discord later is easy; each adds setup now).
3. **Leaderboard policy**: confirm ranked = public quick match only; min 10 games to rank; 3-month seasons.
4. **Turn timer default**: 60s proposed (open-mercy uses 2min). Confirm default + Custom range 15s–2min.
5. **Hot-seat**: keep as stretch goal, or cut outright from v1?
6. ~~Expansion rule TBDs~~ — resolved from the official Mattel sheet JJB29 (docs/research/rules-delta-2026-12-03.md, "RESOLVED" section).
7. **VPS budget**: is the recommended tier (~US$20–40/mo, e.g. Hetzner CPX31/CAX31-class) acceptable, or start minimum and upgrade?
8. **CDN**: OK to put Cloudflare free tier in front for static assets (reference site does this; saves VPS bandwidth)?
