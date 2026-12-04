# ADR-006: DOM overlay UI in vanilla TypeScript

Status: Accepted (user, 2026-12-04)
Date: 2026-12-04 · Gates: M1-E4-S04 (and S05 menus) · Workflow tier: minimal

## Context

The HUD (hand, mercy meter, stack counter, AMPUN! button, timers) and the menus sit as a DOM layer over
the three.js canvas (architecture §7). Options: vanilla DOM, lit (~6 KB gz), preact (~4 KB gz).
The JS main bundle budget is ≤300 KB gz (PRD §6); after M1-E4-S09 it is 211 KB gz. The HUD art ships as
SVG/PNG in `assets/m1/ui/` and is driven by class/attribute changes (meter = resize one clip rect).

## Decision

Vanilla DOM + TypeScript. Each HUD widget is a small module that builds its elements once and exposes an
`update(view)` that writes only what changed. State comes from the animator's displayed snapshot, so the
HUD never leads the table. No framework, no virtual DOM.

## Consequences

- Zero dependency and bundle cost; nothing new to pin against the post-cutoff toolchain.
- More manual wiring for the menus and the Custom knob editor (S05). If that grows painful, revisit with
  preact (smallest migration: widgets already own their DOM subtrees).
- Widgets stay unit-testable by passing a container element and a view object (DI, no singletons).
