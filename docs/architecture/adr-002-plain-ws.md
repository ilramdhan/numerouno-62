# ADR-002: Plain `ws` + thin room layer over Colyseus

Status: Accepted (records the decision in `architecture.md` §4, confirmed by the user on 2026-12-03)
Date: 2026-12-05 · Gates: M2-E1-S01 · Workflow tier: minimal

## Context

PRD §7 named Colyseus for the online server. Colyseus's core value is automatic delta sync of a
shared Schema state. Our protocol is different: the server holds the only full `GameState`
(arch §3), each client gets a redacted per-player view (ADR-004), and changes travel as the
rules engine's event stream (ADR-003). The rules engine already is the state model, so
Colyseus's state sync would be unused or would duplicate state the engine owns.

## Decision

- `@numerouno/server` uses the plain `ws` package (pinned at M2-E2-S01) plus a thin room layer:
  rooms, 6-char codes, host controls, quick-match queue, resume tokens, timers (arch §4).
- Everything on the wire is defined and validated in `@numerouno/protocol` (ADR-010). The server
  never trusts a frame that `parseClientMessage` did not accept.
- Turn-based traffic: no tick rate or snapshot interpolation. Server pushes `events` batches after
  each applied action and a full `snapshot` on join/resume.

## Rationale

- What remains after dropping state sync (rooms, reconnect, matchmaking) is a few hundred lines
  for a turn-based game.
- Avoids adopting Colyseus's Schema types, room lifecycle and upgrade cadence as a framework
  dependency for features we do not use.
- Redaction stays in our code where it is tested (ADR-004), not inside a sync framework's diffing.

## Consequences

- We own reconnect, rate limiting (10 msg/s token bucket) and max message size (M2-E2-S01).
- Swapping transports later is contained: the room layer sits behind `protocol`.
- Supersedes the Colyseus line in PRD §7.

## ADR Dependencies

Upstream: ADR-001 (package boundaries), ADR-003 (event stream), ADR-004 (redacted views).
Downstream: ADR-010 (wire format), ADR-007 (scale path), ADR-009 (resume token vs JWT).

## Engine Compatibility

Server-only, Node `^22.12 || ^24 || >=26`. Browser clients use the native `WebSocket`; no client
library.

## Alternatives considered

- Colyseus: state sync is dead weight under redacted views + events; rejected (user-confirmed).
- Socket.IO: rooms and fallbacks we do not need, its own framing; rejected.
- WebRTC / P2P: no server authority; rejected (arch §3).
