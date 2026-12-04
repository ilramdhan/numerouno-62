"""Brand fonts: static instances (kept in brand/fonts/src, not shipped) and WOFF2 subsets.

Sources are downloaded once from github.com/google/fonts (OFL) into brand/fonts/src/.
Run: .venv/bin/python -I scripts/brand_fonts.py
"""
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import BRAND, FONT_SRC, FONTS, ROOT, upsert_section  # noqa: E402

from fontTools import subset  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

BASE = "https://raw.githubusercontent.com/google/fonts/main/ofl"
SOURCES = {
    "Bungee-Regular.ttf": f"{BASE}/bungee/Bungee-Regular.ttf",
    "Baloo2[wght].ttf": f"{BASE}/baloo2/Baloo2%5Bwght%5D.ttf",
    "PlusJakartaSans[wght].ttf": f"{BASE}/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf",
    "OFL-Bungee.txt": f"{BASE}/bungee/OFL.txt",
    "OFL-Baloo2.txt": f"{BASE}/baloo2/OFL.txt",
    "OFL-PlusJakartaSans.txt": f"{BASE}/plusjakartasans/OFL.txt",
}
#: output static instance -> (variable source, wght, style name)
INSTANCES = {
    "Baloo2-SemiBold.ttf": ("Baloo2[wght].ttf", 600),
    "Baloo2-ExtraBold.ttf": ("Baloo2[wght].ttf", 800),
    "PlusJakartaSans-Regular.ttf": ("PlusJakartaSans[wght].ttf", 400),
    "PlusJakartaSans-SemiBold.ttf": ("PlusJakartaSans[wght].ttf", 600),
    "PlusJakartaSans-Bold.ttf": ("PlusJakartaSans[wght].ttf", 700),
}
#: Latin, Latin-1, Latin Extended-A, plus the punctuation the UI uses and the brief's extras
UNICODES = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) +
            [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x2212,
             0x2190, 0x2192, 0x25B2, 0x25CF, 0x25C6, 0x2605, 0x2B, 0xD7, 0x21])
SHAPES = {"▲": 0x25B2, "●": 0x25CF, "◆": 0x25C6, "★": 0x2605}
BUDGET = 180 * 1024
WOFF = BRAND / "fonts"


def main():
    FONT_SRC.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        p = FONT_SRC / name
        if not p.exists():
            urllib.request.urlretrieve(url, p)
    for out, (src, wght) in INSTANCES.items():
        if not (FONT_SRC / out).exists():
            vf = TTFont(str(FONT_SRC / src))
            inst = instancer.instantiateVariableFont(vf, {"wght": wght}, updateFontNames=True)
            inst.save(str(FONT_SRC / out))
    for name in ("Bungee", "Baloo2", "PlusJakartaSans"):
        (WOFF / f"OFL-{name}.txt").write_bytes((FONT_SRC / f"OFL-{name}.txt").read_bytes())

    rows, total = [], 0
    for key, ttf in FONTS.items():
        font = TTFont(str(ttf))
        cmap = font.getBestCmap()
        missing = [c for c, u in SHAPES.items() if u not in cmap]
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["kern", "mark", "mkmk", "ccmp", "locl", "liga"]
        opts.hinting = False
        opts.desubroutinize = True
        opts.name_IDs = [1, 2, 3, 4, 6, 13, 14]
        opts.notdef_outline = True
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=UNICODES)
        sub.subset(font)
        out = WOFF / (ttf.stem + ".woff2")
        font.flavor = "woff2"
        font.save(str(out))
        n = out.stat().st_size
        total += n
        kept = len(TTFont(str(out)).getBestCmap())
        rows.append((out.name, n, kept, "".join(missing) or "none"))
        print(f"{out.name:36s} {n:7d} B  {kept} codepoints  missing shapes: {''.join(missing) or 'none'}")
    ok = total <= BUDGET
    print(f"TOTAL {total} B / budget {BUDGET} B -> {'PASS' if ok else 'FAIL'}")

    md = ["## Fonts", "",
          "Subset: Basic Latin, Latin-1, Latin Extended-A (U+0020-017F) + common punctuation, "
          "arrows, `+ x !`; features kern/mark/mkmk/ccmp/locl/liga; unhinted WOFF2.", "",
          "| File | Bytes | Codepoints | Missing of ▲●◆★ |", "|---|---:|---:|---|"]
    md += [f"| `brand/fonts/{a}` | {b} | {c} | {d} |" for a, b, c, d in rows]
    md += [f"| **Total** | **{total}** | | budget {BUDGET} B: **{'PASS' if ok else 'FAIL'}** |", "",
           "Shape characters missing from a font are not a problem: suit shapes are always drawn "
           "from `brand/glyphs/*.svg`, never typed as text."]
    upsert_section(ROOT / "QA.md", "brand:fonts", "\n".join(md))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
