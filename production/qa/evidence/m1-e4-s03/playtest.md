# M1-E4-S03 Event-queue animator — documented playtest

Date 2026-12-04. Build `pnpm build:single` → `dist-single/index.html` (618.37 kB, gzip 162.10 kB). Shots by
`.claude/scripts/page-shot.sh … --full` (headless Chrome, real WebGL), 0 uncaught errors on every run.

| Shot | Query, wait | What it shows |
|---|---|---|
| `01-bots-landscape.png` | `play=bots`, 6 s | 4p table (you at 6, Santai 10, Lihai 12, Kejam 2). Mid-animation: a CardsDrawn stream of face-down cards gliding from the draw pile to the 12 o'clock seat; your 7-card hand fanned face-up; discard on the felt. HUD line `turn: seat 0 (you) · hand 7 · stack 0` is the *previous* snapshot while the stream plays (UI does not lead). |
| `02-bots-later.png` | `play=bots`, 14 s | Later in the same kind of round: hand and fan counts changed, discard grows. |
| `03-offline-your-turn.png` | `play=offline`, 6 s | Bots ran to your turn and the queue drained; table shows the latest snapshot, `Space: play` prompt. |
| `04-bots-portrait.png` | `play=bots&orient=portrait`, 9 s | Portrait camera preset with the same match layer. |
| `05-cards-table-fan.png` | `cards=table`, 3 s | The S02 demo fan after the interpenetration fix: one tilted plane, each card 0.004 (thickness 0.003 + 0.001) up the normal, drawn in index order. No card cuts another. |

## Observed

- Events seen animating: CardPlayed (arc to discard), CardsDrawn (lift + glide, own cards flip, opponents stay
  face-down; big draws stream capped at 12 cards / 0.6 s), StackGrew (top-card slam pulse), PlayerEliminated
  (fan slides off with bounce.out over a 2.6 s beat). Others (TurnChanged, MercyCalled, HandsSwapped/Rotated,
  RoundEnded…) have no motion yet: their snapshot lands when the queue reaches them.
- No desync: the HUD line and card layout always come from the same shown snapshot; a new snapshot appears only
  after its own tweens. The unit tests pin this (`tests/unit/client/animator.test.ts`).
- Timing feel: one bot turn ≈ 0.35–1 s of motion; a full worker reply (several bot turns) can queue 2–4 s of
  animation. Feels readable in `?play=bots`; with a 4-player round it never hit the 8-update fast-forward cap.
- Draw calls in the play view: **23** (warung 22 + 1 card InstancedMesh), ~3.5k tris, ~40 cards; portrait 21.

## Issues / follow-ups

- Swap/rotate bundles, deal and win beats are not animated (spec rows exist in vfx-audio-cues §1) — S04 polish.
- Opponent fans/draw pile show at most 12 cards; counts belong in the S04 HUD.
- MOTION is one exported const in `src/client/scene/animator.ts`, not yet a data file with §1 safe-range clamps
  (fast mode / reduced motion arrive with Settings, S05).
- Headless screenshots arrive before the first worker reply at short waits (empty table); waits ≥ 6 s used.
