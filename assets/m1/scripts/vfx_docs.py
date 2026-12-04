"""KTX2 encode of the VFX atlas (basisu UASTC, mips) + STATE / DECISIONS ledger sections for VFX and UI.
Run last: .venv/bin/python -I scripts/vfx_docs.py"""
import shutil, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import ROOT, upsert_section

k = "vfx/vfx_atlas.ktx2"
if shutil.which("basisu"):
    subprocess.run(["basisu", "-ktx2", "-uastc", "-mipmap", "vfx/vfx_atlas.png", "-output_file", k], cwd=ROOT, check=True, capture_output=True)
files = sorted(str(p.relative_to(ROOT)) for d in ("vfx", "ui") for p in (ROOT / d).rglob("*") if p.is_file())
upsert_section(ROOT / "STATE.md", "vfx-ui:state", f"""## Phase 6a - VFX + UI art (BRIEF 6, excluding stamps/mode tiles/legends)
Regenerate in order: `.venv/bin/python -I scripts/<n>.py` for ui_icons, vfx_atlas, vfx_bursts, ui_buttons, ui_meter, vfx_docs.
Done: atlas 512 (PNG + KTX2 via basisu UASTC) + json, 10 bursts, vignette, 5 button states, meter (mini/large x 3 tiers), 40 icons, previews.
Not done (later pass, needs cards): ui/stack_stamp_*.svg, ui/mode_*.webp, ui/card_legend_*.png.

Files: {len(files)} in vfx/ and ui/.
""")
upsert_section(ROOT / "DECISIONS.md", "vfx-ui:decisions", """## VFX and UI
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
""")
upsert_section(ROOT / "LICENSES.md", "vfx:licenses", "## VFX\nAll VFX art original (scripts/vfx_*.py); text outlines from Bungee (OFL), suit glyphs from brand/glyphs.")
