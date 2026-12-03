# Game Brief — Project Mercy (codename)

Updated: 2026-12-03 · Status: Draft for user review · Owner: Producer

## One-liner

A fast, brutal 3D browser card game where piles of draw-penalties stack until
someone begs for mercy — play instantly with bots offline, or online with
friends via a room link. Indonesian audience first, EN second.

## What it is

An **original** shedding card game whose rules mirror *UNO Show 'Em No Mercy*
(plus Expansion and All Wild variants). The name, logo, card art, and all
assets are original — "UNO" and "Mattel" never appear in product, code names,
or store copy (trademark). Full rules live in `design/gdd/rules-variants.md`
(authored in parallel); this brief and the PRD do not restate card rules.

## Proposed names (pick one, or counter)

| Name | Rationale | Risk |
|---|---|---|
| **AMPUN!** (recommended) | Indonesian for "mercy!" — it is literally what players shout when eliminated; short, memeable, doubles as the in-game mercy call button | Needs an EN subtitle for export ("AMPUN! — No Mercy Cards") |
| **Tanpa Ampun** | "Without mercy" — descriptive, dramatic, strong ID SEO | Longer; harder for non-ID players |
| **Kartu Sadis** | "Savage cards" — playful-cruel tone fits the game | Tone may read harsher than intended |

**Decided 2026-12-03: NumeroUno +62** ("numero uno" = "number one", ES/IT). "AMPUN!" stays as the in-game MERCY call button and elimination shout. Replaces the interim choice "AMPUN! +62".

## Player fantasy

"I survived the pile-up." Tension of watching draw-stacks snowball, the
schadenfreude of mercy-eliminating a friend, and the comeback thrill of
cancelling a 20-card stack. Sessions of 10–25 minutes, 2–10 players.

## Pillars

1. **Cruel but fair** — server-authoritative rules, zero hidden-information leaks; the brutality is the rules, never lag or cheating.
2. **Instant table** — guest play with zero signup; a shared link puts a friend in your room in under 15 seconds.
3. **Feels physical** — a 3D table (three.js) where cards snap, flip, and pile with weight; readable first, pretty second.
4. **Indonesia-first** — ID copy, humor, and voice as the default locale; EN as a first-class second.

## Scope v1 (summary — details in PRD)

- Offline vs bots (3 difficulty tiers), PWA offline-capable.
- Online private rooms (invite link + 6-char code) and quick match, up to 10 players.
- 5 rule modes: Normal, No Mercy, No Mercy + Expansion, All Wild, Custom.
- Guest-first accounts (upgradable), friends, history, stats, seasonal leaderboard.
- Single-VPS hosting.

Out of v1: 20-player/2-deck lobbies, free-text chat, native apps, monetization.

## Reference landscape (from docs/research/)

mainwarga62.id proves the model works for ID audiences (3D board, PWA,
no-account start, room links) — we observe only, copy nothing. open-mercy.com
sets the feature bar for No Mercy rooms (bots, timers, rematch, spectate); our
edge is a configurable Custom mode, better reconnect UX, and a real social
layer. Open-source Colyseus card demos validate the server architecture.

## Build order (high level)

M1 offline + bots → M2 online rooms → M3 accounts/social/leaderboard →
M4 polish + launch. Detail comes later in `production/plan.md`.

## Key risks

| Risk | Mitigation |
|---|---|
| Trademark proximity to Mattel | Original name/art/logo; no UNO strings anywhere; legal re-check before launch |
| 3D perf on mid-range Android | Hard perf budget in PRD §6; quality tiers; low-poly assets |
| Rules ambiguity (Expansion TBDs) | Resolved from Mattel sheet JJB29 (see docs/research/rules-delta-2026-12-03.md); Custom mode still exposes toggles |
| One-person scope creep | Modes share one pure rules engine; stretch goals flagged in PRD |
