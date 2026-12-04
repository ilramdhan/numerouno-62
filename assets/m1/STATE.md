<!-- brand:state:start -->
## Phase 2 - Brand foundation (BRIEF 2) - DONE 2026-12-04

Regenerate, in this order (each is re-runnable): `.venv/bin/python -I scripts/<name>.py`
1. `brand_fonts.py` - downloads sources if missing, static instances into `brand/fonts/src/`, WOFF2 subsets
2. `brand_palette.py` - tunes suits, writes `brand/palette.json`, `brand/palette.css`, QA "Palette" (about 30 s)
3. `brand_glyphs.py` - suit glyphs, pinwheel, sprite
4. `brand_palette_preview.py` - `preview/brand_palette.png`
5. `brand_logo.py` - logo family, app icons, favicon, AMPUN burst, `preview/brand_logo.png`
6. `brand_docs.py` - these ledger sections

Results: palette checks all PASS; fonts 86404 B of 184320 B; logo SVG budgets PASS (see QA.md).
Suits: red #D84436 (paper_chip), yellow #F2C230 (ink_on_field), green #4EC283 (ink_on_field), blue #2F7FD0 (paper_chip).

Reusable from `scripts/brandlib.py` (import with `sys.path.insert(0, scripts dir)`):
`load_palette()`, `text_outline()`, `text_outline_warped()`, `glyph_runs()`, `text_width()`, `font_metrics()`, `FONTS`,
`glyph_path(name)`, `pinwheel_parts()`, `rounded_polygon()`, `fmt()`, `svg_wrap()`, `render_svg()`,
colour maths (`wcag_contrast`, `de2000`, `simulate_cvd`, `lab`, `lch`, `shift_lch`, `scale_lightness`, `mix`), `upsert_section()`.
From `scripts/brand_logo.py`: `burst_points()`, `burst_path()`, `spike_lengths()`, `badge()` (stamps, VFX bursts, UI buttons).

Next: BRIEF 3 cards. Not yet done by this phase: README.md, manifest.json (final QA phase).

Files:
- `brand/fonts/Baloo2-ExtraBold.woff2`
- `brand/fonts/Baloo2-SemiBold.woff2`
- `brand/fonts/Bungee-Regular.woff2`
- `brand/fonts/OFL-Baloo2.txt`
- `brand/fonts/OFL-Bungee.txt`
- `brand/fonts/OFL-PlusJakartaSans.txt`
- `brand/fonts/PlusJakartaSans-Bold.woff2`
- `brand/fonts/PlusJakartaSans-Regular.woff2`
- `brand/fonts/PlusJakartaSans-SemiBold.woff2`
- `brand/fonts/src/Baloo2-ExtraBold.ttf`
- `brand/fonts/src/Baloo2-SemiBold.ttf`
- `brand/fonts/src/Baloo2[wght].ttf`
- `brand/fonts/src/Bungee-Regular.ttf`
- `brand/fonts/src/OFL-Baloo2.txt`
- `brand/fonts/src/OFL-Bungee.txt`
- `brand/fonts/src/OFL-PlusJakartaSans.txt`
- `brand/fonts/src/PlusJakartaSans-Bold.ttf`
- `brand/fonts/src/PlusJakartaSans-Regular.ttf`
- `brand/fonts/src/PlusJakartaSans-SemiBold.ttf`
- `brand/fonts/src/PlusJakartaSans[wght].ttf`
- `brand/glyphs/glyphs_sprite.svg`
- `brand/glyphs/suit_bara.svg`
- `brand/glyphs/suit_daun.svg`
- `brand/glyphs/suit_kunyit.svg`
- `brand/glyphs/suit_laut.svg`
- `brand/glyphs/wild_pinwheel.svg`
- `brand/logo/ampun_burst.svg`
- `brand/logo/app_icon_192.png`
- `brand/logo/app_icon_512.png`
- `brand/logo/app_icon_96.png`
- `brand/logo/app_icon_maskable_512.png`
- `brand/logo/favicon.svg`
- `brand/logo/logo_full.svg`
- `brand/logo/logo_full@2x.png`
- `brand/logo/logo_mono.svg`
- `brand/palette.css`
- `brand/palette.json`
- `preview/brand_logo.png`
- `preview/brand_palette.png`
- `scripts/brand_docs.py`
- `scripts/brand_fonts.py`
- `scripts/brand_glyphs.py`
- `scripts/brand_logo.py`
- `scripts/brand_palette.py`
- `scripts/brand_palette_preview.py`
- `scripts/brandlib.py`
<!-- brand:state:end -->

<!-- vfx-ui:state:start -->
## Phase 6a - VFX + UI art (BRIEF 6, excluding stamps/mode tiles/legends)
Regenerate in order: `.venv/bin/python -I scripts/<n>.py` for ui_icons, vfx_atlas, vfx_bursts, ui_buttons, ui_meter, vfx_docs.
Done: atlas 512 (PNG + KTX2 via basisu UASTC) + json, 10 bursts, vignette, 5 button states, meter (mini/large x 3 tiers), 40 icons, previews.
Not done (later pass, needs cards): ui/stack_stamp_*.svg, ui/mode_*.webp, ui/card_legend_*.png.

Files: 43 in vfx/ and ui/.
<!-- vfx-ui:state:end -->

<!-- stickers:state:start -->
## Stickers (chat/emote pack, added 2026-12-04, not in BRIEF)
Regenerate: `.venv/bin/python -I scripts/stickers_build.py` (library: stickers_lib.py, drawings: stickers_art.py).
Done: 33 stickers ({'reaksi': 12, 'ngobrol': 10, 'usil': 11}), 63 SVG files in `stickers/src/` (max 19159 bytes), atlas 2048 px + json, KTX2 ok, `stickers/stickers.json`, previews `preview/stickers_all.png`, `preview/stickers_small.png`.
<!-- stickers:state:end -->

<!-- cards:state:start -->
## Phase 3 - Cards (BRIEF 3) - DONE 2026-12-04

Regenerate, in this order (each is re-runnable): `.venv/bin/python -I scripts/<name>.py`
1. `cards_build.py` - icons, stamps, 97 face SVGs, raster cache in `cards/.cache/` (safe to delete)
2. `cards_atlas.py` - atlases 4k / 2k (+ KTX2 via basisu), `card_atlas.json`, hero back, coin faces, stack edge
3. `cards_mesh.py` - `card_mesh_std.glb`, `card_mesh_stack.glb`, `coin.glb` (written directly, no Blender)
4. `cards_preview.py [hero|all|fan|icons]` - previews
5. `cards_qa.py` - confusion test, mip test, QA "Cards" section
6. `cards_docs.py` - these ledger sections

Results: see QA.md "Cards". Meshes 116 / 58 / 188 triangles (budgets 120 / 60 / 200). KTX2 produced for both atlases
and the hero back. Confusion test: same-face-other-suit pairs exceed the brief's example threshold (accepted
deviation); see QA.md for the remaining different-face pairs; local metric passes. Not done here: README.md, manifest.json (final QA phase).

Open points for whoever continues:
- `card_back_hero.png`: the brief's "slot for the hero top card" was read as a reserved strip (see DECISIONS); confirm.
- Suit green stays `#4EC283`: a truer grass green was tested and does not pass the palette checks (see DECISIONS).

Reusable for the UI phase, from `scripts/cardlib.py`:
`all_cards()`, `CARD[key]`, `face_svg(key)`, `face_body(key)` (defs + body fragments with unique ids, to nest faces in a
bigger SVG via `<g transform>`), `face_png(key, width)` (PIL RGBA, cached), `ICONS[name]()` + `place()` /
`place_mono()` / `render()`, `colours(main)`, `stamp(value, cx, cy, k)`, `corner_index(index_rows(card))`,
`coin_face(kind, cx, cy, r)`, `suit_d(color, cx, cy, size)`, `text_c(font, text, height, cx, cy)` (optically centred
outlined text), `scale_path()`. From `scripts/cards_preview.py`: `sheet(keys, width, cols, pad)`, `cvd(image, kind)`.
From `scripts/cards_mesh.py`: `Mesh` (tiny GLB writer with `_FACE`), `rounded_rect()`.

Files:
- `cards/card_atlas.json`
- `cards/card_atlas_2k.ktx2`
- `cards/card_atlas_2k.png`
- `cards/card_atlas_4k.ktx2`
- `cards/card_atlas_4k.png`
- `cards/card_back_hero.ktx2`
- `cards/card_back_hero.png`
- `cards/card_mesh_stack.glb`
- `cards/card_mesh_std.glb`
- `cards/coin.glb`
- `cards/coin_faces.png`
- `cards/src/stamps/stamp_10.svg`
- `cards/src/stamps/stamp_2.svg`
- `cards/src/stamps/stamp_4.svg`
- `cards/src/stamps/stamp_6.svg`
- `cards/src/stamps/stamp_8.svg`
- `cards/stack_edge.png`
- `cards/src/faces/*.svg (97)`
- `cards/src/icons/*.svg (28)`
- `preview/cards_all.png`
- `preview/cards_all_deutan.png`
- `preview/cards_all_grey.png`
- `preview/cards_all_protan.png`
- `preview/cards_all_tritan.png`
- `preview/cards_fan.png`
- `preview/cards_hero.png`
- `preview/cards_icons.png`
- `preview/cards_mip_quarter.png`
- `preview/cards_mip_quarter_zoom.png`
- `scripts/cardlib.py`
- `scripts/cards_atlas.py`
- `scripts/cards_build.py`
- `scripts/cards_docs.py`
- `scripts/cards_mesh.py`
- `scripts/cards_preview.py`
- `scripts/cards_qa.py`
<!-- cards:state:end -->

<!-- ui-modes:state:start -->
## UI modes+legends
Done: `ui/stack_stamp_{2,4,6,8,10}.svg` (2.6-7 KB), `ui/mode_*.webp` (25-30 KB, 512 sq), `ui/card_legend_{nomercy,expansion,allwild}.png` (1080x1920), previews `ui_modes`, `ui_legends`, `ui_stack_stamps`; sticker polish (gaskeun, gugur, ampun/mercy, tumpuk text enlarged; santuy stool redrawn as plastic stool; zonk dot removed).
Scripts: `ui_stack_stamps.py`, `ui_modes.py`, `ui_legends.py` (faces rendered via cardlib at run time: re-run after any card change).
<!-- ui-modes:state:end -->

<!-- Arena:start -->
## Arena - Warung Kopi (BRIEF 4) - DONE 2026-12-04 (art-director approved; stool rebuilt in the polish round)
Regenerate, in this order (each re-runnable):
1. `.venv/bin/python -I scripts/env_textures.py` - `env/warung_atlas.png`, `felt_warung.png`, `blob_shadow.png`
2. `blender -b -P scripts/env_build.py` - geometry, UV2, vertex AO, raw lightmap passes, `env/src/*.glb` (ENV_SAMPLES=192 default; CPU Cycles, about 2 min). `ENV_STAGE=stool` rebuilds only the stool (seconds, no bake).
3. `.venv/bin/python -I scripts/env_lightmap.py` - `env/warung_lightmap.png` (retune the look here, no rebake)
4. `blender -b -P scripts/env_preview.py` - `preview/warung_landscape.png`, `warung_portrait.png`, `env_props.png` (ENV_SHOTS=landscape,portrait,props; ENV_SCALE=50)
5. `.venv/bin/python -I scripts/env_finish.py` - meshopt + material patch -> `env/*.glb`, KTX2 via basisu, inspect, QA "Arena"

Results:
- `env/warung_kopi.glb` - 13,404 tris (budget 25,000), 3 mesh(es), 3 primitive(s), 239,860 B
- `env/table_base.glb` - 930 tris (budget 3,000), 1 mesh(es), 2 primitive(s), 22,900 B
- `env/stool.glb` - 240 tris (budget 300), 1 mesh(es), 1 primitive(s), 5,840 B
- Textures: atlas 1024^2, lightmap 1024^2, felt 1024^2, blob 128^2; KTX2 (UASTC + mips) for all four: True; estimated GPU 4.02 MB of 8 MB (as PNG/RGBA8 it would be 16.08 MB).
- Ring 1.0x-1.6x: 0 vertices above the floor inside it.
- Previews use the real card meshes + `cards/card_atlas_4k.png` (falls back to placeholder quads if those files are missing).
- `env/src/` holds the uncompressed glbs the preview imports (Blender cannot import the meshopt ones), the raw bake passes and `finish.json`; not for the game.

Dimensions for other phases (game space: Y-up, metres, +Z to the local player, origin = table centre on the floor):
- **Stool** (`env/stool.glb`, origin at floor centre under the seat): seat top y = 0.45 (centre dished to 0.441), seat 0.34 x 0.34 m rounded square, slab 0.385-0.45; legs splay to a 0.34 x 0.34 m footprint; white COLOR_0, tinted by the game.
- **Table** (`env/table_base.glb`): ellipse semi-axes 2.2 (X) x 1.5 (Z); felt at y = 0.75 from 0.10 m inside the edge; rim top y = 0.758; underside of top y = 0.665; apron down to 0.56 at 0.42 m inside the edge; legs at (+-1.38, +-0.80).
- **Seats in the previews**: 6 on the ellipse scaled 1.3 (`seat_positions()` in `scripts/env_common.py`), i.e. local seat at (0, 0, 1.95).
- **Camera**: `camera(aspect)` in `scripts/env_common.py` (elevation 33.5 deg, FOV 40 deg vertical).

Open points: three.js loading of the external KTX2 URIs from the glb is unverified (DECISIONS "Arena"); lightmap texel density on small props is coarse (about 4-5 cm); nothing was tested in the game engine or on a device. Not done here: README.md, manifest.json (final QA phase).
<!-- Arena:end -->

<!-- ArenasA2A4:start -->
## Arenas A2-A4 (M4-E1-S00) - DONE 2026-12-04 (art-director approved from the previews)
Regenerate per arena (`pasarmalam`, `rooftop`, `posronda`), from this folder, in this order (each re-runnable; `env_arena_<id>.py` holds the content):
1. `export ENV_ARENA=<id>`
2. `.venv/bin/python -I scripts/env_textures.py` - `assets/m4/arenas/<id>/<id>_atlas.png`, `felt_<id>.png`
3. `blender -b -P scripts/env_build.py` - geometry, UV2, vertex AO, raw bake passes (sun, sky, and `lamp` where used), `src/*.glb` (192 samples default, CPU Cycles)
4. `.venv/bin/python -I scripts/env_lightmap.py` - `<id>_lightmap.png` (retune `LIGHT` here, no re-bake)
5. `blender -b -P scripts/env_preview.py` - `assets/m4/preview/<id>_landscape.png`, `<id>_portrait.png` (`ENV_CAM=game` = the game's camera presets)
6. `.venv/bin/python -I scripts/env_finish.py` - meshopt, material patch, KTX2 via basisu, animated glbs
After all three, with `ENV_ARENA` unset: `.venv/bin/python -I scripts/env_compare.py` (`assets/m4/preview/arenas_compare.png`), then `.venv/bin/python -I scripts/env_qa_arenas.py` (QA "Arenas A2-A4" + `assets/m4/manifest.json`).

Results (QA: 73 PASS / 0 FAIL; GPU = block maths at 8 bpp incl. mips, not a device measurement; draw calls = arena + animated primitives + table 2 + stools 1 + blobs 1):
| Arena | Triangles / budget | GPU textures / budget | Draw calls (est.) / budget | Lightmap table pool |
|---|---:|---:|---:|---:|
| `pasarmalam` | 21,830 / 35,000 (`pasarmalam.glb` 21,828 + wheel 2) | 4.00 MB / 10 MB | 8 / 25 | 0.911 |
| `rooftop` | 12,350 / 20,000 (`rooftop.glb` 12,318 + kites 32) | 4.00 MB / 9 MB | 8 / 18 | 0.936 |
| `posronda` | 12,823 / 22,000 (arena + kentongan 424 + smoke 2) | 4.00 MB / 8 MB | 9 / 18 | 0.914 |
- Each arena: 3 KTX2 (atlas, lightmap, felt; 1024^2, UASTC, 11 mips) of 1.33 MB GPU; ring 1.0x-1.6x has 0 vertices above the floor; glTF-Validator 0 errors on every glb; darkest lightmap texel at the `FLOOR` value.
- Warung default run unchanged after the pipeline change (`git status assets/m1/env` clean).

Animated nodes (empty at the pivot, mesh on its child; pivot error 0.00000 m in QA):
- `pasarmalam/ferris_wheel.glb`: node `ferris_wheel`, pivot (0.2, 0.05, -9.4), one quad 2.8 x 2.8 m in XY, BLEND.
- `rooftop/kites.glb`: `kite_0` pivot (0.95, 1.0, -7.9), coral/cream 0.54 x 0.68 m; `kite_1` pivot (3.25, 0.96, -8.05), teal/gold 0.46 x 0.58 m; MASK; each carries its tail and line.
- `posronda/kentongan.glb`: node `kentongan`, pivot (-1.5, 2.44, -3.34), OPAQUE, drum 0.95 m long; `posronda/coil_smoke.glb`: node `coil_smoke`, pivot (1.619, 0.545, -3.688), 0.30 x 0.80 m card, BLEND, bottom centre = pivot.
- Motion suggestions are in `README.md` ("Arenas A2-A4") and `assets/m4/README.md`.

Open points: nothing loaded in the game engine or on a device; BLEND sorting of wheel and smoke untested in three.js; `GAME` light and fog values are suggestions; three.js resolving the external KTX2 URIs is still unverified (see "Arena");
residuals in DECISIONS "Arenas A2-A4" (pasarmalam front-paving mottling, rooftop table shadow toward the front-left seats and small far pillar in landscape, posronda faint lamp glow). `rooftop/src/lm_lamp.npy` is an unused leftover of an
early placeholder scene (git-ignored).
<!-- ArenasA2A4:end -->

<!-- Avatars:start -->
## Avatars (BRIEF 5; extended by M4-E1-S04 "Avatar set + emotes") - DONE 2026-12-04
Regenerate, in this order (each re-runnable):
1. `.venv/bin/python -I scripts/avatar_textures.py` - palette strip (256 x 512) + `palette.json`, faces atlas (SVG -> PNG -> KTX2) + json, bot presets, `preview/avatars_faces.png`
2. `blender -b -P scripts/avatar_build.py` - body, 8 hair, 6 tops, 4 accessories on the shared rig, `flair.glb` (4 unskinned meshes) -> `avatars/src/*.glb`, `build.json`
3. `blender -b -P scripts/avatar_anim.py` - 23 clips -> `avatars/src/anims.glb`, `reach.json`; exits non-zero if a clip starts / ends on the wrong pose, a one-shot is over 2 s, or a `_far` clip lifts the root
4. `blender -b -P scripts/avatar_reach.py` - every clip as skinned geometry against the game's table and seats, n = 2-10 -> `avatars/src/clearance.json` (observations, no verdict;
   feeds the tables below). Its seat layout is a port of `src/client/scene/layout.ts`; `avatars/src/seats_game.json` (a node dump of `seatAnchors`) is compared when present.
5. `.venv/bin/python -I scripts/avatar_reactions.py` - `avatars/reactions.json` (fails on an unknown clip / face / then / prop)
6. `.venv/bin/python -I scripts/avatar_finish.py` - `resample` + meshopt (`flair.glb`: meshopt without quantisation, `avatar_pack_static.cjs`), texture / material patch, inspect,
   the blocking checks of `scripts/qa_avatars.py` on the shipped files, these ledgers. Exits non-zero when a check fails.
7. `AV_SHOTS=lineup,acc,flair,table,anims,gif AV_SCALE=50 blender -b -P scripts/avatar_preview.py` - previews (`AV_CLIPS=a,b` limits the clip shots); the table shot
   imports `scripts/env_preview.py` read-only; every shot uses `env/src/stool.glb`. Seat shots on the real table:
   `AV_SHOTS=seats AV_SEATS=8,10 AV_SEAT_SPEC=collapse@-1 AV_SEAT_TAG=collapse AV_SCALE=60 blender -b -P scripts/avatar_preview.py`.
8. `.venv/bin/python -I scripts/avatar_post.py` - burns the labels into the lineup / accessories / flair sheets, writes `avatars_lineup_48px.png`, assembles `preview/avatars_anim_{clip}.gif` (12 fps).
9. `.venv/bin/python -I scripts/qa_manifest.py` then `.venv/bin/python -I scripts/qa_audit.py` (manifest, QA final summary; they list the previews, so run them last).
Shared constants: `scripts/avatar_common.py` (palette layout, bone list, kinds, incompatibilities, clip list, budgets). QA only: `.venv/bin/python -I scripts/qa_avatars.py`.

Results (shipped files): body 1,508 tris; hair peci 208, slick 308, hijab 288, bucket 272, helm_ojek 268, curly 308, ponytail 314, cap 277; tops tee 312, batik 330, jacket 376, jersey 313, koko 374, hoodie 374;
accessories glasses 76, headphones 144, towel_shoulder 100, lollipop 44; flair kopi 104, teh 96, es_jeruk 111, gorengan 140 (one file, 451 tris).
Worst legal avatar 2,482 tris (ponytail + jacket + headphones + gorengan; limit 5,000). 18 joints in every skin; `flair.glb` unskinned.
Sizes: 20 mesh glbs 196,744 B together (body 18,224 B, flair 15,528 B); `anims.glb` 250,748 B with 23 clips
(M1: 83,924 B with 8); `palette_strip.png` 16,021 B; `reactions.json` 8,051 B.
Textures on the GPU: 1.83 MiB (strip 524,288 B + faces KTX2 1,398,128 B). QA "Avatars": PASS.

Conventions the game needs: avatar local origin = floor under the stool centre (authored for a 0.46 m seat; the final stool is 0.45 m, the shorts sink 5 mm into it), front = +Z; skin / colourway /
accessory variant = U offset on the palette material (`palette.json`); face = UV offset on the `avatar_face` material (`faces_atlas.json`);
hair, top and accessory glbs carry the same 18-joint skin: bind them to the body's bones by name, each with its OWN inverse bind matrices; clips target bones by name;
flair = unskinned meshes whose origin is the contact point on the table; reactions = `reactions.json`. Details: README "Avatars".

Seats (from `layout.ts` through `avatar_reach.py`; the table edge is 0.70-0.73 m in front of every seat, not the 0.45-0.66 m the M1 ledger assumed from the preview stand-in):

| Players | Avatar scale | Table edge from the seat centre, world (m) | the same in avatar units | Table top in avatar units | Nearest neighbour seat (m) |
|---|---|---|---|---|---|
| 2 | 1 | 0.700 | 0.700 | 0.750 | - |
| 3 | 1 | 0.721-0.721 | 0.721-0.721 | 0.750 | 5.023 |
| 4 | 1 | 0.700-0.721 | 0.700-0.721 | 0.750 | 2.742 |
| 5 | 1 | 0.700-0.721 | 0.700-0.721 | 0.750 | 1.167 |
| 6 | 1 | 0.700-0.721 | 0.700-0.721 | 0.750 | 1.167 |
| 7 | 1 | 0.705-0.727 | 0.705-0.727 | 0.750 | 1.120 |
| 8 | 1 | 0.700-0.726 | 0.700-0.726 | 0.750 | 1.053 |
| 9 | 0.85 | 0.700-0.727 | 0.824-0.855 | 0.882 | 1.005 |
| 10 | 0.85 | 0.700-0.726 | 0.824-0.855 | 0.882 | 0.990 |

Reach, measured from the clips (metres at avatar scale 1, forward of the seat centre; table top 0.75 m). Bones from `reach.json`, mesh extents from `clearance.json`:

| Clip | Frames | Seconds | Loop | Hand centre: furthest forward / height (m) | Head centre: furthest forward (m) | Root slide fwd / up (m) | Lateral hand / elbow / head (m) | Mesh lateral, body + tops (m) | Widest hair mesh on its own (m) |
|---|---|---|---|---|---|---|---|---|---|
| `idle` | 96 | 4.000 | yes | 0.23 / 0.61 | 0.06 | 0.00 / 0.01 | 0.25 / 0.27 / 0.26 | 0.28 (arm.L, f0) | 0.35 (bucket) |
| `play_card` | 30 | 1.250 |  | 0.62 / 0.80 | 0.37 | 0.00 / 0.00 | 0.56 / 0.36 / 0.29 | 0.57 (hand.R, f4) | 0.39 (ponytail) |
| `draw_card` | 30 | 1.250 |  | 0.61 / 0.81 | 0.38 | 0.00 / 0.00 | 0.46 / 0.35 / 0.27 | 0.45 (hand.R, f4) | 0.40 (ponytail) |
| `recoil` | 24 | 1.000 |  | 0.24 / 0.67 | 0.13 | 0.00 / 0.00 | 0.54 / 0.38 / 0.27 | 0.54 (hand.L, f14) | 0.36 (bucket) |
| `collapse` | 44 | 1.833 |  | 0.71 / 0.90 | 0.63 | 0.23 / 0.06 | 0.52 / 0.35 / 0.42 | 0.52 (hand.L, f12) | 0.53 (ponytail) |
| `shout` | 40 | 1.667 |  | 0.32 / 0.88 | 0.22 | 0.03 / 0.17 | 0.36 / 0.38 / 0.34 | 0.38 (forearm.L, f13) | 0.43 (bucket) |
| `win` | 48 | 2.000 |  | 0.28 / 0.74 | 0.22 | 0.00 / 0.10 | 0.57 / 0.40 / 0.41 | 0.58 (hand.L, f44) | 0.52 (ponytail) |
| `clap` | 36 | 1.500 |  | 0.29 / 0.77 | 0.06 | 0.00 / 0.00 | 0.26 / 0.27 / 0.32 | 0.33 (head, f8) | 0.42 (bucket) |
| `idle_b` | 96 | 4.000 | yes | 0.23 / 0.61 | 0.07 | 0.00 / 0.01 | 0.32 / 0.34 / 0.36 | 0.37 (head, f24) | 0.47 (bucket) |
| `fidget` | 44 | 1.833 |  | 0.33 / 0.83 | 0.14 | 0.00 / 0.00 | 0.27 / 0.30 / 0.35 | 0.36 (face, f13) | 0.47 (curly) |
| `draw_card_pile` | 48 | 2.000 |  | 0.71 / 0.81 | 0.50 | 0.12 / 0.00 | 0.43 / 0.33 / 0.39 | 0.44 (hand.L, f2) | 0.49 (bucket) |
| `smug` | 40 | 1.667 |  | 0.33 / 0.83 | 0.17 | 0.00 / 0.00 | 0.27 / 0.36 / 0.47 | 0.47 (head, f8) | 0.64 (ponytail) |
| `slump_idle` | 96 | 4.000 | yes | 0.72 / 0.90 | 0.59 | 0.23 / 0.01 | 0.41 / 0.31 / 0.30 | 0.41 (hand.L, f56) | 0.46 (cap) |
| `fist_pump` | 40 | 1.667 |  | 0.28 / 0.75 | 0.25 | 0.00 / 0.11 | 0.48 / 0.39 / 0.29 | 0.47 (hand.R, f11) | 0.38 (bucket) |
| `sulk` | 48 | 2.000 |  | 0.25 / 0.61 | 0.25 | 0.00 / 0.00 | 0.25 / 0.29 / 0.34 | 0.34 (head, f32) | 0.44 (curly) |
| `laugh` | 44 | 1.833 |  | 0.31 / 0.72 | 0.35 | 0.00 / 0.01 | 0.49 / 0.37 / 0.33 | 0.49 (hand.L, f2) | 0.43 (bucket) |
| `cry` | 48 | 2.000 |  | 0.32 / 0.82 | 0.18 | 0.00 / 0.01 | 0.29 / 0.32 / 0.25 | 0.32 (arm.L, f24) | 0.34 (bucket) |
| `shock` | 36 | 1.500 |  | 0.23 / 0.61 | 0.21 | 0.00 / 0.09 | 0.50 / 0.32 / 0.26 | 0.51 (hand.L, f3) | 0.35 (bucket) |
| `angry` | 44 | 1.833 |  | 0.33 / 0.90 | 0.24 | 0.00 / 0.02 | 0.49 / 0.34 / 0.27 | 0.49 (hand.L, f26) | 0.37 (bucket) |
| `taunt_wave` | 44 | 1.833 |  | 0.28 / 0.75 | 0.11 | 0.00 / 0.01 | 0.52 / 0.38 / 0.40 | 0.53 (hand.R, f7) | 0.50 (curly) |
| `thumbs_up` | 40 | 1.667 |  | 0.47 / 0.87 | 0.18 | 0.00 / 0.00 | 0.40 / 0.35 / 0.34 | 0.40 (hand.R, f2) | 0.44 (bucket) |
| `collapse_far` | 44 | 1.833 |  | 0.79 / 0.94 | 0.61 | 0.23 / 0.00 | 0.52 / 0.35 / 0.42 | 0.52 (hand.L, f13) | 0.53 (ponytail) |
| `slump_idle_far` | 96 | 4.000 | yes | 0.79 / 0.95 | 0.60 | 0.23 / 0.00 | 0.43 / 0.30 / 0.30 | 0.41 (hand.R, f24) | 0.40 (bucket) |

Table and neighbours, world metres, worst seat per seat count. Neighbour margin = distance from the avatar's nearest point to the line half-way between its seat's centre line
and the next seat's; negative = across that line. An idle neighbour keeps 21 cm on its own side (body + tops) at 8 players, 12 cm with the widest hair:

| Clip | Table penetration (cm), n = 2 3 4 5 6 7 8 9 10 | Neighbour margin (cm), body + tops, n = 3 4 5 6 7 8 9 10 | 8 players, per hair (cm): peci / slick / hijab / bucket / helm_ojek / curly / ponytail / cap | ponytail, worst n (cm) |
|---|---|---|---|---|
| `idle` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 206 86 27 27 22 21 24 25 | 21 / 19 / 19 / 14 / 16 / 12 / 19 / 19 | 19 (8p) |
| `play_card` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 181 58 -1 -1 -6 -8 0 1 | 12 / 10 / 11 / 5 / 7 / 3 / 11 / 10 | 11 (8p) |
| `draw_card` | 0.0 0.0 0.0 0.0 0.0 0.1 0.1 0.0 0.0 | 181 58 3 3 -2 -3 5 5 | 14 / 12 / 12 / 7 / 9 / 5 / 12 / 12 | 12 (8p) |
| `recoil` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 198 65 1 1 -4 -5 2 3 | 21 / 19 / 19 / 14 / 16 / 13 / 19 / 19 | 19 (8p) |
| `collapse` | 0.9 1.0 1.0 1.0 1.0 1.1 1.1 3.1 3.0 | 164 46 0 0 -5 -6 2 2 | 6 / 3 / 5 / -2 / 1 / -2 / 4 / -10 | 4 (8p) |
| `shout` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 202 73 15 15 10 9 14 15 | 16 / 14 / 14 / 9 / 10 / 8 / 14 / 14 | 14 (8p) |
| `win` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 203 62 -4 -4 -9 -11 -2 -2 | 8 / 5 / 6 / 0 / 2 / -1 / 5 / 4 | 5 (8p) |
| `clap` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 209 83 22 22 18 16 20 21 | 15 / 13 / 13 / 7 / 10 / 6 / 11 / 12 | 11 (8p) |
| `idle_b` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 206 81 18 18 13 11 16 17 | 11 / 9 / 9 / 3 / 6 / 3 / 7 / 8 | 7 (8p) |
| `fidget` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 207 79 17 17 12 10 16 16 | 10 / 7 / 9 / 2 / 5 / 1 / 8 / -1 | 8 (8p) |
| `draw_card_pile` | 0.2 1.6 1.6 1.6 1.6 2.3 2.1 1.2 1.3 | 169 53 2 2 -3 -4 4 4 | 14 / 12 / 12 / 7 / 8 / 5 / 12 / 11 | 12 (8p) |
| `smug` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 205 69 6 6 1 -1 6 7 | -5 / -6 / -3 / -8 / -7 / -10 / -11 / -8 | -11 (8p) |
| `slump_idle` | 1.5 1.3 1.5 1.5 1.5 1.5 1.5 2.9 2.8 | 164 46 2 2 -3 -4 4 4 | 7 / 4 / 6 / 0 / 2 / -2 / 5 / -9 | 5 (8p) |
| `fist_pump` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 202 68 7 7 2 1 8 8 | 18 / 16 / 16 / 11 / 13 / 10 / 15 / 16 | 15 (8p) |
| `sulk` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 201 80 19 19 14 13 18 18 | 9 / 9 / 10 / 6 / 6 / 2 / 10 / 1 | 10 (8p) |
| `laugh` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 194 67 4 4 -1 -2 5 5 | 17 / 15 / 15 / 9 / 12 / 8 / 12 / 14 | 12 (8p) |
| `cry` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 204 77 21 21 16 15 20 20 | 20 / 18 / 18 / 12 / 15 / 12 / 17 / 17 | 17 (8p) |
| `shock` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 198 71 4 4 -1 -3 4 5 | 20 / 18 / 18 / 12 / 14 / 11 / 17 / 17 | 17 (8p) |
| `angry` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 199 66 3 3 -2 -3 4 5 | 19 / 17 / 17 / 11 / 14 / 11 / 16 / 16 | 16 (8p) |
| `taunt_wave` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 204 68 3 3 -2 -4 4 4 | 8 / 5 / 7 / 1 / 3 / 0 / 6 / 4 | 6 (8p) |
| `thumbs_up` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 | 190 65 10 10 5 4 10 10 | 11 / 9 / 10 / 3 / 6 / 3 / 10 / 9 | 10 (8p) |
| `collapse_far` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 1.0 1.0 | 166 55 0 0 -5 -7 1 2 | 5 / 3 / 4 / -4 / 0 / -3 / 3 / 2 | 3 (8p) |
| `slump_idle_far` | 0.0 0.0 0.0 0.0 0.0 0.0 0.0 1.7 1.8 | 169 58 9 9 4 3 9 10 | 8 / 6 / 6 / -1 / 2 / 0 / 6 / 5 | 6 (8p) |

Read-out:
- **8 players is the tightest count**, not 10: at 9-10 the 0.85 avatar scale more than pays for the closer seats.
- **Ponytail after the narrowing** (bind pose 0.318 m from the centre line): it keeps 19 cm in `idle` at 8 players and is no longer the widest hair
  (bucket and curly are). Its worst case is -11 cm in `smug` at 8 players, and that is the clip's head lean, not the tail: every hair crosses the line in `smug`
  (see the per-hair column). Worst hair over all clips at 8 players: ponytail -11 cm in `smug`. None of these reaches an idle neighbour's own hair; two
  neighbours leaning toward each other at the same moment can overlap by a few cm.
- Only `collapse`, `slump_idle` and `draw_card_pile` enter the table slab (at most 2.3 cm at 2-8 players; 3.1 cm at 9-10).
- `play_card` / `draw_card` lean from the spine only: the palm centre lands 0.61-0.62 m out, about 9 cm short of the real edge (fingertips reach it). `draw_card_pile`
  slides the root 0.12 m so both palms land on the rim. `collapse` slides the root 0.23 m forward, 0 up, and rests the chin on the table edge.
- At 9-10 players the avatar is scaled 0.85 about the floor, so the table is 0.82-0.85 m away and 0.88 m high in avatar units. `collapse_far` / `slump_idle_far` are the collapsed pair for
  those seats (`reactions.json` `crowded`, played on the seat anchor with no nudge): hips on the stool, no root lift, face against the outside of the rim. The chin does NOT reach the
  rim top; see the per-seat table. `play_card`, `draw_card` and `draw_card_pile` still fall about 13 cm short and low there.

Collapsed rest pose at the 0.85-scale seats, avatar on its seat anchor (world cm; `clearance.json` -> `clips.<clip>.<n>.rest_seats`). `collapse` is the clip the far variant replaces there:

| Players | Clip | Seat | Edge (m) | Chin vs table top | Head to edge (- = over the table) | Hand over table: gap | Penetration at rest (part) | Max penetration in clip (part, frame) | Chest to edge | Pelvis bottom vs stool top | vs idle | Highest in clip vs idle | Pelvis over the seat (idle) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 9 | `collapse` | 1 | 0.700 | -11.7 | -0.5 | - | 0.3 (head) | 1.5 (face, f19) | 13.0 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 2 | 0.717 | -11.7 | 1.1 | - | 1.5 (head) | 3.1 (head, f19) | 12.9 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 3 | 0.727 | -11.7 | 2.0 | - | 1.0 (head) | 2.9 (head, f19) | 13.2 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 4 | 0.705 | -11.7 | 0.2 | - | 1.4 (head) | 2.7 (head, f19) | 12.7 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 5 | 0.705 | -11.7 | -0.1 | -1.3 | 0.9 (hand.L) | 0.9 (hand.L, f44) | 13.3 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 6 | 0.727 | -11.7 | 0.4 | -4.2 | 2.7 (hand.L) | 2.7 (hand.L, f44) | 13.7 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 7 | 0.717 | -11.7 | -0.1 | -3.5 | 1.5 (hand.L) | 1.5 (hand.L, f44) | 13.4 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse` | 8 | 0.700 | -11.7 | -0.4 | - | 0.6 (head) | 1.6 (face, f19) | 12.9 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 9 | `collapse_far` | 1 | 0.700 | -6.3 | -0.6 | -1.1 | 0.7 (hand.L) | 0.7 (hand.L, f41) | 19.4 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 2 | 0.717 | -6.3 | -1.4 | -1.0 | 1.0 (hand.L) | 1.0 (hand.L, f44) | 18.7 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 3 | 0.727 | -6.3 | -0.9 | -1.0 | 0.7 (hand.L) | 0.7 (hand.L, f42) | 18.7 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 4 | 0.705 | -6.3 | -1.3 | -1.1 | 1.0 (hand.L) | 1.0 (hand.L, f44) | 18.9 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 5 | 0.705 | -6.3 | 0.3 | 0.3 | 0.0 (head) | 0.4 (head, f19) | 19.4 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 6 | 0.727 | -6.3 | 1.5 | - | 0.0 (head) | 0.4 (head, f19) | 20.1 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 7 | 0.717 | -6.3 | 1.0 | - | 0.0 (head) | 0.4 (head, f19) | 19.8 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 9 | `collapse_far` | 8 | 0.700 | -6.3 | -0.7 | -1.1 | 0.7 (hand.L) | 0.8 (hand.L, f41) | 19.4 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse` | 1 | 0.706 | -11.7 | -0.2 | -1.3 | 0.1 (head) | 0.8 (face, f19) | 13.3 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 2 | 0.705 | -11.7 | 0.1 | - | 1.5 (head) | 2.6 (head, f19) | 12.7 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 3 | 0.726 | -11.7 | 2.0 | - | 1.1 (head) | 3.0 (head, f19) | 13.1 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 4 | 0.718 | -11.7 | 1.2 | - | 1.3 (head) | 2.9 (head, f19) | 13.0 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 5 | 0.700 | -11.7 | -0.4 | - | 0.7 (head) | 1.6 (head, f19) | 12.8 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 6 | 0.718 | -11.7 | 0.1 | -3.5 | 2.2 (hand.L) | 2.2 (hand.L, f44) | 13.5 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 7 | 0.726 | -11.7 | 0.3 | -4.2 | 2.7 (hand.L) | 2.7 (hand.L, f44) | 13.6 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 8 | 0.705 | -11.7 | -0.2 | - | 0.1 (head) | 0.9 (face, f19) | 13.3 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse` | 9 | 0.706 | -11.7 | 0.2 | - | 1.5 (head) | 2.7 (head, f19) | 12.7 | -10.9 | -4.5 | 3.2 | 6.5 (25.3) |
| 10 | `collapse_far` | 1 | 0.706 | -6.3 | 0.4 | 0.3 | 0.0 (head) | 0.4 (head, f19) | 19.6 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 2 | 0.705 | -6.3 | -1.3 | -1.1 | 1.0 (hand.L) | 1.0 (hand.L, f44) | 19.2 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 3 | 0.726 | -6.3 | -1.0 | -1.0 | 0.8 (hand.L) | 0.8 (hand.L, f43) | 18.7 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 4 | 0.718 | -6.3 | -1.2 | -1.0 | 1.0 (hand.L) | 1.0 (hand.L, f44) | 18.7 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 5 | 0.700 | -6.3 | -0.7 | -1.1 | 0.7 (hand.L) | 0.8 (hand.L, f41) | 19.0 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 6 | 0.718 | -6.3 | 1.2 | - | 0.0 (head) | 0.4 (head, f19) | 19.8 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 7 | 0.726 | -6.3 | 1.4 | - | 0.0 (head) | 0.4 (head, f19) | 20.0 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 8 | 0.705 | -6.3 | 0.3 | 0.3 | 0.0 (head) | 0.4 (head, f19) | 19.6 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |
| 10 | `collapse_far` | 9 | 0.706 | -6.3 | -1.4 | -1.1 | 1.0 (hand.L) | 1.0 (hand.L, f44) | 19.1 | -7.8 | -1.4 | 0.0 | 7.3 (25.3) |

`slump_idle_far` rests on the same pose; over its loop the deepest point in the slab is 0.0 to 1.8 cm (the waving hand coming back down on the rim).

Decided by the owner on 2026-12-04 (DECISIONS "Owner decisions"): all new colourways approved; `play_card` face `grin` with `smug` reserved for +6 and up; `drawPile: 3`; flair drawn in-game at 0.6x
authored size (known issue, not to be fixed now: the gorengan plate touches a full fan corner at 3-4 players); the seat-0 avatar stays on, its position to be tuned with HUD story M1-E4-S04
through `data/config/avatars.json`.

Open points: nothing loaded in three.js or on a device by the asset pipeline; `play_card` / `draw_card` / `draw_card_pile` at 9-10 players and the `play_card` / `draw_card` hover at every
count (DECISIONS "Residuals"); the towel is rigid.

Files:
- `avatars/acc_glasses.glb`
- `avatars/acc_headphones.glb`
- `avatars/acc_lollipop.glb`
- `avatars/acc_towel_shoulder.glb`
- `avatars/anims.glb`
- `avatars/base_body.glb`
- `avatars/bot_presets.json`
- `avatars/faces_atlas.json`
- `avatars/faces_atlas.ktx2`
- `avatars/faces_atlas.png`
- `avatars/flair.glb`
- `avatars/hair_bucket.glb`
- `avatars/hair_cap.glb`
- `avatars/hair_curly.glb`
- `avatars/hair_helm_ojek.glb`
- `avatars/hair_hijab.glb`
- `avatars/hair_peci.glb`
- `avatars/hair_ponytail.glb`
- `avatars/hair_slick.glb`
- `avatars/palette.json`
- `avatars/palette_strip.png`
- `avatars/reactions.json`
- `avatars/top_batik.glb`
- `avatars/top_hoodie.glb`
- `avatars/top_jacket.glb`
- `avatars/top_jersey.glb`
- `avatars/top_koko.glb`
- `avatars/top_tee.glb`
- `preview/avatars_accessories.png`
- `preview/avatars_anim_angry.gif`
- `preview/avatars_anim_angry.png`
- `preview/avatars_anim_clap.gif`
- `preview/avatars_anim_clap.png`
- `preview/avatars_anim_collapse.gif`
- `preview/avatars_anim_collapse.png`
- `preview/avatars_anim_collapse_far.gif`
- `preview/avatars_anim_collapse_far.png`
- `preview/avatars_anim_cry.gif`
- `preview/avatars_anim_cry.png`
- `preview/avatars_anim_draw_card.gif`
- `preview/avatars_anim_draw_card.png`
- `preview/avatars_anim_draw_card_pile.gif`
- `preview/avatars_anim_draw_card_pile.png`
- `preview/avatars_anim_fidget.gif`
- `preview/avatars_anim_fidget.png`
- `preview/avatars_anim_fist_pump.gif`
- `preview/avatars_anim_fist_pump.png`
- `preview/avatars_anim_idle.gif`
- `preview/avatars_anim_idle.png`
- `preview/avatars_anim_idle_b.gif`
- `preview/avatars_anim_idle_b.png`
- `preview/avatars_anim_laugh.gif`
- `preview/avatars_anim_laugh.png`
- `preview/avatars_anim_play_card.gif`
- `preview/avatars_anim_play_card.png`
- `preview/avatars_anim_recoil.gif`
- `preview/avatars_anim_recoil.png`
- `preview/avatars_anim_shock.gif`
- `preview/avatars_anim_shock.png`
- `preview/avatars_anim_shout.gif`
- `preview/avatars_anim_shout.png`
- `preview/avatars_anim_slump_idle.gif`
- `preview/avatars_anim_slump_idle.png`
- `preview/avatars_anim_slump_idle_far.gif`
- `preview/avatars_anim_slump_idle_far.png`
- `preview/avatars_anim_small_1.png`
- `preview/avatars_anim_small_2.png`
- `preview/avatars_anim_small_3.png`
- `preview/avatars_anim_small_4.png`
- `preview/avatars_anim_smug.gif`
- `preview/avatars_anim_smug.png`
- `preview/avatars_anim_sulk.gif`
- `preview/avatars_anim_sulk.png`
- `preview/avatars_anim_taunt_wave.gif`
- `preview/avatars_anim_taunt_wave.png`
- `preview/avatars_anim_thumbs_up.gif`
- `preview/avatars_anim_thumbs_up.png`
- `preview/avatars_anim_win.gif`
- `preview/avatars_anim_win.png`
- `preview/avatars_at_table.png`
- `preview/avatars_faces.png`
- `preview/avatars_flair.png`
- `preview/avatars_lineup.png`
- `preview/avatars_lineup_48px.png`
- `preview/avatars_seats_collapse_10p.png`
- `preview/avatars_seats_collapse_10p_side.png`
- `preview/avatars_seats_collapse_10p_side3.png`
- `preview/avatars_seats_collapse_8p.png`
- `preview/avatars_seats_collapse_8p_side.png`
- `preview/avatars_seats_collapse_8p_side3.png`
- `preview/avatars_seats_collapse_9p.png`
- `preview/avatars_seats_collapse_9p_side.png`
- `preview/avatars_seats_collapse_9p_side3.png`
- `preview/avatars_seats_collapse_far_10p.png`
- `preview/avatars_seats_collapse_far_10p_side.png`
- `preview/avatars_seats_collapse_far_10p_side3.png`
- `preview/avatars_seats_mix_10p.png`
- `preview/avatars_seats_mix_10p_side.png`
- `preview/avatars_seats_mix_10p_side3.png`
- `preview/avatars_seats_mix_8p.png`
- `preview/avatars_seats_mix_8p_side.png`
- `preview/avatars_seats_mix_8p_side3.png`
- `scripts/avatar_anim.py`
- `scripts/avatar_build.py`
- `scripts/avatar_common.py`
- `scripts/avatar_finish.py`
- `scripts/avatar_pack_static.cjs`
- `scripts/avatar_post.py`
- `scripts/avatar_preview.py`
- `scripts/avatar_reach.py`
- `scripts/avatar_reactions.py`
- `scripts/avatar_textures.py`
- `scripts/qa_avatars.py`
- `scripts/qa_avatars_m1.json`
- `scripts/qa_glb_decode.cjs`
<!-- Avatars:end -->

<!-- ui-ad:state:start -->
## UI art-director pass
DONE 2026-12-04. Critique and resolutions: DECISIONS.md "UI art-director pass". Two review rounds.
Changed scripts: ui_buttons.py, ui_meter.py, ui_legends.py, ui_modes.py, vfx_atlas.py, vfx_docs.py, stickers_lib.py, stickers_art.py, stickers_build.py. All outputs regenerated (incl. vfx and sticker KTX2), then qa_manifest.py + qa_audit.py.
Remaining: nothing blocking. Optional: livelier all-wild tile.
<!-- ui-ad:state:end -->
