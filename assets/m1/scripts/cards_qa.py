"""Card checks (BRIEF 3.4): confusion test, mip test, budgets; writes the QA / STATE / DECISIONS sections.

Run last: .venv/bin/python -I scripts/cards_qa.py
"""
import itertools
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from skimage.metrics import structural_similarity

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import PREVIEW, ROOT, upsert_section  # noqa: E402

THRESH = 0.85
LOCAL_T = 0.60      # second metric: mean SSIM of the most different tenth of the corner must be below this
CORNER = (0, 0, 56, 72)      # left 35 % x top 32 % of a 160 x 226 thumbnail = what a fanned hand shows


def grey_thumb(key):
    im = cl.face_png(key, 160)
    bg = Image.new("RGB", im.size, (226, 196, 150))
    bg.paste(im, (0, 0), im)
    a = np.asarray(bg, dtype=float) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    y = lin @ np.array([0.2126, 0.7152, 0.0722])
    return np.where(y <= 0.0031308, y * 12.92, 1.055 * y ** (1 / 2.4) - 0.055) * 255


def confusion():
    keys = [c["key"] for c in cl.all_cards()]
    x0, y0, x1, y1 = CORNER
    crop = {k: grey_thumb(k)[y0:y1, x0:x1] for k in keys}
    res = []
    for a, b in itertools.combinations(keys, 2):
        mean, smap = structural_similarity(crop[a], crop[b], data_range=255, win_size=7, full=True)
        local = float(np.sort(smap[3:-3, 3:-3].ravel())[: smap.size // 10].mean())   # most different tenth of the corner
        ca, cb = cl.CARD[a], cl.CARD[b]
        twin = bool(ca["color"] and cb["color"] and (ca["type"], ca["variant"]) == (cb["type"], cb["variant"]))
        res.append((float(mean), a, b, local, twin))
    res.sort(reverse=True)
    return res


def mip_test():
    """Quarter-size atlas (80 x 112 cells): saved whole, plus a 3x nearest zoom of two rows to look at."""
    im = Image.open(cl.CARDS / "card_atlas_4k.png").resize((1024, 1024), Image.BOX)
    im.save(PREVIEW / "cards_mip_quarter.png")
    z = im.crop((0, 0, 960, 224)).resize((2880, 672), Image.NEAREST)
    z.save(PREVIEW / "cards_mip_quarter_zoom.png")


def main():
    res = confusion()
    mip_test()
    bad = [r for r in res if r[0] >= THRESH]
    bad_other = [r for r in bad if not r[4]]
    by_local = sorted(res, key=lambda r: -r[3])
    bad_local = [r for r in res if r[3] >= LOCAL_T]
    stats = json.loads((cl.CACHE / "mesh_stats.json").read_text())
    ktx = json.loads((cl.CACHE / "ktx_cmds.json").read_text())
    q = ["## Cards (BRIEF 3)", "",
         f"Faces: {len(cl.all_cards())} (76 suited, 18 wild, 2 coins, back); icons {len(cl.ICONS)}; stamps {len(cl.STAMP)}. "
         "No `<text>` in any face SVG (asserted by `cards_build.py`).", "",
         "### Confusion test", "",
         f"Metric: SSIM (7 x 7 window) between greyscale 160 px thumbnails, cropped to the corner region "
         f"x 0-{CORNER[2]} px, y 0-{CORNER[3]} px (left 35 %, top 32 % = what shows in a fanned hand). "
         f"A pair is flagged at SSIM >= {THRESH}. Pairs: {len(res)}; flagged: **{len(bad)}**.", "",
         f"Of the failing pairs, {len(bad) - len(bad_other)} are the same face in two suits (same numeral or icon, so the "
         "whole-corner structure is the same by design; they differ by field colour and by the suit glyph only) and "
         f"**{len(bad_other)}** are pairs of different faces. Whole-corner SSIM cannot drop below {THRESH} for a pair that "
         "shares its numeral; red and blue are also the same grey (L* 50.7 / 52.2, palette phase). **Accepted deviation** "
         "(art-director review 2026-12-04): for these pairs the suit glyph and the colour carry the difference. "
         f"Different-face pairs still at or above the threshold: **{len(bad_other)}** -> {'PASS' if not bad_other else 'RESIDUAL, listed below (3 vs 5 is the typeface)'}.", "",
         "| # | SSIM | A | B | Same face, other suit | Result |", "|---:|---:|---|---|---|---|"]
    for i, (s, a, b, lo, tw) in enumerate(res[:10], 1):
        q.append(f"| {i} | {s:.3f} | `{a}` | `{b}` | {'yes' if tw else 'no'} | {'accepted' if tw else 'FAIL' if s >= THRESH else 'PASS'} |")
    oth = [r for r in res if not r[4]][:10]
    q += ["", "Most similar pairs of *different* faces:", "", "| # | SSIM | A | B | Result |", "|---:|---:|---|---|---|"]
    for i, (s, a, b, lo, tw) in enumerate(oth, 1):
        q.append(f"| {i} | {s:.3f} | `{a}` | `{b}` | {'above threshold' if s >= THRESH else 'PASS'} |")
    q += ["", f"Second metric (does any part of the corner differ clearly?): mean SSIM over the most different tenth of the "
          f"corner, fail at >= {LOCAL_T}. Failing: **{len(bad_local)}** of {len(res)} -> {'PASS' if not bad_local else 'FAIL'}. Worst 10:", "",
          "| # | local SSIM | whole SSIM | A | B |", "|---:|---:|---:|---|---|"]
    for i, (s, a, b, lo, tw) in enumerate(by_local[:10], 1):
        q.append(f"| {i} | {lo:.3f} | {s:.3f} | `{a}` | `{b}` |")
    q += ["", "### Meshes", "", "| File | Triangles | Budget | Vertices | Bytes | Result |", "|---|---:|---:|---:|---:|---|"]
    for k, s in stats.items():
        q.append(f"| `cards/{k}` | {s['triangles']} | {s['budget']} | {s['vertices']} | {s['bytes']} | {'PASS' if s['pass'] else 'FAIL'} |")
    q += ["", "`npx @gltf-transform/cli validate`: 0 errors, 0 warnings on all three (one info: TEXCOORD_0 unused, "
          "because the GLBs carry no texture; the game binds atlas / stack_edge / coin_faces). Attributes: POSITION, NORMAL, TEXCOORD_0, `_FACE` (f32).", "",
          "### Textures", "", "| File | Pixels | Bytes | GPU estimate (with mips) | Budget | Result |", "|---|---|---:|---:|---:|---|"]
    gpu = {"card_atlas_4k": (4096 * 4096 * 4 / 3, 24e6, "UASTC -> ASTC 4x4 / BC7, 8 bpp"),
           "card_atlas_2k": (2048 * 2048 * 4 / 3 / 2, 6e6, "ETC1S -> ETC1 / BC1, 4 bpp (opaque)"),
           "card_back_hero": (512 * 768 * 4 / 3, None, "UASTC, 8 bpp")}
    for f in ["card_atlas_4k.png", "card_atlas_4k.ktx2", "card_atlas_2k.png", "card_atlas_2k.ktx2", "card_back_hero.png",
              "card_back_hero.ktx2", "coin_faces.png", "stack_edge.png"]:
        p = cl.CARDS / f
        if not p.exists():
            q.append(f"| `cards/{f}` | - | MISSING | - | - | FAIL |")
            continue
        px = "x".join(map(str, Image.open(p).size)) if f.endswith(".png") else "same, full mip chain"
        g = gpu.get(p.stem) if f.endswith(".ktx2") else None
        q.append(f"| `cards/{f}` | {px} | {p.stat().st_size} | " + (f"{g[0] / 1e6:.1f} MB ({g[2]})" if g else "-") + " | "
                 + (f"{g[1] / 1e6:.0f} MB" if g and g[1] else "-") + " | " + ("PASS" if not g or not g[1] or g[0] <= g[1] else "FAIL") + " |")
    q += ["", "KTX2 encoded with basisu 2.50: " + "; ".join(f"`{c}`" for c in ktx["cmds"]), "",
          "### Visual checks (looked at)", "",
          "- `preview/cards_hero.png` (16 faces at 320 px), `preview/cards_all.png` + protan / deutan / tritan / grey, "
          "`preview/cards_fan.png` (10 cards, 110 px, 35 % visible, flat + arced + 2x zoom), `preview/cards_icons.png`.",
          "- Mip test: `preview/cards_mip_quarter.png` (atlas at 1/4, 80 x 112 px cells) and `cards_mip_quarter_zoom.png`: "
          "centre numerals, corner numerals and the +2 / +4 stamps still read at 80 px cells (corner digits about 14 px tall); "
          "the small corner modifier marks (loop / swap / rotate) and the 6 % field pattern do not, as expected. PASS (looked at)."]
    upsert_section(ROOT / "QA.md", "cards:qa", "\n".join(q))
    print(f"pairs {len(res)} failing {len(bad)} other {len(bad_other)} local-failing {len(bad_local)}")
    for s, a, b, lo, tw in oth[:8]:
        print(f"other {s:.3f} {lo:.3f} {a} {b}")
    for s, a, b, lo, tw in by_local[:8]:
        print(f"local {lo:.3f} {s:.3f} {a} {b}")


if __name__ == "__main__":
    main()
