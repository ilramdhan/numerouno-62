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

<!-- Avatars:start -->
## Avatars (BRIEF 5) - DONE 2026-12-04
Regenerate, in this order (each re-runnable):
1. `.venv/bin/python -I scripts/avatar_textures.py` - palette strip + json, faces atlas (SVG -> PNG -> KTX2) + json, bot presets, `preview/avatars_faces.png`
2. `blender -b -P scripts/avatar_build.py` - body, 4 hair, 3 tops on the shared rig -> `avatars/src/*.glb`
3. `blender -b -P scripts/avatar_anim.py` - 8 clips -> `avatars/src/anims.glb`
4. `.venv/bin/python -I scripts/avatar_finish.py` - resample + meshopt, texture / material patch, inspect, validate, these ledgers
5. `AV_SHOTS=lineup,anims,table,gif blender -b -P scripts/avatar_preview.py` - previews (`AV_CLIPS=...`, `AV_SCALE=50`); the table shot
   imports `scripts/env_preview.py` read-only; every shot uses `env/src/stool.glb` (the uncompressed twin of `env/stool.glb`).
6. `.venv/bin/python -I scripts/avatar_post.py` - burns the labels into the lineup, assembles `preview/avatars_anim_{clip}.gif` (12 fps) from `avatars/src/frames/`.
Shared constants: `scripts/avatar_common.py` (palette layout, bone list, budgets).

Results: body 1,508 tris; hair peci 208, slick 308, hijab 288, bucket 272; tops tee 312, batik 330, jacket 376;
18 joints in every skin; anims.glb 83,924 B with 8 clips. QA "Avatars": PASS.

Conventions the game needs: avatar local origin = floor under the stool centre (authored for a 0.46 m seat; the final stool is 0.45 m, the shorts sink 5 mm into it), front = +Z; skin / colourway =
U offset on the palette material (`palette.json`); face = UV offset on the `avatar_face` material (`faces_atlas.json`);
hair and top glbs carry the same 18-joint skin, bind them to the body's skeleton by bone name; clips target bones by name.

Reach, measured from the clips (distance forward of the seat centre; table top is 0.75 m; the arena's seat ring puts the table edge 0.45-0.66 m away):

| Clip | Hand centre: furthest forward (m) / height (m) | Head centre: furthest forward (m) | Root slide (m) |
|---|---|---|---|
| `idle` | 0.23 / 0.61 | 0.06 | 0.00 |
| `play_card` | 0.62 / 0.80 | 0.37 | 0.00 |
| `draw_card` | 0.61 / 0.81 | 0.38 | 0.00 |
| `recoil` | 0.24 / 0.67 | 0.13 | 0.00 |
| `collapse` | 1.04 / 0.86 | 0.97 | 0.36 |
| `shout` | 0.32 / 0.88 | 0.22 | 0.03 |
| `win` | 0.28 / 0.74 | 0.22 | 0.00 |
| `clap` | 0.29 / 0.77 | 0.06 | 0.00 |

`play_card` / `draw_card` lean from the spine only (no root slide): the palm lands flat about 0.62 m out with fingertips near 0.70 m, so it is on the
table for every seat in the ring. `collapse` slides the root 0.36 m forward and 0.31 m up and rests the head about 0.9-1.0 m out, on the table for every seat.
Seats closer than about 0.40 m to the edge would put the leaning head into the table.

Open points: nothing loaded in three.js or on a device; `collapse` and `shout` use root-bone translation; the local player's avatar hides part of the local
hand from the game camera (`preview/avatars_at_table.png`); colour choices need art-director sign-off. Not done here: README.md, manifest.json.

Files:
- `avatars/anims.glb`
- `avatars/base_body.glb`
- `avatars/bot_presets.json`
- `avatars/faces_atlas.json`
- `avatars/faces_atlas.ktx2`
- `avatars/faces_atlas.png`
- `avatars/hair_bucket.glb`
- `avatars/hair_hijab.glb`
- `avatars/hair_peci.glb`
- `avatars/hair_slick.glb`
- `avatars/palette.json`
- `avatars/palette_strip.png`
- `avatars/top_batik.glb`
- `avatars/top_jacket.glb`
- `avatars/top_tee.glb`
- `preview/avatars_anim_clap.gif`
- `preview/avatars_anim_clap.png`
- `preview/avatars_anim_collapse.gif`
- `preview/avatars_anim_collapse.png`
- `preview/avatars_anim_draw_card.gif`
- `preview/avatars_anim_draw_card.png`
- `preview/avatars_anim_idle.gif`
- `preview/avatars_anim_idle.png`
- `preview/avatars_anim_play_card.gif`
- `preview/avatars_anim_play_card.png`
- `preview/avatars_anim_recoil.gif`
- `preview/avatars_anim_recoil.png`
- `preview/avatars_anim_shout.gif`
- `preview/avatars_anim_shout.png`
- `preview/avatars_anim_win.gif`
- `preview/avatars_anim_win.png`
- `preview/avatars_at_table.png`
- `preview/avatars_faces.png`
- `preview/avatars_lineup.png`
- `scripts/avatar_anim.py`
- `scripts/avatar_build.py`
- `scripts/avatar_common.py`
- `scripts/avatar_finish.py`
- `scripts/avatar_post.py`
- `scripts/avatar_preview.py`
- `scripts/avatar_textures.py`
<!-- Avatars:end -->

<!-- ui-ad:state:start -->
## UI art-director pass
DONE 2026-12-04. Critique and resolutions: DECISIONS.md "UI art-director pass". Two review rounds.
Changed scripts: ui_buttons.py, ui_meter.py, ui_legends.py, ui_modes.py, vfx_atlas.py, vfx_docs.py, stickers_lib.py, stickers_art.py, stickers_build.py. All outputs regenerated (incl. vfx and sticker KTX2), then qa_manifest.py + qa_audit.py.
Remaining: nothing blocking. Optional: livelier all-wild tile.
<!-- ui-ad:state:end -->
