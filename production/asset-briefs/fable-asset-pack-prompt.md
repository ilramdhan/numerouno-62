# Prompt — NumeroUno +62 M1 Asset Pack (run with Fable, outside the game repo)

> How to use: create an empty folder (e.g. `~/numerouno-assets`), open Claude Code there with model
> Fable, paste everything below the line. The pack it produces is copied into the game repo's
> `assets/` afterwards. Written 2026-12-04 from `design/art-bible.md`, `design/assets/*.md`, and the
> user's decision "original suits, but clearer for UNO-experienced players".

---

You are the art director, technical artist and 3D generalist for **NumeroUno +62**, a browser card
game (three.js 0.186, WebGL2, mobile-first, 60 fps) in the "shedding cards with stacking draw
penalties" genre, set in an Indonesian golden-hour street warung (food stall). You produce the
**complete M1 asset pack** in this folder, as real files, by writing and running scripts (Python,
Blender `bpy`, SVG authoring, CLI converters). Nothing is hand-drawn; everything is reproducible from
the scripts you leave behind.

Work autonomously. Do not ask me questions; when a choice is open, pick the option that best serves
**legibility first, then warmth, then performance**, and record it in `DECISIONS.md`. Look at every
image you render (open the PNG) and iterate until it meets the checks below; never declare an asset
done from code alone.

## 0. Ground rules (hard constraints)

1. **Genre-familiar, but never a copy of any commercial card game's trade dress.** Players must
   feel at home instantly (same colour families and symbol meanings as classic shedding card games),
   but the *look* is ours. Hard limits — these are what make a card read as a specific brand:
   - no oval of any kind on cards or logo (the card centre is a **wajik diamond**, a rotated square);
   - no white/black outer card border frame; the field colour runs to the rounded edge;
   - no italic, slanted or drop-shadowed numerals; numerals are upright, rounded, heavy (Baloo 2);
   - no brand names, logos or wordmarks of any existing game; the logo must not echo one (no red
     oval, no slanted black/white type);
   - do not reference, trace or sample any photo/scan of a commercial deck.
   Colours *may* use the familiar warm-red / yellow / green / blue families (§2.1), always paired
   with our shape glyphs, wajik medallion, Baloo 2 numerals and batik-inspired field pattern so the
   overall card is clearly a different product.
   No assets, layouts or sprites from any existing game or website. No real brand logos on props
   (invent fictional brands). No traced batik, no sacred/religious motifs; decorative patterns are
   original geometry *inspired by* parang diagonals, kawung interlocking circles and truntum dots.
2. **Readable first.** Every card must be identifiable at **160 px wide on a 6-inch phone**, and in a
   hand fan where only the left ~35% of each card shows (so the **top-left corner index alone** must
   identify the card).
3. **Familiar to UNO players without copying UNO.** Players will arrive knowing the genre. So:
   one big symbol in the centre; numbers are just the numeral; action meanings use the conventions
   players already read instantly — skip = circle with a diagonal slash, reverse = two arrows chasing
   in a loop, draw-N = big "+N", wild = multicolour/multi-shape motif. The *style* is ours; the
   *semantics* are the genre's.
4. **Colour is never the only channel.** Every suit has a shape glyph (▲ ● ◆ ★) printed in both corner
   indexes and in the medallion border. Wilds use a 4-shape pinwheel.
5. **Licences.** Fonts: Google Fonts (OFL) only — Bungee, Baloo 2, Plus Jakarta Sans. 3D/2D sources:
   author from scratch, or CC0 only (Kenney, Quaternius) with the licence file kept. Icons: you may
   base system UI icons on Lucide (ISC). Record every external file in `LICENSES.md` (source URL,
   date, licence, files). No AI likenesses of real people.
6. **Units & conventions.** glTF 2.0 binary (`.glb`), Y-up, 1 unit = 1 metre, +Z toward the local
   player, origin at the table centre on the floor (y = 0). sRGB textures for colour, linear for data.

## 1. Tooling (check first, install if possible)

Check and report versions: Blender ≥ 4.2 (headless `blender -b -P script.py`), Python 3.11+ with
Pillow + numpy, `resvg` or `cairosvg` (SVG → PNG), KTX-Software `toktx` (KTX2, Basis UASTC/ETC1S),
Node 22+ with `@gltf-transform/cli` (meshopt, dedupe, inspect). If a tool cannot be installed, still
produce the PNG/glTF source, and write the exact conversion command into `TODO-convert.sh` so I can
run it. Never silently skip an output.

Keep `STATE.md` updated after each phase (what is done, what is next, file list). If your context
runs low, finish the current file, update `STATE.md`, and stop cleanly so a new session can resume
from it.

## 2. Brand foundation — produce first, everything else uses it

### 2.1 Palette (`brand/palette.json`, `brand/palette.css`)

Neutrals (fixed): ink `#3B332C` (text, outlines, card-back base), paper `#FAF3E7` (card medallion,
UI background), panel `#F1E6D4`, mist `#A89F94` (disabled / eliminated seats), danger text `#B23A3A`,
danger fill `#D95959` (threat tier only), gold `#F0D48A` (stamps, accents, logo burst).

Four suits — **the familiar colour families players already know** (user decision 2026-12-04:
"colours as close to the familiar deck as possible so players are not confused"), replacing the old
pastels `#F6A48B #8FD4CD #F2AEC1 #C5B8EE`, which players could not map to the rules. Keep them
slightly warm and softened to fit the golden-hour look (no pure `#FF0000`-style primaries), and tune
lightness/chroma until every check passes. Each suit also keeps its name and shape glyph:

| Engine id | Suit name | Glyph | Hue family | Starting hex |
|---|---|---|---|---|
| `red` | **Bara** (ember) | ▲ triangle | warm red (brick/tomato) | `#E0483E` |
| `yellow` | **Kunyit** (turmeric) | ● circle | golden yellow | `#F2C230` |
| `green` | **Daun** (leaf) | ◆ diamond | fresh green | `#3FA65A` |
| `blue` | **Laut** (sea) | ★ star | clear blue | `#2F7FD0` |

Because the wild family can no longer be gold (it would clash with yellow), wild cards use the **ink
`#3B332C` field** with the four suit colours shown as the four coloured shapes of the pinwheel
(▲ red, ● yellow, ◆ green, ★ blue) — a dark wild is the convention players expect. Never arrange the
four colours as quadrants of an oval. The card **back** must then differ from the wild face at a
glance: back = warm brown `#5A4636` with the kawung lattice and gold border (not ink).

Palette checks (script them, print a table into `QA.md`):
- WCAG contrast of ink `#3B332C` on each suit field **≥ 4.5:1** (corner index sits on the field). If a
  hue cannot reach it at a pleasant lightness, put the corner index in a small paper chip instead and
  note it.
- Pairwise **CIEDE2000 ≥ 25** between suits in normal vision, and **≥ 15** under protanopia,
  deuteranopia and tritanopia simulation (Machado 2009, severity 1.0). Red vs green is the classic
  colour-blind collision: separate them in lightness (red darker, green lighter or vice versa, L* gap
  ≥ 12) and rely on ▲ vs ◆. Also in greyscale, at least three of the four suits must differ in L* by ≥ 8.
- Ink on yellow passes easily; on red and blue it may not — there, put the corner index on a small
  paper chip or use paper-coloured index text with an ink outline, and report which.

### 2.2 Fonts (`brand/fonts/`)

Download Bungee, Baloo 2 (600, 800) and Plus Jakarta Sans (400, 600, 700) from Google Fonts, subset to
Latin + Latin-Extended (Indonesian is fully Latin) plus `▲●◆★+×!` glyphs, WOFF2, **≤ 180 KB total**.
Include each OFL.txt.

### 2.3 Suit glyphs (`brand/glyphs/`)

`suit_bara.svg`, `suit_laut.svg`, `suit_senja.svg`, `suit_ungu.svg`, `wild_pinwheel.svg` (the four
shapes arranged as a pinwheel, ink only). 24×24 viewBox, single path each, filled, no strokes.
Must be distinguishable at 12 px. Also a `glyphs_sprite.svg` with `<symbol>` ids.

### 2.4 Logo (`brand/logo/`)

Wordmark **"NumeroUno"** in Bungee, ink, inside an original **jagged comic shout-burst** in gold
`#F0D48A` (not an oval, not red), slight upward arc. A small **"+62"** badge (ink on Bara coral,
4 px radius) clipped to the burst's lower-right like a phone-code tag. A thin parang-diagonal tick
pattern along the burst's lower edge. Deliver: `logo_full.svg` (≤ 40 KB), `logo_full@2x.png`
(1024 px wide), `logo_mono.svg` (ink on paper, ≤ 20 KB), `app_icon_{512,192,96}.png` and
`app_icon_maskable_512.png` (burst with "N!" + "+62" badge; safe zone 80%), `favicon.svg`.
Also `ampun_burst.svg`: the same burst with "AMPUN!" — it is the MERCY-call button art.

## 3. Cards (the most important deliverable)

### 3.1 Face layout (portrait 5:7, corner radius 7% of width)

```
┌──────────────────┐
│ 7                │  corner index: numeral/short symbol, suit glyph under it,
│ ▲                │  ink, ≥ 40 px tall in a 320 px-wide face, top-left
│      ╱‾‾‾‾╲      │
│     ╱      ╲     │  medallion: paper wajik diamond (rotated square), ~62% of
│    ╱   7    ╲    │  card width, 3 px ink outline, holding ONE big central
│    ╲        ╱    │  symbol (numeral or action icon), ≥ 45% of card height
│     ╲  ▲   ╱     │  small suit glyph inside the diamond's lower tip
│      ╲____╱      │
│                ▲ │  mirrored corner index bottom-right (rotated 180°)
│                7 │
└──────────────────┘
```

- Field: suit colour with a soft top-to-bottom warmth gradient (≤ 6% lightness shift) and an original
  parang-diagonal micro-pattern at 6% opacity. No hard edges, no gloss.
- Ink outline 2 px around the card edge in the field colour darkened 25% (gives a crisp silhouette on
  the light table).
- Corner index content: numbers → numeral; skip → slashed circle; reverse → loop arrows; draw → "+2"
  etc.; skip-all → slashed circle with "×"; discard-all → tray icon; 10 → "10" with a tiny loop.
  The corner must identify the card without the medallion.
- Numerals: Baloo 2 ExtraBold, upright, ink fill, 3 px paper outer stroke so they pop on the diamond.
  Underline 6 and 9 (a small bar under the numeral) so they never confuse.

### 3.2 Card list — every face (filenames use engine ids)

Colour-suited types, each × 4 suits (`red yellow green blue` = Bara Laut Senja Ungu):

| Engine type | Meaning | Central symbol |
|---|---|---|
| `n0`…`n9` | number 0–9 | numeral |
| `n10` | 10, "play again" | "10" + small loop arrow under it |
| `skip` | next player skipped | slashed circle with a stop-palm |
| `reverse` | direction flips | two chasing arrows in a diamond loop |
| `draw2` | next draws 2 | two fanned card backs + `+2` stamp |
| `draw4` | next draws 4 | three fanned backs + `+4` stamp |
| `skipAll` | everyone skipped, you go again | three stop-palms fanning outward |
| `discardAll` | discard all cards of this colour | hand dropping 3 cards into a down-arrow tray |
| `n7` variant `swap` | 7 with hand-swap rule | "7" + two swap arrows under it |
| `n0` variant `rotate` | 0 with hand-rotate rule | "0" + circular rotate arrows under it |

= 17 types × 4 + 2 variants × 4 = **76 suited faces**.

Wild family (no suit). The old version made every wild the same gold card with a small icon, which
players could not tell apart. **Each wild must be distinguishable at a glance by its central icon
and corner index**, and the escalation tier must read from the stamp:

| Engine type | Meaning | Field | Central symbol | Corner index |
|---|---|---|---|---|
| `wild` | choose colour | ink | 4-shape pinwheel, large | pinwheel |
| `wildDraw4` | choose colour, next draws 4 | ink | pinwheel + `+4` stamp | `+4` |
| `wildRevDraw4` | reverse + next draws 4 | ink | pinwheel + chasing arrows + `+4` | `⟲+4` |
| `wildDraw6` | next draws 6 | ink | pinwheel + `+6` stamp | `+6` |
| `wildDraw10` | next draws 10 | ink, amber sparks | pinwheel + `+10` stamp | `+10` |
| `wildRoulette` | next flips until colour appears | ink | spinner wheel with pointer | wheel |
| `wildDiscardAll` | discard all of a named colour | ink | tray icon + pinwheel | tray |
| `wildRevDraw8` | reverse + next draws 8 | ink | pinwheel + arrows + `+8` | `⟲+8` |
| `wildFinalAttack` | threat tier | ink with warm crack glow, danger rim `#D95959` | fanned open hand over a burst of rays | burst |
| `wildSuddenDeath` | threat tier, everyone draws | as above | hourglass with amber-spark top | hourglass |
| `awWild` | All-Wild plain | ink | pinwheel | pinwheel |
| `awReverse` | All-Wild reverse | ink | chasing arrows | arrows |
| `awSkip` | All-Wild skip | ink | slashed circle | slash |
| `awSkipTwo` | All-Wild skip two | ink | two slashed circles | slash×2 |
| `awDraw2` | All-Wild draw 2 | ink | 2 backs + `+2` | `+2` |
| `awDraw4` | All-Wild draw 4 | ink | 3 backs + `+4` | `+4` |
| `awTargetDraw2` | chosen opponent draws 2 | ink | crosshair over 2 backs + `+2` | crosshair |
| `awSwap` | swap hands with a chosen player | ink | two hands exchanging cards | swap |

= **18 wild faces**. Coins (Expansion): `coinNoMercy` (coin, ▲ flame, "×2"), `coinMercy` (coin,
open palm, "7") = **2**. Card back = **1**. Total **97 cells**.

**Stamp escalation ladder** (draw stamps; a jagged burst at the medallion's bottom tip):

| Value | Scale | Burst points | Fill |
|---|---|---|---|
| +2 | 1.00 | 8 | paper, ink text |
| +4 | 1.15 | 10 | soft gold |
| +6 | 1.30 | 12 | gold + thin amber rim |
| +8 | 1.45 | 14 | amber gradient + 2 spark flecks |
| +10 | 1.60 | 16 | amber gradient + cracked-edge burst + warm halo |

Escalation = scale + points + warmth, never darkness, readable in greyscale. Red appears only on the
two threat-tier cards.

**Card back:** warm brown `#5A4636` field (must not be mistaken for an ink wild), original kawung-inspired interlocking-circle lattice in `#4A4036`
(tone-on-tone), thin gold border inset 4%, small gold "N!" burst in the centre. **Symmetric at 180°.**
The back must read as "face down" instantly against a light wooden table.

### 3.3 Card outputs

- `cards/src/faces/{type}_{color}.svg` / `{type}_{color}_{variant}.svg` / `{type}.svg` (wilds, coins)
  / `back.svg` — master vector art, fonts converted to outlines.
- `cards/src/icons/*.svg` — the icon master set (~30), solid silhouette + 2 px ink outline, legible at
  48 px; `cards/src/stamps/stamp_{2,4,6,8,10}.svg`.
- **Atlas**: `cards/card_atlas_4k.png` + `.ktx2` (UASTC, full mip chain): 4096×4096, grid **12 × 9**
  of **320 × 448 px** cells (5:7), face art 312 × 440 centred with a **4 px gutter** filled by edge
  extension (dilate the face border colour into the gutter so mips do not bleed). Cell index is
  row-major from the top-left. Last cell used = card back.
- `cards/card_atlas_2k.png` + `.ktx2` (ETC1S): the same grid at half size (160 × 224 cells), mips on.
- `cards/card_atlas.json`: `{ "size": 4096, "cols": 12, "rows": 9, "cellW": 320, "cellH": 448,
  "gutter": 4, "cells": [ { "key": "n7_red", "type": "n7", "color": "red", "variant": null,
  "index": 0, "uv": [u0, v0, u1, v1] }, ... ] }` with UVs in glTF convention (v = 0 at top).
- `cards/card_back_hero.png` + `.ktx2`: 512 × 768, the back and a slot for the hero top card.
- **Card mesh** `cards/card_mesh_std.glb`: width 1.0, height 1.4, thickness **0.012**, corner radius
  0.07 (the game scales it; real card is 63 × 88 mm). Rounded rectangle with a tiny 45° bevel on the
  edge so it catches light. **≤ 120 triangles.** Front face UV 0–1 (game remaps to the atlas cell),
  back face UV 0–1 mirrored so the back is not flipped, edge strip UV in a 0–0.02 band. Add a custom
  vertex attribute `_FACE` (0 = front, 1 = back, 2 = edge) — the game picks front/back/edge texture
  per vertex in one draw call. Normals smooth on the bevel only.
- `cards/card_mesh_stack.glb`: a "thick deck" block 1.0 × 1.4 × 0.30 with the same corners, side
  walls showing a stripe texture of many card edges (`cards/stack_edge.png`, 256 × 64), top face UV
  0–1. **≤ 60 triangles.**
- `cards/coin.glb` + `coin_faces.png` (two 256² faces): 0.25 diameter, 0.03 thick, ≤ 200 triangles.

### 3.4 Card checks (put the results in `QA.md`)

- Contact sheet `preview/cards_all.png` (all 97 at 160 px wide), plus `cards_all_protan.png`,
  `cards_all_deutan.png`, `cards_all_tritan.png`, `cards_all_grey.png`. Look at each.
- **Fan test** `preview/cards_fan.png`: a hand of 10 mixed cards overlapping so only 35% of each is
  visible; every card must be identifiable from its corner. Render at phone scale (each card 110 px
  wide).
- **Confusion test**: for every pair of faces, the 160 px greyscale thumbnails must differ in the
  corner region by a perceptual distance you define and report (e.g. SSIM < 0.85). List the 10 most
  similar pairs and fix the bad ones.
- Mip test: render the atlas at 1/4 size and confirm numerals still read.

## 4. Arena A1 — Warung Kopi (golden-hour street stall)

### 4.1 Layout the game expects (do not move these)

- Table top: an ellipse with semi-axes **2.2 m (X) × 1.5 m (Z)**, surface at **y = 0.75**, felt inset
  0.08 m from a 0.1 m-wide wooden rim. Top must be flat and clear (cards lie on it).
- Seats are placed by code on the ellipse from 6 o'clock (the local player, +Z) around the arc. Keep
  the **ring between 1.0× and 1.6× the table ellipse completely clear** of props (avatars and stools go
  there). Stools are a separate asset (§4.3), not baked in.
- Camera (for your preview renders): FOV 40° vertical, looking at (0, 0.75, 0), elevation 32–35°,
  distance `d = 2.9 / (tan(20°) · min(1, aspect))`. Landscape 16:9 → d ≈ 8.0 m; portrait 9:16 → d ≈ 14 m.
  Props behind the table (−Z) and to the sides frame the shot; nothing between camera and table.

### 4.2 Content

Mood: lazy golden-hour warung, regulars killing a warm afternoon; calm, sunlit, low saturation, no hard
blacks. Props: striped fabric awning filtering sun (cream and Bara coral stripes), zinc-roof edge,
back wall with a chalk menu board (Indonesian copy: "KOPI 5RB", "TEH MANIS 4RB", "INDOMIE" →
**use fictional names only**, e.g. "MI GORENG"), glass snack jars (kerupuk), kopi tubruk glasses,
fictional-brand teh crate, a bakso cart silhouette off to one side, string bulbs (off/low warm),
a potted plant, a parked motorbike silhouette in the background, a soft pale-sky backdrop card.
Chunky low-poly, 2–3 value steps per prop, rounded silhouettes, flat colour + gentle gradient.

### 4.3 Outputs

- `env/table_base.glb`: table (top, felt, rim, legs/pedestal), **≤ 3k triangles**, felt as its own
  material slot named `felt`.
- `env/felt_warung.ktx2` + `.png` 1024²: warm woven-mat or worn-wood tabletop with very low contrast
  (cards must pop on it), subtle and tileable.
- `env/warung_kopi.glb`: all props **merged into ≤ 3 meshes** (opaque, alpha-cutout, emissive bulbs),
  **≤ 25k triangles total**, one shared palette/atlas texture `env/warung_atlas.ktx2` (≤ 2048²) and
  **baked vertex AO** (colour attribute) on every mesh.
- `env/warung_lightmap.ktx2` + `.png` 1024²: baked in Blender Cycles on UV2 (`TEXCOORD_1`) — warm sun
  `#FFF5E6`, ~25° elevation from the back-left so the awning casts soft dappled light across the
  table, plus a cream-sky / warm-sand hemisphere fill. Soft shadows, nothing near black.
  Bake the table too (separate lightmap region) so cards sit in a warm pool of light.
- `env/stool.glb`: a plastic warung stool, **≤ 300 triangles**, vertex colour white so the game tints it.
- `env/blob_shadow.ktx2` + `.png` 128²: soft radial alpha for under cards and avatars.
- Compress glbs with meshopt (`gltf-transform meshopt`); print `gltf-transform inspect` output into
  `QA.md`.
- Total texture GPU memory for the arena ≤ 8 MB.

### 4.4 Arena checks

Render `preview/warung_landscape.png` (1600 × 900) and `preview/warung_portrait.png` (900 × 1600)
from the game camera, with the stool asset placed at 6 seats and a few card meshes on the table using
the atlas. Look at them: it must read as a warm, inviting late-afternoon warung, not a grey box; the
table must be the brightest calm area; cards must be the most readable thing on screen.

## 5. Avatars (M1 subset)

Chibi low-poly, 2.5-head proportion, big head and hands, seated waist-up behind the table on a stool.
One shared 256² palette-strip texture; faces are **swappable decals** on a face plane (no face bones).

- `avatars/base_body.glb`: rigged, **18 bones** (root, spine ×2, neck, head, shoulder/arm/forearm/hand
  ×2, 2 prop bones, face-plane bone), **≤ 2.5k triangles**, palette-swappable skin (6 tones).
- `avatars/hair_{peci,slick,hijab,bucket}.glb` (≤ 500 tris each) and `avatars/top_{tee,batik,jacket}.glb`
  (≤ 400 tris each; the batik shirt uses an original geometric motif), all skinned to the same rig.
  Hijab and peci are respectful everyday wear.
- `avatars/palette_strip.png` 256² + `avatars/palette.json` (named swatches: 6 skins, 4 colourways
  per top, hair colours).
- `avatars/faces_atlas.png` + `.ktx2` 1024², 4 × 4 = 16 faces: neutral, blink, grin, smug, shock,
  dizzy (spiral eyes), cry, laugh, angry, shout (open mouth), sweat, sleep, sulk, determined, wink,
  love. Simple, bold, readable at 48 px.
- `avatars/anims.glb`: 8 clips on the shared skeleton, 24 fps, each ≤ 2 s (idle loop ≤ 4 s): `idle`,
  `play_card`, `draw_card`, `recoil`, `collapse` (onto the table), `shout` (half-stand, "AMPUN!"),
  `win` (arms up), `clap`. Comedic, never violent. Meshopt-compressed, ≤ 1.5 MB.
- `avatars/bot_presets.json`: 10 combinations (skin, hair, top, colourway, name) for the bots.
- Preview `preview/avatars_lineup.png` (all hair × top combos) and a GIF/PNG strip per clip.

## 6. VFX, UI and mode art

- `vfx/vfx_atlas.png` + `.ktx2` 512²: dust puff (4 frames), spark fleck, confetti (4 shapes in the 4
  suit colours + gold), jagged burst, crack decal, glyph sprites ▲●◆★ for the colour-pick orbit,
  stamp burst blank. `vfx/vfx_atlas.json` with rects.
- `vfx/bursts/{ampun,tangkap,sadis,awas,waduh}_{id,en}.svg` speech bursts (EN: "MERCY!", "CAUGHT!",
  "BRUTAL!", "LOOK OUT!", "YIKES!"), Bungee, ink on gold, jagged, not oval.
- `vfx/vignette.png` 256² warm radial tint.
- `ui/btn_ampun_{idle,hover,pressed,disabled,catch}.svg` — the MERCY call button (from `ampun_burst`),
  ≥ 64 px touch size, all five states visibly different without colour.
- `ui/mercy_meter_{mini,large}.svg` with 3 tiers (safe / 20+ amber / 25 shattered).
- `ui/stack_stamp_{2,4,6,8,10}.svg` reusing the card stamp ladder.
- `ui/icons_sprite.svg`: ~40 system icons (settings, sound on/off, music, copy, share, friends, invite,
  emote, chat, back, close, info, help, pause, play, timer, crown, trophy, bot, wifi-off, language,
  colour-blind, reduced-motion, …) — Lucide-based (ISC) or original, 24 px grid, 2 px stroke.
- `ui/mode_{normal,nomercy,expansion,allwild,custom}.webp` 512² illustration tiles, each showing that
  mode's signature cards fanned on the warung table in the house style, plus the mode name in Baloo 2
  (ID text: "Normal", "Tanpa Ampun", "Tanpa Ampun + Ekspansi", "Semua Liar", "Kustom"), ≤ 60 KB each.
- `ui/card_legend_{nomercy,expansion,allwild}.png` (1080 × 1920): a tutorial sheet showing every
  special card of that mode at readable size with a one-line ID + EN explanation. This is the
  onboarding answer to "players will be confused by new card designs".

## 7. Final deliverables in this folder

```
README.md          what is here, how each file maps to the game, conversion commands used
STATE.md           progress ledger (kept current)
DECISIONS.md       every choice you made and why
QA.md              all check tables (contrast, CIEDE2000/CVD, confusion pairs, tri counts,
                   texture sizes, gltf-transform inspect) with PASS/FAIL against the budgets
LICENSES.md        every external source
manifest.json      [{ "id", "path", "format", "bytes", "triangles"?, "gpuBytes"?, "budget", "pass" }]
brand/  cards/  env/  avatars/  vfx/  ui/  preview/  scripts/   (scripts regenerate everything)
TODO-convert.sh    only if a converter was unavailable
```

Budgets to respect (and report): card atlas ≤ 24 MB GPU (4k UASTC) / ≤ 6 MB (2k ETC1S); card mesh
≤ 120 tris; stack ≤ 60; table ≤ 3k; warung ≤ 25k tris, ≤ 8 MB textures; avatar ≤ 2.5k + gear;
whole scene with 10 avatars + 120 cards ≤ 150k triangles and ≤ 100 draw calls; fonts ≤ 180 KB; logo
SVG ≤ 40 KB; UI SVGs ≤ 30 KB each.

Order of work: §2 brand → §3 cards (finish and verify fully before moving on) → §4 arena → §6 VFX/UI →
§5 avatars → final QA. When finished, print a summary: what passed, what failed and why, what I must
run or decide.
