# M1-E4-S05 Menus: sign-off

## Shots (portrait 430x932 and landscape 1600x900, `NN-name-orient.png`)
- 01-modes: five mode cards with art and Indonesian taglines, Start, Settings link; No Mercy preselected (focus ring + selected ring).
- 02-custom: Custom editor top, grouped Dek / Mercy / Timing / Scoring / Rules, each knob shows range and default.
- 02b-custom-deck: per-type count inputs (0-12) and enabled-type checkboxes.
- 03-custom-error: mercyLimit 99 -> inline error on the knob, summary "1 isian belum benar", Start disabled (AC-14 surfaced).
- 04-settings: motion profile, player count, bot mix, mute.
- 05-match: match started by clicking Start in the menu; menu hidden, HUD shown.
No horizontal scroll in any shot (measured: scrollWidth - clientWidth = 0).

## AC mapping
- All 24 knobs editable: 22 KNOBS (mode, players, handSize, stackingMode, mercyEnabled, mercyLimit, mercyBonus, mercyHandReturns, sevenZeroEnabled, sevenSwapMandatory, drawRule, mustPlayDrawn, turnTimerSec, catchWindowSec, callPenalty, actionPointValue, baseTarget, coinsEnabled, startCardBehavior, revDraw4TwoPlayer, discardAllTop, disconnectGraceSec) generated from the KNOBS table, plus cardCounts and enabledCardTypes (deck section). Unit test asserts all KNOBS keys sit in exactly one group.
- AC-14: validateConfig errors mapped to {key, message}, shown inline + summary, Start disabled.
- Accessibility: real button/label/select, gold 2px focus-visible, shape+text on errors (warning glyph), reduced-motion respected (transitions only when no-preference).

## Tests
`pnpm test:unit`: 31 files, 555 tests pass (menu.test.ts: 17). lint ok, build ok, build:single ok, smoke @boot ok.
Red first: menu.test.ts failed with "no tests" (module missing) before state.ts existed.

## Known gaps
- Mute is stored and applied to the existing M-key gain only; no audio engine yet.
- No keyboard/gamepad shortcut layer beyond native focus; no per-bot-seat personality (one mix preset).
- Normal mode's default counts (one 0 per colour) are shown as catalog defaults in the editor.
- Card-type names are raw ids (no localisation table yet).
