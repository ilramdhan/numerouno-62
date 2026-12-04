# ADR-005: Seeded-RNG purity contract + PRNG choice

Status: Accepted (records the decision in `architecture.md` §2, confirmed by the user on 2026-12-03)
Date: 2026-12-03 · Gates: M1-E2-S01 · Workflow tier: minimal

## Context

`@numerouno/rules` must be a pure function of `seed + config + action log` (GDD AC-15). That one
property is the replay format, the anti-cheat audit trail (arch §3), the reconnect backlog
(ADR-003) and the substrate for bot lookahead (ADR-008). Shuffles, reshuffles and the start card
all need randomness, so randomness must enter the engine as data, never as a side effect.

The prototype (`src/client/game/rules.ts`) uses mulberry32: a closure that mutates hidden state
and has a 32-bit seed. A client that sees its first few cards can brute-force all 2³² seeds in
seconds and predict the whole draw pile. That breaks arch §3 (the draw pile is never revealed).

## Decision

### PRNG: xoshiro128**

- State: four uint32 words, stored in `GameState.seed` as a plain JSON tuple `[a, b, c, d]`
  (`RngState`). It serializes with the rest of the state, with no custom codec.
- Implementation lives in `src/rules/` (about 10 lines, zero dependencies, `Math.imul` and
  `>>> 0` only). Seeding uses splitmix32 to expand one uint32 into the 4-word state, so a
  zero state cannot occur.

### Purity contract

1. **Pure API.** `nextU32(s: RngState): [value: number, next: RngState]`. The reducer threads
   RNG state through `GameState`; there is no closure or module-level mutable state.
2. **Integers only.** `randInt(s, n)` uses rejection sampling (unbiased, no floats).
   `shuffle(s, cards)` is Fisher–Yates on top of `randInt`, returning a new array and the next
   state. No float RNG exists in the engine, so no cross-runtime float drift is possible.
3. **Seeds come from outside.** The server (or the offline host) draws a fresh seed with
   `crypto.getRandomValues` for every round and passes it in the `startRound` action. The engine
   never generates entropy. The server never sends the seed or the RNG state to a client
   (ADR-004 redaction).
   **Amendment 2026-12-04 (user):** the offline client accepts a debug `?seed=<n>` that is passed to
   the worker as the round seed, so QA captures and evidence screenshots repeat exactly. Dev/QA only:
   absent ⇒ CSPRNG as above; never used online (the server ignores client seeds, ADR-004); a
   seeded game must not count toward stats or leaderboards (M3).
4. **No ambient nondeterminism in `rules`.** No `Date`, no `Math.random`, no iteration over
   unordered structures whose order is engine-dependent in a way that affects outcomes.
   `pnpm lint` (ADR-001) already rejects `Date` and `Math.random` in `src/rules`.
5. **Versioned consumption.** Changing the algorithm, the seeding, or the order in which the
   engine draws random numbers changes replays, so it requires a `RULES_VERSION` bump. Stored
   replays carry the version they were recorded with.

## Rationale

- 128-bit state removes the trivial seed brute-force that mulberry32 allows.
- xoshiro128** is fast, small, well studied, and works in 32-bit integer math, which JS does
  exactly.
- State-as-data makes snapshots, replays and bot lookahead (clone state, simulate) free.

## Consequences

- `tests/unit/rng.property.test.ts` moves to `tests/unit/rules/` and targets `@numerouno/rules`
  instead of the prototype (M1-E2-S01).
- Every function that draws randomness takes and returns `RngState`; this is slightly more
  verbose than a closure.
- ponytail: xoshiro128** is not a CSPRNG. In theory a determined attacker could recover the
  state from many observed draws within a round. Mitigation: a fresh CSPRNG seed every round, and
  draws from hidden piles are never fully observed by one client. Upgrade path, if exploitation is
  ever shown: swap in ChaCha20 behind the same `nextU32` API, with a `RULES_VERSION` bump.

## Enforcement

- `pnpm lint` boundary check: no `Date` and no `Math.random` in `src/rules`.
- Property tests (fast-check, fixed seed): the same seed gives the same sequence; `randInt`
  stays in `[0, n)`; `shuffle` preserves the multiset; `nextU32` does not mutate its input.
- AC-15 replay test (M1-E2-S12) and the fuzz suite (M1-E2-S13) catch any hidden
  nondeterminism.

## ADR Dependencies

Upstream: ADR-001 (package boundaries; `rules` has no runtime dependencies).
Downstream: ADR-003 (event-sourced rounds replay from `seed + log`), ADR-004 (seed and RNG state
are redacted), ADR-008 (Kejam lookahead clones `RngState` for simulation).

## Engine Compatibility

Web row (Vite 8.3.4, TypeScript 7.0.2). Uses no engine or library API, only ES2015 integer math
(`Math.imul`, `>>>`). Behaves the same in browsers, Web Workers and Node `^22.12 || ^24 || >=26`.
`crypto.getRandomValues` (used outside `rules`) is available in all of them.

## GDD Requirements Addressed

`design/gdd/rules-variants.md`: AC-15 (identical seed + config + log ⇒ identical state), AC-1
(deck building is deterministic per seed), §5 EC-6/EC-7 (reshuffle order is seeded), §6
("seeded RNG injected").

## Alternatives considered

- mulberry32 (prototype): 32-bit seed is brute-forceable; rejected.
- `Math.random` or a closure RNG: impure and not serializable; rejected.
- ChaCha20 / CSPRNG in the engine: secure, but more code and slower for bot lookahead; deferred
  behind the same API (see Consequences).
- A seedrandom-style npm package: breaks the zero-dependency rule (ADR-001); rejected.
