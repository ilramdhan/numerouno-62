# Handover — NumeroUno +62 M1 asset pack (written 2026-12-04)

Paste everything below the line into a new session opened at the repo root.

---

You are continuing work on **NumeroUno +62** (browser card game, Vite + TypeScript + three.js 0.186.1).
A previous session produced the complete **M1 asset pack** and committed it on branch
`claude/numerouno-m1-assets-64292c` under `assets/m1/`. That session's scope ended at producing and
verifying the pack. **Nothing is wired into the game yet.** Your job starts there.

## Read first (in this order)
1. `assets/m1/README.md` — folder map, how each file maps to the game, regeneration commands.
2. `assets/m1/QA.md` → "Final summary" — every budget (30 PASS / 0 FAIL) and the known issues.
3. `assets/m1/DECISIONS.md` — every art/tech choice and accepted deviation.
4. `assets/m1/manifest.json` — 348 shipped files with bytes, triangles, GPU estimate, budget.
5. `assets/m1/BRIEF.md` + `assets/m1/ADDENDUM.md` — the brief the pack was built against.
6. Look at the previews in `assets/m1/preview/` (cards_hero, cards_all, cards_fan, warung_landscape,
   warung_portrait, avatars_at_table, avatars_lineup, ui_buttons, ui_meter, ui_modes, ui_legends,
   stickers_all, brand_logo, brand_palette).

## What exists
- `brand/` palette (red #D84436 Bara ▲, yellow #F2C230 Kunyit ●, green #4EC283 Daun ◆, blue #2F7FD0
  Laut ★; ink #3B332C, paper #FAF3E7, gold #F0D48A), subset fonts (Bungee, Baloo 2, Plus Jakarta Sans),
  suit glyphs, logo "NumeroUno +62", app icons.
- `cards/` 97 faces as SVG, `card_atlas_4k|2k.png|.ktx2`, `card_atlas.json` (12×9 grid, keys like
  `n7_red`, `wildDraw4`, `back`; UVs v=0 at top), `card_mesh_std.glb` (116 tris, `_FACE` vertex
  attribute 0 front / 1 back / 2 edge), `card_mesh_stack.glb`, `coin.glb`.
- `env/` `warung_kopi.glb` (3 meshes), `table_base.glb` (`felt` slot), `stool.glb` (white vertex
  colour, tint in game), `warung_lightmap`, `felt_warung`, `blob_shadow` (PNG + KTX2).
- `avatars/` `base_body.glb` (18 joints), 4 hair/headwear, 3 tops, `anims.glb` (idle, play_card,
  draw_card, recoil, collapse, shout, win, clap), `faces_atlas` (4×4), `palette_strip`, `bot_presets.json`.
- `vfx/`, `ui/` (AMPUN button 5 states, mercy meter, 40-icon sprite, stack stamps, 5 mode tiles,
  card legends: `card_legend_nomercy.png` index + `_1`/`_2` rule sheets, `expansion`, `allwild`),
  `stickers/` (33 chat stickers, ID + EN, atlas + JSON; an addition beyond the brief).
- `viewer/index.html` — standalone three.js smoke test; all 7 load steps pass
  (`.claude/launch.json` → `m1-asset-viewer`, then open `/viewer/`).

## Integration facts the game code must honour
- Textures: load the `.ktx2` files (KTX2Loader + Basis transcoder). Loading the PNGs instead blows the
  arena texture budget (16 MB vs 8 MB). All KTX2 are sRGB with full mips.
- GLBs are meshopt-compressed (MeshoptDecoder) and reference textures by external URI.
- Arena lightmap is not auto-bound: read `extras.lightMap` and assign it on UV2 (see README and the
  viewer's `bindLightmap`).
- Avatar palette swap = U offset on material `avatar_palette` (variant × 1/8 body and hair, × 1/4 tops,
  sample without mipmaps); face swap = UV offset (col/4, row/4) on `avatar_face`. Hair and tops are
  re-bound to the body skeleton by bone name (see viewer `attach`).
- Mercy meter level = resize `#<tier>-fill-clip-rect` to track length × count/25.
- Layout contract: table ellipse 2.2 × 1.5 m at y = 0.75, seats on the ellipse from +Z, ring 1.0–1.6×
  kept clear, camera per BRIEF §4.1.

## Rules for the next session
- The user's instruction for these assets was **clean-room**: they were made new and must replace, not
  be blended with, the older draft/procedural assets in `src/client/scene/` (cardAtlas.ts, cards.ts,
  warung.ts). Replace those code paths with loaders for `assets/m1/`.
- Original look is mandatory (trademark policy): familiar genre conventions only — no ovals, no white
  card frame, no italic numerals, no commercial deck's trade dress.
- Follow the repo's CLAUDE.md, coding standards (retained screenshot in `production/qa/evidence/` for
  any player-visible change) and the user's standing preferences in memory (work subagent-driven,
  proceed on your own recommendation, no push without asking).

## Suggested next tasks, in order
1. **Wire the pack into the client**: asset loader (KTX2 + meshopt), card atlas/instanced card mesh
   from `card_atlas.json`, warung + table + stools + lightmap, avatars with palette/face swap and the
   8 clips mapped to game events, HUD art (AMPUN button, mercy meter, stack stamps, icons), mode
   tiles, stickers. Run the game, capture landscape and portrait screenshots, test on a phone.
2. **Sign off the legend wording**: the legends now carry real rules taken from
   `design/gdd/rules-variants.md` (Final Attack, Sudden Death, both coins), but the Indonesian card
   names ("Lewati Semua", "Buang Liar", "Mati Mendadak", "Serangan Akhir", …) are proposals the user
   has not approved. Edit `assets/m1/scripts/ui_legends.py` and re-run if names change.
3. **Remaining polish** (none blocks integration; everything else on the earlier list was fixed in a
   final Fable art-director pass — hijab drape, reach, keylines on dark, dust puffs, catch button,
   sticker text, legend density, "+62" contrast): the local-seat avatar hides part of the player's
   hand from the game camera (game-side: hide own avatar or adjust camera); `collapse` slides the
   root 0.36 m (per-clip reach table in `assets/m1/STATE.md` "Avatars"); peci and bucket cost one
   extra draw call (under-hair primitive); green is minty (no grass green passed the colour-blind
   checks); 3 vs 5 and 2 vs 3 remain close in the greyscale confusion test; the all-wild mode tile is
   the least lively; KASIHAN / MAKASIH / REVERSE sticker lettering is the smallest at 64 px; the
   smoke-test viewer renders darker than the Blender previews (tune lightmap intensity / tone mapping
   in the game); nothing has been tested on a phone; animation GIFs were never played back.
4. More arenas, audio and the remaining milestones per `design/` and the sprint plan.

## Regenerating
Everything is scripted: `assets/m1/scripts/` with `.venv/bin/python -I` (create the venv with
`uv venv --python 3.12 assets/m1/.venv` and install pillow numpy fonttools brotli scikit-image
cairosvg) and `blender -b -P` (Blender 5.3, CPU bakes), `resvg`, `basisu`, `npx @gltf-transform/cli`.
Exact order is in `assets/m1/README.md`. `.venv/`, `cards/.cache/`, `env/src/`, `avatars/src/` are git-ignored.
