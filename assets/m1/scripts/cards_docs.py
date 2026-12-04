"""STATE.md and DECISIONS.md sections for the cards phase. Run: .venv/bin/python -I scripts/cards_docs.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import ROOT, upsert_section  # noqa: E402

files = sorted(str(p.relative_to(ROOT)) for p in cl.CARDS.rglob("*") if p.is_file() and ".cache" not in p.parts
               and "faces" not in p.parts and "icons" not in p.parts)
files += ["cards/src/faces/*.svg (97)", f"cards/src/icons/*.svg ({len(cl.ICONS)})"]
files += sorted(str(p.relative_to(ROOT)) for p in (ROOT / "preview").glob("cards_*.png"))
files += sorted(str(p.relative_to(ROOT)) for p in (ROOT / "scripts").glob("card*.py"))

STATE = f"""## Phase 3 - Cards (BRIEF 3) - DONE 2026-12-04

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
""" + "\n".join(f"- `{f}`" for f in files)

DECISIONS = """## Cards (BRIEF 3)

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
"""
upsert_section(ROOT / "STATE.md", "cards:state", STATE)
upsert_section(ROOT / "DECISIONS.md", "cards:decisions", DECISIONS)
print("docs ok", len(files))
