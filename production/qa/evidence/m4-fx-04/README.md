# M4-FX-04 Free camera: evidence

Captured 2026-12-06 from `pnpm run build` + `vite preview` (system Chrome, Playwright, real mouse / keyboard / CDP touch input),
`?play=offline&seed=7&quality=high&arena=<id>`. Camera numbers come from the QA door `window.camDebug()`.

| File | Shows |
|---|---|
| 01-default.png | Preset view, no reset button |
| 02-after-orbit.png | Left-drag 260 px: orbit (stops at azimuth limit 70°). Selection stayed -1 (the drag did not pick or cancel) |
| 03-after-pan.png | Right-drag: target panned on the table plane |
| 04-zoom-in-max.png / 05-zoom-out-max.png | Wheel to zoomInRatio 0.5 / zoomOutRatio 1.25 of the preset distance |
| 06-reset-button-landscape.png | "Kamera awal" button at the middle of the right edge (y 338-382). Hand strip y 606+, Ambil y 653+, AMPUN! y 642+, so nothing overlaps |
| 06b-reset-button-focus.png | Keyboard focus ring (gold outline on a dark ring, same as the HUD buttons), 117x44 px target |
| 07-after-reset.png | After clicking reset: back on the preset, button hidden. `R` with focus on the page does the same (logged) |
| 08a-c, 09 (390x844 touch) | Portrait: preset, one-finger orbit (button at y 400-444, hand y 742+, Ambil y 686+, AMPUN! y 683+), two-finger pinch/pan, then a tap on reset. The page did not scroll or zoom (scroll 0,0, scale 1) |
| 10-tap-selects-after-orbit.png | After an orbit, a tap on the 3D fan still selects the card (selected 94 = the tapped id). A drag that starts on the fan orbits and keeps the selection |
| 11-action-focus-then-user-view.png | Orbited user view, then Space plays a card. The director's play shots keep the user's angle while they are active, then it returns to the user view (final delta to the user view 0.0000), not to the preset |
| 12 / 13 | `?motion=reduced`: no glide (camera identical during the drag, 80 ms later and 500 ms after release), and reset snaps within 60 ms |
| 20-<arena>-lowest-polar.png | Each of the 4 arenas at the lowest elevation (14°), azimuth limit, zoomed out to the maximum: camera above the floor, outside every stall and wall |
| 21-<arena>-highest-polar.png | Each arena at the highest elevation (80°) on the other azimuth limit, zoomed out to the maximum |

Also logged: with focus on a hand-strip card, ArrowRight walks the strip and the camera does not move.

Not captured: limits beyond those shipped. All 4 arenas use the same limit values (each arena has its own entry in
`data/config/motion.json` `freeCam.arenas`). The pinch was driven with synthetic CDP touches, not on a real phone.
