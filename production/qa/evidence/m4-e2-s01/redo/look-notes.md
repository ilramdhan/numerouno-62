# M4-E2-S01 — look redo of M1-E4-S01 (camera, lighting) and S02 (cards)

Date: 2026-12-04. Scope: static look only (`layout.ts`, `cards.ts`, `warung.ts`, `layout.test.ts`).
`main.ts`, `assets.ts`, `animator.ts`, `avatars.ts` were not edited.

## How the shots were taken

- `?play=bots&players={4,10}&seed=62&manual=1`, dev server, Chrome with SwiftShader WebGL (the flags
  `playwright.config.ts` uses). Landscape 1600x900 at DPR 1; portrait 430x932 CSS at DPR 2 (the
  PNG is 860x1864; the renderer caps its own buffer at 1.5).
- The table is stepped through `window.game.step()` until the first snapshot (the deal) is on
  screen, then stopped: no move has been played, so before and after show the same table.
- **`?seed=` does not reach the deal.** `src/client/offline/worker.ts` draws the round seed from
  `crypto.getRandomValues` (ADR-005). The capture script patched the worker response on the wire
  to return seed 62, so before and after have the same hands. Nothing in the repo was changed for
  this; see "Left alone".
- Extra after-only views of the card layer: `after_cards_table_demo.jpg` (`?cards=table`),
  `after_cards_gallery.jpg` (`?cards=gallery`).

## Audit result: what already matched

Sampled five arena patches (felt, floor, menu board, stall sign, stall wall) in
`before_landscape_4p.jpg` against `assets/m1/preview/warung_landscape.png`: every one within 2/255
per channel. So these stay as they were, on evidence:

- `light.lightMapIntensity` = π, `light.toneMapping` = 'none', `light.exposure` = 1.0
- `light.sun`, `light.hemi`, `light.sky` (the avatars match `avatars_at_table.png`)
- `camera.fov` 40, `camera.fitRadius` 2.9, `camera.landscape` 32° / targetZ 0 (table oval matches
  the preview's framing), `camera.maxPixelRatio` 1.5, `camera.far` 60, all `seat.*`, `table.*`

## Changes

### S01 redo (camera, fog)

1. **S01 redo: fog `Fog(sky, 14, 34)` fixed world distances → camera-relative
   `near = distance + 6`, `far = near + 20` (new `WARUNG_TUNING.light.fog = { start: 6, depth: 20 }`,
   applied in `warung.ts` `resize()`).** Why: landscape is unchanged (distance 7.97 → 13.97 / 33.97),
   but the portrait camera sits ~17-19 units away, so the old fog started in front of the table and
   washed the whole scene to cream. Shows in `before_portrait_*.jpg` → `after_portrait_*.jpg`
   (stall, avatars and cards regain their colour; haze stays on the far backdrop only).
2. **S01 redo: portrait fit radius 2.9 (shared) → 3.15 (new `camera.portrait.fitRadius`);
   landscape keeps `camera.fitRadius` 2.9.** Why: portrait fits side to side; at 10 players the 9
   and 3 o'clock avatars were cut by the screen edge (projected extent −2.8%..102.8% of the width).
   Now 1.5%..98.5%. Cost: the table is 66% of the width instead of 72%. Shows in
   `before_portrait_10p.jpg` → `after_portrait_10p.jpg` (left peci avatar, right hijab avatar).
3. **S01 redo: portrait elevation 35° → 40°, portrait `targetZ` 1.25 → 1.3.** Why: legibility —
   cards lying on the felt are ~12% taller on screen, faces still read. Table near rim sits at 51%
   of the screen height (was 51%; upper-55% rule kept, now a unit test), camera y 12.8 above a
   table at 0.75. Shows in the portrait pairs.
4. **S01 redo: `camera.near` 0.1 → 0.5.** Why: 5x depth precision for 4 mm card stacks seen from
   18+ units in portrait (0.4 mm of air between stacked cards). No visible change in the shots; it
   removes a z-fight risk on real GPUs. Any future close-up must stay > 0.5 from the camera.

### S02 redo (cards)

5. **S02 redo: `MeshLambertMaterial` (lit by sun 2.4 + hemi 1.4) → `MeshBasicMaterial`, unlit, with
   a fixed facing term (`shadeFloor` 0.8 toward `shadeDir` [0, 0.8, 0.6]).** Why: under Lambert a
   flat card showed ~85% of its atlas colour with a warm tint and the tilted hand a different
   brightness again, so suit colours shifted with the pose; the previews show flat, exact colours.
   Now a face shows the atlas colour untouched at any tilt and only the sides darken. Shows in all
   four pairs (own hand, discard top) and `after_cards_gallery.jpg`. Marked `ponytail:` — cards
   ignore arena light entirely; upgrade path is a per-arena tint uniform (needed for Pasar Malam).
6. **S02 redo: edge strip colour = the cell's gutter colour (`aCell.xy + 0.002`, dark brown on a
   back) → paper `#E3D8C4` (`CARD_TUNING.edgeColor`).** Why: `warung_landscape.png` shows the draw
   pile as a light paper stack under a dark back; ours was a dark block. Shows in the draw pile of
   every pair.
7. **S02 redo: card scale 0.3 → 0.36 (0.30x0.42 → 0.36x0.504 world units); thickness held at
   0.0036 by scaling the glb's depth on its own.** Why: legibility. The previews use ~0.40 (draw
   pile 65 px wide at 1600 vs our 48 px); 0.36 is the largest that fits the animator's current
   anchors (draw pile −0.25 / discard +0.22, hand step 0.108) without the piles touching or a
   corner index being covered. Thickness is unchanged so the animator's 4 mm `STACK_GAP` still clears.
8. **S02 redo: mip LOD bias 0 → −0.5 (`CARD_TUNING.lodBias`), min/mag filters set explicitly
   (trilinear / linear); anisotropy stays at the GPU maximum.** Why: corner indexes at portrait
   table distance are a few pixels; half a mip sharper reads better and anisotropic filtering keeps
   it from shimmering. Shows in `after_portrait_10p.jpg` own hand.
9. **S02 redo: shader patch now throws if a three.js chunk it replaces is missing** (was a silent
   no-op `String.replace`). Why: a three upgrade must not quietly turn cards into raw atlas quads.
10. **S02 redo (debug views only): `?cards=gallery` grid 14 → 16 columns** (the bigger cards ran off
    the fixed top-down camera); **`?cards=table` opponent fans at 0.8 → 0.64 of the seat ring** (on
    the felt, as in the previews, instead of floating outside the rim).

## Tests changed (`tests/unit/client/layout.test.ts`)

- "landscape 32° / portrait 35°" → portrait **40°** (value changed, item 3).
- "portrait distance grows by the aspect term" → portrait now divides
  `T.camera.portrait.fitRadius` (item 2); landscape assertion unchanged.
- Added: portrait keeps the table's near rim between 45% and 55% of the screen height at 9:16,
  430:932 and 9:21; camera clears the table top by > 3 units at ≥ 30° in every preset.
- No contract changed: `seatAnchors`, `cameraPreset`, `WARUNG_TUNING`, table 2.2x1.5 at y 0.75.

## Budgets (renderer.info, read from `window.renderInfo` in the shots)

| View | Draw calls | Triangles | Cards |
|---|---|---|---|
| 4 players (before = after) | 24 | 26,736 | 42 |
| 10 players (before = after) | 57 | 45,534 | 78 |

Budget ≤100 calls / ≤150k tris: unchanged by this work (one instanced card draw call before and
after). JS bundle size was **not measured** (no build was run; the change swaps one three.js
material class for another already in the bundle).

## Verification

- `pnpm lint`: boundaries ok. `tsc -p src/client --noEmit`: clean.
- `pnpm test:unit`: 26 files pass incl. `layout.test.ts` (14 tests); `animator.test.ts` has 38
  failing tests — that file and `animator.ts` belong to the concurrent motion rewrite, not this work.

## Judged wrong, left alone (not my files)

- **Opponent hands float outside the table rim** (`animator.ts` `handAnchor`: seat x 0.8 = 2.32 /
  1.76, the table is 2.2 / 1.5). The previews put them on the felt; 0.64 works (see
  `after_cards_table_demo.jpg`). At 10 players the fans also overlap their neighbours; cap or
  narrow the fan there. → animator.
- **Own hand overhangs the near rim and stands at 0.9 rad**; the previews lay it almost flat on the
  felt. → animator (`HAND_PITCH`, hand anchor 0.62).
- **Card scale could go to ~0.40** to match the previews once the animator's pile anchors move
  apart (≥ 0.56 between centres) and the hand step grows to ~0.12. → animator, then
  `CARD_TUNING.scale`.
- **`animator.ts` comment says card thickness 0.003**; it is 0.0036 (still < `STACK_GAP` 0.004).
- **`?seed=` is ignored by the offline deal** (worker draws its own seed). A debug-only seed
  override would make evidence shots reproducible without patching. → offline host owner; touches
  ADR-005, so a decision, not a tweak.
- **Seat 0 has a stool but no avatar** in `?play=`; `avatars_at_table.png` shows the player's own
  back. → avatars.
- **Portrait: the table can only be ~66% of the width** while all ten avatars must fit. A
  player-count-aware fit (2-3 players need less width) would enlarge it for small tables; it needs
  `cameraPreset` to know the player count. → camera-math owner.
- **`main.ts` gallery camera height (5.6) is hard-coded**, independent of `CARD_TUNING`; worked
  around in `layoutDemo` (16 columns).
