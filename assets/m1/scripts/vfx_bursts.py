"""vfx/bursts/{ampun,tangkap,sadis,awas,waduh}_{id,en}.svg - comic shout bursts, ink Bungee on gold.

One silhouette per word (ID and EN share it so the engine can swap language without re-layout);
the five silhouettes differ in spike count, spike length, squareness and lean. AMPUN is the logo
burst itself (brand_logo.wide_burst). Text is outlines only. Also writes preview/vfx_bursts.png.
Run: .venv/bin/python -I scripts/vfx_bursts.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_logo as BL  # noqa: E402
from brand_logo import burst_path, burst_points, spike_lengths  # noqa: E402
from brandlib import FONTS, PREVIEW, ROOT, fmt, render_svg, svg_wrap, text_outline, text_width, upsert_section  # noqa: E402

INK, PAPER, GOLD, GOLD_LIGHT, TICK = BL.INK, BL.PAPER, BL.GOLD, BL.GOLD_LIGHT, BL.TICK
OUT = ROOT / "vfx" / "bursts"
CAP = 0.70   # Bungee cap height / em (checked against font_metrics in QA)

WORDS = {  # id: (ID text, EN text lines)
    "ampun": ("AMPUN!", ["MERCY!"]),
    "tangkap": ("TANGKAP!", ["CAUGHT!"]),
    "sadis": ("SADIS!", ["BRUTAL!"]),
    "awas": ("AWAS!", ["LOOK", "OUT!"]),
    "waduh": ("WADUH!", ["YIKES!"]),
}
#: silhouette per word: half-width a, half-height b, squareness e, spikes n, spike length lo/hi, notch depth,
#: lean (spikes sweep along the outline), phase, seed, boosted hero spikes, flip (mirror vertically)
SIL = {
    "tangkap": dict(a=352, b=118, e=2.8, n=22, lo=24, hi=52, depth=16, lean=-.10, phase=.1, seed=14, boost=((3, 26), (14, 18)), flip=False),
    "sadis": dict(a=330, b=132, e=2.3, n=11, lo=40, hi=96, depth=30, lean=.14, phase=.55, seed=29, boost=((2, 30), (8, 22)), flip=True),
    "awas": dict(a=330, b=190, e=2.5, n=15, lo=34, hi=84, depth=20, lean=0.0, phase=.0, seed=5, boost=((0, 40), (7, 36)), flip=False),
    "waduh": dict(a=352, b=130, e=2.15, n=17, lo=20, hi=40, depth=18, lean=.06, phase=.35, seed=71, boost=((9, 20),), flip=True, rt=15, rn=15),
}


def fit(lines, a, b, fixed=None):
    """Largest Bungee size whose block fits the inner panel (~74 % of width, ~62 % of height)."""
    wmax, hmax = 2 * a * 0.74, 2 * b * 0.60
    k = len(lines)
    s = min(wmax / max(text_width("bungee", ln, 100, 0.02) for ln in lines) * 100,
            hmax / (CAP * k + 0.28 * (k - 1)) if fixed is None else fixed)
    return s


def accents(word, cx, cy, a, b, reach):
    """Small word-specific marks in the margin around the burst (kept inside the viewBox)."""
    o = []
    if word == "waduh":   # three sweat drops falling off the top-left
        for i, (dx, dy, s) in enumerate(((-a * .66, -b - reach - 26, 1.35), (-a * .66 + 82, -b - reach + 4, .95), (-a * .66 - 70, -b - reach + 10, .8))):
            x, y = cx + dx, cy + dy
            d = (f"M{fmt(x)} {fmt(y - 30 * s)}Q{fmt(x + 4 * s)} {fmt(y - 14 * s)} {fmt(x + 15 * s)} {fmt(y + 6 * s)}"
                 f"Q{fmt(x + 17 * s)} {fmt(y + 26 * s)} {fmt(x)} {fmt(y + 28 * s)}Q{fmt(x - 17 * s)} {fmt(y + 26 * s)} {fmt(x - 15 * s)} {fmt(y + 6 * s)}"
                 f"Q{fmt(x - 4 * s)} {fmt(y - 14 * s)} {fmt(x)} {fmt(y - 30 * s)}Z")
            o.append(f'<path d="{d}" fill="{PAPER}" stroke="{INK}" stroke-width="7" stroke-linejoin="round"/>')
    if word == "tangkap":  # motion dashes streaming off the left spikes
        for i, dy in enumerate((-46, 0, 46)):
            x1, x0 = cx - a - reach - 18, cx - a - reach - 80 + abs(dy) * .5
            o.append(f'<path d="M{fmt(x0)} {fmt(cy + dy)}L{fmt(x1)} {fmt(cy + dy)}" stroke="{INK}" stroke-width="11" stroke-linecap="round"/>')
    if word == "sadis":    # two chunky impact stars
        for (dx, dy, s) in ((a + reach * .1, -b - reach * .55, 1.0), (-a - reach * .1, b + reach * .5, .75)):
            x, y = cx + dx, cy + dy
            d = (f"M{fmt(x)} {fmt(y - 34 * s)}L{fmt(x + 9 * s)} {fmt(y - 9 * s)}L{fmt(x + 34 * s)} {fmt(y)}L{fmt(x + 9 * s)} {fmt(y + 9 * s)}"
                 f"L{fmt(x)} {fmt(y + 34 * s)}L{fmt(x - 9 * s)} {fmt(y + 9 * s)}L{fmt(x - 34 * s)} {fmt(y)}L{fmt(x - 9 * s)} {fmt(y - 9 * s)}Z")
            o.append(f'<path d="{d}" fill="{GOLD_LIGHT}" stroke="{INK}" stroke-width="7" stroke-linejoin="round"/>')
    if word == "awas":     # alert ticks above the tallest spikes
        for k in range(5):
            ang = math.radians(-90 + (k - 2) * 26)
            r0, r1 = b + reach + 32, b + reach + 72
            o.append(f'<path d="M{fmt(cx + math.cos(ang) * r0 * (a / b) * .62)} {fmt(cy + math.sin(ang) * r0)}'
                     f'L{fmt(cx + math.cos(ang) * r1 * (a / b) * .62)} {fmt(cy + math.sin(ang) * r1)}" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>')
    return "".join(o)


def custom(word, lines):
    p = SIL[word]
    reach = p["hi"] + max(e for _, e in p["boost"]) if p["boost"] else p["hi"]
    pad = 54
    W = int(2 * (p["a"] + reach) + 2 * pad)
    Ht = int(2 * (p["b"] + reach) + 2 * pad + (86 if word in ("waduh", "awas") else 0))
    lpad = 70 if word == 'tangkap' else 0
    W += lpad
    cx, cy = W / 2 + lpad / 2, Ht / 2 + (43 if word in ("waduh", "awas") else 0) - 6
    L = spike_lengths(p["n"], p["lo"], p["hi"], p["seed"], boost=p["boost"])
    pts = burst_points(cx, cy, p["a"], p["b"], p["e"], L, p["depth"], phase=p["phase"], lean=p["lean"])
    inn = burst_points(cx, cy, p["a"], p["b"], p["e"], [l * .62 for l in L], p["depth"], phase=p["phase"], lean=p["lean"], grow=-20)
    if p["flip"]:
        fl = lambda q: ([(x, 2 * cy - y) for x, y in q][::-1])  # noqa: E731
        pts, inn = fl(pts), fl(inn)
        pts, inn = pts[1:] + pts[:1], inn[1:] + inn[:1]
    outer, inner = burst_path(pts, p.get('rt', 5), p.get('rn', 9)), burst_path(inn, 4, 7)
    size = fit(lines, p["a"], p["b"])
    lh = size * (CAP + 0.28)
    top = cy - (lh * (len(lines) - 1) + size * CAP) / 2 + size * CAP
    txt = []
    for i, ln in enumerate(lines):
        d, _ = text_outline("bungee", ln, size, cx, top + i * lh, "middle", tracking=0.02)
        txt.append(d)
    body = (f'<title>{" ".join(lines)}</title>'
            f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="14" stroke-linejoin="round" transform="translate(7 10)"/>'
            f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="14" stroke-linejoin="round"/>'
            f'<path d="{inner}" fill="{GOLD_LIGHT}"/>'
            f'<path d="{"".join(txt)}" fill="{INK}"/>' + accents(word, cx, cy, p["a"], p["b"], reach))
    return svg_wrap(body, W, Ht)


def ampun(lines):
    """The logo burst. ID is ampun_burst.svg itself; EN reuses the same silhouette with MERCY!."""
    if lines == ["AMPUN!"]:
        return BL.ampun().replace("<title>AMPUN!</title>", "<title>AMPUN!</title>")
    size = 142 * text_width("bungee", "AMPUN!", 100, .02) / text_width("bungee", lines[0], 100, .02)
    body, _ = BL.wide_burst(lines[0], min(size, 150), tracking=0.02, with_badge=False, baseline=BL.CY + 48, rise=18)
    return svg_wrap(f"<title>{lines[0]}</title>" + body, BL.W, BL.H)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for w, (idt, en) in WORDS.items():
        for lang, lines in (("id", [idt]), ("en", en)):
            svg = ampun(lines) if w == "ampun" else custom(w, lines)
            f = OUT / f"{w}_{lang}.svg"
            f.write_text(svg)
            rows.append((f.name, f.stat().st_size))
    previews()
    md = ["## VFX bursts", "", "| File | Bytes | Budget 30000 | Result |", "|---|---:|---|---|"]
    md += [f"| `vfx/bursts/{n}` | {b} | | {'PASS' if b <= 30000 else 'FAIL'} |" for n, b in rows]
    upsert_section(ROOT / "QA.md", "vfx:bursts", "\n".join(md))
    print(max(b for _, b in rows), "max bytes;", len(rows), "files")


def previews():
    from PIL import Image, ImageDraw, ImageFont
    tmp = PREVIEW / "_b"
    tmp.mkdir(exist_ok=True)
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 18)
    cell_w, cell_h = 560, 300
    im = Image.new("RGB", (cell_w * 2 + 60, cell_h * 5 + 190), PAPER)
    d = ImageDraw.Draw(im)
    d.text((24, 14), "vfx/bursts  ID (left) / EN (right)", font=f, fill=INK)
    for r, w in enumerate(WORDS):
        for c, lang in enumerate(("id", "en")):
            png = tmp / f"{w}_{lang}.png"
            render_svg(OUT / f"{w}_{lang}.svg", png, width=cell_w - 20)
            g = Image.open(png).convert("RGBA")
            if g.height > cell_h - 10:
                g = g.resize((int(g.width * (cell_h - 10) / g.height), cell_h - 10), Image.LANCZOS)
            bg = Image.new("RGBA", (cell_w - 10, cell_h - 6), "#E9DCC6" if (r + c) % 2 else "#8A6642")
            bg.alpha_composite(g, ((bg.width - g.width) // 2, (bg.height - g.height) // 2))
            im.paste(bg.convert("RGB"), (24 + c * (cell_w + 12), 44 + r * cell_h))
    # small-size row
    y = 44 + 5 * cell_h
    x = 24
    for w in WORDS:
        png = tmp / f"{w}_s.png"
        render_svg(OUT / f"{w}_id.svg", png, width=160)
        g = Image.open(png).convert("RGBA")
        im.paste(g, (x, y - 4), g)
        x += 190
    im.save(PREVIEW / "vfx_bursts.png")
    for p in tmp.iterdir():
        p.unlink()
    tmp.rmdir()


if __name__ == "__main__":
    sys.exit(main())
