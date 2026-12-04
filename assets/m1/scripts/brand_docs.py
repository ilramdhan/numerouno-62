"""Writes the brand-phase sections of STATE.md, DECISIONS.md and LICENSES.md (marked, re-runnable).

Run last: .venv/bin/python -I scripts/brand_docs.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import BRAND, ROOT, load_palette, upsert_section  # noqa: E402

P = load_palette()
S = P["suits"]
woff = sorted((BRAND / "fonts").glob("*.woff2"))
total = sum(p.stat().st_size for p in woff)
files = sorted(str(p.relative_to(ROOT)) for d in ("brand", "preview", "scripts") for p in (ROOT / d).rglob("*")
               if p.is_file() and (d != "preview" or p.name.startswith("brand_")) and (d != "scripts" or p.name.startswith("brand"))
               and "__pycache__" not in p.parts)

state = f"""## Phase 2 - Brand foundation (BRIEF 2) - DONE 2026-12-04

Regenerate, in this order (each is re-runnable): `.venv/bin/python -I scripts/<name>.py`
1. `brand_fonts.py` - downloads sources if missing, static instances into `brand/fonts/src/`, WOFF2 subsets
2. `brand_palette.py` - tunes suits, writes `brand/palette.json`, `brand/palette.css`, QA "Palette" (about 30 s)
3. `brand_glyphs.py` - suit glyphs, pinwheel, sprite
4. `brand_palette_preview.py` - `preview/brand_palette.png`
5. `brand_logo.py` - logo family, app icons, favicon, AMPUN burst, `preview/brand_logo.png`
6. `brand_docs.py` - these ledger sections

Results: palette checks all {"PASS" if P["checks"]["all_pass"] else "FAIL"}; fonts {total} B of 184320 B; logo SVG budgets PASS (see QA.md).
Suits: {", ".join(f"{k} {v['field']} ({v['index']['treatment']})" for k, v in S.items())}.

Reusable from `scripts/brandlib.py` (import with `sys.path.insert(0, scripts dir)`):
`load_palette()`, `text_outline()`, `text_outline_warped()`, `glyph_runs()`, `text_width()`, `font_metrics()`, `FONTS`,
`glyph_path(name)`, `pinwheel_parts()`, `rounded_polygon()`, `fmt()`, `svg_wrap()`, `render_svg()`,
colour maths (`wcag_contrast`, `de2000`, `simulate_cvd`, `lab`, `lch`, `shift_lch`, `scale_lightness`, `mix`), `upsert_section()`.
From `scripts/brand_logo.py`: `burst_points()`, `burst_path()`, `spike_lengths()`, `badge()` (stamps, VFX bursts, UI buttons).

Next: BRIEF 3 cards. Not yet done by this phase: README.md, manifest.json (final QA phase).

Files:
""" + "\n".join(f"- `{f}`" for f in files)

r, y, g, b = (S[k] for k in ("red", "yellow", "green", "blue"))
decisions = f"""## Brand foundation (BRIEF 2)

- **Suit colours.** Red `{r['field']}`, yellow `{y['field']}`, green `{g['field']}`, blue `{b['field']}`. Yellow and blue stay on
  the brief's start values. Green was lightened and shifted slightly cool (start `{g['start']}`) and red nudged darker
  (start `{r['start']}`): the start set failed red-green under deuteranopia (dE 7.0), green-blue under tritanopia (11.3)
  and the red-green L* gap (8.0). A deterministic CIELCh grid search picks the passing set closest to the start values,
  with a small safety margin (normal >= 27, CVD >= 16.5, gap >= 13.5) and chroma never below 94 % of the start (ADDENDUM: saturated).
- **Corner index.** Ink reaches 4.5:1 on yellow ({y['contrast']['ink_on_field']}:1) and green ({g['contrast']['ink_on_field']}:1): ink numeral + glyph
  straight on the field. On red ({r['contrast']['ink_on_field']}:1) and blue ({b['contrast']['ink_on_field']}:1) it does not, and paper text does not either
  ({r['contrast']['paper_on_field']}:1 / {b['contrast']['paper_on_field']}:1), so paper-with-ink-outline was rejected: those two use a small rounded **paper chip**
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
  7 degree tilt. Ink on this red is {r['contrast']['ink_on_field']}:1 - below 3:1; kept because the ADDENDUM fixes ink-on-red, flagged here.
- **App icon.** Card-back brown field with sun rays, round jagged burst, "N!" and the tag. Regular icons have rounded
  corners (22 %); the maskable icon is full-bleed with content scaled to 85 % so it sits inside the 80 % safe circle.
  Favicon = burst + "N" only, transparent.
"""

licenses = f"""## Brand fonts (retrieved 2026-12-04)

| Font | Source URL | Licence | Files |
|---|---|---|---|
| Bungee (The Bungee Project Authors) | https://github.com/google/fonts/tree/main/ofl/bungee | SIL OFL 1.1 | `brand/fonts/Bungee-Regular.woff2`, `brand/fonts/src/Bungee-Regular.ttf`, `brand/fonts/OFL-Bungee.txt` |
| Baloo 2 (The Baloo 2 Project Authors) | https://github.com/google/fonts/tree/main/ofl/baloo2 | SIL OFL 1.1 | `brand/fonts/Baloo2-SemiBold.woff2`, `brand/fonts/Baloo2-ExtraBold.woff2`, `brand/fonts/src/Baloo2*.ttf`, `brand/fonts/OFL-Baloo2.txt` |
| Plus Jakarta Sans (The Plus Jakarta Sans Project Authors) | https://github.com/google/fonts/tree/main/ofl/plusjakartasans | SIL OFL 1.1 | `brand/fonts/PlusJakartaSans-{{Regular,SemiBold,Bold}}.woff2`, `brand/fonts/src/PlusJakartaSans*.ttf`, `brand/fonts/OFL-PlusJakartaSans.txt` |

The WOFF2 files are subsetted, static-instance derivatives of the originals (permitted by the OFL; family names are
unchanged, none is a Reserved Font Name per the OFL headers). Logo, icon and preview artwork contain glyph outlines
from these fonts. Everything else in `brand/` (palette, glyphs, burst, icons) is original, generated by `scripts/brand_*.py`.
"""

upsert_section(ROOT / "STATE.md", "brand:state", state)
upsert_section(ROOT / "DECISIONS.md", "brand:decisions", decisions)
upsert_section(ROOT / "LICENSES.md", "brand:licenses", licenses)
print("ledgers updated;", len(files), "files listed; fonts", total, "B")
