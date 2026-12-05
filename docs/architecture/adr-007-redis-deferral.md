# ADR-007: Redis deferred — in-memory queue and presence in one process; scale path

Status: Accepted (records the decision in `architecture.md` §4/§6 and PRD §7–§8)
Date: 2026-12-05 · Gates: M2-E4-S01, M3-E3-S01 · Workflow tier: minimal

## Context

Quick match needs a queue and M3 friends need presence. Both are shared state that Redis is the
usual home for once several server processes exist. v1 runs **one** game-server process on one
VPS (PRD §8, ~600–2,500 players), and rooms are already in-memory with no restart survival
(arch §4).

## Decision

- **No Redis in v1.** The quick-match queue (M2-E4-S01) and presence (M3-E3-S01) are in-memory
  maps in the single `@numerouno/server` process, beside the rooms.
- **Quick match:** FIFO queue per preset rule mode (`custom` cannot be queued). 4 queued ⇒ a room
  forms and starts at once. Otherwise, when the queue head has waited `waitMs` (default 30 s,
  env `QUICK_MATCH_WAIT_MS`), the queued players (up to 4) are seated and bots (Lihai) fill the
  rest. Leave or socket close drops a queued player. A restart empties the queue; clients re-queue.
- **Ranked flag:** set only on quick-match rooms, and only when the match starts with 2+ humans; a
  lone human against backfill bots is a bot game and never ranks (PRD §3: "private rooms and bot
  games never award ranking"). Bot seats in a ranked match are fine; M3 rates the humans only.
  Ranked rooms are private and closed to join-by-code, and have no host controls (no kick, no
  added bots), so a ranked table cannot be steered by a friend group.

## Rationale

- One process needs no cross-process coordination; Redis would be an extra service to deploy,
  back up and monitor for zero benefit at v1 scale.
- Queue and presence state is ephemeral; losing it on restart costs one re-queue.

## Consequences

- Scale path, in order (PRD §8): bigger VPS → managed Postgres → multiple game-server processes
  with room-id sticky routing in Caddy **+ Redis for presence and the queue** → second region.
  Triggers: sustained RAM > 70 %, p95 action→broadcast > 150 ms, or > ~2,000 concurrent players.
- The queue lives behind `RoomManager`'s `queue`/`leave` handling; moving it to Redis changes the
  server package only, not the wire protocol (`queue`, `leave`, `queueStatus`).

## ADR Dependencies

Upstream: ADR-002 (plain ws + room layer). Downstream: M3 leaderboard (reads `matches.ranked`).

## Alternatives considered

- Redis from day one: operational cost now for a multi-process need that may never come; rejected.
- Postgres-backed queue: durable but slow and pointless for seconds-long ephemeral state; rejected.
