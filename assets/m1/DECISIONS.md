<!-- brand:decisions:start -->
## Brand foundation (BRIEF 2)

- **Suit colours.** Red `#D84436`, yellow `#F2C230`, green `#4EC283`, blue `#2F7FD0`. Yellow and blue stay on
  the brief's start values. Green was lightened and shifted slightly cool (start `#3FA65A`) and red nudged darker
  (start `#E0483E`): the start set failed red-green under deuteranopia (dE 7.0), green-blue under tritanopia (11.3)
  and the red-green L* gap (8.0). A deterministic CIELCh grid search picks the passing set closest to the start values,
  with a small safety margin (normal >= 27, CVD >= 16.5, gap >= 13.5) and chroma never below 94 % of the start (ADDENDUM: saturated).
- **Corner index.** Ink reaches 4.5:1 on yellow (7.39:1) and green (5.52:1): ink numeral + glyph
  straight on the field. On red (2.83:1) and blue (2.99:1) it does not, and paper text does not either
  (3.97:1 / 3.76:1), so paper-with-ink-outline was rejected: those two use a small rounded **paper chip**
  with ink numeral + ink glyph (11.2:1). Legibility first. Recorded per suit in `palette.json` -> `suits.<id>.index`;
  the cards phase may put the chip on all four suits if it prefers one uniform look.
- **Edge colour** = field with HSL lightness x 0.75; **gradient** = field +5 / -6 L* (CIELCh), lit corner top-left.
- **Wild** = ink field, paper index text; **back** = `#5A4636` with gold border, so the two dark cards differ.
- **Fonts.** Variable Baloo 2 and Plus Jakarta Sans are instanced to static weights (600/800, 400/600/700) so each
  WOFF2 is one small file and outlines can be extracted per weight. Subset = U+0020-017F plus punctuation and arrows.
  Bungee and Baloo 2 lack ● and ★ (all have ▲ ◆): irrelevant, shapes are always our SVG glyphs.
- **Glyphs.** Triangle (flat base), circle, diamond drawn taller than wide (so it cannot be mistaken for a tilted
  square or the circle at 12 px), five-point star with deep notches; corners rounded 1.5-2.3 units. Pinwheel = the
  four shapes orbiting the centre, each a quarter-turn further, one path with four sub-paths in suit order
  (`pinwheel_parts()` splits them for colouring).
- **Logo.** Burst built on a squarish superellipse (exponent 2.6) with 18 uneven spikes along the outline normal, so
  it never reads as an oval; mirrored so the end spikes climb to the right. Gold with a lighter inner panel, ink
  outline and ink offset block (on the burst only, never on type). Bungee has capitals only, so "NumeroUno" is set as
  capitals with larger N and U initials on a shared baseline. The upward arc is a pure vertical warp: stems stay
  vertical, nothing is slanted or rotated. Parang ticks = one row of diagonal ticks under the wordmark.
- **+62 tag.** Ink on Bara red per ADDENDUM, 16-unit radius in the 1024 viewBox (= 4 px at 256 px wide), punched hole,
  7 degree tilt. Ink on this red is 2.83:1 - below 3:1; kept because the ADDENDUM fixes ink-on-red, flagged here.
- **App icon.** Card-back brown field with sun rays, round jagged burst, "N!" and the tag. Regular icons have rounded
  corners (22 %); the maskable icon is full-bleed with content scaled to 85 % so it sits inside the 80 % safe circle.
  Favicon = burst + "N" only, transparent.
<!-- brand:decisions:end -->

<!-- vfx-ui:decisions:start -->
## VFX and UI
- **Bursts:** one silhouette per word, shared by ID and EN (swap language without re-layout). AMPUN/MERCY use the logo burst itself.
- **Button states without colour:** idle = ink block + ticks; hover = larger/lifted, bigger block, shine ticks, paper panel; pressed = sunk onto block, thick outline, hatch fill;
  disabled = dashed outline, hollow label, padlock; catch = Bara-red burst with more spikes, ink TANGKAP! on an upright paper rounded-rectangle plate, target badge (no oval plate, no white-on-red type). Viewbox 400x232.
- **Keylines:** buttons and meters carry their paper keyline as stroked geometry under the art (no SVG filters), so every renderer draws them the same.
- **Meter:** separate files `_safe/_warn/_shattered` are production assets; `mercy_meter_{mini,large}.svg` is a stacked sheet with groups `#tier-*`.
  Fill level: resize `<rect id="<tier>-fill-clip-rect">` to track length x count/25. Shapes: card-stack check / triangle ! / burst X; bar smooth / hazard-hatched 20-25 zone / broken shards.
  Amber = Kunyit yellow shifted -14 deg hue in CIELCh (warmer, not the yellow suit); needs art-director sign-off.
- **Icons:** Lucide 1.87.0 unmodified (ISC) as `#i-<name>` symbols; reduced-motion = activity + slash.
- **Atlas:** ink-outlined sprites, straight alpha, dust is paper/mist (tint-friendly); `burst` has the logo burst's offset ink block; `crack` has a paper lip so it shows on dark ground. Vignette uses back-card brown #5A4636 with a gold warm lift in mid-ramp.
- **KTX2:** basisu UASTC with mipmaps; no sRGB flag override was set (check loader colour space).
<!-- vfx-ui:decisions:end -->

<!-- stickers:decisions:start -->
## Stickers
- **Die-cut look:** every sticker is the union of its parts, each stroked twice (ink edge 3 u outside a paper border 10 u) so the silhouette follows the art; border width stays constant under scaled artwork.
- **Types:** text bursts / plaques / bubbles / octagon / tag / drop with different silhouettes, pictorial stickers (stack+N, wild card, laughing face), picture+banner combos (four banner shapes: V-notched ribbon, pointed, slanted, plaque). Bungee text converted to outlines; paper letters with ink outline on red/blue/brown fields, ink letters on gold/yellow/green.
- **Locale:** text stickers ship `_id` / `_en` with the same silhouette; text-free ones are single files. Casual Indonesian: TOBAT replaced by ZONK/NOPE (avoid religious vocabulary), PATIENCE replaced by HOLD ON! for legibility (label_en still says "Be patient").
- **Atlas:** 8x8 cells of 256 px, stickers drawn 240 px with 8 px transparent gutter (63 of 64 cells used). Straight alpha. KTX2 via basisu UASTC + mipmaps; a 240 px sticker in a 256 cell means mip levels bleed across the gutter only at the lowest mips: sample with the json `rect`.
- **Accessibility:** json carries `label_id` / `label_en` per sticker; each SVG has a <title>.
- **Skin tone:** hand and face use Kunyit yellow (neutral cartoon yellow), no likeness.
<!-- stickers:decisions:end -->

<!-- cards:decisions:start -->
## Cards (BRIEF 3)

- **Face size.** Masters are 312 x 440 (the atlas face rect); the 320 x 448 cell adds the 4 px gutter. Atlas cells are
  opaque: the face's edge colour fills the gutter and the rounded-corner cut-outs, so no mip level bleeds. `uv` in
  `card_atlas.json` is the face rect (not the whole cell); `col` / `row` are there if the game wants the cell.
- **Atlas order.** Row-major: per suit (red, yellow, green, blue) n0..n10, skip, reverse, draw2, draw4, skipAll,
  discardAll, n7 swap, n0 rotate (19 each); then the 18 wilds, 2 coins, back = index 96.
- **Medallion.** Paper wajik (rotated square, 276 px diagonal = side 62 % of the card width) with a 3.5 px ink outline
  and a thin suit-colour inner line. The numeral is 198 px tall (45 % of the height, as the brief asks), which is larger
  than the diamond can hold, so it deliberately breaks out of it; its paper outline cuts through the diamond's ink line.
- **Corner index.** One treatment for all four suits: rounded paper chip, ink numeral, ink suit glyph (allowed by the
  palette's `index_policy`). Mixed chip / no-chip looked inconsistent in a fan, and the chip gives 11:1 everywhere.
  Digits are 54 px tall; the suit glyph was enlarged to 36 px after the confusion test. Chips are at most 91 px wide,
  inside the 35 % (109 px) a fanned hand shows. Wilds: paper symbol straight on the ink field with a small coloured
  pinwheel under it; the All-Wild deck (`aw*`) frames its index in a dark outlined chip with a row of the four shapes,
  so `wild` and `awWild` (same pinwheel) differ.
- **Skip-all corner.** The brief asks for a slashed circle with a cross. Next to the plain slashed circle that scored
  SSIM 0.96, so skip-all uses a solid stop-sign octagon with a knocked-out cross instead.
- **Reverse.** Two L-shaped arrows on a diamond loop, heads at the left and right points, a clear gap behind each head.
- **Accepted by the art director (2026-12-04):** paper chip on all four suits; double-bevel card mesh without a flat
  wall; hero-back layout; discard-all without a hand; green not retuned; same-face-other-suit pairs above the
  greyscale SSIM threshold.
- **Wilds.** Ink field; the medallion has a four-colour rim (one suit colour per side) around a paper centre, never
  quadrants. Threat tier: danger-red rim and card edge, glowing cracks. `wildDraw10`: amber sparks.
  Reverse + draw wilds: gold chasing arrows above the stamp, no pinwheel inside (it was unreadable behind +8).
- **Stamps.** One ladder for every card (scale 1.00 / 1.15 / 1.30 / 1.45 / 1.60; 8-16 points; paper, soft gold, gold +
  amber rim, amber gradient + sparks, amber gradient + cracks + halo). Slightly wider than tall so "+10" fits.
  Amber values `#F4A63A` / `#E5822B` / `#FBD27C` are new, defined in `cardlib.py`.
- **Icons.** Drawn in two passes (ink expanded, then colour) so touching parts merge into one outlined shape; 4-unit
  outline in a 100 box = 2 px at 48 px. Discard-all shows three cards tumbling into a tray with a down arrow and no
  hand (a hand made it unreadable at 160 px). Skip keeps the stop-palm, tinted, under the slashed ring.
- **Card back.** Brown, kawung circle lattice (palette lattice colour), gold border inset 4 %, gold burst in a wajik.
  The mark is a lone Bungee "N" (point-symmetric) with two point-symmetric sparks in a point-symmetric burst
  (art-director review: the first "¡N!" read as a typo). 180 degree symmetry is checked by rotating the render.
- **Coins.** Each coin also has an atlas cell (ink field) with a corner mark, so the two cells differ in the corner.
- **Hero back.** 512 x 768 cannot hold two 5:7 cards at more than atlas resolution, so it holds the back at 504 x 711
  and a reserved 49 px strip. If "slot for the hero top card" meant something else, this file needs a re-layout.
- **Meshes.** Written as GLB from Python. Card: 20-point outline, front and back 45 degree bevels meeting on a
  mid-plane rim (no flat side wall: a wall plus bevels at this corner quality is 156 triangles), 116 triangles; flat
  normals on the faces, smooth on the bevel; `_FACE` 0 / 1 / 2; edge UVs in v 0-0.02. Card stands in XY, front +Z,
  origin at its centre. Stack: no bottom face, top `_FACE` 1 (shows the back), walls `_FACE` 2 with u repeating 4x.
  Coin: 24 sides, bevelled; top = left half of `coin_faces.png`, bottom = right half mirrored.
- **KTX2.** basisu 2.50 (Homebrew): UASTC for the 4k atlas and hero back, ETC1S for the 2k atlas, mips with clamp.
- **Green not retuned.** Searched L 58-75, C 50-78, H 128-156 with the other three suits fixed: the passing greens stop
  at hue 150 and chroma 52 (now 154.8 / 52.2). A grass green fails red-green under deuteranopia or green-blue under
  tritanopia. Left as is.
- **Confusion metric.** Whole-corner SSIM is reported as the brief suggests and fails for same-face-other-suit pairs.
  A second, local metric (most different tenth of the corner) was added because a suit glyph is a small, local
  difference; its 0.60 threshold was set before the last glyph enlargement and the worst pair is 0.569.
<!-- cards:decisions:end -->

<!-- ui-modes:decisions:start -->
## UI modes+legends
- Mode tiles: plank table with a per-mode light-pool tint (nomercy red glow, expansion gold, allwild cool lilac, others warm) so the dark-card tiles stay distinguishable at 120 px; name on an ink plate with a gold (accent: danger red for nomercy) inner line. "Tanpa Ampun + Ekspansi" is set on two lines. Tint choices are an art-direction call for review.
- Legends: only BRIEF 3.2 meanings are restated. Coins and the two threat cards have no stated rule in 3.2, so their lines describe what is on the card ("Koin dengan lambang api, x2", "Kartu tingkat ancaman") instead of inventing rules. awSkipTwo reads "Lewati dua pemain" from the card name. Card names are my Indonesian labels.
- Tanpa Ampun sheet is a 4x4 grid with 200 px cards (16 cards at >= 200 px only fits that way), so text is 20 / 17 px; the other two sheets use side-text rows.
- Stack stamps share a 256 box at constant scale 0.72 so the ladder size is preserved in the HUD.
<!-- ui-modes:decisions:end -->

<!-- Arena:start -->
## Arena - Warung Kopi (BRIEF 4)

- **Camera reality.** The game camera pitches 33.5 deg down with a 40 deg vertical FOV, so its top edge still looks 13.5 deg below
  the horizon: no real sky can ever be in frame. The "sky card" is therefore a hazy backdrop wall 9.3 m behind the table (kampung
  roofline, palms, poles, then pale warm sky), and the depth layers are stacked for that high view: table -> seat ring -> bench and
  counter with jars, kopi glasses, thermos, kettle -> scalloped awning valance and string bulbs -> street with motorbike and bakso
  cart -> backdrop. In landscape the awning top and zinc roof are cut by the frame; portrait shows them fully.
- **Menu board stands free** to the right of the stall (a wall-mounted one would be hidden under the awning from this camera).
  Copy is fictional/generic: MENU, KOPI 5RB, TEH MANIS 4RB, MI GORENG 8RB, ES JERUK 6RB. Invented brands: "TEH OYEN / CAP KUCING"
  crate with a cat-head mark (and an orange cat asleep on the side bench), "BAKSO URAT" (a dish, not a brand), "WARUNG KOPI +62".
- **Felt inset** read as: wooden rim 0.10 m wide; its top is flat from 0.014 to 0.08 m and 8 mm proud of the felt, then bevels down
  to the felt, which starts 0.10 m in at exactly y = 0.75. Felt = woven pandan mat, luminance sd 1.1 %, UV tiles every 1.1 m.
- **Atlas is 1024^2, not 2048^2**: flat palette cells with a built-in vertical gradient (lighter top) plus eight small painted
  regions. Awning stripes, roof corrugation and floor tiles are geometry in palette colours, so they stay crisp and cost no texels.
- **Lightmap layout** (1024^2, TEXCOORD_1): table strip (top planar at 100 px/m), ground planar (3.5 cm/px), props smart-projected,
  cutouts in their own block, and a white block for the backdrop and bulbs (kept unlit so the sky stays bright).
- **Sun** 25 deg elevation, 52 deg left of straight-back, `#FFF5E6`, 3.2 deg disc for soft edges. Two Cycles passes (sun + bounce, sky
  fill) are stored raw and combined in `env_lightmap.py`, so the look is retuned without rebaking: sky share 38 %, soft shoulder,
  floor 0.12 (nothing near black). **Deviation, flagged:** the sun term gets a golden grade (x1.0 / 0.94 / 0.82) on top of
  `#FFF5E6`, because the plain near-white sun read as noon; set `SUN_TINT` to ones to remove it.
- **Dappled light** comes from the awning edge plus a bake-only leaf canopy (not exported) that leaves a clear pool over the table
  and thins out toward its rim. Stools and avatars are dynamic, so they are not in the bake; use `blob_shadow`.
- **Vertex AO** is gentle (0.58..1.0): the lightmap already carries the large shadows. Alpha cards bake to 0, so the cutout mesh keeps AO = 1.
- **GLB materials.** `KHR_materials_unlit`; shared textures are referenced as external files (`warung_atlas.ktx2`, `felt_warung.ktx2`
  via `KHR_texture_basisu`) so the atlas is loaded once and compressed; glTF has no lightmap slot, so each material carries
  `extras.lightMap` + `lightMapTexCoord: 1` for the game to bind `warung_lightmap` (sRGB). **Unverified:** that three.js 0.186's
  GLTFLoader resolves external image URIs from a `.glb` with KTX2Loader attached - if not, bind the textures by material name.
  Materials are left double-sided (no cost when unlit, and it rules out holes from a flipped face). Stool is a plain lit material
  with white COLOR_0.
- **Floor at y = 0** is the terrace tile top; bare ground sits 2 cm lower. A flat striped mat and a pair of sandals sit in front of
  the local seat (outside the ring, below the portrait hand area) so the portrait frame is not empty floor.
- **Preview cards** are 0.36 m wide (the game scales the unit card); card front is glTF +Z.
- **Blender**: Cycles runs on CPU - Metal bakes and renders hang headless on this machine (`ENV_DEVICE=GPU` to try again).
- **Art-director review (2026-12-04): approved.** Accepted as shipped: the golden sun tint over `#FFF5E6`, the hazy backdrop wall in
  place of a sky (the camera never sees above the horizon), and the external KTX2 texture references in the glbs.
- **Stool rebuilt** after that review (the first one was an open shell): closed seat slab with a dished top, four solid tapered
  splayed legs, an apron with a clean quad arch on each side; seat top 0.45 m, footprint 0.34 m, flat-shaded.
<!-- Arena:end -->

<!-- Avatars:start -->
## Avatars (BRIEF 5)

- **Bone count.** The brief says 18 bones but its list adds up to 16. The rig has the 16 listed plus `leg.L` / `leg.R` (one bone per
  dangling shin), which gives the stated 18 and lets idle swing the legs. If 16 was meant, drop the two leg bones and weight the shins to `root`.
- **Legs exist.** "Seated waist-up" was read as "the action is waist-up": the body still has shorts, short dangling legs and sandals,
  because from the game camera the near seats are seen from behind and a torso ending at the seat reads as floating.
- **Scale.** Stool-scale, not card-scale: seat at 0.46 m (final stool 0.45 m), head 0.50 m wide and 0.43 m tall, top of head 1.39 m, whole figure about 2.5 heads.
  Local origin is the floor under the stool centre; front is glTF +Z; +X is the avatar's left.
- **Palette swap = U offset.** `palette_strip.png` has one 12 px row per colour slot and the variants side by side: body and hair rows hold 8
  cells of 32 px (6 used), top rows 4 cells of 64 px; four 64 px batik tiles sit in the bottom band. Every mesh is authored in variant 0, so the game
  adds `variant x 1/8` (body, hair) or `variant x 1/4` (tops) to U, one offset per mesh. Chosen over vertex-colour tint because it keeps
  two- and three-colour garments (trim, inner shirt, batik) and the gradient, and costs one uniform. `hair_peci` and `hair_bucket` are two primitives:
  headwear on `avatar_palette` and the hair under it on `avatar_hair`, same texture, each with its own offset (`palette.json` -> `hair.underHair`), so hair and
  headwear colours are independent; it costs those two meshes one extra draw call. Pants and sandals are fixed.
  Cells carry a small vertical gradient; sample without mipmaps (rows are 12 px).
- **Faces = UV offset on a face plane.** A curved 6 x 6 patch sits 6 mm off the head, skinned 100 % to bone `face`, UVs on atlas cell 0; face i is
  UV offset (col / 4, row / 4). The plane is its own primitive with material `avatar_face` (unlit, alpha blend). Features are ink with a 70 % paper halo
  so they read on all six skins; checked at 48 px in `preview/avatars_faces.png`.
- **Textures are external.** Glbs reference `palette_strip.png`, and the face material `faces_atlas.ktx2` (KHR_texture_basisu) with `faces_atlas.png` as the
  fallback source, same convention as the arena, so eight files do not each embed a copy. Same caveat as the arena: external URIs from a `.glb` are unverified in three.js 0.186.
  Palette material is plain lit (like the stool); face material is `KHR_materials_unlit`. All double-sided (hat brims, drape and collars are single sheets).
- **No stretched shoulders by construction.** Arms, hands, legs and ears are separate closed shells that overlap the torso like toy joints; the arm starts fully on
  `arm`, only the elbow and wrist blend. Tops are the same lofts grown 14-24 mm with identical weights, so they cannot poke through in any pose.
- **Hair.** `slick` = side-parted cap with a quiff; `peci` = plain oval cap with a shallow crease, short hair under it; `hijab` = everyday wrap with an inner
  band at the face, a wrap round the neck and a bib over the upper chest that stays inside the shoulder joints (under 0.12 m from the centre line), so raised arms do not cross it; `bucket` = bucket hat pushed back so the
  brim does not hide the eyes from the game camera. Peci and hijab are plain, unpatterned, and appear in ordinary and winning poses like any other option.
- **Batik motif** is original geometry on a 64 px tile: a lattice of wajik diamonds (the card medallion shape) with seed dots, four-dot clusters and short
  diagonal ticks. Mapped mirrored around the torso so it never needs texture repeat inside the strip.
- **Colours** (skins, hair, headwear, 4 colourways per top) are my picks from the brand families and are an art-direction call to confirm. Skin names
  (langsat, kuning, sawo, kopi...) are everyday Indonesian colour words.
- **Clips.** Authored as direction targets per arm bone and sampled at 24 fps; every clip starts on the idle base pose and all but `collapse` return to it.
  `collapse` is a dizzy sway, then a belly-flop onto the table edge ending cheek-down (root moves 0.36 m forward, 0.31 m up); `shout` half-stands (root +0.15 m) with
  hands cupped at the mouth, rather than a pleading gesture; `win` is three hops with arms up. Nothing hits anyone.
- **Bot names** are forms of address plus common given names (Mas Bejo, Mbak Sari, Bang Ucok, Kak Dewi, Pak Jaya, Dek Tole, Teh Rina, Cak Budi, Bu Tini, Bli Wayan).
<!-- Avatars:end -->

<!-- vfx-ui:fix1:start -->
## VFX/UI fix round 1
- **Paper keyline** on all 5 AMPUN states and all meter files: SVG filter (feMorphology dilate on alpha, paper flood, merged behind) - radius 7 units on buttons (about 2 px at 64 px high), 2.2/2 on meter large/mini. Includes tick labels, badges, hover ticks, padlock. Needs a renderer with SVG filter support (browser img/resvg ok); bake to PNG if the engine rasteriser lacks it.
- **Catch:** double ring is now a paper plate with a 7-unit ink superellipse border around the red burst (clear gap in paper colour, visible at 64 px). viewBox of buttons is now 400x232.
- **Meter:** viewBox large 360x124, mini 176x54 (room for keyline); 25 label moved right to stop colliding with 20.
- **Dust:** 4 ink-outlined lobed puffs (5/7/8 lobes, last = scattered mini puffs at 80 % alpha); atlas rects unchanged.
<!-- vfx-ui:fix1:end -->

<!-- ui-modes:decisions2:start -->
## UI modes+legends (fix round)
- Expansion legend now carries the authoritative rules text for the two threat cards and both coins, plus the coin-side header note; rows sized per sheet (text 34/27/22 px).
- Deviation: the No Mercy legend is additionally split into `card_legend_nomercy_1.png` (colour action cards) and `card_legend_nomercy_2.png` (wilds), side-text rows, ID 27 px / EN 22 px. The compact 4x4 `card_legend_nomercy.png` stays as an overview (its text is 20/17 px, below the split sheets' sizes).
- Expansion tile: both coins side by side in front of a three-card fan (reverse +8, final attack, sudden death).
- Stickers: bursts enlarged and text refitted (gaskeun, gugur, ampun/mercy, tumpuk); santuy redrawn as plastic stool (seat, rim, four splayed legs) beside a tall kopi glass with steam.
<!-- ui-modes:decisions2:end -->

<!-- ui-ad:decisions:start -->
## UI art-director pass
Critique after the first full look (ranked by player impact):
1. **Catch button** (`btn_ampun_catch`): the superellipse plate reads as a pill/oval around a red burst with white type - breaks BRIEF 0 (no ovals) and is the one piece that could echo a commercial card logo. Replace plate; drop white-on-red lettering.
2. **Legend overview** (`card_legend_nomercy`): 20/17 px rule text is too small on a phone; make it an index (card + name) and leave rules to `_1`/`_2`.
3. **Legend rows** (2-column sheets): text column so narrow that lines break after one word ("Pemain / berikutnya / dilewati."); name baselines jump between neighbours; odd last panel leaves a hole.
4. **Stickers with weak text**: tumpuk, gugur, ampun/mercy, hore/yay (confetti collides with letters), gaskeun; kasihan/makasih ribbon lettering thin at 64 px.
5. **Stickers, drawing**: stool (legs read as a bench), thumbs-up (block fingers, cuff detached), crown (flat), hourglass and coffee glass acceptable but stiff; ribbon stickers all share one tilt/placement.
6. **Keylines as SVG filters** (buttons, meters): renderer-dependent; replace with stroked geometry underneath.
7. **VFX atlas**: `burst` is a plain star without the logo burst's ink block and inner rim; `crack` vanishes on dark; confetti/glyph outline weights differ from dust.
8. **Mode tiles**: good; all-wild tile is the dullest (all dark cards, weak light tint); check 120 px distinctness.
Judged fine: stack stamps, icons sprite (Lucide), speech bursts (match the logo burst), meter shapes/tiers, vignette.

Resolved (two review rounds, every preview re-read after each):
- **Catch button:** superellipse plate removed. Now a Bara-red jagged burst (18 spikes, ink block) with ink Bungee TANGKAP! on an upright paper rounded-rectangle plate (rx 13 of 62) and the target badge. No oval, no white/yellow type on red, nothing slanted.
- **Keylines:** all 5 button states and 8 meter files use stroked paper geometry under the art; zero `<filter>` elements. Sizes 3.2-13.1 KB (sheets 12.4 / 25.5 KB), all under 30 KB.
- **Legends:** `card_legend_nomercy.png` = index sheet (226 px cards, 32 px names, no rule text). Row sheets: balanced line breaking (no one-word lines), shared text top per row, wider text column (16 px gutters), odd last card gets a full-width panel. Text stays 34 / 27 / 22 px (name / ID / EN), ID ink semi-bold, EN grey regular.
- **Stickers:** tumpuk, gugur, ampun/mercy, hore/yay, gaskeun: wider bodies, shorter spikes, text refitted inside the outline (about +15-25 % letter size); hore confetti moved off the text row; ampun side ticks removed. Four banner shapes (notch / point / slant / plaque) and varied tilts across the 16 picture stickers. Redrawn: stool (front view with a kopi glass on the seat), thumbs-up (single fist with creases, cuff), crown (facets, gem band). MALAM cloud is now a scalloped rounded rectangle.
- **VFX atlas:** `burst` carries the logo's offset ink block; `crack` has a 50 % paper lip (visible on dark); confetti glyph outline 3 px; `dust_3` and `stamp_blank` no longer touch their cell edges. Rects, names and pivots unchanged except `burst` pivot x 96 -> 93 (art centre moved for the block).
- **Mode tiles:** ground seed was `hash(mode)` (different every run) - now fixed; all-wild gets a cooler light and a four-suit plate line so it differs from the other dark-card tiles at 120 px.
- **Oval / brand-echo check:** no ellipse behind text anywhere in ui/, vfx/, stickers/. Remaining round shapes are genre or pictorial: skip sign, clock, medal, laughing face, coins, meter pill track, confetti dot.
Left as is: stack stamps, icons, speech bursts, meter tiers, vignette, hourglass and coffee cup stickers.
Still weak: all-wild tile is the least lively of the five; KASIHAN / MAKASIH / REVERSE banner text is the smallest lettering at 64 px (legible, 7 letters on one line).
<!-- ui-ad:decisions:end -->
