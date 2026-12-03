# ADR-008: Determinized lookahead for Kejam (K, depth, budget)

Status: Accepted (user, 2026-12-04; the 50 ms budget is re-checked by measurement in M1-E3-S03)
Date: 2026-12-04 · Gates: M1-E3-S03 · Workflow tier: minimal

## Context

Architecture §5 defines Kejam as "Lihai heuristics + determinized lookahead + hand inference",
with a budget of about 50 ms per decision so that a 10-bot server room stays cheap (risk R2).
The rules engine is pure and its state is plain JSON (ADR-003, ADR-005), so cloning a state and
simulating from it costs nothing extra.

Measured on 2026-12-04 (dev machine, No Mercy, Lihai + `legalActions` + `applyAction` per step):
about 10 µs per step at 4 players and 7 µs at 10 players. Assuming a 2 vCPU VPS is about 4× slower,
one step costs about 40 µs, so 50 ms allows roughly 1000 simulated steps per decision.

Hidden information matters for fairness: `GameState` holds every hand and the draw-pile order.
A bot that reads them cheats, and online play will redact them anyway (ADR-004).

## Decision

1. **Public information only.** Kejam never reads opponents' hands or the draw-pile order.
   An `observe(state, me)` function in `@numerouno/bots` extracts what the seat may see: its own
   hand, the discard pile, `outOfPlay`, opponents' hand counts, `activeColor`, `pendingDraw`,
   `coins` and direction. It is replaced by the `PlayerView` from ADR-004 (M2-E1-S02) when that
   exists. Test: two states that differ only in hidden cards produce the same decision.
2. **Determinization.** The unseen cards (deck minus own hand, discard pile and `outOfPlay`) are
   dealt at random into opponents' hands, keeping each hand's count, and the rest becomes the
   draw pile. **K = 8** samples per decision, each with its own `RngState`.
3. **Hand inference.** Kejam records per-seat facts from events. A seat that drew with no pending
   stack held no card matching the top color or symbol at that moment; such cards are not dealt to
   that seat until it draws again. The constraint is soft: if a sample cannot be dealt after a
   few retries, the constraint is dropped for that sample.
4. **Search.** For each of Kejam's legal actions and each sample: apply the action, then let every
   opponent take one turn with **Lihai** until the turn returns to Kejam. The depth is one table
   rotation, with opponents modeled as Lihai.
5. **Leaf evaluation.** A win scores +∞ and an elimination of Kejam scores −∞. Otherwise the score
   is the gap between Kejam's hand (card count and points) and the strongest opponent's hand,
   plus Kejam's distance to `mercyLimit`. Kejam picks the action with the best mean over the
   samples; ties follow Lihai's ordering.
6. **Budget is a simulation count, not wall time.** At most **1000** `applyAction` calls per
   decision. If candidates × rotation length exceeds the cap, K is lowered first, then the
   candidates are pruned to Lihai's top N. Decisions stay deterministic and testable. The 50 ms
   limit is measured in tests (R2 fallback: lower K or the cap).
7. **Determinism.** The host passes the bot a seed, as in ADR-005. No `Math.random`.

## Consequences

- S03 acceptance criteria:
  - p95 ≤ 50 ms per decision, measured in a test with the 2 vCPU scaling.
  - Kejam beats Santai over M seeded rounds.
  - The information-leak test from item 1 passes.
- ponytail: opponents are modeled as Lihai, but humans play differently. Upgrade: a mixed-weight
  opponent model.
- ponytail: the depth is one table rotation. Upgrade: deeper search if the budget allows after
  measurement.
- ponytail: inference memory is per round and is discarded at round end.

## ADR Dependencies

Upstream: ADR-003 (pure `applyAction`), ADR-005 (seeded RNG as data), ADR-004 (redacted view,
which replaces `observe`).
Downstream: none.

## Engine Compatibility

Web row (Vite 8.3.4, TypeScript 7.0.2). Pure TypeScript over `@numerouno/rules`, with no engine
or library API. The same code runs in a Web Worker (offline) and in Node on the server (online).
`performance.now()` is used only in tests.

## GDD Requirements Addressed

`design/gdd/rules-variants.md` §6 Dependencies: bots consume the legal-move enumeration exposed
by the engine. Kejam plays only `legalActions` outputs. Plan risk R2 (CPU budget).

## Alternatives considered

- Reading the full state: this is cheating, and ADR-004 redaction will block it; rejected.
- ISMCTS: stronger, but too costly for 50 ms with 10 bots per room; deferred.
- A wall-clock budget: nondeterministic and flaky in tests; rejected.
