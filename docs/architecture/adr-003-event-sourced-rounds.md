# ADR-003: Event-sourced rounds (seed + action log)

Status: Accepted (records the decision in `architecture.md` §2, confirmed by the user on 2026-12-03)
Date: 2026-12-03 · Gates: M1-E2-S03 · Workflow tier: minimal

## Context

One round has to be reproducible on the server (authority and audit), in the client's offline
worker, and inside bot lookahead. It must also survive a reconnect and be stored for match history.
ADR-005 already makes the engine a pure function of its inputs. This ADR fixes which inputs are
the record, and how state and events are derived from them.

## Decision

### The round record is the source of truth

```ts
type RoundRecord = {
  rulesVersion: number;   // RULES_VERSION at record time (ADR-005)
  config: RoomConfig;     // validated, frozen at round start
  seed: number;           // drawn by the host from a CSPRNG, never by the engine
  firstPlayer: number;
  actions: Action[];      // every accepted player intent, in order
};
```

- `startRound(config, seed, firstPlayer)` builds the initial state from the header.
  `applyAction(state, action) → { state, events }` folds each action. State is always
  `actions.reduce(applyAction, startRound(header))`.
- **Actions are stored. State and events are derived.** Events are facts for animation, logs and
  per-player views. They are never persisted as truth and never fed back into the reducer.
- Only accepted actions enter the log. An action that `applyAction` rejects (it throws) is not
  recorded. The host validates with `legalActions` first.
- Timeouts are not engine concepts. The host turns a timeout into a normal legal action
  (arch §2), so the log stays complete.
- `state.seq` counts applied actions. It equals the log length and gives clients a cheap
  ordering and ack key.

### Who keeps what

| Holder | Keeps | Never gets |
|---|---|---|
| Server (online) | Live `GameState` + `RoundRecord` in memory; record written to Postgres at match end | — |
| Offline client | Same, inside its Web Worker | — |
| Online client | Its `PlayerView` + redacted events (ADR-004) | `seed`, RNG state, the log, other hands |

### Reconnect

The server sends a fresh `PlayerView` snapshot plus the redacted events after the client's last
acknowledged `seq`. It never sends the log, because the log plus the seed would reveal every hidden
card.

### Replay and audit

Replay = re-fold a stored record with the engine at `rulesVersion`. A record from an older
version is only replayable by that engine version. The replay runner and the AC-15 test land in
M1-E2-S12.

## Rationale

- Smallest possible durable record: header + actions. A 10-player round is a few KB of JSON.
- One code path for live play, replay, audit and bot simulation. There is no separate
  "snapshot format" to keep in sync.
- Events derived per apply keep the client dumb: it animates facts, never diffs state.

## Consequences

- Every new mechanic must be expressible as actions over pure state. Hidden timing (catch window,
  turn timer) enters as host-issued actions with explicit order.
- Changing the reducer in a way that alters outcomes needs a `RULES_VERSION` bump, the same as
  RNG changes (ADR-005).
- Rooms are in-memory (PRD); a server restart loses rounds in progress. Accepted for v1.
- Old records need old engines to replay. We keep the version in the record and accept that.

## Enforcement

- AC-15 test (M1-E2-S12): identical record ⇒ identical final state, deep-equal.
- Fuzz (M1-E2-S13): random legal logs replay to the same state as the live fold.
- `applyAction` must not mutate its input state (unit test from M1-E2-S03).

## ADR Dependencies

Upstream: ADR-001 (pure `rules` package), ADR-005 (seeded pure RNG; seed in the header).
Downstream: ADR-004 (redacted views and events derived from this record), ADR-008 (bot lookahead
folds hypothetical actions), ADR-010 (wire format carries `seq` and events).

## Engine Compatibility

Web row (Vite 8.3.4, TypeScript 7.0.2). No engine API involved. Plain JSON data; the same code runs
in browsers, Web Workers and Node `^22.12 || ^24 || >=26`.

## GDD Requirements Addressed

`design/gdd/rules-variants.md`: AC-15 (identical seed + config + log ⇒ identical state), §3.2 turn
flow as a sequence of actions, §6 ("pure functions: `(state, action, config) → state'`").

## Alternatives considered

- Persist full state snapshots per turn: larger, and drifts from the reducer; rejected.
- Persist events as the truth: events are lossy views of decisions and are redacted per player;
  rejected.
- Hybrid (periodic snapshot + log tail): not needed while rounds are short; revisit if replay
  time ever matters.
