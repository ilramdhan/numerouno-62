# M1-E4-S04 DOM HUD: evidence sign-off

Captured with `tools/tmp/hudshots.mjs` (gitignored): Chrome + SwiftShader, `dist-single/index.html?motion=normal&manual=1&seed=3&play=offline&players=N`, stepped with `window.game.step`; PNG converted with `sips` to JPEG. Meter / stack / picker / AMPUN states use the debug door `?hud=meter:N,stack:N,picker,ampun:idle|disabled|catch` (forces display only; the real state paths are covered by unit tests).

## Files
- 00_fix_own_hand_faceup_10p.jpg: earlier fix evidence (own hand face-up after swap/rotate), kept.
- 01_portrait_4p / 03_portrait_10p: 430x932, hand strip, meter, Ambil, AMPUN, seat plates (10p wraps into 5+4).
- 02_landscape_4p / 04_landscape_10p: 1600x900, same widgets; seat-0 avatar dropped (avatars.json seat0.drop 1) so the head no longer covers the hand.
- 05-08_meter_{0,12,21,25}: large mercy meter tiers (safe, warn, warn + glow, shattered).
- 09_stack_stamp: stack counter stamp + "balas / ambil" hint.
- 10_colour_picker: wild colour picker (swatch + shape glyph + name).
- 11/12/13_ampun_{idle,disabled,catch}: AMPUN! button states (catch = TANGKAP!).

## Tests
tests/unit/client/hud.test.ts: 21 tests (meter, stack, AMPUN, hand, picker, seats/winner). Full suite 538 passed.
Checks: vitest, `pnpm lint`, build, build:single, playwright @boot all green.

## Budgets
- Draw calls: "warung render: 32 calls" (4p), 68 (10p); play render 33 / 69. Budget 100: pass.
- JS gz: main bundle 233.6 KB gz (build line reported 236 KB); budget 300: pass.

## Known gaps
- Hand is a DOM strip (not 3D fan hit targets); the 3D fan stays as the table's look.
- Turn-timer ring and catch countdown wipe not drawn (offline host has no timer); win label is basic.
- Text is a Indonesian string table (hud/strings.ts), no i18n system yet.
- Fx stamp ticker "+N kartu" appears on the seat plate only under reduced motion (as fx provides).
- Playing a card end-to-end by click was not automated (no e2e); logic is in pure functions.

- Orchestrator review: stack stamp moved from top 30% to 43% (landscape) / 41% + 84 px (portrait) so it sits above the discard pile instead of over the far opponent's face; 01–13 recaptured and viewed.
