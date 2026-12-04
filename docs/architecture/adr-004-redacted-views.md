# ADR-004: Redacted per-player views, redaction tested in CI

Status: Accepted (records the decision in `architecture.md` §3)
Date: 2026-12-05 · Gates: M2-E1-S02 · Workflow tier: minimal

## Context

The server holds the only full `GameState` (arch §3). Card ids are indexes into the canonical
`buildDeck(config)` order, so a card's id is as good as its face. Anything a client receives can be
read in devtools, so an opponent's hand, the draw pile order or the RNG on the wire is a cheat.
ADR-003 makes reconnect = snapshot + events since ack, so both the snapshot and the event stream
need redacting.

## Decision

- **Where:** pure functions in `@numerouno/protocol` (`src/protocol/index.ts`), next to the schemas
  they produce. `viewFor(state, seat | 'spectator') → PlayerView` and
  `redactEvent(event, viewer)` / `redactEvents(events, viewer)`. The server calls them per
  connection; nothing else is ever serialized from `GameState`.
- **`PlayerView` holds:** `seat` (null = spectator), `seq`, `phase`, `config`, `current`,
  `direction`, `activeColor`, `pendingDraw`, `catchWindow`, `winner`, per seat
  `{count, eliminated, called}`, `coins` (declared openly at game start, GDD Coins), own `hand`,
  own `drawn`, `discardTop`, `discardCount`, `drawCount`, own `legal` actions.
- **Never serialized:** opponents' hands, the draw pile, the discard pile under its top (it holds
  7/0 swap overflow and Mercy-coin hands, which were never shown), `outOfPlay`, the RNG.
- **Events:** `CardsDrawn` is `{player, count, cards?}` on the wire; `cards` only for the drawer.
  Every other event carries only public facts already (`CardPlayed`, `CardsDiscarded` and
  `RoundStarted.top` are face-up cards). A spectator is a viewer who owns no seat.
- **Schemas:** `playerViewSchema` and the wire `gameEventSchema` are strict Zod objects; a
  compile-time guard pins the wire event type to rules `GameEvent` with `CardsDrawn` redacted.
- **CI test** (`tests/unit/protocol/redaction.test.ts`, runs in `pnpm test:unit`): random legal
  games in all four modes (fast-check, fixed seed), every step, every seat + spectator:
  1. *noninterference* — reshuffle every card hidden from the viewer (sizes kept); the
     serialized view must be byte-identical;
  2. *whitelist* — every card id in the serialized view + redacted events is the viewer's own,
     the discard top, or face-up in this step's events.
  A mutation check (deliberately leaking a draw-pile card or an opponent's `CardsDrawn`) fails both.

## Rationale

- One pure function per direction is trivially testable and shared by server and (later) the
  offline worker, so online and offline clients render from the same type.
- Noninterference catches leaks a whitelist can miss (counts or order derived from hidden cards);
  the whitelist catches leaks in events, which the reshuffle cannot.

## Consequences

- The client (M2-E5) renders from `PlayerView`; recent discards below the top come from its own
  `CardPlayed` / `CardsDiscarded` history, not from the snapshot.
- `legal` makes a snapshot larger (one entry per playable card × choices); bounded by
  `MAX_LEGAL_ACTIONS`. Drop it and let the client call rules `legalActions` on a determinized state
  only if bandwidth ever matters (ADR-010 budget).
- Any new event or state field that names a card must be added to the redaction and to the test's
  card-key list (`CARD_KEYS`), or it is untested.

## ADR Dependencies

Upstream: ADR-001 (protocol may import rules only), ADR-003 (snapshot + event backlog), ADR-010
(JSON wire, Zod). Downstream: M2-E3 server rooms/reconnect, M2-E5 client switch-over; supersedes the
offline `OfflineView` / Kejam `observe` redaction once the client moves.

## Engine Compatibility

Environment-free TypeScript (no DOM, no Node built-ins; `pnpm lint`). Runs in browser, worker and
Node.

## Alternatives considered

- Redact in `rules`: keeps wire concerns in the engine; rejected (rules stays transport-agnostic).
- Opaque per-round card handles instead of canonical ids: hides nothing extra once hidden ids are
  never sent; deferred unless a leak class appears that ids enable.
- Snapshot-diff testing only: misses event leaks; rejected.
