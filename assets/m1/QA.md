<!-- final:qa:start -->
## Final summary (final QA pass, `scripts/qa_manifest.py` + `scripts/qa_audit.py`)

Result: **72 PASS / 0 FAIL** in the table below; `manifest.json` has 416 files, 276 with a budget, 0 budget failures. Units: KB = 1024 B, MB/MiB = 1,048,576 B. All figures are computed from files (glTF JSON, KTX2 headers, Pillow); nothing was measured in a browser or on a device.

| Budget | Value | Limit | Result |
|---|---:|---:|---|
| `avatars/acc_glasses.glb` triangles | 76 | 200 | **PASS** |
| `avatars/acc_headphones.glb` triangles | 144 | 200 | **PASS** |
| `avatars/acc_lollipop.glb` triangles | 44 | 200 | **PASS** |
| `avatars/acc_towel_shoulder.glb` triangles | 100 | 200 | **PASS** |
| `avatars/base_body.glb` triangles | 1,508 | 2,500 | **PASS** |
| `avatars/hair_bucket.glb` triangles | 272 | 500 | **PASS** |
| `avatars/hair_cap.glb` triangles | 277 | 500 | **PASS** |
| `avatars/hair_curly.glb` triangles | 308 | 500 | **PASS** |
| `avatars/hair_helm_ojek.glb` triangles | 268 | 500 | **PASS** |
| `avatars/hair_hijab.glb` triangles | 288 | 500 | **PASS** |
| `avatars/hair_peci.glb` triangles | 208 | 500 | **PASS** |
| `avatars/hair_ponytail.glb` triangles | 314 | 500 | **PASS** |
| `avatars/hair_slick.glb` triangles | 308 | 500 | **PASS** |
| `avatars/top_batik.glb` triangles | 330 | 400 | **PASS** |
| `avatars/top_hoodie.glb` triangles | 374 | 400 | **PASS** |
| `avatars/top_jacket.glb` triangles | 376 | 400 | **PASS** |
| `avatars/top_jersey.glb` triangles | 313 | 400 | **PASS** |
| `avatars/top_koko.glb` triangles | 374 | 400 | **PASS** |
| `avatars/top_tee.glb` triangles | 312 | 400 | **PASS** |
| `cards/card_mesh_stack.glb` triangles | 58 | 60 | **PASS** |
| `cards/card_mesh_std.glb` triangles | 116 | 120 | **PASS** |
| `cards/coin.glb` triangles | 188 | 200 | **PASS** |
| `env/stool.glb` triangles | 240 | 300 | **PASS** |
| `env/table_base.glb` triangles | 930 | 3,000 | **PASS** |
| `env/warung_kopi.glb` triangles | 13,404 | 25,000 | **PASS** |
| `avatars/flair.glb` triangles per mesh (flair_es_jeruk 111, flair_gorengan 140, flair_kopi 104, flair_teh 96) | 140 | 150 | **PASS** |
| `avatars/anims.glb` size | 250,748 B | 1,536,000 B | **PASS** |
| `cards/card_atlas_4k.ktx2` GPU (assumption in manifest) | 22.4 MB (21.3 MiB) | 24 MiB | **PASS** |
| `cards/card_atlas_2k.ktx2` GPU (assumption in manifest) | 2.8 MB (2.7 MiB) | 6 MiB | **PASS** |
| `cards/card_atlas_2k.ktx2` GPU if ETC1S lands at 8 bpp | 5.3 MiB | 6 MiB | **PASS** |
| Arena textures GPU (4 KTX2) | 4.02 MiB | 8 MiB | **PASS** |
| Fonts total (6 WOFF2) | 86,404 B | 184,320 B | **PASS** |
| SVG max (232 files, limit 30 KB; largest `ui/mercy_meter_large.svg`) | 25,545 B | 30,720 B | **PASS** |
| `brand/logo/logo_full.svg` | 13,748 B | 40,960 B | **PASS** |
| `brand/logo/logo_mono.svg` | 10,576 B | 20,480 B | **PASS** |
| Mode tiles webp (5 files, largest) | 33,814 B | 61,440 B | **PASS** |
| Whole-scene triangles (as authored bot presets) | 54,176 | 150,000 | **PASS** |
| Whole-scene triangles (10 worst-case avatars) | 55,966 | 150,000 | **PASS** |
| Whole-scene draw calls (estimate) | 66 | 100 | **PASS** |
| Avatars: avatar glbs shipped | 21 of 21 | 21 | **PASS** |
| Avatars: triangle budgets (body 2,500 / hair 500 / top 400 / acc 200 / flair 150 per mesh) | 23 of 23 within budget | all | **PASS** |
| Avatars: flair.glb meshes | flair_es_jeruk, flair_gorengan, flair_kopi, flair_teh | flair_es_jeruk, flair_gorengan, flair_kopi, flair_teh | **PASS** |
| Avatars: worst-case avatar incl. accessory and flair, over the 912 legal combinations (ponytail + jacket + headphones + gorengan) | 2,482 tris | 5,000 | **PASS** |
| Avatars: joint names: every skinned glb has exactly the 18 `BONES` | 19 of 19 | all | **PASS** |
| Avatars: flair.glb is unskinned, nodes at identity (origin = table contact point) | skins 0, nodes with a transform 0 | 0, 0 | **PASS** |
| Avatars: re-binding by name: rest skeleton and inverse bind matrices agree with the body's (eps 0.0001) | 19 of 19; worst rest diff 0.0e+00, IBM spread 1.9e-07 | all | **PASS** |
| Avatars: shipped geometry equals the generator output (positions after de-quantisation, eps 1.5 mm; UVs eps 0.0015) | 20 of 20; worst 0.06 mm | all | **PASS** |
| Avatars: palette: every UV of every mesh inside a legal cell of its slot row (variant 0, or a flair cell) | 4,249 UVs, 0 outside | 0 outside | **PASS** |
| Avatars: material names | avatar_face, avatar_flair, avatar_hair, avatar_palette | avatar_face, avatar_flair, avatar_hair, avatar_palette | **PASS** |
| Avatars: `avatars/palette_strip.png` size | 256 x 512 | 256 x 512 | **PASS** |
| Avatars: palette.json: U offsets = variant x step, inside the strip, every kind resolves to a shipped mesh | 100 offsets, 0 problems | 0 problems | **PASS** |
| Avatars: bot_presets.json: 10 bots, every mesh / offset / node resolves, no incompatible hair + accessory pair | 10 bots, 0 problems | 10 bots, 0 problems | **PASS** |
| Avatars: M1 compatibility: the 48 M1 U offsets (same id at the same place), the 10 bot names and the M1 preset keys | 0 offsets moved; names and keys equal | 0 moved; equal | **PASS** |
| Avatars: M1 file names still shipped | 15 of 15 | all | **PASS** |
| Avatars: clips in anims.glb | 23: idle, play_card, draw_card, recoil, collapse, shout, win, clap, idle_b, fidget, draw_card_pile, smug, slump_idle, fist_pump, sulk, laugh, cry, shock, angry, taunt_wave, thumbs_up, collapse_far, slump_idle_far | the 23 names of `CLIPS`, in order (the 8 M1 names first, then the 13 of the first M4-E1-S04 pass) | **PASS** |
| Avatars: the 21 earlier clips are value-identical to anims.glb of commit e0a4798 (same channels, key times and key values in the packed file) | 21 of 21 identical, largest difference 0 | 21 identical, 0 | **PASS** |
| Avatars: clip channels target the 18 bones by name | 18 target nodes, 0 unknown | 18, 0 | **PASS** |
| Avatars: clip length: one-shots <= 2 s, loops (idle, idle_b, slump_idle, slump_idle_far) <= 4 s | longest one-shot 2.000 s, longest loop 4.000 s | 2 s / 4 s | **PASS** |
| Avatars: clips sampled at 24 fps (every key time on the 1/24 s grid) | 0 clips off the grid | 0 | **PASS** |
| Avatars: clip poses in the packed file: start and end on the idle base pose; `collapse` / `collapse_far` end collapsed; `slump_idle` starts and ends on `collapse`'s last frame, `slump_idle_far` on `collapse_far`'s (eps 0.002) | worst start 0.0e+00, worst end 0.0e+00 | 0.002 | **PASS** |
| Avatars: `collapse` and `collapse_far` really end away from the idle pose, and on different poses from each other | 1.05, 0.45 | > 0.05 | **PASS** |
| Avatars: `collapse_far` / `slump_idle_far`: zero root lift on every key (|dy| <= 0.0001 m) and root forward slide <= 0.23 m | collapse_far dy +0.0000..+0.0000, forward 0.230; slump_idle_far dy +0.0000..+0.0000, forward 0.230 | 0 lift, <= 0.23 m | **PASS** |
| Avatars: `avatars/anims.glb` size | 250,748 B | 1,500,000 B | **PASS** |
| Avatars: reactions.json: every clip / face / then / prop resolves, every avatars.md section 3 row covered, the 6 emotes, clip table equals anims.glb, `crowded` overrides resolve (clip exists, is the registered variant, same loop flag) | 18 reactions, 0 problems | 0 problems | **PASS** |
| Avatars: avatar textures on the GPU: palette strip (RGBA8, no mips) + faces atlas (KTX2 UASTC -> 8 bpp, all mips) | 524,288 + 1,398,128 = 1,922,416 B (1.83 MiB) | 4,194,304 B (4 MiB) | **PASS** |
| Avatars: KTX2 where the M1 set had it: `faces_atlas.ktx2` 1024 x 1024, UASTC, sRGB, full mip chain | 1024 x 1024, UASTC, sRGB, 11 levels | 1024 x 1024, UASTC, sRGB, 11 levels | **PASS** |
| Avatars: faces atlas unchanged from M1: 16 cells, same ids and indices, same PNG bytes | 16 cells, cells equal, PNG identical | 16, equal, identical | **PASS** |
| Avatars: glb texture references: palette materials -> `palette_strip.png` (extras.mipmaps false), face -> `faces_atlas.ktx2` with the PNG fallback | 0 wrong | 0 | **PASS** |
| Avatars: glTF-Validator (`gltf-transform validate`): 0 errors in every shipped glb; warnings only from the known set (IMAGE_UNRECOGNIZED_FORMAT, NODE_SKINNED_MESH_NON_ROOT, VALUE_NOT_IN_LIST) | 21 of 21 clean | all | **PASS** |
| Completeness: missing / misnamed files | 0 | 0 | **PASS** |
| SVGs containing `<text` | 0 | 0 | **PASS** |
| Files referencing a path outside the pack | 0 | 0 | **PASS** |

GPU assumptions: KTX2 UASTC -> BC7 / ASTC 4x4 at 8 bpp including mips; ETC1S -> 4 bpp including mips (8 bpp worst case shown above); PNG loaded raw -> RGBA8 x 4/3. Triangle counts are parsed from the glTF accessors and cross-checked against `gltf-transform inspect` (identical for every glb).

### Whole-scene estimate

| Item | Triangles | Draw calls | Assumption |
|---|---:|---:|---|
| Arena warung_kopi | 13,404 | 3 | 3 meshes: opaque, cutout, bulbs |
| Table | 930 | 2 | 2 primitives: wood + felt |
| 10 stools (worst case; 6 in the previews) | 2,400 | 1 | one InstancedMesh |
| 10 avatars, bot presets as authored (incl. accessory and table flair triangles) | 23,030 | 50 | 4-6 calls each: body, face plane, hair (+1 with headwear), top, accessory |
| Table flair, 10 seats (triangles counted in the row above) | 0 | 1 | 4 meshes, one material: merged or instanced into one call |
| 120 cards (card_mesh_std) | 13,920 | 1 | one InstancedMesh, per-instance atlas cell |
| 2 stacks (draw / discard) | 116 | 1 | one InstancedMesh |
| 2 coins | 376 | 1 | one InstancedMesh |
| blob shadows (quads, instanced) | 0 | 1 | assumed, not shipped geometry |
| VFX sprites / particles | 0 | 4 | assumed, not shipped geometry |
| vignette overlay | 0 | 1 | assumed, not shipped geometry |
| **Total** | **54,176** (worst-case avatars 55,966) | **66** | limits 150,000 / 100 |

Asset-driven calls only: 60. If each avatar's body, hair, top and accessory are merged at spawn (README), avatar calls drop from 50 to 20 and the total to 36. Assumes frustum-visible everything (no culling), baked lighting (no shadow-map pass), no post-processing passes, and a custom per-instance UV offset for the instanced cards. Skinned avatar materials are separate clones (one UV offset each), so they cannot batch.

### Completeness audit

All files listed in BRIEF 2-6 (with ADDENDUM names) exist with the expected dimensions: 97 card cells and faces, 5 mode tiles, 3 legends, 23 clips by name (the 8 M1 names first), 8 hair, 6 tops, 4 accessories and 4 table-flair meshes, 16 faces, 10 bot presets, 6 skins, every KTX2 with a full mip chain.

Notes: avatar joints: 18 (brief states 18, lists 16); icons_sprite symbols: 40; sticker atlas entries: 63 files

SVGs containing `<text`: 0
External or outside-pack references: 0

### Known issues and accepted deviations

- **Card confusion test.** SSIM >= 0.85 whole-corner threshold: 81 of 4,656 pairs flagged. 76 are the same face in two suits (accepted by the art director: suit glyph and colour carry the difference) and 5 are different faces (`n3` vs `n5` in four suits at 0.89, `n2_yellow` vs `n3_yellow` 0.854; the typeface). The local metric (worst tenth of the corner) passes all pairs (worst 0.569 against 0.60).
- **Placeholder legend text.** Lines for the two coins and the two threat cards (`wildFinalAttack`, `wildSuddenDeath`) describe what is on the card, because BRIEF 3.2 states no rule; the real rule text must come from design. Card names in Indonesian are the pack author's labels and are **not signed off**.
- **Hijab drape clips raised arms.** The drape is a single sheet; arms pass through it in `shout` / `win` / `clap` poses.
- **Avatar set (M4-E1-S04) residuals.** At 9-10 players (0.85 avatar scale) the collapsed pair is `collapse_far` / `slump_idle_far`: hips on the stool, no root lift, face against the outside of the rim with the chin 6.3 cm below the table top (the rig cannot reach the rim top without lifting; the shipped `collapse` was 11.7 cm below); `play_card` / `draw_card` / `draw_card_pile` still fall about 13 cm short there; `play_card` / `draw_card` land the palm about 9 cm short of the real table edge at every count; in `smug` the leaning head carries hair up to 11 cm across the half-way line to the neighbour at 8 players (it does not reach an idle neighbour); the shoulder towel is rigid; the hoodie's hood is mostly hidden from the front. See DECISIONS "Avatars" and the clearance tables in STATE.
- **Table flair is drawn at 0.6x its authored size in the game** (owner decision 2026-12-04). Known issue, recorded and not to be fixed now: at 3-4 players the gorengan plate touches a corner of a full card fan.
- **Palette strip is 256 x 512**, not the 256 x 256 of `design/assets/avatars.md`; the mouth accessory is a lollipop; the body and flair are original, not restyled CC0 packs (amendment note at the end of that spec).
- **Avatar bones.** The brief says 18 bones but lists 16; the rig has 18 including `leg.L` / `leg.R` (drop them and weight the shins to `root` if 16 was meant).
- **External KTX2 references.** The environment and avatar glbs reference `warung_atlas.ktx2`, `felt_warung.ktx2`, `faces_atlas.ktx2` as external files (KHR_texture_basisu, no embedded fallback in the env glbs). Accepted by the art director for the arena; loading in three.js is only exercised by `viewer/index.html`, which has not been run by the pack author.
- **Lightmap bound via extras.** glTF has no lightmap slot: each env material carries `extras.lightMap` / `lightMapTexCoord: 1`; the game must bind `warung_lightmap.ktx2` on TEXCOORD_1 (see README).
- **Nothing tested in three.js or on a device.** All checks are file-level (parsed glTF / KTX2 headers, Blender and Pillow renders). GPU figures are computed from dimensions, not measured.
- **Sun tint deviation.** The lightmap sun term has a golden grade (x1.0 / 0.94 / 0.82) over `#FFF5E6`; accepted by the art director (set `SUN_TINT` to ones to remove).
- **Sticker pack is an addition** (33 stickers, 2048 atlas) that is not in the brief.
- **KTX2 colour space.** All KTX2 files carry the sRGB transfer function in their data format descriptor (checked by `qa_lib.ktx2_info`). The lightmap and all colour atlases are therefore sRGB-flagged, which matches how they are meant to be sampled; KTX2Loader derives `colorSpace` from it.
- **Meter amber, mode-tile tints, M1 avatar colour picks** are art-direction calls awaiting sign-off (DECISIONS: VFX and UI, UI modes, Avatars). The M4-E1-S04 colourways, the `play_card` face `grin` and `drawPile: 3` were approved by the owner on 2026-12-04.
- **Ink on Bara red** (+62 tag) is 2.83:1, below 3:1, kept because the ADDENDUM fixes it.
- **Hero back** `card_back_hero.png`: the brief's "slot for the hero top card" was read as a reserved 49 px strip; confirm.
- **Green** stays `#4EC283`: a truer grass green fails the deuteranopia / tritanopia checks.
- **Avatar origin** authored for a 0.46 m seat; the final stool is 0.45 m (shorts sink 5 mm).
- **Lightmap density** on small props is coarse (about 4-5 cm per texel).
- **Arena texture memory** is 4.02 MB (UASTC). If the game loaded the PNGs instead it would be about 16 MB and fail the 8 MB budget: load the KTX2 files.

<!-- final:qa:end -->

<!-- brand:fonts:start -->
## Fonts

Subset: Basic Latin, Latin-1, Latin Extended-A (U+0020-017F) + common punctuation, arrows, `+ x !`; features kern/mark/mkmk/ccmp/locl/liga; unhinted WOFF2.

| File | Bytes | Codepoints | Missing of ▲●◆★ |
|---|---:|---:|---|
| `brand/fonts/Bungee-Regular.woff2` | 10392 | 331 | ●★ |
| `brand/fonts/Baloo2-SemiBold.woff2` | 21600 | 332 | ●★ |
| `brand/fonts/Baloo2-ExtraBold.woff2` | 20340 | 332 | ●★ |
| `brand/fonts/PlusJakartaSans-Regular.woff2` | 11040 | 332 | none |
| `brand/fonts/PlusJakartaSans-SemiBold.woff2` | 11484 | 332 | none |
| `brand/fonts/PlusJakartaSans-Bold.woff2` | 11548 | 332 | none |
| **Total** | **86404** | | budget 184320 B: **PASS** |

Shape characters missing from a font are not a problem: suit shapes are always drawn from `brand/glyphs/*.svg`, never typed as text.
<!-- brand:fonts:end -->

<!-- brand:palette:start -->
## Palette

Generated by `scripts/brand_palette.py`. Overall: **PASS**

| Suit | Start | Final field | L* | Ink on field | Paper on field | Ink direct on field (>= 4.5) | Index treatment | Edge | Gradient |
|---|---|---|---:|---:|---:|---|---|---|---|
| red / Bara ▲ | `#E0483E` | `#D84436` | 50.7 | 2.83:1 | 3.97:1 | no, use chip | paper_chip (11.23:1) | `#AA2D21` | `#E6543E` to `#C6302C` |
| yellow / Kunyit ● | `#F2C230` | `#F2C230` | 80.6 | 7.39:1 | 1.52:1 | yes | ink_on_field (7.39:1) | `#CD9D0D` | `#FDD13F` to `#E3B01B` |
| green / Daun ◆ | `#3FA65A` | `#4EC283` | 70.8 | 5.52:1 | 2.03:1 | yes | ink_on_field (5.52:1) | `#349862` | `#58D093` to `#41B171` |
| blue / Laut ★ | `#2F7FD0` | `#2F7FD0` | 52.2 | 2.99:1 | 3.76:1 | no, use chip | paper_chip (11.23:1) | `#235F9C` | `#4B8BDE` to `#0071BF` |

Ink below 4.5:1 on a field is not a failure of the palette: the brief asks for an index treatment there, recorded as `suits.<id>.index` in `palette.json`.

| Pair | dE2000 normal (>= 25) | protan (>= 15) | deutan (>= 15) | tritan (>= 15) | Result |
|---|---:|---:|---:|---:|---|
| red - yellow | 44.6 | 35.1 | 22.5 | 27.6 | PASS |
| red - green | 67.3 | 27.6 | 16.5 | 69.8 | PASS |
| red - blue | 46.2 | 50.8 | 58.5 | 71.1 | PASS |
| yellow - green | 35.1 | 16.6 | 21.3 | 49.9 | PASS |
| yellow - blue | 59.3 | 73.5 | 71.9 | 47.4 | PASS |
| green - blue | 46.6 | 53.9 | 47.3 | 16.5 | PASS |

- Red-green L* gap: **20.1** (>= 12) -> PASS
- Greyscale rule (three suits pairwise >= 8 L* apart; red 50.7, yellow 80.6, green 70.8, blue 52.2) -> PASS
- CVD simulation: Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB.
<!-- brand:palette:end -->

<!-- brand:logo:start -->
## Logo

| File | Bytes | Budget | Result |
|---|---:|---:|---|
| `brand/logo/ampun_burst.svg` | 10263 | 30000 | PASS |
| `brand/logo/app_icon_192.png` | 13769 | - | - |
| `brand/logo/app_icon_512.png` | 36265 | - | - |
| `brand/logo/app_icon_96.png` | 6941 | - | - |
| `brand/logo/app_icon_maskable_512.png` | 31077 | - | - |
| `brand/logo/favicon.svg` | 1154 | 30000 | PASS |
| `brand/logo/logo_full.svg` | 13748 | 40000 | PASS |
| `brand/logo/logo_full@2x.png` | 54793 | - | - |
| `brand/logo/logo_mono.svg` | 10576 | 20000 | PASS |

- Wordmark width 707 of 1024 viewBox units; all text is outline paths (no `<text>`, no fonts needed).
- `logo_full@2x.png` is 1024 px wide; maskable icon content sits inside the central 80 % circle (see `preview/brand_logo.png`).
- +62 tag: paper text on Bara red = 3.97:1 (passes the 3:1 large-text threshold; ink on red was 2.83:1, so the ADDENDUM's ink text was changed to paper; the punched-hole dot was removed because it read as '.+62').
<!-- brand:logo:end -->

<!-- vfx:bursts:start -->
## VFX bursts

| File | Bytes | Budget 30000 | Result |
|---|---:|---|---|
| `vfx/bursts/ampun_id.svg` | 10263 | | PASS |
| `vfx/bursts/ampun_en.svg` | 10406 | | PASS |
| `vfx/bursts/tangkap_id.svg` | 9140 | | PASS |
| `vfx/bursts/tangkap_en.svg` | 8586 | | PASS |
| `vfx/bursts/sadis_id.svg` | 6122 | | PASS |
| `vfx/bursts/sadis_en.svg` | 6303 | | PASS |
| `vfx/bursts/awas_id.svg` | 7203 | | PASS |
| `vfx/bursts/awas_en.svg` | 8319 | | PASS |
| `vfx/bursts/waduh_id.svg` | 7836 | | PASS |
| `vfx/bursts/waduh_en.svg` | 7786 | | PASS |
<!-- vfx:bursts:end -->

<!-- ui:buttons:start -->
## UI buttons

| File | Bytes | Budget 30000 | Result |
|---|---:|---|---|
| `ui/btn_ampun_idle.svg` | 10320 | | PASS |
| `ui/btn_ampun_hover.svg` | 11785 | | PASS |
| `ui/btn_ampun_pressed.svg` | 9900 | | PASS |
| `ui/btn_ampun_disabled.svg` | 6620 | | PASS |
| `ui/btn_ampun_catch.svg` | 13106 | | PASS |
<!-- ui:buttons:end -->

<!-- ui:meter:start -->
## UI mercy meter

| File | Bytes | Budget 30000 | Result |
|---|---:|---|---|
| `ui/mercy_meter_large.svg` | 25545 | | PASS |
| `ui/mercy_meter_large_safe.svg` | 7282 | | PASS |
| `ui/mercy_meter_large_warn.svg` | 8128 | | PASS |
| `ui/mercy_meter_large_shattered.svg` | 10293 | | PASS |
| `ui/mercy_meter_mini.svg` | 12361 | | PASS |
| `ui/mercy_meter_mini_safe.svg` | 3218 | | PASS |
| `ui/mercy_meter_mini_warn.svg` | 3503 | | PASS |
| `ui/mercy_meter_mini_shattered.svg` | 5791 | | PASS |
<!-- ui:meter:end -->

<!-- stickers:qa:start -->
## Stickers

| File | Bytes | Budget 30000 |
|---|---:|---|
| `stickers/src/kena.svg` | 5781 | PASS |
| `stickers/src/tumpuk_id.svg` | 10393 | PASS |
| `stickers/src/tumpuk_en.svg` | 10263 | PASS |
| `stickers/src/lewat_id.svg` | 4608 | PASS |
| `stickers/src/lewat_en.svg` | 4262 | PASS |
| `stickers/src/balik_id.svg` | 5155 | PASS |
| `stickers/src/balik_en.svg` | 6273 | PASS |
| `stickers/src/satu_id.svg` | 14291 | PASS |
| `stickers/src/satu_en.svg` | 12022 | PASS |
| `stickers/src/menang_id.svg` | 16787 | PASS |
| `stickers/src/menang_en.svg` | 14633 | PASS |
| `stickers/src/kalah_id.svg` | 7925 | PASS |
| `stickers/src/kalah_en.svg` | 7433 | PASS |
| `stickers/src/gugur_id.svg` | 11573 | PASS |
| `stickers/src/gugur_en.svg` | 9779 | PASS |
| `stickers/src/nyaris_id.svg` | 3338 | PASS |
| `stickers/src/nyaris_en.svg` | 3737 | PASS |
| `stickers/src/hoki_id.svg` | 18625 | PASS |
| `stickers/src/hoki_en.svg` | 19159 | PASS |
| `stickers/src/ampun_id.svg` | 9391 | PASS |
| `stickers/src/ampun_en.svg` | 9582 | PASS |
| `stickers/src/warna.svg` | 5141 | PASS |
| `stickers/src/halo_id.svg` | 5466 | PASS |
| `stickers/src/halo_en.svg` | 4378 | PASS |
| `stickers/src/gg_id.svg` | 10585 | PASS |
| `stickers/src/gg_en.svg` | 9877 | PASS |
| `stickers/src/makasih_id.svg` | 14016 | PASS |
| `stickers/src/makasih_en.svg` | 12671 | PASS |
| `stickers/src/maaf_id.svg` | 10009 | PASS |
| `stickers/src/maaf_en.svg` | 10825 | PASS |
| `stickers/src/buruan_id.svg` | 15950 | PASS |
| `stickers/src/buruan_en.svg` | 15578 | PASS |
| `stickers/src/bentar_id.svg` | 9627 | PASS |
| `stickers/src/bentar_en.svg` | 7509 | PASS |
| `stickers/src/ketawa.svg` | 3241 | PASS |
| `stickers/src/keren_id.svg` | 9072 | PASS |
| `stickers/src/keren_en.svg` | 10689 | PASS |
| `stickers/src/lagi_id.svg` | 4882 | PASS |
| `stickers/src/lagi_en.svg` | 5570 | PASS |
| `stickers/src/malam_id.svg` | 12178 | PASS |
| `stickers/src/malam_en.svg` | 10888 | PASS |
| `stickers/src/sabar_id.svg` | 9932 | PASS |
| `stickers/src/sabar_en.svg` | 7613 | PASS |
| `stickers/src/kasihan_id.svg` | 13065 | PASS |
| `stickers/src/kasihan_en.svg` | 15262 | PASS |
| `stickers/src/gaskeun_id.svg` | 8937 | PASS |
| `stickers/src/gaskeun_en.svg` | 8670 | PASS |
| `stickers/src/mantap_id.svg` | 11054 | PASS |
| `stickers/src/mantap_en.svg` | 9719 | PASS |
| `stickers/src/santuy_id.svg` | 16448 | PASS |
| `stickers/src/santuy_en.svg` | 13551 | PASS |
| `stickers/src/wkwk_id.svg` | 4823 | PASS |
| `stickers/src/wkwk_en.svg` | 3704 | PASS |
| `stickers/src/aduh_id.svg` | 12528 | PASS |
| `stickers/src/aduh_en.svg` | 13052 | PASS |
| `stickers/src/zonk_id.svg` | 5946 | PASS |
| `stickers/src/zonk_en.svg` | 6058 | PASS |
| `stickers/src/ngopi_id.svg` | 12914 | PASS |
| `stickers/src/ngopi_en.svg` | 14949 | PASS |
| `stickers/src/panas_id.svg` | 10353 | PASS |
| `stickers/src/panas_en.svg` | 10242 | PASS |
| `stickers/src/hore_id.svg` | 13122 | PASS |
| `stickers/src/hore_en.svg` | 12918 | PASS |

Atlas KTX2: ok.
<!-- stickers:qa:end -->

<!-- cards:qa:start -->
## Cards (BRIEF 3)

Faces: 97 (76 suited, 18 wild, 2 coins, back); icons 28; stamps 5. No `<text>` in any face SVG (asserted by `cards_build.py`).

### Confusion test

Metric: SSIM (7 x 7 window) between greyscale 160 px thumbnails, cropped to the corner region x 0-56 px, y 0-72 px (left 35 %, top 32 % = what shows in a fanned hand). A pair is flagged at SSIM >= 0.85. Pairs: 4656; flagged: **81**.

Of the failing pairs, 76 are the same face in two suits (same numeral or icon, so the whole-corner structure is the same by design; they differ by field colour and by the suit glyph only) and **5** are pairs of different faces. Whole-corner SSIM cannot drop below 0.85 for a pair that shares its numeral; red and blue are also the same grey (L* 50.7 / 52.2, palette phase). **Accepted deviation** (art-director review 2026-12-04): for these pairs the suit glyph and the colour carry the difference. Different-face pairs still at or above the threshold: **5** -> RESIDUAL, listed below (3 vs 5 is the typeface).

| # | SSIM | A | B | Same face, other suit | Result |
|---:|---:|---|---|---|---|
| 1 | 0.936 | `n0_red_rotate` | `n0_blue_rotate` | yes | accepted |
| 2 | 0.935 | `n1_red` | `n1_blue` | yes | accepted |
| 3 | 0.935 | `n2_red` | `n2_blue` | yes | accepted |
| 4 | 0.935 | `n5_red` | `n5_blue` | yes | accepted |
| 5 | 0.935 | `n7_red_swap` | `n7_blue_swap` | yes | accepted |
| 6 | 0.935 | `n7_red` | `n7_blue` | yes | accepted |
| 7 | 0.934 | `n3_red` | `n3_blue` | yes | accepted |
| 8 | 0.933 | `n10_red` | `n10_blue` | yes | accepted |
| 9 | 0.932 | `n8_red` | `n8_blue` | yes | accepted |
| 10 | 0.931 | `n9_red` | `n9_blue` | yes | accepted |

Most similar pairs of *different* faces:

| # | SSIM | A | B | Result |
|---:|---:|---|---|---|
| 1 | 0.892 | `n3_red` | `n5_red` | above threshold |
| 2 | 0.892 | `n3_blue` | `n5_blue` | above threshold |
| 3 | 0.891 | `n3_green` | `n5_green` | above threshold |
| 4 | 0.890 | `n3_yellow` | `n5_yellow` | above threshold |
| 5 | 0.854 | `n2_yellow` | `n3_yellow` | above threshold |
| 6 | 0.850 | `n2_green` | `n3_green` | PASS |
| 7 | 0.850 | `n2_blue` | `n3_blue` | PASS |
| 8 | 0.850 | `n2_red` | `n3_red` | PASS |
| 9 | 0.846 | `n2_blue` | `n5_blue` | PASS |
| 10 | 0.845 | `n2_red` | `n5_red` | PASS |

Second metric (does any part of the corner differ clearly?): mean SSIM over the most different tenth of the corner, fail at >= 0.6. Failing: **0** of 4656 -> PASS. Worst 10:

| # | local SSIM | whole SSIM | A | B |
|---:|---:|---:|---|---|
| 1 | 0.569 | 0.904 | `n0_green_rotate` | `n0_blue_rotate` |
| 2 | 0.562 | 0.903 | `n7_green_swap` | `n7_blue_swap` |
| 3 | 0.554 | 0.891 | `n1_green` | `n1_blue` |
| 4 | 0.553 | 0.892 | `n2_green` | `n2_blue` |
| 5 | 0.553 | 0.893 | `n5_green` | `n5_blue` |
| 6 | 0.552 | 0.892 | `n3_green` | `n3_blue` |
| 7 | 0.550 | 0.892 | `n7_green` | `n7_blue` |
| 8 | 0.546 | 0.911 | `n10_green` | `n10_blue` |
| 9 | 0.545 | 0.893 | `n8_green` | `n8_blue` |
| 10 | 0.530 | 0.902 | `draw2_green` | `draw2_blue` |

### Meshes

| File | Triangles | Budget | Vertices | Bytes | Result |
|---|---:|---:|---:|---:|---|
| `cards/card_mesh_std.glb` | 116 | 120 | 103 | 5668 | PASS |
| `cards/card_mesh_stack.glb` | 58 | 60 | 62 | 3824 | PASS |
| `cards/coin.glb` | 188 | 200 | 148 | 7692 | PASS |

`npx @gltf-transform/cli validate`: 0 errors, 0 warnings on all three (one info: TEXCOORD_0 unused, because the GLBs carry no texture; the game binds atlas / stack_edge / coin_faces). Attributes: POSITION, NORMAL, TEXCOORD_0, `_FACE` (f32).

### Textures

| File | Pixels | Bytes | GPU estimate (with mips) | Budget | Result |
|---|---|---:|---:|---:|---|
| `cards/card_atlas_4k.png` | 4096x4096 | 2057073 | - | - | PASS |
| `cards/card_atlas_4k.ktx2` | same, full mip chain | 1875242 | 22.4 MB (UASTC -> ASTC 4x4 / BC7, 8 bpp) | 24 MB | PASS |
| `cards/card_atlas_2k.png` | 2048x2048 | 1005173 | - | - | PASS |
| `cards/card_atlas_2k.ktx2` | same, full mip chain | 467257 | 2.8 MB (ETC1S -> ETC1 / BC1, 4 bpp (opaque)) | 6 MB | PASS |
| `cards/card_back_hero.png` | 512x768 | 136679 | - | - | PASS |
| `cards/card_back_hero.ktx2` | same, full mip chain | 141950 | 0.5 MB (UASTC, 8 bpp) | - | PASS |
| `cards/coin_faces.png` | 512x256 | 27890 | - | - | PASS |
| `cards/stack_edge.png` | 256x64 | 13578 | - | - | PASS |

KTX2 encoded with basisu 2.50: `basisu -ktx2 -uastc -uastc_level 2 -mip_clamp -mipmap -output_file cards/card_atlas_4k.ktx2 cards/card_atlas_4k.png`; `basisu -ktx2 -etc1s -q 200 -mip_clamp -mipmap -output_file cards/card_atlas_2k.ktx2 cards/card_atlas_2k.png`; `basisu -ktx2 -uastc -uastc_level 2 -mip_clamp -mipmap -output_file cards/card_back_hero.ktx2 cards/card_back_hero.png`

### Visual checks (looked at)

- `preview/cards_hero.png` (16 faces at 320 px), `preview/cards_all.png` + protan / deutan / tritan / grey, `preview/cards_fan.png` (10 cards, 110 px, 35 % visible, flat + arced + 2x zoom), `preview/cards_icons.png`.
- Mip test: `preview/cards_mip_quarter.png` (atlas at 1/4, 80 x 112 px cells) and `cards_mip_quarter_zoom.png`: centre numerals, corner numerals and the +2 / +4 stamps still read at 80 px cells (corner digits about 14 px tall); the small corner modifier marks (loop / swap / rotate) and the 6 % field pattern do not, as expected. PASS (looked at).
<!-- cards:qa:end -->

<!-- ui-modes:qa:start -->
## UI modes+legends
- Sizes: mode tiles 25-30 KB (budget 60), stamps <= 7 KB (30), legends 0.4-0.8 MB PNG.
- Looked at tiles at 512 and 120 px, all legends at full size, stamps at 192/96/48 on paper and brown: no clipped or overlapping text after two fix rounds.
- Weak: legend English line is 17 px on the 4x4 sheet.
<!-- ui-modes:qa:end -->

<!-- Arena:start -->
## Arena - Warung Kopi (BRIEF 4)

| glb | triangles | budget | meshes | primitives (draw calls) | bytes (meshopt) | attributes | result |
|---|---|---|---|---|---|---|---|
| `env/warung_kopi.glb` | 13,404 | 25,000 | 3 | 3 | 239,860 | COLOR_0, NORMAL, POSITION, TEXCOORD_0, TEXCOORD_1 | PASS |
| `env/table_base.glb` | 930 | 3,000 | 1 | 2 | 22,900 | COLOR_0, NORMAL, POSITION, TEXCOORD_0, TEXCOORD_1 | PASS |
| `env/stool.glb` | 240 | 300 | 1 | 1 | 5,840 | COLOR_0, NORMAL, POSITION, TEXCOORD_0, TEXCOORD_1 | PASS |

- warung_kopi meshes: 3 (limit 3: opaque / alpha-cutout / emissive bulbs) - PASS
- Arena draw calls: warung 3 + table 2 + stools 1 (instanced) = 6

| texture | size | PNG bytes | KTX2 bytes | GPU est. (KTX2 -> ASTC 4x4 / BC7, 8 bpp, mips) | GPU if left as RGBA8 PNG | KTX2 |
|---|---|---|---|---|---|---|
| `env/warung_atlas.png` | 1024x1024 RGBA | 331,780 | 545,973 | 1.33 MB | 5.33 MB | yes |
| `env/warung_lightmap.png` | 1024x1024 RGB | 746,919 | 1,021,683 | 1.33 MB | 5.33 MB | yes |
| `env/felt_warung.png` | 1024x1024 RGB | 509,196 | 820,469 | 1.33 MB | 5.33 MB | yes |
| `env/blob_shadow.png` | 128x128 RGBA | 3,860 | 7,353 | 0.02 MB | 0.08 MB | yes |

- Arena texture GPU memory (KTX2 path): **4.02 MB** of 8 MB - PASS
- If the game loads the PNGs instead (RGBA8 + mips): 16.08 MB - FAIL (so ship the KTX2 files)
- GPU figures are computed from dimensions (8 bpp block formats, 4/3 for the mip chain), not measured on a device.
- KTX2 commands: `basisu -ktx2 -uastc -uastc_level 2 -mipmap -mip_clamp env/warung_atlas.png -output_file env/warung_atlas.ktx2`; `basisu -ktx2 -uastc -uastc_level 2 -mipmap -mip_clamp env/warung_lightmap.png -output_file env/warung_lightmap.ktx2`; `basisu -ktx2 -uastc -mipmap env/felt_warung.png -output_file env/felt_warung.ktx2`; `basisu -ktx2 -uastc -uastc_level 2 -mipmap -mip_clamp env/blob_shadow.png -output_file env/blob_shadow.ktx2`
- Layout: table ellipse 2.2 x 1.5 m, felt at y = 0.75; vertices above the floor inside the 1.6x ellipse: 0 (must be 0) - checked in `env_build.py` with `in_clear_ring()`.
- Previews: `preview/warung_landscape.png` 1600x900, `preview/warung_portrait.png` 900x1600, `preview/env_props.png`; cards in previews: real card meshes + card_atlas_4k.png.
- Preview shading = unlit albedo x lightmap x vertex AO, no Blender lights (what the game shows). Stools use a simple normal-based tint ramp plus `blob_shadow.png`.

### gltf-transform inspect

### `env/warung_kopi.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬──────────────┬────────────────────────────┬─────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName     │ bboxMin                    │ bboxMax                 │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼──────────────┼────────────────────────────┼─────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ warung_bulbs │ -30.6, -0.03063, -10.80102 │ 30.6, 8.00063, 11.00102 │ 40,212             │ 20,038            │ 20,038                 │
└───┴───────┴──────────────┴────────────────────────────┴─────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬───────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name          │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                   │ instances │ size¹     │
├───┼───────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ warung_bulbs  │ TRIANGLES │ 1              │ 2,322        │ 1,548    │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 46.44 KB  │
├───┼───────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 1 │ warung_cutout │ TRIANGLES │ 1              │ 218          │ 436      │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 10.46 KB  │
├───┼───────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 2 │ warung_opaque │ TRIANGLES │ 1              │ 10,864       │ 18,054   │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 444.32 KB │
└───┴───────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬───────────────┬───────────┬───────────────────────────────────┬───────────┬─────────────┐
│ # │ name          │ instances │ textures                          │ alphaMode │ doubleSided │
├───┼───────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 0 │ warung_bulbs  │ 1         │ baseColorTexture, emissiveTexture │ OPAQUE    │ ✓           │
├───┼───────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 1 │ warung_cutout │ 1         │ baseColorTexture                  │ MASK      │ ✓           │
├───┼───────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 2 │ warung_opaque │ 1         │ baseColorTexture                  │ OPAQUE    │ ✓           │
└───┴───────────────┴───────────┴───────────────────────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬──────────────┬───────────────────┬───────────────────────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name         │ uri               │ slots                             │ instances │ mimeType   │ compression │ resolution │ size      
```
### `env/table_base.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬────────────┬─────────────────────────┬───────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName   │ bboxMin                 │ bboxMax               │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼────────────┼─────────────────────────┼───────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ table_base │ -2.2, -0.0027, -1.50006 │ 2.2, 0.75787, 1.50006 │ 2,790              │ 1,372             │ 1,372                  │
└───┴───────┴────────────┴─────────────────────────┴───────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬──────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                                   │ instances │ size¹    │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼──────────┤
│ 0 │ table_base │ TRIANGLES │ 2              │ 930          │ 1,372    │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:f32, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 34.92 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴──────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name       │ instances │ textures         │ alphaMode │ doubleSided │
├───┼────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ table_wood │ 1         │ baseColorTexture │ OPAQUE    │ ✓           │
├───┼────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 1 │ felt       │ 1         │ baseColorTexture │ OPAQUE    │ ✓           │
└───┴────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬──────────────┬───────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name         │ uri               │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼──────────────┼───────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ warung_atlas │ warung_atlas.ktx2 │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 545.97 KB │ 1.4 MB   │
├───┼──────────────┼───────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 1 │ felt_warung  │ felt_warung.ktx2  │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 820.47 KB │ 1.4 MB   │
└───┴──────────────┴───────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```
### `env/stool.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬────────────────────────────────────────────────┐
│ key                │ value                                          │
├────────────────────┼────────────────────────────────────────────────┤
│ version            │ 2.0                                            │
├────────────────────┼────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                          │
├────────────────────┼────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_mesh_quantization │
├────────────────────┼────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization │
└────────────────────┴────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬──────────┬───────────────────────┬────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName │ bboxMin               │ bboxMax                │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼──────────┼───────────────────────┼────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ stool    │ -0.17001, 0, -0.17001 │ 0.17001, 0.45, 0.17001 │ 720                │ 449               │ 449                    │
└───┴───────┴──────────┴───────────────────────┴────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬───────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name  │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                   │ instances │ size¹   │
├───┼───────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ stool │ TRIANGLES │ 1              │ 240          │ 449      │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 9.07 KB │
└───┴───────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬───────┬───────────┬──────────┬───────────┬─────────────┐
│ # │ name  │ instances │ textures │ alphaMode │ doubleSided │
├───┼───────┼───────────┼──────────┼───────────┼─────────────┤
│ 0 │ stool │ 1         │          │ OPAQUE    │ ✓           │
└───┴───────┴───────────┴──────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
No textures found.


 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```
<!-- Arena:end -->

<!-- Avatars:start -->
## Avatars (BRIEF 5, extended by M4-E1-S04)

Overall: **PASS** (30 of 30 blocking checks pass). Every number below is read from the SHIPPED files in `avatars/`
(the meshopt glbs are decoded with gltf-transform's reader into `avatars/src/qa_decoded/` first; `scripts/qa_avatars.py`). The same check rows
are repeated in the Final summary at the top of this file.


| Check | Value | Limit | Result |
|---|---|---|---|
| avatar glbs shipped | 21 of 21 | 21 | PASS |
| triangle budgets (body 2,500 / hair 500 / top 400 / acc 200 / flair 150 per mesh) | 23 of 23 within budget | all | PASS |
| flair.glb meshes | flair_es_jeruk, flair_gorengan, flair_kopi, flair_teh | flair_es_jeruk, flair_gorengan, flair_kopi, flair_teh | PASS |
| worst-case avatar incl. accessory and flair, over the 912 legal combinations (ponytail + jacket + headphones + gorengan) | 2,482 tris | 5,000 | PASS |
| joint names: every skinned glb has exactly the 18 `BONES` | 19 of 19 | all | PASS |
| flair.glb is unskinned, nodes at identity (origin = table contact point) | skins 0, nodes with a transform 0 | 0, 0 | PASS |
| re-binding by name: rest skeleton and inverse bind matrices agree with the body's (eps 0.0001) | 19 of 19; worst rest diff 0.0e+00, IBM spread 1.9e-07 | all | PASS |
| shipped geometry equals the generator output (positions after de-quantisation, eps 1.5 mm; UVs eps 0.0015) | 20 of 20; worst 0.06 mm | all | PASS |
| palette: every UV of every mesh inside a legal cell of its slot row (variant 0, or a flair cell) | 4,249 UVs, 0 outside | 0 outside | PASS |
| material names | avatar_face, avatar_flair, avatar_hair, avatar_palette | avatar_face, avatar_flair, avatar_hair, avatar_palette | PASS |
| `avatars/palette_strip.png` size | 256 x 512 | 256 x 512 | PASS |
| palette.json: U offsets = variant x step, inside the strip, every kind resolves to a shipped mesh | 100 offsets, 0 problems | 0 problems | PASS |
| bot_presets.json: 10 bots, every mesh / offset / node resolves, no incompatible hair + accessory pair | 10 bots, 0 problems | 10 bots, 0 problems | PASS |
| M1 compatibility: the 48 M1 U offsets (same id at the same place), the 10 bot names and the M1 preset keys | 0 offsets moved; names and keys equal | 0 moved; equal | PASS |
| M1 file names still shipped | 15 of 15 | all | PASS |
| clips in anims.glb | 23: idle, play_card, draw_card, recoil, collapse, shout, win, clap, idle_b, fidget, draw_card_pile, smug, slump_idle, fist_pump, sulk, laugh, cry, shock, angry, taunt_wave, thumbs_up, collapse_far, slump_idle_far | the 23 names of `CLIPS`, in order (the 8 M1 names first, then the 13 of the first M4-E1-S04 pass) | PASS |
| the 21 earlier clips are value-identical to anims.glb of commit e0a4798 (same channels, key times and key values in the packed file) | 21 of 21 identical, largest difference 0 | 21 identical, 0 | PASS |
| clip channels target the 18 bones by name | 18 target nodes, 0 unknown | 18, 0 | PASS |
| clip length: one-shots <= 2 s, loops (idle, idle_b, slump_idle, slump_idle_far) <= 4 s | longest one-shot 2.000 s, longest loop 4.000 s | 2 s / 4 s | PASS |
| clips sampled at 24 fps (every key time on the 1/24 s grid) | 0 clips off the grid | 0 | PASS |
| clip poses in the packed file: start and end on the idle base pose; `collapse` / `collapse_far` end collapsed; `slump_idle` starts and ends on `collapse`'s last frame, `slump_idle_far` on `collapse_far`'s (eps 0.002) | worst start 0.0e+00, worst end 0.0e+00 | 0.002 | PASS |
| `collapse` and `collapse_far` really end away from the idle pose, and on different poses from each other | 1.05, 0.45 | > 0.05 | PASS |
| `collapse_far` / `slump_idle_far`: zero root lift on every key (|dy| <= 0.0001 m) and root forward slide <= 0.23 m | collapse_far dy +0.0000..+0.0000, forward 0.230; slump_idle_far dy +0.0000..+0.0000, forward 0.230 | 0 lift, <= 0.23 m | PASS |
| `avatars/anims.glb` size | 250,748 B | 1,500,000 B | PASS |
| reactions.json: every clip / face / then / prop resolves, every avatars.md section 3 row covered, the 6 emotes, clip table equals anims.glb, `crowded` overrides resolve (clip exists, is the registered variant, same loop flag) | 18 reactions, 0 problems | 0 problems | PASS |
| avatar textures on the GPU: palette strip (RGBA8, no mips) + faces atlas (KTX2 UASTC -> 8 bpp, all mips) | 524,288 + 1,398,128 = 1,922,416 B (1.83 MiB) | 4,194,304 B (4 MiB) | PASS |
| KTX2 where the M1 set had it: `faces_atlas.ktx2` 1024 x 1024, UASTC, sRGB, full mip chain | 1024 x 1024, UASTC, sRGB, 11 levels | 1024 x 1024, UASTC, sRGB, 11 levels | PASS |
| faces atlas unchanged from M1: 16 cells, same ids and indices, same PNG bytes | 16 cells, cells equal, PNG identical | 16, equal, identical | PASS |
| glb texture references: palette materials -> `palette_strip.png` (extras.mipmaps false), face -> `faces_atlas.ktx2` with the PNG fallback | 0 wrong | 0 | PASS |
| glTF-Validator (`gltf-transform validate`): 0 errors in every shipped glb; warnings only from the known set (IMAGE_UNRECOGNIZED_FORMAT, NODE_SKINNED_MESH_NON_ROOT, VALUE_NOT_IN_LIST) | 21 of 21 clean | all | PASS |

Notes on the checks:
- **Worst-case avatar** counts body + hair + top + accessory + that seat's flair, over every combination the incompatibility list allows (912).
  Limit 5,000 (`avatars.md` section 4). 10 such avatars: 24,820 tris. The 10 bot presets as authored: 23,030 tris (2,232 to 2,451 each).
- **Re-binding.** `gltf-transform meshopt` quantises positions and folds one de-quantisation matrix per file (scale + translation) into that file's inverse bind
  matrices, so they are NOT equal to the body's number for number. The check is: body rest matrix x shipped IBM is the same matrix for all 18 joints of a file
  (the "IBM spread" column, limit 0.0001) and that matrix is a positive uniform scale + translation. The game must therefore bind each part with the part's OWN
  `boneInverses` on the body's bones (what `avatars.ts` does); binding with the body's inverses would be wrong. `flair.glb` is packed without quantisation, its nodes are identity.
- **Geometry vs source** proves the packed files are the generator's meshes (nearest-vertex distance both ways, positions de-quantised with the matrix above, then
  position + UV as one 5-vector), so the previews, which render the generator code, show what ships.
- **GPU texture total** = `palette_strip.png` as RGBA8 without mips (256 x 512 x 4 = 524,288 B) + `faces_atlas.ktx2` transcoded to an 8 bpp block format
  (BC7 / ASTC 4x4, 16 B per 4 x 4 block, all 11 mip levels = 1,398,128 B). `faces_atlas.png` is the fallback source only; if a client loaded it instead of
  the KTX2 the total would be 6,116,693 B (5.83 MiB) and over the 4 MiB line: load the KTX2.
- **M1 compatibility** compares against `scripts/qa_avatars_m1.json` (extracted once from the M1 commit).

| File | Triangles | Budget | Vertices | Primitives | Joints | Bytes | Result |
|---|---|---|---|---|---|---|---|
| `avatars/base_body.glb` | 1,508 | 2,500 | 824 | 2 | 18 | 18,224 | PASS |
| `avatars/hair_peci.glb` | 208 | 500 | 129 | 2 | 18 | 10,236 | PASS |
| `avatars/hair_slick.glb` | 308 | 500 | 167 | 1 | 18 | 8,452 | PASS |
| `avatars/hair_hijab.glb` | 288 | 500 | 181 | 1 | 18 | 8,632 | PASS |
| `avatars/hair_bucket.glb` | 272 | 500 | 193 | 2 | 18 | 10,976 | PASS |
| `avatars/hair_helm_ojek.glb` | 268 | 500 | 208 | 2 | 18 | 11,112 | PASS |
| `avatars/hair_curly.glb` | 308 | 500 | 173 | 1 | 18 | 8,572 | PASS |
| `avatars/hair_ponytail.glb` | 314 | 500 | 174 | 1 | 18 | 8,508 | PASS |
| `avatars/hair_cap.glb` | 277 | 500 | 178 | 2 | 18 | 10,764 | PASS |
| `avatars/top_tee.glb` | 312 | 400 | 206 | 1 | 18 | 8,944 | PASS |
| `avatars/top_batik.glb` | 330 | 400 | 205 | 1 | 18 | 9,368 | PASS |
| `avatars/top_jacket.glb` | 376 | 400 | 264 | 1 | 18 | 9,880 | PASS |
| `avatars/top_jersey.glb` | 313 | 400 | 265 | 1 | 18 | 9,824 | PASS |
| `avatars/top_koko.glb` | 374 | 400 | 242 | 1 | 18 | 9,288 | PASS |
| `avatars/top_hoodie.glb` | 374 | 400 | 230 | 1 | 18 | 9,292 | PASS |
| `avatars/acc_glasses.glb` | 76 | 200 | 64 | 1 | 18 | 7,200 | PASS |
| `avatars/acc_headphones.glb` | 144 | 200 | 102 | 1 | 18 | 7,700 | PASS |
| `avatars/acc_towel_shoulder.glb` | 100 | 200 | 68 | 1 | 18 | 7,368 | PASS |
| `avatars/acc_lollipop.glb` | 44 | 200 | 28 | 1 | 18 | 6,876 | PASS |
| `avatars/flair.glb` | 451 (flair_es_jeruk 111, flair_gorengan 140, flair_kopi 104, flair_teh 96) | 150 per mesh | 348 | 4 | 0 (unskinned) | 15,528 | PASS |

Joint names in every skin: `root, leg.L, leg.R, spine1, spine2, neck, head, face, shoulder.L, arm.L, forearm.L, hand.L, prop.L, shoulder.R, arm.R, forearm.R, hand.R, prop.R`.
Note: the brief's bone list (root, spine x2, neck, head, shoulder/arm/forearm/hand x2, 2 prop, face plane) adds up to 16; the two
extra bones that make its stated 18 are `leg.L` / `leg.R` (see DECISIONS).

| File | Rest skeleton vs body (max diff) | IBM spread over the 18 joints | De-quantisation scale | Result |
|---|---|---|---|---|
| `base_body.glb` | 0.0e+00 | 1.9e-07 | 0.5635 | PASS |
| `hair_peci.glb` | 0.0e+00 | 1.0e-07 | 0.2579 | PASS |
| `hair_slick.glb` | 0.0e+00 | 1.3e-07 | 0.2723 | PASS |
| `hair_hijab.glb` | 0.0e+00 | 1.1e-07 | 0.3128 | PASS |
| `hair_bucket.glb` | 0.0e+00 | 1.3e-07 | 0.3450 | PASS |
| `hair_helm_ojek.glb` | 0.0e+00 | 1.2e-07 | 0.3096 | PASS |
| `hair_curly.glb` | 0.0e+00 | 1.2e-07 | 0.3349 | PASS |
| `hair_ponytail.glb` | 0.0e+00 | 1.2e-07 | 0.3115 | PASS |
| `hair_cap.glb` | 0.0e+00 | 1.3e-07 | 0.3605 | PASS |
| `top_tee.glb` | 0.0e+00 | 1.1e-07 | 0.2891 | PASS |
| `top_batik.glb` | 0.0e+00 | 1.1e-07 | 0.2933 | PASS |
| `top_jacket.glb` | 0.0e+00 | 1.5e-07 | 0.4328 | PASS |
| `top_jersey.glb` | 0.0e+00 | 1.1e-07 | 0.3057 | PASS |
| `top_koko.glb` | 0.0e+00 | 1.4e-07 | 0.3958 | PASS |
| `top_hoodie.glb` | 0.0e+00 | 1.5e-07 | 0.4348 | PASS |
| `acc_glasses.glb` | 0.0e+00 | 1.4e-07 | 0.2550 | PASS |
| `acc_headphones.glb` | 0.0e+00 | 1.3e-07 | 0.3460 | PASS |
| `acc_towel_shoulder.glb` | 0.0e+00 | 8.3e-08 | 0.1955 | PASS |
| `acc_lollipop.glb` | 0.0e+00 | 1.8e-07 | 0.0904 | PASS |

| File | Vertices shipped / source | Position diff (mm) | Position + UV diff | Result |
|---|---|---|---|---|
| `base_body.glb` | 824 / 824 | 0.062 | 1.6e-04 | PASS |
| `hair_peci.glb` | 129 / 129 | 0.024 | 1.3e-04 | PASS |
| `hair_slick.glb` | 167 / 167 | 0.026 | 1.2e-04 | PASS |
| `hair_hijab.glb` | 181 / 181 | 0.030 | 1.2e-04 | PASS |
| `hair_bucket.glb` | 193 / 193 | 0.036 | 1.2e-04 | PASS |
| `hair_helm_ojek.glb` | 208 / 208 | 0.033 | 1.2e-04 | PASS |
| `hair_curly.glb` | 173 / 173 | 0.034 | 1.2e-04 | PASS |
| `hair_ponytail.glb` | 174 / 174 | 0.032 | 1.2e-04 | PASS |
| `hair_cap.glb` | 178 / 178 | 0.036 | 1.2e-04 | PASS |
| `top_tee.glb` | 206 / 206 | 0.031 | 1.0e-04 | PASS |
| `top_batik.glb` | 205 / 205 | 0.028 | 1.6e-04 | PASS |
| `top_jacket.glb` | 264 / 264 | 0.045 | 1.2e-04 | PASS |
| `top_jersey.glb` | 265 / 265 | 0.033 | 1.2e-04 | PASS |
| `top_koko.glb` | 242 / 242 | 0.038 | 1.3e-04 | PASS |
| `top_hoodie.glb` | 230 / 230 | 0.043 | 1.2e-04 | PASS |
| `acc_glasses.glb` | 64 / 64 | 0.026 | 1.2e-04 | PASS |
| `acc_headphones.glb` | 102 / 102 | 0.031 | 1.2e-04 | PASS |
| `acc_towel_shoulder.glb` | 68 / 68 | 0.017 | 1.1e-04 | PASS |
| `acc_lollipop.glb` | 28 / 28 | 0.008 | 1.2e-04 | PASS |
| `flair.glb` | 348 / 348 | 0.000 | 0.0e+00 | PASS |

| File | Mesh | Material | UVs | Slot rows used | Outside |
|---|---|---|---|---|---|
| `base_body.glb` | base_body | `avatar_palette` | 775 | skin, pants, shoe | 0 |
| `base_body.glb` | base_body | `avatar_face` | 49 | faces cell 0 | 0 |
| `hair_peci.glb` | hair_peci | `avatar_palette` | 65 | peci | 0 |
| `hair_peci.glb` | hair_peci | `avatar_hair` | 64 | hair | 0 |
| `hair_slick.glb` | hair_slick | `avatar_palette` | 167 | hair | 0 |
| `hair_hijab.glb` | hair_hijab | `avatar_palette` | 181 | hijab, hijab_inner | 0 |
| `hair_bucket.glb` | hair_bucket | `avatar_palette` | 129 | bucket, bucket_band | 0 |
| `hair_bucket.glb` | hair_bucket | `avatar_hair` | 64 | hair | 0 |
| `hair_helm_ojek.glb` | hair_helm_ojek | `avatar_palette` | 160 | ink, helm, helm_trim | 0 |
| `hair_helm_ojek.glb` | hair_helm_ojek | `avatar_hair` | 48 | hair | 0 |
| `hair_curly.glb` | hair_curly | `avatar_palette` | 173 | hair | 0 |
| `hair_ponytail.glb` | hair_ponytail | `avatar_palette` | 174 | hair, hair_tie | 0 |
| `hair_cap.glb` | hair_cap | `avatar_palette` | 114 | cap, cap_brim | 0 |
| `hair_cap.glb` | hair_cap | `avatar_hair` | 64 | hair | 0 |
| `top_tee.glb` | top_tee | `avatar_palette` | 206 | tee_main, tee_trim | 0 |
| `top_batik.glb` | top_batik | `avatar_palette` | 205 | batik_trim, batik_tile | 0 |
| `top_jacket.glb` | top_jacket | `avatar_palette` | 264 | jacket_main, jacket_trim, jacket_inner | 0 |
| `top_jersey.glb` | top_jersey | `avatar_palette` | 265 | jersey_main, jersey_stripe, jersey_trim | 0 |
| `top_koko.glb` | top_koko | `avatar_palette` | 242 | koko_main, koko_trim | 0 |
| `top_hoodie.glb` | top_hoodie | `avatar_palette` | 230 | hoodie_main, hoodie_trim | 0 |
| `acc_glasses.glb` | acc_glasses | `avatar_palette` | 64 | glasses | 0 |
| `acc_headphones.glb` | acc_headphones | `avatar_palette` | 102 | phones_band, phones_cup | 0 |
| `acc_towel_shoulder.glb` | acc_towel_shoulder | `avatar_palette` | 68 | towel, towel_stripe | 0 |
| `acc_lollipop.glb` | acc_lollipop | `avatar_palette` | 28 | lolli, paper | 0 |
| `flair.glb` | flair_es_jeruk | `avatar_flair` | 87 | flair_a, flair_b | 0 |
| `flair.glb` | flair_gorengan | `avatar_flair` | 107 | flair_b | 0 |
| `flair.glb` | flair_kopi | `avatar_flair` | 81 | flair_a | 0 |
| `flair.glb` | flair_teh | `avatar_flair` | 73 | flair_a, flair_b | 0 |

| Clip | Seconds | Frames at 24 fps | Limit (s) | Loop | Starts on (max diff) | Ends on (max diff) | Result |
|---|---|---|---|---|---|---|---|
| `idle` | 4.000 | 96 | 4.0 | yes | idle (0e+00) | idle (0e+00) | PASS |
| `play_card` | 1.250 | 30 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `draw_card` | 1.250 | 30 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `recoil` | 1.000 | 24 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `collapse` | 1.833 | 44 | 2.0 |  | idle (0e+00) | `collapse` end (0e+00) | PASS |
| `shout` | 1.667 | 40 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `win` | 2.000 | 48 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `clap` | 1.500 | 36 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `idle_b` | 4.000 | 96 | 4.0 | yes | idle (0e+00) | idle (0e+00) | PASS |
| `fidget` | 1.833 | 44 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `draw_card_pile` | 2.000 | 48 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `smug` | 1.667 | 40 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `slump_idle` | 4.000 | 96 | 4.0 | yes | `collapse` end (0e+00) | `collapse` end (0e+00) | PASS |
| `fist_pump` | 1.667 | 40 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `sulk` | 2.000 | 48 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `laugh` | 1.833 | 44 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `cry` | 2.000 | 48 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `shock` | 1.500 | 36 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `angry` | 1.833 | 44 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `taunt_wave` | 1.833 | 44 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `thumbs_up` | 1.667 | 40 | 2.0 |  | idle (0e+00) | idle (0e+00) | PASS |
| `collapse_far` | 1.833 | 44 | 2.0 |  | idle (0e+00) | `collapse_far` end (0e+00) | PASS |
| `slump_idle_far` | 4.000 | 96 | 4.0 | yes | `collapse_far` end (0e+00) | `collapse_far` end (0e+00) | PASS |

| Crowded-seat clip | Root translation keys | Root lift, lowest .. highest (m) | Root forward slide (m) | Sideways (m) | Result |
|---|---|---|---|---|---|
| `collapse_far` | 12 | +0.00000 .. +0.00000 | 0.2300 | 0.0000 | PASS |
| `slump_idle_far` | 2 | +0.00000 .. +0.00000 | 0.2300 | 0.0000 | PASS |

Clip rows are read from the packed `anims.glb` (decoded); the durations equal the Blender export's. "max diff" is the largest component difference between the
clip's first / last key and the reference pose over all 54 channels (quaternions up to sign; limit 0.002, which covers the 16-bit rotation filter).

Textures: `palette_strip.png` 256 x 512 16,021 B (RGBA8, no mips: 0.50 MiB GPU); `faces_atlas.png` 1024^2 135,042 B;
`faces_atlas.ktx2` 178,617 B (UASTC + mips: 1.33 MiB GPU as ASTC / BC7; the PNG would be 5.3 MiB as RGBA8 with mips).

Draw calls, not a pass/fail in the brief but relevant to its 100-call scene budget: an avatar loaded as shipped is 4 calls (body, face plane, hair, top),
+1 for peci / bucket / helm_ojek / cap (the hair under the headwear is a second primitive), +1 with an accessory. The 10 bot presets: 50 calls
(5, 5, 5, 5, 6, 6, 4, 5, 4, 5), plus 1 for all table flair when the game merges or instances the four flair meshes (one material, no offset).
Merging body + hair + top + accessory per avatar at spawn (they share the material; bake each part's U offset into its UVs while merging) brings an avatar to 2 calls = 20;
it trades away per-part swapping without a re-merge.

`gltf-transform validate` (Khronos glTF-Validator; the three warning codes come from the external KTX2 image and the skinned-mesh node layout, both M1 conventions):
- `base_body.glb`: 0 errors; warnings: IMAGE_UNRECOGNIZED_FORMAT, NODE_SKINNED_MESH_NON_ROOT, VALUE_NOT_IN_LIST
- `hair_peci.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_slick.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_hijab.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_bucket.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_helm_ojek.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_curly.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_ponytail.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `hair_cap.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_tee.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_batik.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_jacket.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_jersey.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_koko.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `top_hoodie.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `acc_glasses.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `acc_headphones.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `acc_towel_shoulder.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `acc_lollipop.glb`: 0 errors; warnings: NODE_SKINNED_MESH_NON_ROOT
- `flair.glb`: 0 errors; warnings: none
- `anims.glb`: 0 errors; warnings: none

Not verified here: loading in three.js 0.186 (GLTFLoader + MeshoptDecoder + KTX2Loader, external image URIs from a .glb), and anything on a device.
Previews are Blender renders of the same generator code with a stand-in hemisphere shade.

`avatars/base_body.glb` - MESHES
```
┌───┬───────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬──────────┐
│ # │ name      │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹    │
├───┼───────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼──────────┤
│ 0 │ base_body │ TRIANGLES │ 2              │ 1,508        │ 824      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 26.35 KB │
└───┴───────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴──────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_peci.glb` - MESHES
```
┌───┬───────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name      │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼───────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_peci │ TRIANGLES │ 2              │ 208          │ 129      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 3.96 KB │
└───┴───────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_slick.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_slick │ TRIANGLES │ 1              │ 308          │ 167      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.36 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_hijab.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_hijab │ TRIANGLES │ 1              │ 288          │ 181      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.53 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_bucket.glb` - MESHES
```
┌───┬─────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name        │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼─────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_bucket │ TRIANGLES │ 2              │ 272          │ 193      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.68 KB │
└───┴─────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_helm_ojek.glb` - MESHES
```
┌───┬────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name           │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_helm_ojek │ TRIANGLES │ 2              │ 268          │ 208      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.98 KB │
└───┴────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_curly.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_curly │ TRIANGLES │ 1              │ 308          │ 173      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.48 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_ponytail.glb` - MESHES
```
┌───┬───────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name          │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼───────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ hair_ponytail │ TRIANGLES │ 1              │ 314          │ 174      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.54 KB │
└───┴───────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/hair_cap.glb` - MESHES
```
┌───┬──────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬────────┐
│ # │ name     │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹  │
├───┼──────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼────────┤
│ 0 │ hair_cap │ TRIANGLES │ 2              │ 277          │ 178      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 5.4 KB │
└───┴──────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_tee.glb` - MESHES
```
┌───┬─────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬────────┐
│ # │ name    │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹  │
├───┼─────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼────────┤
│ 0 │ top_tee │ TRIANGLES │ 1              │ 312          │ 206      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 6.2 KB │
└───┴─────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_batik.glb` - MESHES
```
┌───┬───────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name      │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼───────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ top_batik │ TRIANGLES │ 1              │ 330          │ 205      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 6.29 KB │
└───┴───────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_jacket.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹  │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼────────┤
│ 0 │ top_jacket │ TRIANGLES │ 1              │ 376          │ 264      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 7.8 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_jersey.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ top_jersey │ TRIANGLES │ 1              │ 313          │ 265      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 7.44 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_koko.glb` - MESHES
```
┌───┬──────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name     │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼──────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ top_koko │ TRIANGLES │ 1              │ 374          │ 242      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 7.33 KB │
└───┴──────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/top_hoodie.glb` - MESHES
```
┌───┬────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name       │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ top_hoodie │ TRIANGLES │ 1              │ 374          │ 230      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 7.07 KB │
└───┴────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/acc_glasses.glb` - MESHES
```
┌───┬─────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬────────┐
│ # │ name        │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹  │
├───┼─────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼────────┤
│ 0 │ acc_glasses │ TRIANGLES │ 1              │ 76           │ 64       │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 1.8 KB │
└───┴─────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/acc_headphones.glb` - MESHES
```
┌───┬────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name           │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ acc_headphones │ TRIANGLES │ 1              │ 144          │ 102      │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 3.01 KB │
└───┴────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/acc_towel_shoulder.glb` - MESHES
```
┌───┬────────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name               │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹   │
├───┼────────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ acc_towel_shoulder │ TRIANGLES │ 1              │ 100          │ 68       │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 2.03 KB │
└───┴────────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/acc_lollipop.glb` - MESHES
```
┌───┬──────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name         │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                             │ instances │ size¹     │
├───┼──────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ acc_lollipop │ TRIANGLES │ 1              │ 44           │ 28       │ u16     │ JOINTS_0:u8, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, WEIGHTS_0:u8_norm │ 1         │ 852 Bytes │
└───┴──────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/flair.glb` - MESHES
```
┌───┬────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────┬───────────┬─────────┐
│ # │ name           │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                               │ instances │ size¹   │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ flair_es_jeruk │ TRIANGLES │ 1              │ 111          │ 87       │ u16     │ NORMAL:f32, POSITION:f32, TEXCOORD_0:f32 │ 1         │ 3.45 KB │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────┼───────────┼─────────┤
│ 1 │ flair_gorengan │ TRIANGLES │ 1              │ 140          │ 107      │ u16     │ NORMAL:f32, POSITION:f32, TEXCOORD_0:f32 │ 1         │ 4.26 KB │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────┼───────────┼─────────┤
│ 2 │ flair_kopi     │ TRIANGLES │ 1              │ 104          │ 81       │ u16     │ NORMAL:f32, POSITION:f32, TEXCOORD_0:f32 │ 1         │ 3.22 KB │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────┼───────────┼─────────┤
│ 3 │ flair_teh      │ TRIANGLES │ 1              │ 96           │ 73       │ u16     │ NORMAL:f32, POSITION:f32, TEXCOORD_0:f32 │ 1         │ 2.91 KB │
└───┴────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".
```
`avatars/anims.glb` - ANIMATIONS
```
┌────┬────────────────┬──────────┬──────────┬──────────┬───────────┬──────────┐
│ #  │ name           │ channels │ samplers │ duration │ keyframes │ size     │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 0  │ idle           │ 54       │ 54       │ 4        │ 526       │ 5.67 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 1  │ play_card      │ 54       │ 54       │ 1        │ 298       │ 2.6 KB   │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 2  │ draw_card      │ 54       │ 54       │ 1        │ 295       │ 2.81 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 3  │ recoil         │ 54       │ 54       │ 1        │ 315       │ 2.97 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 4  │ collapse       │ 54       │ 54       │ 2        │ 414       │ 4.53 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 5  │ shout          │ 54       │ 54       │ 2        │ 460       │ 4.29 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 6  │ win            │ 54       │ 54       │ 2        │ 519       │ 4.72 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 7  │ clap           │ 54       │ 54       │ 2        │ 351       │ 3.19 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 8  │ idle_b         │ 54       │ 54       │ 4        │ 976       │ 11.56 KB │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 9  │ fidget         │ 54       │ 54       │ 2        │ 383       │ 3.9 KB   │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 10 │ draw_card_pile │ 54       │ 54       │ 2        │ 555       │ 5.57 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 11 │ smug           │ 54       │ 54       │ 2        │ 374       │ 3.37 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 12 │ slump_idle     │ 54       │ 54       │ 4        │ 491       │ 5.45 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 13 │ fist_pump      │ 54       │ 54       │ 2        │ 433       │ 4.13 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 14 │ sulk           │ 54       │ 54       │ 2        │ 445       │ 4.26 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 15 │ laugh          │ 54       │ 54       │ 2        │ 500       │ 4.62 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 16 │ cry            │ 54       │ 54       │ 2        │ 576       │ 5.68 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 17 │ shock          │ 54       │ 54       │ 2        │ 312       │ 2.73 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 18 │ angry          │ 54       │ 54       │ 2        │ 577       │ 5.75 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 19 │ taunt_wave     │ 54       │ 54       │ 2        │ 415       │ 4.1 KB   │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 20 │ thumbs_up      │ 54       │ 54       │ 2        │ 341       │ 3.27 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 21 │ collapse_far   │ 54       │ 54       │ 2        │ 441       │ 4.84 KB  │
├────┼────────────────┼──────────┼──────────┼──────────┼───────────┼──────────┤
│ 22 │ slump_idle_far │ 54       │ 54       │ 4        │ 491       │ 5.57 KB  │
└────┴────────────────┴──────────┴──────────┴──────────┴───────────┴──────────┘
```
<!-- Avatars:end -->

<!-- ui-modes:qa2:start -->
## UI modes+legends (fix round)
Viewed at full size: expansion, nomercy_1, nomercy_2 legends, expansion tile, santuy/ampun/tumpuk/gugur/gaskeun stickers. No clipped text. nomercy_1/2 are 0.45-0.56 MB.
<!-- ui-modes:qa2:end -->

<!-- ArenasA2A4:start -->
## Arenas A2-A4 (M4-E1-S00, `scripts/env_qa_arenas.py`)

Result: **73 PASS / 0 FAIL**. Checked on the shipped files in `assets/m4/arenas/<arena>/` (glbs decoded with `scripts/qa_glb_decode.cjs`, KTX2 headers, PNG twins). GPU figures are block maths (UASTC -> BC7 / ASTC 4x4, 8 bpp, every mip), not device measurements; draw calls are primitive counts plus the shared table, stools and blob shadows. `assets/m4/manifest.json`: 25 files, 16 with a budget, 0 budget failures.

| Arena | Triangles | Budget | Draw calls (est.) | Budget | GPU textures | Budget |
|---|---:|---:|---:|---:|---:|---:|
| Pasar Malam (`pasarmalam`) | 21,830 | 35,000 | 8 | 25 | 4.00 MB | 10 MB |
| Rooftop Jakarta (`rooftop`) | 12,350 | 20,000 | 8 | 18 | 4.00 MB | 9 MB |
| Pos Ronda (`posronda`) | 12,823 | 22,000 | 9 | 18 | 4.00 MB | 8 MB |

| Arena | Check | Value | Limit | Result |
|---|---|---|---|---|
| pasarmalam | triangles (arena + animated glbs) | 21,830 | <= 35,000 | **PASS** |
| pasarmalam | `pasarmalam.glb` meshes (opaque / cutout / emissive) | 3 | <= 3 | **PASS** |
| pasarmalam | estimated draw calls (arena prims + animated prims + table 2 + stools 1 + blobs 1) | 4 + 4 = 8 | <= 25 | **PASS** |
| pasarmalam | `pasarmalam_atlas.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| pasarmalam | `pasarmalam_lightmap.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| pasarmalam | `felt_pasarmalam.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| pasarmalam | GPU texture bytes (3 KTX2, 8 bpp, all mips) | 4.00 MB | <= 10 MB | **PASS** |
| pasarmalam | `pasarmalam.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| pasarmalam | `pasarmalam.glb` external URIs resolve (pasarmalam_atlas.ktx2) | missing: none | none | **PASS** |
| pasarmalam | `ferris_wheel.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| pasarmalam | `ferris_wheel.glb` external URIs resolve (pasarmalam_atlas.ktx2) | missing: none | none | **PASS** |
| pasarmalam | `pasarmalam.glb` materials follow the A1 contract (pasarmalam_bulbs, pasarmalam_cutout, pasarmalam_opaque) | ok | unlit + extras{lightMap, lightMapTexCoord 1, srgb, vertexAO}; bulbs emissive | **PASS** |
| pasarmalam | lightmapped primitives carry TEXCOORD_1 (UV2) and COLOR_0 (vertex AO) | yes | all | **PASS** |
| pasarmalam | vertices above y = 0.03 inside the 1.6x table ellipse (shipped glbs, world space) | 0 | 0 | **PASS** |
| pasarmalam | UV2 finite and inside 0..1 | yes | yes | **PASS** |
| pasarmalam | lightmap: darkest texel under any UV2 vertex / in the whole map (linear luminance; floor 0.18) | 0.181 / 0.181 | >= 0.16 | **PASS** |
| pasarmalam | table pool: lightmap over the table centre (warung 0.931), sd | 0.911, sd 0.008 | 0.85..0.97, sd <= 0.03 | **PASS** |
| pasarmalam | table UV2 + positions of this bake identical to the shared `env/table_base.glb` | identical | identical | **PASS** |
| pasarmalam | `felt_pasarmalam.png` 1024x1024: luminance sd; step across the wrap vs largest interior row/column step | sd 0.0065; wrap 0.0032 vs 0.0040 | sd <= 0.015; wrap <= 1.5x interior | **PASS** |
| pasarmalam | `ferris_wheel.glb` node `ferris_wheel`: pivot (0.2, 0.05, -9.4), mesh on its child, alpha BLEND | pivot error 0.00000 m | named empty at the pivot, no rotation/scale | **PASS** |
| pasarmalam | preview `assets/m4/preview/pasarmalam_landscape.png` (real card meshes + card_atlas_4k.png) | (1600, 900) | (1600, 900) | **PASS** |
| pasarmalam | preview `assets/m4/preview/pasarmalam_portrait.png` (real card meshes + card_atlas_4k.png) | (900, 1600) | (900, 1600) | **PASS** |
| rooftop | triangles (arena + animated glbs) | 12,350 | <= 20,000 | **PASS** |
| rooftop | `rooftop.glb` meshes (opaque / cutout / emissive) | 2 | <= 3 | **PASS** |
| rooftop | estimated draw calls (arena prims + animated prims + table 2 + stools 1 + blobs 1) | 4 + 4 = 8 | <= 18 | **PASS** |
| rooftop | `rooftop_atlas.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| rooftop | `rooftop_lightmap.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| rooftop | `felt_rooftop.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| rooftop | GPU texture bytes (3 KTX2, 8 bpp, all mips) | 4.00 MB | <= 9 MB | **PASS** |
| rooftop | `rooftop.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| rooftop | `rooftop.glb` external URIs resolve (rooftop_atlas.ktx2) | missing: none | none | **PASS** |
| rooftop | `kites.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| rooftop | `kites.glb` external URIs resolve (rooftop_atlas.ktx2) | missing: none | none | **PASS** |
| rooftop | `rooftop.glb` materials follow the A1 contract (rooftop_cutout, rooftop_opaque) | ok | unlit + extras{lightMap, lightMapTexCoord 1, srgb, vertexAO}; bulbs emissive | **PASS** |
| rooftop | lightmapped primitives carry TEXCOORD_1 (UV2) and COLOR_0 (vertex AO) | yes | all | **PASS** |
| rooftop | vertices above y = 0.03 inside the 1.6x table ellipse (shipped glbs, world space) | 0 | 0 | **PASS** |
| rooftop | UV2 finite and inside 0..1 | yes | yes | **PASS** |
| rooftop | lightmap: darkest texel under any UV2 vertex / in the whole map (linear luminance; floor 0.20) | 0.202 / 0.202 | >= 0.18 | **PASS** |
| rooftop | table pool: lightmap over the table centre (warung 0.931), sd | 0.936, sd 0.003 | 0.85..0.97, sd <= 0.03 | **PASS** |
| rooftop | table UV2 + positions of this bake identical to the shared `env/table_base.glb` | identical | identical | **PASS** |
| rooftop | `felt_rooftop.png` 1024x1024: luminance sd; step across the wrap vs largest interior row/column step | sd 0.0089; wrap 0.0032 vs 0.0090 | sd <= 0.015; wrap <= 1.5x interior | **PASS** |
| rooftop | `kites.glb` node `kite_0`: pivot (0.95, 1, -7.9), mesh on its child, alpha MASK | pivot error 0.00000 m | named empty at the pivot, no rotation/scale | **PASS** |
| rooftop | `kites.glb` node `kite_1`: pivot (3.25, 0.96, -8.05), mesh on its child, alpha MASK | pivot error 0.00000 m | named empty at the pivot, no rotation/scale | **PASS** |
| rooftop | preview `assets/m4/preview/rooftop_landscape.png` (real card meshes + card_atlas_4k.png) | (1600, 900) | (1600, 900) | **PASS** |
| rooftop | preview `assets/m4/preview/rooftop_portrait.png` (real card meshes + card_atlas_4k.png) | (900, 1600) | (900, 1600) | **PASS** |
| posronda | triangles (arena + animated glbs) | 12,823 | <= 22,000 | **PASS** |
| posronda | `posronda.glb` meshes (opaque / cutout / emissive) | 3 | <= 3 | **PASS** |
| posronda | estimated draw calls (arena prims + animated prims + table 2 + stools 1 + blobs 1) | 5 + 4 = 9 | <= 18 | **PASS** |
| posronda | `posronda_atlas.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| posronda | `posronda_lightmap.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| posronda | `felt_posronda.ktx2` 1024x1024, UASTC, 11 mips, sRGB | 1.33 MB GPU | UASTC, full mips, sRGB, <= 2048^2, = PNG size | **PASS** |
| posronda | GPU texture bytes (3 KTX2, 8 bpp, all mips) | 4.00 MB | <= 8 MB | **PASS** |
| posronda | `posronda.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| posronda | `posronda.glb` external URIs resolve (posronda_atlas.ktx2) | missing: none | none | **PASS** |
| posronda | `kentongan.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| posronda | `kentongan.glb` external URIs resolve (posronda_atlas.ktx2) | missing: none | none | **PASS** |
| posronda | `coil_smoke.glb` glTF-Validator errors | 0 | 0 | **PASS** |
| posronda | `coil_smoke.glb` external URIs resolve (posronda_atlas.ktx2) | missing: none | none | **PASS** |
| posronda | `posronda.glb` materials follow the A1 contract (posronda_bulbs, posronda_cutout, posronda_opaque) | ok | unlit + extras{lightMap, lightMapTexCoord 1, srgb, vertexAO}; bulbs emissive | **PASS** |
| posronda | lightmapped primitives carry TEXCOORD_1 (UV2) and COLOR_0 (vertex AO) | yes | all | **PASS** |
| posronda | vertices above y = 0.03 inside the 1.6x table ellipse (shipped glbs, world space) | 0 | 0 | **PASS** |
| posronda | UV2 finite and inside 0..1 | yes | yes | **PASS** |
| posronda | lightmap: darkest texel under any UV2 vertex / in the whole map (linear luminance; floor 0.15) | 0.150 / 0.150 | >= 0.13 | **PASS** |
| posronda | table pool: lightmap over the table centre (warung 0.931), sd | 0.914, sd 0.002 | 0.85..0.97, sd <= 0.03 | **PASS** |
| posronda | table UV2 + positions of this bake identical to the shared `env/table_base.glb` | identical | identical | **PASS** |
| posronda | `felt_posronda.png` 1024x1024: luminance sd; step across the wrap vs largest interior row/column step | sd 0.0118; wrap 0.0182 vs 0.0179 | sd <= 0.015; wrap <= 1.5x interior | **PASS** |
| posronda | `kentongan.glb` node `kentongan`: pivot (-1.5, 2.44, -3.34), mesh on its child, alpha OPAQUE | pivot error 0.00000 m | named empty at the pivot, no rotation/scale | **PASS** |
| posronda | `coil_smoke.glb` node `coil_smoke`: pivot (1.619, 0.545, -3.688), mesh on its child, alpha BLEND | pivot error 0.00000 m | named empty at the pivot, no rotation/scale | **PASS** |
| posronda | preview `assets/m4/preview/posronda_landscape.png` (real card meshes + card_atlas_4k.png) | (1600, 900) | (1600, 900) | **PASS** |
| posronda | preview `assets/m4/preview/posronda_portrait.png` (real card meshes + card_atlas_4k.png) | (900, 1600) | (900, 1600) | **PASS** |
| all | warung default run unchanged: `git status --porcelain assets/m1/env` after re-running the five warung steps with the parameterised scripts | clean | clean | **PASS** |
| all | compare sheet `assets/m4/preview/arenas_compare.png` (A1-A4, same camera) | (3900, 1580) | present | **PASS** |
| all | felt mean colours differ between the four arenas (pasarmalam #E6D4C0, rooftop #D2DCD1, posronda #D7D5BD, warung #DCCAA2) | min channel distance 14/255 | >= 6 | **PASS** |

### Files

| file | triangles | meshes | primitives | bytes | nodes |
|---|---:|---:|---:|---:|---|
| `arenas/pasarmalam/pasarmalam.glb` | 21,828 | 3 | 3 | 378,896 | pasarmalam_bulbs, pasarmalam_cutout, pasarmalam_opaque |
| `arenas/pasarmalam/ferris_wheel.glb` | 2 | 1 | 1 | 2,944 | ferris_wheel_mesh, ferris_wheel |
| `arenas/rooftop/rooftop.glb` | 12,318 | 2 | 2 | 254,848 | rooftop_cutout, rooftop_opaque |
| `arenas/rooftop/kites.glb` | 32 | 2 | 2 | 4,888 | kite_0_mesh, kite_0, kite_1_mesh, kite_1 |
| `arenas/posronda/posronda.glb` | 12,397 | 3 | 3 | 269,364 | posronda_bulbs, posronda_cutout, posronda_opaque |
| `arenas/posronda/kentongan.glb` | 424 | 1 | 1 | 6,888 | kentongan_mesh, kentongan |
| `arenas/posronda/coil_smoke.glb` | 2 | 1 | 1 | 2,992 | coil_smoke_mesh, coil_smoke |

### gltf-transform inspect

#### `arenas/pasarmalam/pasarmalam.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬──────────────────┬────────────────────────────┬──────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName         │ bboxMin                    │ bboxMax                  │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼──────────────────┼────────────────────────────┼──────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ pasarmalam_bulbs │ -38.4, -1.99707, -12.39842 │ 38.4, 10.99707, 11.99842 │ 65,484             │ 33,958            │ 33,958                 │
└───┴───────┴──────────────────┴────────────────────────────┴──────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬───────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name              │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                   │ instances │ size¹     │
├───┼───────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ pasarmalam_bulbs  │ TRIANGLES │ 1              │ 4,048        │ 2,816    │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 83.42 KB  │
├───┼───────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 1 │ pasarmalam_cutout │ TRIANGLES │ 1              │ 152          │ 304      │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 7.3 KB    │
├───┼───────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 2 │ pasarmalam_opaque │ TRIANGLES │ 1              │ 17,628       │ 30,838   │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 753.37 KB │
└───┴───────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬───────────────────┬───────────┬───────────────────────────────────┬───────────┬─────────────┐
│ # │ name              │ instances │ textures                          │ alphaMode │ doubleSided │
├───┼───────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 0 │ pasarmalam_bulbs  │ 1         │ baseColorTexture, emissiveTexture │ OPAQUE    │ ✓           │
├───┼───────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 1 │ pasarmalam_cutout │ 1         │ baseColorTexture                  │ MASK      │ ✓           │
├───┼───────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 2 │ pasarmalam_opaque │ 1         │ baseColorTexture                  │ OPAQUE    │ ✓           │
└───┴───────────────────┴───────────┴───────────────────────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬──────────────────┬───────────────────────┬───────────────────────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name             │ uri
```

#### `arenas/pasarmalam/ferris_wheel.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬──────────────┬───────────────────┬─────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName     │ bboxMin           │ bboxMax         │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼──────────────┼───────────────────┼─────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ ferris_wheel │ -1.2, -1.35, -9.4 │ 1.6, 1.45, -9.4 │ 6                  │ 4                 │ 4                      │
└───┴───────┴──────────────┴───────────────────┴─────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬───────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────┬───────────┬──────────┐
│ # │ name              │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                             │ instances │ size¹    │
├───┼───────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────┼───────────┼──────────┤
│ 0 │ ferris_wheel_mesh │ TRIANGLES │ 1              │ 2            │ 4        │ u16     │ NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm │ 1         │ 64 Bytes │
└───┴───────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────┴───────────┴──────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬───────────────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name                  │ instances │ textures         │ alphaMode │ doubleSided │
├───┼───────────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ pasarmalam_anim_blend │ 1         │ baseColorTexture │ BLEND     │ ✓           │
└───┴───────────────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬──────────────────┬───────────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name             │ uri                   │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼──────────────────┼───────────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ pasarmalam_atlas │ pasarmalam_atlas.ktx2 │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 316.54 KB │ 1.4 MB   │
└───┴──────────────────┴───────────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```

#### `arenas/rooftop/rooftop.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬────────────────┬────────────────────────────┬─────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName       │ bboxMin                    │ bboxMax                 │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼────────────────┼────────────────────────────┼─────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ rooftop_cutout │ -47.4, -3.59861, -14.20156 │ 29.4, 7.99861, 11.00156 │ 36,954             │ 21,650            │ 21,650                 │
└───┴───────┴────────────────┴────────────────────────────┴─────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name           │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                   │ instances │ size¹     │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ rooftop_cutout │ TRIANGLES │ 1              │ 426          │ 852      │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 20.45 KB  │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 1 │ rooftop_opaque │ TRIANGLES │ 1              │ 11,892       │ 20,798   │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 508.11 KB │
└───┴────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬────────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name           │ instances │ textures         │ alphaMode │ doubleSided │
├───┼────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ rooftop_cutout │ 1         │ baseColorTexture │ MASK      │ ✓           │
├───┼────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 1 │ rooftop_opaque │ 1         │ baseColorTexture │ OPAQUE    │ ✓           │
└───┴────────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬───────────────┬────────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name          │ uri                │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼───────────────┼────────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ rooftop_atlas │ rooftop_atlas.ktx2 │ baseColorTexture │ 2         │ image/ktx2 │ UASTC       │ 1024x1024  │ 296.43 KB │ 1.4 MB   │
└───┴───────────────┴────────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```

#### `arenas/rooftop/kites.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬──────────┬─────────────────────────┬────────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName │ bboxMin                 │ bboxMax                    │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼──────────┼─────────────────────────┼────────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ kite_0   │ 0.44901, -1.7, -8.05407 │ 3.97601, 1.36203, -7.55001 │ 96                 │ 64                │ 64                     │
└───┴───────┴──────────┴─────────────────────────┴────────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬─────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name        │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                             │ instances │ size¹     │
├───┼─────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ kite_0_mesh │ TRIANGLES │ 1              │ 16           │ 32       │ u16     │ NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm │ 1         │ 512 Bytes │
├───┼─────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 1 │ kite_1_mesh │ TRIANGLES │ 1              │ 16           │ 32       │ u16     │ NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm │ 1         │ 512 Bytes │
└───┴─────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬───────────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name              │ instances │ textures         │ alphaMode │ doubleSided │
├───┼───────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ rooftop_anim_mask │ 2         │ baseColorTexture │ MASK      │ ✓           │
└───┴───────────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬───────────────┬────────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name          │ uri                │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼───────────────┼────────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ rooftop_atlas │ rooftop_atlas.ktx2 │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 296.43 KB │ 1.4 MB   │
└───┴───────────────┴────────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```

#### `arenas/posronda/posronda.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬────────────────┬──────────────────────────┬───────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName       │ bboxMin                  │ bboxMax               │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼────────────────┼──────────────────────────┼───────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ posronda_bulbs │ -38, -0.31786, -13.50227 │ 38, 9.49786, 11.00227 │ 37,191             │ 22,197            │ 22,197                 │
└───┴───────┴────────────────┴──────────────────────────┴───────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬─────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬──────────────────────────────────────────────────────────────────────────────────────────────┬───────────┬───────────┐
│ # │ name            │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                                                                   │ instances │ size¹     │
├───┼─────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 0 │ posronda_bulbs  │ TRIANGLES │ 1              │ 72           │ 72       │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 1.94 KB   │
├───┼─────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 1 │ posronda_cutout │ TRIANGLES │ 1              │ 1,256        │ 2,512    │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 60.29 KB  │
├───┼─────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼──────────────────────────────────────────────────────────────────────────────────────────────┼───────────┼───────────┤
│ 2 │ posronda_opaque │ TRIANGLES │ 1              │ 11,069       │ 19,613   │ u16     │ COLOR_0:u8_norm, NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm, TEXCOORD_1:u16_norm │ 1         │ 478.29 KB │
└───┴─────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴──────────────────────────────────────────────────────────────────────────────────────────────┴───────────┴───────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬─────────────────┬───────────┬───────────────────────────────────┬───────────┬─────────────┐
│ # │ name            │ instances │ textures                          │ alphaMode │ doubleSided │
├───┼─────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 0 │ posronda_bulbs  │ 1         │ baseColorTexture, emissiveTexture │ OPAQUE    │ ✓           │
├───┼─────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 1 │ posronda_cutout │ 1         │ baseColorTexture                  │ MASK      │ ✓           │
├───┼─────────────────┼───────────┼───────────────────────────────────┼───────────┼─────────────┤
│ 2 │ posronda_opaque │ 1         │ baseColorTexture                  │ OPAQUE    │ ✓           │
└───┴─────────────────┴───────────┴───────────────────────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬────────────────┬─────────────────────┬───────────────────────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name           │ uri                 │ slots                             │ instances │ mimeType   │ com
```

#### `arenas/posronda/kentongan.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬───────────┬──────────────────────────┬─────────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName  │ bboxMin                  │ bboxMax                     │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼───────────┼──────────────────────────┼─────────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ kentongan │ -1.67597, 1.19, -3.50739 │ -1.13503, 2.44381, -3.15899 │ 1,272              │ 462               │ 462                    │
└───┴───────┴───────────┴──────────────────────────┴─────────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────┬───────────┬─────────┐
│ # │ name           │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                             │ instances │ size¹   │
├───┼────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────┼───────────┼─────────┤
│ 0 │ kentongan_mesh │ TRIANGLES │ 1              │ 424          │ 462      │ u16     │ NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm │ 1         │ 8.55 KB │
└───┴────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────┴───────────┴─────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬──────────────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name                 │ instances │ textures         │ alphaMode │ doubleSided │
├───┼──────────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ posronda_anim_opaque │ 1         │ baseColorTexture │ OPAQUE    │ ✓           │
└───┴──────────────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬────────────────┬─────────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name           │ uri                 │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼────────────────┼─────────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ posronda_atlas │ posronda_atlas.ktx2 │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 317.89 KB │ 1.4 MB   │
└───┴────────────────┴─────────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```

#### `arenas/posronda/coil_smoke.glb`

```
OVERVIEW
 ────────────────────────────────────────────
┌────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────┐
│ key                │ value                                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ version            │ 2.0                                                                                     │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ generator          │ glTF-Transform v4.5.1                                                                   │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsUsed     │ EXT_meshopt_compression, KHR_materials_unlit, KHR_mesh_quantization, KHR_texture_basisu │
├────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────┤
│ extensionsRequired │ EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu                      │
└────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────┘



 SCENES
 ────────────────────────────────────────────
┌───┬───────┬────────────┬─────────────────────────┬─────────────────────────┬────────────────────┬───────────────────┬────────────────────────┐
│ # │ name  │ rootName   │ bboxMin                 │ bboxMax                 │ renderVertexCount¹ │ uploadVertexCount │ uploadNaiveVertexCount │
├───┼───────┼────────────┼─────────────────────────┼─────────────────────────┼────────────────────┼───────────────────┼────────────────────────┤
│ 0 │ Scene │ coil_smoke │ 1.46888, 0.545, -3.6882 │ 1.76892, 1.345, -3.6882 │ 6                  │ 4                 │ 4                      │
└───┴───────┴────────────┴─────────────────────────┴─────────────────────────┴────────────────────┴───────────────────┴────────────────────────┘

¹ Expected number of vertices processed by the vertex shader for one render
  pass, without considering the vertex cache.

² Expected number of vertices uploaded to GPU, assuming each Accessor
  is uploaded only once. Actual number uploaded may be higher, 
  dependent on the implementation and vertex buffer layout.

³ Expected number of vertices uploaded to GPU, assuming each Primitive
  is uploaded once, duplicating vertex attributes shared among Primitives.



 MESHES
 ────────────────────────────────────────────
┌───┬─────────────────┬───────────┬────────────────┬──────────────┬──────────┬─────────┬────────────────────────────────────────────────────────┬───────────┬──────────┐
│ # │ name            │ mode      │ meshPrimitives │ glPrimitives │ vertices │ indices │ attributes                                             │ instances │ size¹    │
├───┼─────────────────┼───────────┼────────────────┼──────────────┼──────────┼─────────┼────────────────────────────────────────────────────────┼───────────┼──────────┤
│ 0 │ coil_smoke_mesh │ TRIANGLES │ 1              │ 2            │ 4        │ u16     │ NORMAL:i8_norm, POSITION:i16_norm, TEXCOORD_0:u16_norm │ 1         │ 64 Bytes │
└───┴─────────────────┴───────────┴────────────────┴──────────────┴──────────┴─────────┴────────────────────────────────────────────────────────┴───────────┴──────────┘

⁴ size estimates GPU memory required by a mesh, in isolation. If accessors are
  shared by other mesh primitives, but the meshes themselves are not reused, then
  the sum of all mesh sizes will overestimate the asset's total size. See "dedup".



 MATERIALS
 ────────────────────────────────────────────
┌───┬─────────────────────┬───────────┬──────────────────┬───────────┬─────────────┐
│ # │ name                │ instances │ textures         │ alphaMode │ doubleSided │
├───┼─────────────────────┼───────────┼──────────────────┼───────────┼─────────────┤
│ 0 │ posronda_anim_blend │ 1         │ baseColorTexture │ BLEND     │ ✓           │
└───┴─────────────────────┴───────────┴──────────────────┴───────────┴─────────────┘



 TEXTURES
 ────────────────────────────────────────────
┌───┬────────────────┬─────────────────────┬──────────────────┬───────────┬────────────┬─────────────┬────────────┬───────────┬──────────┐
│ # │ name           │ uri                 │ slots            │ instances │ mimeType   │ compression │ resolution │ size      │ gpuSize⁵ │
├───┼────────────────┼─────────────────────┼──────────────────┼───────────┼────────────┼─────────────┼────────────┼───────────┼──────────┤
│ 0 │ posronda_atlas │ posronda_atlas.ktx2 │ baseColorTexture │ 1         │ image/ktx2 │ UASTC       │ 1024x1024  │ 317.89 KB │ 1.4 MB   │
└───┴────────────────┴─────────────────────┴──────────────────┴───────────┴────────────┴─────────────┴────────────┴───────────┴──────────┘

⁵ gpuSize estimates minimum VRAM memory allocation. Older devices may require
  additional memory for GPU compression formats.



 ANIMATIONS
 ────────────────────────────────────────────
No animations found.
```
<!-- ArenasA2A4:end -->
