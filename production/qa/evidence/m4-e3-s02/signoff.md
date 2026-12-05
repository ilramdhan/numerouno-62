# M4-E3-S02 A11y pass: signoff (design/assets/ui-hud.md §5)

| §5 item | Status | Fix / finding | Evidence |
|---|---|---|---|
| Shape glyph with every suit colour; picker shows glyph + name + swatch | PASS (no change) | `colourPicker.ts` GLYPH (▲ ● ◆ ★) + `.hud-chip` swatch + name; hand cards use the same chips. Unit-asserted: 4 distinct glyphs. | colour-picker-desktop.png, colour-picker-deuteranopia.png, colour-picker-protanopia.png, mobile-picker-390x844.png; `tests/unit/client/a11y.test.ts` |
| Touch targets >= 44x44 | FIXED | `.hud-seat-mute` 24px -> 44x44 (hud.css); `.menu-input` and `.menu-field` 40 -> 44; `.menu-check` 24 -> 44 (menu.css). A DOM sweep of every visible button/input at table, picker, menu and settings (desktop + 390x844) found 0 controls under 44 px. | mobile-table-390x844.png, mobile-picker-390x844.png |
| WCAG AA 4.5:1 text | FIXED + checked | Glyph on red chip 3.97 and on blue chip 3.76 failed. Chips are now #C23A2E and #2A72BE with white glyphs (5.33, 4.94). The unit test checks 11 text/background token pairs (>= 4.5). | `tests/unit/client/a11y.test.ts` |
| prefers-reduced-motion | PASS (verified) | Emulated `reduce`: `.hud-ampun` animation is `none`; `.hud.reduced` kills animations. No change. | reduced-motion.png |
| Focus-visible gold 2 px rings | FIXED | HUD already had them. `.menu-btn:focus-visible` / `.menu-input:focus-visible` in menu.css overrode the ring with a 3px ink outline; it is now the 2px gold ring plus the ink halo. Computed outline on `.hud-draw`: solid 2px rgb(240,212,138). | focus-ring-hud.png, focus-ring-menu.png, focus-ring-settings.png |
| Captions for SFX/VO | PASS (verified) | `.cue-caption` (role=status, aria-live) showed "Penonton: WADUH!" on desktop and mobile. Only 6 cues in data/config/audio.json carry a caption (bigDraw, eliminate, mercyCall, catch, win, plus the crowd lines); the plain SFX cues (cardPlayed, stackGrew, etc.) have none by design. | captions-desktop.png, mobile-captions.png |

## Not met / notes
- Plain-SFX cues have no caption; a policy decision, not changed here.
- Contrast is checked by a unit test over token pairs (not a build step); text over 3D scenes (captions use a #1c1713 pill, about 15:1) was not measured per pixel.
- Text over the translucent panel is approximated by its opaque colour.
