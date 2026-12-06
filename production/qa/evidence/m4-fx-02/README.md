# M4-FX-02 — opponents hold their cards

Captured from `pnpm run build` + `vite preview`, system Chrome via Playwright, 1280×720,
`?seed=7&arena=<id>&quality=high&play=offline&players=N` (sequences: `play=bots&motion=normal`). Close views use the
QA camera door `?cam=px,py,pz,tx,ty,tz`; the large hand uses the new QA door `?qahand=N` (the opponent on your left is
*shown* holding N cards — table and HUD only, the host's hands are untouched).

| File | What it shows |
|---|---|
| `warung-6p-default-before.png` / `warung-6p-default-after.png` | Default landscape camera, 6 players: fans on the felt → held in front of the chest. Faces stay visible. |
| `warung-10p-default-before.png` / `warung-10p-default-after.png` | 10 players (0.85-scale avatars): the fans follow the smaller seats. |
| `warung-2p-default-after.png` | 2 players, settled table with HUD (opponent holds 12). |
| `warung-6p-heldfan-side-close.png` | Close side view of the 3 o'clock seat: the fan stands between the knees and the rim, clear of torso and table. |
| `warung-6p-heldfan-front-close.png` | 12 o'clock seat from the table centre: fan under the chin. |
| `warung-10p-heldfan-front-close.png` | Same view at 10 players: three neighbouring fans, no overlap, chins clear. |
| `warung-6p-bighand27-default.png`, `warung-6p-bighand27-close.png` | `?qahand=27`: 27 cards in one held fan — same width as a capped fan, tighter overlap, slightly smaller cards. |
| `warung-4p-draw-sequence.png` | Frame bursts of two draws (fixed camera): cards stream from the draw pile into the held fan (9 o'clock, then 3 o'clock). |
| `warung-4p-play-sequence.png`, `warung-4p-play-leaving-fan.png` | Frame bursts of four plays: the card leaves the held fan (small, at chest height — clearest in `arc2-f0`, the single frame) and lands full size on the pile. |
| `pasarmalam-6p-default-after.png`, `rooftop-6p-default-after.png`, `posronda-6p-default-after.png` | Default camera in the other three arenas. |
| `pasarmalam-10p-side-after.png`, `posronda-10p-side-after.png`, `rooftop-10p-low-after.png` | 10 players from the side / low in the other arenas. |

## Draw calls (renderer.info, `window.renderInfoMax`)

10 players, warung, quality high, `play=bots` through 6 plays + 6 draws with `?qahand=27`: **peak 70 calls**, 53 354
triangles (budget ≤ 100). At rest: 67–70 (warung), 71 (rooftop). All card fans are still the one `InstancedMesh`
(capacity raised 200 → 360 instances for 9 fans × 30 cards); the story adds no draw call.

## Not covered

- The fan hangs on a seat-relative anchor, not a hand bone: the avatars' hands stay on their knees and reaction clips
  (recoil, win, collapse) move the body without moving the fan.
- The play frames were caught from about a third of the way into the arc; the exact start pose is asserted in
  `tests/unit/client/heldFan.test.ts`, not photographed.
- Portrait, the 7/0 hand-swap bundles and the elimination slide were not photographed (bundles and slide are unit-tested).
