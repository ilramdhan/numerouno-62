"""Logo family: jagged gold shout-burst + Bungee wordmark (outlined), "+62" tag, app icons,
favicon and the AMPUN! mercy-button burst. Also renders preview/brand_logo.png.

Run after brand_palette.py and brand_fonts.py: .venv/bin/python -I scripts/brand_logo.py
All text is converted to outlines (fontTools pens); no <text>, no font dependency.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import (BRAND, FONTS, PREVIEW, ROOT, fmt, load_palette, render_svg, rounded_polygon, shift_lch,  # noqa: E402
                      svg_wrap, text_outline, text_outline_warped, upsert_section)

P = load_palette()
INK, PAPER, GOLD = P["neutrals"]["ink"], P["neutrals"]["paper"], P["neutrals"]["gold"]
GOLD_LIGHT, GOLD_DARK = P["accents"]["gold_light"], P["accents"]["gold_dark"]
RED = P["suits"]["red"]["field"]
TICK = shift_lch(GOLD, dL=-20, dC=10)
BROWN = P["back"]["field"]
OUT = BRAND / "logo"


# ----------------------------------------------------------------------------- burst geometry
def _superellipse(a, b, e, n=1440):
    """Dense samples of a squarish superellipse (exponent > 2 keeps it from reading as an oval)."""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        c, s = math.cos(t), math.sin(t)
        pts.append((a * math.copysign(abs(c) ** (2 / e), c), b * math.copysign(abs(s) ** (2 / e), s)))
    return pts


def burst_points(cx, cy, a, b, e, lengths, depth, phase=0.0, lean=0.0, grow=0.0):
    """Jagged burst: spikes pushed out along the outline normal by `lengths`, notches pulled in
    by `depth`, spaced evenly by arc length. `grow` offsets the whole silhouette (rims/outlines)."""
    base = _superellipse(a, b, e)
    n = len(base)
    seg = [math.dist(base[i], base[(i + 1) % n]) for i in range(n)]
    total, acc, cum = sum(seg), 0.0, []
    for s in seg:
        cum.append(acc)
        acc += s
    k, out, j = len(lengths) * 2, [], 0
    for i in range(k):
        target = ((i + phase) / k % 1.0) * total
        while j + 1 < n and cum[j + 1] <= target:
            j += 1
        if cum[j] > target:
            j = max(i2 for i2 in range(n) if cum[i2] <= target)
        p, q, r = base[j], base[(j + 3) % n], base[j - 3]
        tx, ty = q[0] - r[0], q[1] - r[1]
        tl = math.hypot(tx, ty)
        tx, ty = tx / tl, ty / tl
        nx, ny = ty, -tx                       # outward for a clockwise (y-down) outline
        if i % 2 == 0:
            L = lengths[i // 2] + grow
            out.append((cx + p[0] + nx * L + tx * lean * L, cy + p[1] + ny * L + ty * lean * L))
        else:
            out.append((cx + p[0] - nx * (depth - grow), cy + p[1] - ny * (depth - grow)))
    return out


def burst_path(pts, r_tip=5.0, r_notch=9.0):
    return rounded_polygon(pts, [r_tip if i % 2 == 0 else r_notch for i in range(len(pts))])


def spike_lengths(n, lo, hi, seed, boost=()):
    """Deterministic uneven spike lengths; `boost` = (index, extra) pairs for the hero spikes."""
    rng = random.Random(seed)
    L, prev = [], None
    for _ in range(n):
        v = rng.uniform(lo, hi)
        if prev is not None and abs(v - prev) < (hi - lo) * 0.25:      # neighbours must differ
            v = lo + (hi - lo) * (0.1 if prev > (lo + hi) / 2 else 0.9)
        L.append(v)
        prev = v
    for i, extra in boost:
        L[i % n] += extra
    return L


def parang_ticks(cx, y_mid, half, lift, count, h, w, slant=0.9):
    """Row of evenly spaced parang-style diagonal ticks under the wordmark, following the
    burst's lower edge: lowest in the middle, `lift` higher at both ends."""
    d = []
    for i in range(count):
        u = -1 + 2 * i / (count - 1)
        x, y = cx + u * half, y_mid - lift * u * u
        k = slant * h
        pts = [(x - w / 2 + k / 2, y - h), (x + w / 2 + k / 2, y - h), (x + w / 2 - k / 2, y), (x - w / 2 - k / 2, y)]
        d.append(rounded_polygon(pts, 1.6))
    return "".join(d)


def badge(cx, cy, w, h, rot, scale=1.0, fill=RED, text_fill=PAPER, stroke=INK, shadow=True, rx=16):
    """The "+62" phone-code tag: ink text on Bara red, slight tilt (no punched-hole dot: it read as ".+62")."""
    size = h * 0.74
    d, tw = text_outline("bungee", "+62", size, 0, 0, "middle", tracking=0.02)
    x0, y0 = -w / 2, -h / 2
    g = [f'<g transform="translate({fmt(cx)} {fmt(cy)}) rotate({rot}) scale({scale})">']
    if shadow:
        g.append(f'<rect x="{fmt(x0 + 5)}" y="{fmt(y0 + 7)}" width="{w}" height="{h}" rx="{rx}" fill="{INK}"/>')
    g.append(f'<rect x="{fmt(x0)}" y="{fmt(y0)}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="7"/>')
    g.append(f'<path fill="{text_fill}" transform="translate(0 {fmt(size * 0.36)})" d="{d}"/></g>')
    return "".join(g)


# ----------------------------------------------------------------------------- wide logo
W, H = 1024, 520
CX, CY = 512, 258
A, B, E = 404, 128, 2.6
LEN = spike_lengths(18, 30, 68, seed=62, boost=((15, 12), (6, 10)))
DEPTH = 18


def wide_burst(text, sizes, tracking=0.012, with_badge=True, mono=False, baseline=None, rise=20):
    # mirrored top-to-bottom so the long end spikes climb to the right (upward energy)
    flip = lambda pts: [(x, 2 * CY - y) for x, y in pts][::-1]  # noqa: E731
    outer = burst_path(flip(burst_points(CX, CY, A, B, E, LEN, DEPTH, phase=0.35, lean=0.04))[1:] + flip(burst_points(CX, CY, A, B, E, LEN, DEPTH, phase=0.35, lean=0.04))[:1])
    inner_pts = flip(burst_points(CX, CY, A, B, E, [l * 0.62 for l in LEN], DEPTH, phase=0.35, lean=0.04, grow=-20))
    inner = burst_path(inner_pts[1:] + inner_pts[:1], 4, 7)
    half = A - 20

    def warp(x, y):
        u = (x - CX) / half
        return (x, y - rise * (1 - u * u))

    base = baseline if baseline is not None else CY + 37
    word, tw = text_outline_warped("bungee", text, sizes, CX, base, warp, "middle", tracking)
    ticks = parang_ticks(CX, CY + 90, 300, 16, 19, 21, 11)
    o = []
    if mono:
        o.append(f'<path d="{outer}" fill="{PAPER}" stroke="{INK}" stroke-width="12" stroke-linejoin="round"/>')
        o.append(f'<path d="{ticks}" fill="{INK}"/>')
        o.append(f'<path d="{word}" fill="{INK}"/>')
        if with_badge:
            o.append(badge(CX + 296, CY + 142, 178, 80, -7, fill=INK, text_fill=PAPER, shadow=False))
    else:
        o.append(f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="14" stroke-linejoin="round" transform="translate(7 10)"/>')
        o.append(f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="14" stroke-linejoin="round"/>')
        o.append(f'<path d="{inner}" fill="{GOLD_LIGHT}"/>')
        o.append(f'<path d="{ticks}" fill="{TICK}"/>')
        o.append(f'<path d="{word}" fill="{INK}"/>')
        if with_badge:
            o.append(badge(CX + 296, CY + 142, 178, 80, -7))
    return "".join(o), tw


def logo_full(mono=False):
    S, s = 121, 99
    body, tw = wide_burst("NUMEROUNO", [S, s, s, s, s, s, S, s, s], mono=mono)
    return svg_wrap("<title>NumeroUno +62</title>" + body, W, H), tw


def ampun():
    body, tw = wide_burst("AMPUN!", 142, tracking=0.02, with_badge=False, baseline=CY + 48, rise=18)
    return svg_wrap("<title>AMPUN!</title>" + body, W, H)


# ----------------------------------------------------------------------------- icons
def icon(size=512, content=1.0, rounded=True, favicon=False):
    """Square icon: brown field with sun rays, round jagged burst, "N!" and the +62 tag.
    content=1.0 keeps everything inside the 80 % maskable safe zone."""
    c = 256
    o = []
    clip = ""
    if rounded:
        o.append('<defs><clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs>')
        clip = ' clip-path="url(#r)"'
    o.append(f'<g{clip}><rect width="512" height="512" fill="{BROWN}"/>')
    rays = []
    for i in range(12):
        a0, a1 = math.radians(i * 30 - 6 + 11), math.radians(i * 30 + 6 + 11)
        rays.append(f"M{c} {c}L{fmt(c + 600 * math.cos(a0))} {fmt(c + 600 * math.sin(a0))}"
                    f"L{fmt(c + 600 * math.cos(a1))} {fmt(c + 600 * math.sin(a1))}Z")
    o.append(f'<path d="{"".join(rays)}" fill="{P["back"]["lattice"]}" opacity=".55"/></g>')
    o.append(f'<g transform="translate({c} {c}) scale({content}) translate({-c} {-c})">')
    L = spike_lengths(14, 26, 46, seed=7, boost=((11, 8), (4, 6)))
    pts = burst_points(c, c - 6, 140, 132, 2.25, L, 14, phase=0.3, lean=0.05)
    outer = burst_path(pts, 6, 10)
    inner = burst_path(burst_points(c, c - 6, 140, 132, 2.25, [l * 0.62 for l in L], 14, phase=0.3, lean=0.05, grow=-18), 5, 8)
    o.append(f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="13" stroke-linejoin="round" transform="translate(6 9)"/>')
    o.append(f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="13" stroke-linejoin="round"/>')
    o.append(f'<path d="{inner}" fill="{GOLD_LIGHT}"/>')
    txt = "N" if favicon else "N!"
    d, tw = text_outline("bungee", txt, 168, c - 2, c + 50, "middle", tracking=0.0)
    o.append(f'<path d="{d}" fill="{INK}"/>')
    if not favicon:
        o.append(badge(c + 84, c + 124, 178, 80, -7, scale=0.86))
    o.append("</g>")
    return svg_wrap("".join(o), size, size, "0 0 512 512")


def favicon():
    """Burst + N only, no field: stays readable at 16 px."""
    c = 256
    L = spike_lengths(8, 50, 74, seed=3)
    outer = burst_path(burst_points(c, c, 164, 164, 2.2, L, 20, phase=0.3, lean=0.05), 8, 14)
    d, _ = text_outline("bungee", "N", 310, c, c + 112, "middle")
    body = (f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{INK}"/>')
    return svg_wrap(body, 64, 64, "0 0 512 512")


# ----------------------------------------------------------------------------- preview sheet
def preview():
    from PIL import Image, ImageDraw, ImageFont
    tmp = PREVIEW / "_tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    Wp, Hp = 1800, 1560
    im = Image.new("RGB", (Wp, Hp), PAPER)
    dr = ImageDraw.Draw(im)
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 20)
    mid_brown = "#8A6642"

    def put(svg, w, x, y, bg=None, pad=0, h=None):
        png = tmp / (Path(svg).stem + f"_{w}.png")
        render_svg(svg, png, width=w)
        g = Image.open(png).convert("RGBA")
        if bg:
            dr.rounded_rectangle([x - pad, y - pad, x + g.width + pad, y + g.height + pad], 18, fill=bg)
        im.paste(g, (x, y), g)
        return g.size

    dr.text((40, 26), "logo_full.svg on paper", font=f, fill=INK)
    dr.text((920, 26), "logo_full.svg on mid-brown", font=f, fill=INK)
    put(OUT / "logo_full.svg", 820, 40, 70, bg="#FAF3E7", pad=10)
    dr.rounded_rectangle([40 - 10, 60, 870, 500], 18, outline="#E4D8C4", width=2)
    put(OUT / "logo_full.svg", 820, 930, 70, bg=mid_brown, pad=10)
    dr.text((40, 520), "logo_mono.svg", font=f, fill=INK)
    dr.text((700, 520), "ampun_burst.svg", font=f, fill=INK)
    dr.text((1330, 520), "small sizes: 320 / 160 px", font=f, fill=INK)
    put(OUT / "logo_mono.svg", 620, 40, 560)
    put(OUT / "ampun_burst.svg", 600, 690, 560)
    put(OUT / "logo_full.svg", 320, 1330, 560)
    put(OUT / "logo_full.svg", 160, 1330, 740)
    put(OUT / "logo_mono.svg", 160, 1520, 740)
    y = 900
    dr.text((40, y), "app_icon_512 / 192 / 96 (real size)", font=f, fill=INK)
    dr.text((900, y), "maskable 512 with 80 % safe zone, and round/squircle crops", font=f, fill=INK)
    for name, x, yy in (("app_icon_512.png", 40, y + 40), ("app_icon_192.png", 580, y + 40), ("app_icon_96.png", 580, y + 260)):
        g = Image.open(OUT / name).convert("RGBA")
        im.paste(g, (x, yy), g)
    m = Image.open(OUT / "app_icon_maskable_512.png").convert("RGBA")
    mm = m.resize((400, 400), Image.LANCZOS)
    im.paste(mm, (900, y + 40), mm)
    dr.ellipse([900 + 40, y + 80, 900 + 360, y + 400], outline="#FFFFFF", width=2)
    for k, (x, shape) in enumerate(((1330, "circle"), (1560, "squircle"))):
        s = m.resize((200, 200), Image.LANCZOS)
        mask = Image.new("L", (800, 800), 0)
        md = ImageDraw.Draw(mask)
        (md.ellipse if shape == "circle" else (lambda b, fill: md.rounded_rectangle(b, 190, fill=fill)))([0, 0, 799, 799], fill=255)
        im.paste(s, (x, y + 40), mask.resize((200, 200), Image.LANCZOS))
    dr.text((1330, y + 270), "favicon.svg 64 / 32 / 16 px", font=f, fill=INK)
    put(OUT / "favicon.svg", 64, 1330, y + 310)
    put(OUT / "favicon.svg", 32, 1420, y + 326)
    put(OUT / "favicon.svg", 16, 1480, y + 334)
    dr.rounded_rectangle([1540, y + 300, 1760, y + 384], 12, fill="#2B2B2E")
    put(OUT / "favicon.svg", 32, 1560, y + 326)
    put(OUT / "favicon.svg", 16, 1620, y + 334)
    im.save(PREVIEW / "brand_logo.png")
    for p in tmp.iterdir():
        p.unlink()
    tmp.rmdir()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    full, tw = logo_full()
    (OUT / "logo_full.svg").write_text(full)
    (OUT / "logo_mono.svg").write_text(logo_full(mono=True)[0])
    (OUT / "ampun_burst.svg").write_text(ampun())
    (OUT / "favicon.svg").write_text(favicon())
    render_svg(OUT / "logo_full.svg", OUT / "logo_full@2x.png", width=1024)
    src = OUT / "_icon.svg"
    for name, size, kw in (("app_icon_512.png", 512, dict(content=1.1)), ("app_icon_192.png", 192, dict(content=1.1)),
                           ("app_icon_96.png", 96, dict(content=1.1)),
                           ("app_icon_maskable_512.png", 512, dict(content=0.85, rounded=False))):
        src.write_text(icon(512, **kw))
        render_svg(src, OUT / name, width=size)
    src.unlink()
    preview()
    budgets = {"logo_full.svg": 40_000, "logo_mono.svg": 20_000, "ampun_burst.svg": 30_000, "favicon.svg": 30_000}
    md = ["## Logo", "", "| File | Bytes | Budget | Result |", "|---|---:|---:|---|"]
    ok = True
    for p in sorted(OUT.iterdir()):
        n, bud = p.stat().st_size, budgets.get(p.name)
        res = "-" if bud is None else ("PASS" if n <= bud else "FAIL")
        ok &= res != "FAIL"
        md.append(f"| `brand/logo/{p.name}` | {n} | {bud or '-'} | {res} |")
    md += ["", f"- Wordmark width {tw:.0f} of {W} viewBox units; all text is outline paths (no `<text>`, no fonts needed).",
           "- `logo_full@2x.png` is 1024 px wide; maskable icon content sits inside the central 80 % circle (see `preview/brand_logo.png`).",
           f"- +62 tag: paper text on Bara red = 3.97:1 (passes the 3:1 large-text threshold; ink on red was {P['suits']['red']['contrast']['ink_on_field']}:1, so the ADDENDUM's ink text was changed to paper; the punched-hole dot was removed because it read as '.+62')."]
    upsert_section(ROOT / "QA.md", "brand:logo", "\n".join(md))
    print("\n".join(md))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
