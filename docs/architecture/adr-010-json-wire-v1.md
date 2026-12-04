# ADR-010: JSON wire format v1 (binary later, isolated in `protocol`)

Status: Accepted (records the decision in `architecture.md` §4)
Date: 2026-12-05 · Gates: M2-E1-S01 · Workflow tier: minimal

## Context

The client and server exchange small, infrequent messages: one intent per player turn, an event
batch per applied action, a snapshot on join/resume (PRD §8: turn-based traffic is tiny). Every
inbound frame is untrusted and must be validated before it reaches the rules engine (arch §3).

## Decision

- **Encoding:** one JSON object per WebSocket text frame. `encode*Message` = `JSON.stringify`.
- **Versioning:** every message carries `v: PROTOCOL_VERSION` (currently `1`). A frame with any
  other `v` is rejected with reason `version`; any breaking change bumps it. `welcome` also
  announces `RULES_VERSION` (ADR-005).
- **Shape:** `type`-tagged discriminated unions, one per direction (`clientMessageSchema`,
  `serverMessageSchema`), strict objects (unknown keys rejected).
- **Validation:** Zod `4.6.7` (exact pin; published 2026-10-12). `parseClientMessage` /
  `parseServerMessage` return `{ ok: true, msg } | { ok: false, reason, detail }` and never throw.
  Client frames over `MAX_CLIENT_MESSAGE_CHARS` (8192) are rejected before `JSON.parse`.
- **One truth with rules:** `RoomConfig` is validated by rules `validateConfig`; the `Action` and
  `GameEvent` schemas are checked at compile time to equal the rules types, so `tsc` fails on
  drift.
- **Isolation:** only `protocol` knows the encoding. Client and server call `encode*` / `parse*`
  and never `JSON.*` a wire message directly, so a binary codec later changes one package.

## Rationale

- Rough budget: an intent is ~80 B, an event batch ~100–400 B, a snapshot < 2 KB. At a few
  messages per turn this is well under 1 KB/s per player, so binary saves nothing that matters.
- JSON is debuggable in browser devtools and logs.
- Zod gives schemas, static types and bounds in one declaration.

## Consequences

- Zod is `protocol`'s one runtime dependency (ADR-001 allows "its validation lib"); it ships in
  the client bundle once M2-E5 imports `protocol` (budget check: `pnpm check:bundle`).
- ponytail: `PlayerView` is a placeholder until M2-E1-S02 (ADR-004) defines redaction.
- Binary trigger: profile shows per-player bandwidth or parse time matters (e.g. spectator fan-out
  at scale). Then add a codec behind the same `encode*`/`parse*` API with a `PROTOCOL_VERSION` bump.

## ADR Dependencies

Upstream: ADR-001 (boundaries), ADR-002 (plain `ws`), ADR-003 (event stream), ADR-005
(`RULES_VERSION`). Downstream: ADR-004 (redacted `PlayerView` / `CardsDrawn`), ADR-009 (`auth`
field contents).

## Engine Compatibility

Environment-free TypeScript (no DOM, no Node built-ins; `pnpm lint`). Runs in browser, worker and
Node.

## Alternatives considered

- MessagePack / protobuf / custom binary: smaller, not needed at this traffic; deferred (see trigger).
- Hand-written validators: more code, types drift from checks; rejected.
- Valibot (smaller bundle): viable; Zod chosen because the plan and arch §1 name it.
