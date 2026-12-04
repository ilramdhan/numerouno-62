"""ui/mercy_meter_{mini,large}[_safe|_warn|_shattered].svg - hand-card count toward the 25-card elimination.

Tiers (shape AND colour): safe 0-19 = rounded smooth bar + card-stack/check badge (Daun green);
warn 20-24 = hazard-hatched 20..25 zone + triangle "!" badge (amber); shattered 25 = bar broken into
tilted shards + jagged burst "X" badge (Bara red). Engine contract per file: element `#<tier>-fill` is
clipped by `<rect id="<tier>-fill-clip-rect">`; set its width to track_len * count / 25.
`mercy_meter_{mini,large}.svg` = the three tiers stacked in groups #tier-safe / #tier-warn / #tier-shattered
(a sheet); the separate `_safe/_warn/_shattered` files are the production assets. All text outlined.
The paper keyline is real geometry (each silhouette path stroked wider in paper, drawn first): no SVG filters.
Run: .venv/bin/python -I scripts/ui_meter.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_logo as BL  # noqa: E402
from brandlib import FONTS, PREVIEW, ROOT, fmt, load_palette, render_svg, rounded_polygon, shift_lch, svg_wrap, text_outline, upsert_section  # noqa: E402

P = load_palette()
INK, PAPER, PANEL, MIST = (P["neutrals"][k] for k in ("ink", "paper", "panel", "mist"))
GREEN, YELLOW, RED = (P["suits"][k]["field"] for k in ("green", "yellow", "red"))
AMBER = shift_lch(YELLOW, dL=-6, dH=-14)          # warmer than Kunyit so it cannot be read as the yellow suit
GREEN_D, RED_D, AMBER_D = (shift_lch(c, dL=-16) for c in (GREEN, RED, AMBER))
LIGHT = {"safe": shift_lch(GREEN, dL=10), "warn": shift_lch(AMBER, dL=10), "shattered": shift_lch(RED, dL=8)}
COL = {"safe": GREEN, "warn": AMBER, "shattered": RED}
TIERS = ("safe", "warn", "shattered")
OUT = ROOT / "ui"

GEO = {
    "large": dict(W=360, H=124, bx=54, by=64, br=44, x0=118, x1=330, ty=48, th=30, ol=5, labels=True, nfs=15, kr=2.2),
    "mini": dict(W=176, H=54, bx=27, by=27, br=21, x0=58, x1=166, ty=16, th=22, ol=4, labels=False, nfs=0, kr=2),
}


def kl(tag, sw, kr, extra=""):
    """Paper keyline twin of a shape: `tag` is the element without paint attributes (e.g. 'path d="..."')."""
    return (f'<{tag} fill="{PAPER}" stroke="{PAPER}" stroke-width="{fmt(sw + 2 * kr)}" stroke-linejoin="round" stroke-linecap="round"{extra}/>')


def badge(tier, g, K):
    cx, cy, r = g["bx"], g["by"], g["br"]
    s = r / 44
    kr = g["kr"]
    o = []
    if tier == "safe":   # card stack with a check
        o.append(f'<g transform="translate({cx} {cy})">')
        rect = f'rect x="{-20 * s}" y="{-27 * s}" width="{40 * s}" height="{54 * s}" rx="{8 * s}"'
        K.append(f'<g transform="translate({cx} {cy})">' + kl(rect, 4.5 * s, kr, f' transform="rotate(-14) translate({-5 * s} 1)"')
                 + kl(rect, 4.5 * s, kr, f' transform="rotate(8) translate({3 * s} 0)"') + "</g>")
        o.append(f'<rect x="{-20 * s}" y="{-27 * s}" width="{40 * s}" height="{54 * s}" rx="{8 * s}" fill="{PAPER}" stroke="{INK}" stroke-width="{4.5 * s}" transform="rotate(-14) translate({-5 * s} 1)"/>')
        o.append(f'<rect x="{-20 * s}" y="{-27 * s}" width="{40 * s}" height="{54 * s}" rx="{8 * s}" fill="{GREEN}" stroke="{INK}" stroke-width="{4.5 * s}" transform="rotate(8) translate({3 * s} 0)"/>')
        o.append(f'<path d="M{-9 * s} {1 * s}L{-2 * s} {9 * s}L{11 * s} {-8 * s}" fill="none" stroke="{INK}" stroke-width="{7 * s}" stroke-linecap="round" stroke-linejoin="round" transform="rotate(8) translate({3 * s} 0)"/>')
        o.append("</g>")
    elif tier == "warn":  # rounded triangle with !
        pts = [(cx, cy - r * .92), (cx + r * 1.0, cy + r * .78), (cx - r * 1.0, cy + r * .78)]
        d = rounded_polygon(pts, r * .2)
        K += [kl(f'path d="{d}"', 4.5 * s, kr, f' transform="translate({3 * s} {4 * s})"'), kl(f'path d="{d}"', 5 * s, kr)]
        o.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="{4.5 * s}" stroke-linejoin="round" transform="translate({3 * s} {4 * s})"/>')
        o.append(f'<path d="{d}" fill="{AMBER}" stroke="{INK}" stroke-width="{5 * s}" stroke-linejoin="round"/>')
        bang, _ = text_outline("bungee", "!", r * 1.0, cx, cy + r * .58, "middle")
        o.append(f'<path d="{bang}" fill="{INK}"/>')
    else:                 # jagged burst with a broken-card X
        L = BL.spike_lengths(11, r * .22, r * .42, seed=25, boost=((3, r * .1),))
        pts = BL.burst_points(cx, cy, r * .66, r * .66, 2.2, L, r * .12, phase=.3, lean=.05)
        d = BL.burst_path(pts, 2 * s, 3 * s)
        K += [kl(f'path d="{d}"', 4.5 * s, kr, f' transform="translate({3 * s} {4 * s})"'), kl(f'path d="{d}"', 5 * s, kr)]
        o.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="{4.5 * s}" stroke-linejoin="round" transform="translate({3 * s} {4 * s})"/>')
        o.append(f'<path d="{d}" fill="{RED}" stroke="{INK}" stroke-width="{5 * s}" stroke-linejoin="round"/>')
        k = r * .26
        x = f"M{fmt(cx - k)} {fmt(cy - k)}L{fmt(cx + k)} {fmt(cy + k)}M{fmt(cx + k)} {fmt(cy - k)}L{fmt(cx - k)} {fmt(cy + k)}"
        o.append(f'<path d="{x}" stroke="{INK}" stroke-width="{12 * s}" stroke-linecap="round"/>')
        o.append(f'<path d="{x}" stroke="{PAPER}" stroke-width="{6 * s}" stroke-linecap="round"/>')
    return "".join(o)


def track(tier, g, pid, K):
    x0, x1, ty, th, ol = g["x0"], g["x1"], g["ty"], g["th"], g["ol"]
    kr = g["kr"]
    L = x1 - x0
    rx = th / 2
    xt = lambda n: x0 + L * n / 25   # noqa: E731
    o = []
    clip_w = {"safe": L * 11 / 25, "warn": L * 21 / 25, "shattered": L}[tier]
    if tier == "shattered":
        # three shards: jagged cuts at ~34 % and ~68 %, each tilted/lifted so the bar reads as broken
        cuts = [(xt(8.5), xt(9.6), xt(8.0)), (xt(17.0), xt(16.0), xt(17.4))]   # (top x, mid x, bottom x)
        h = th
        def shard(xa, xb, rot, dy, left_cut=None, right_cut=None, rl=False, rr=False):
            tl = (xa[0], ty); bl = (xa[2], ty + h); tr = (xb[0], ty); br = (xb[2], ty + h)
            pts = [tl, (xa[1] if left_cut else xa[0], ty + h / 2), bl, br, (xb[1] if right_cut else xb[0], ty + h / 2), tr]
            if not left_cut: pts = [tl, bl, br, (xb[1], ty + h / 2), tr] if right_cut else [tl, bl, br, tr]
            return pts
        a_left, a_right = (x0, x0, x0), (cuts[0][0] - 3, cuts[0][1] - 3, cuts[0][2] - 3)
        b_left, b_right = (cuts[0][0] + 3, cuts[0][1] + 3, cuts[0][2] + 3), (cuts[1][0] - 3, cuts[1][1] - 3, cuts[1][2] - 3)
        c_left, c_right = (cuts[1][0] + 3, cuts[1][1] + 3, cuts[1][2] + 3), (x1, x1, x1)
        def poly(l, r, zig_l, zig_r):
            top, bot = ty, ty + th
            pts = [(l[0], top)] + ([(l[1], ty + th * .5)] if zig_l else []) + [(l[2], bot), (r[2], bot)] + ([(r[1], ty + th * .5)] if zig_r else []) + [(r[0], top)]
            return pts
        parts = [(poly(a_left, a_right, False, True), -1.2, 2), (poly(b_left, b_right, True, True), 2.0, -3), (poly(c_left, c_right, True, False), -2.4, 3)]
        for i, (pts, rot, dy) in enumerate(parts):
            cxm = sum(p[0] for p in pts) / len(pts)
            d = rounded_polygon(pts, [rx * .55 if j in (0, len(pts) - 1) else 1.2 for j in range(len(pts))]) if False else "M" + "L".join(f"{fmt(x)} {fmt(y)}" for x, y in pts) + "Z"
            tf = f'transform="translate(0 {dy}) rotate({rot} {fmt(cxm)} {fmt(ty + th / 2)})"'
            K.append(kl(f'path d="{d}"', ol, kr, " " + tf))
            o.append(f'<g {tf}><path d="{d}" fill="{RED}" stroke="{INK}" stroke-width="{ol}" stroke-linejoin="round"/></g>')
        o.append(f'<g id="shattered-fill" clip-path="url(#shattered-fill-clip)"><rect id="shattered-fill-clip-rect" x="{x0}" y="{ty}" width="{L}" height="{th}" fill="none"/></g>')
    else:
        d = f"M{fmt(x0 + rx)} {ty}H{fmt(x1 - rx)}A{rx} {rx} 0 0 1 {fmt(x1 - rx)} {ty + th}H{fmt(x0 + rx)}A{rx} {rx} 0 0 1 {fmt(x0 + rx)} {ty}Z"
        o.append(f'<defs><clipPath id="{pid}-track"><path d="{d}"/></clipPath><clipPath id="{pid}-fill-clip"><rect id="{pid}-fill-clip-rect" x="{x0}" y="{ty}" width="{fmt(clip_w)}" height="{th}"/></clipPath></defs>')
        K += [kl(f'path d="{d}"', 0, kr, ' transform="translate(3 4)"'), kl(f'path d="{d}"', ol, kr)]
        o.append(f'<path d="{d}" fill="{INK}" transform="translate(3 4)"/>')
        o.append(f'<path d="{d}" fill="{PAPER}"/>')
        if tier == "warn":   # the 20..25 danger zone is hatched whatever the fill is
            hz = "".join(f"M{fmt(x)} {ty + th}L{fmt(x + th)} {ty}" for x in [xt(20) + i * 9 - 4 for i in range(-1, int((xt(25) - xt(20)) / 9) + 3)])
            o.append(f'<g clip-path="url(#{pid}-track)"><rect x="{fmt(xt(20))}" y="{ty}" width="{fmt(xt(25) - xt(20))}" height="{th}" fill="{PANEL}"/>'
                     f'<path d="{hz}" stroke="{INK}" stroke-width="3" opacity=".55" clip-path="inset(0)"/></g>')
        o.append(f'<g id="{pid}-fill" clip-path="url(#{pid}-track)"><g clip-path="url(#{pid}-fill-clip)">'
                 f'<rect x="{x0}" y="{ty}" width="{L}" height="{th}" fill="{COL[tier]}"/>'
                 f'<rect x="{x0}" y="{ty}" width="{L}" height="{fmt(th * .34)}" fill="{LIGHT[tier]}"/>')
        if tier == "warn":
            st = "".join(f"M{fmt(x)} {ty + th}L{fmt(x + th)} {ty}" for x in [x0 + i * 14 for i in range(-2, int(L / 14) + 2)])
            o.append(f'<path d="{st}" stroke="{INK}" stroke-width="5" opacity=".38"/>')
        o.append("</g></g>")
        # fill end cap: ink bar so the level is readable at a glance
        o.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{ol}" stroke-linejoin="round"/>')
        o.append(f'<path d="M{fmt(x0 + clip_w)} {ty}V{ty + th}" stroke="{INK}" stroke-width="{ol * .7}"/>' if tier != "shattered" else "")
    # threshold ticks: 20 runs through the bar, 25 is a short mark above the end cap
    for n in (20, 25):
        x = xt(20) if n == 20 else x1 - 3
        top, bot = ty - 7, (ty + th + 6 if n == 20 else ty - 1)
        K.append(kl(f'path d="M{fmt(x)} {top}V{bot}"', ol * .55, kr))
        o.append(f'<path d="M{fmt(x)} {top}V{bot}" stroke="{INK}" stroke-width="{ol * .55}" stroke-linecap="round"/>')
        if g["labels"]:
            d, _ = text_outline("bungee", str(n), g["nfs"], x + (4 if n == 25 else -2), ty - 12, "middle")
            K.append(kl(f'path d="{d}"', 0, kr))
            o.append(f'<path d="{d}" fill="{INK}"/>')
    return "".join(o)


def tier_svg(tier, size, prefix=""):
    g = GEO[size]
    K = []
    art = track(tier, g, tier, K) + badge(tier, g, K)
    return f'<g id="tier-{tier}"><g id="{tier}-keyline">' + "".join(K) + "</g>" + art + "</g>"


def build(size, tier=None):
    g = GEO[size]
    if tier:
        return svg_wrap(f"<title>Mercy meter {size} - {tier}</title>" + tier_svg(tier, size), g["W"], g["H"])
    gap = 14
    body = "".join(f'<g transform="translate(0 {i * (g["H"] + gap)})">{tier_svg(t, size)}</g>' for i, t in enumerate(TIERS))
    return svg_wrap(f"<title>Mercy meter {size} - tiers sheet</title>" + body, g["W"], 3 * g["H"] + 2 * gap)


def preview():
    from PIL import Image, ImageDraw, ImageFont
    tmp = PREVIEW / "_m"
    tmp.mkdir(exist_ok=True)
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 18)
    BR = "#5A4636"
    im = Image.new("RGB", (1560, 40 + 3 * 175 + 190), PAPER)
    d = ImageDraw.Draw(im)
    for x, t in ((24, "large 360 px, paper"), (410, "large on warung brown"), (796, "large greyscale"), (1180, "mini 2x / 1x paper / 1x brown")):
        d.text((x, 12), t, font=f, fill=INK)

    def get(size, t, w):
        png = tmp / "x.png"
        render_svg(OUT / f"mercy_meter_{size}_{t}.svg", png, width=w)
        return Image.open(png).convert("RGBA")

    for r, t in enumerate(TIERS):
        y = 40 + r * 175
        g = get("large", t, 360)
        for x, bg in ((24, PAPER), (410, BR), (796, PAPER)):
            b = Image.new("RGBA", g.size, bg); b.alpha_composite(g)
            im.paste((b.convert("L").convert("RGB") if x == 796 else b.convert("RGB")), (x, y))
        m2, m1 = get("mini", t, 352), get("mini", t, 176)
        b = Image.new("RGBA", m2.size, PAPER); b.alpha_composite(m2); im.paste(b.convert("RGB"), (1180, y))
        for x, bg in ((1180, PAPER), (1370, BR)):
            b = Image.new("RGBA", m1.size, bg); b.alpha_composite(m1); im.paste(b.convert("RGB"), (x, y + 104))
    y = 40 + 3 * 175 + 4
    d.rectangle([0, y, 1560, y + 180], fill=BR)
    d.text((24, y + 6), "64 px high on WARUNG BROWN (large, mini) and on ink", font=f, fill=PAPER)
    x = 24
    for t in TIERS:
        for size in ("large", "mini"):
            png = tmp / "x.png"
            render_svg(OUT / f"mercy_meter_{size}_{t}.svg", png, height=64)
            g = Image.open(png).convert("RGBA")
            b = Image.new("RGBA", g.size, BR); b.alpha_composite(g); im.paste(b.convert("RGB"), (x, y + 40))
            b = Image.new("RGBA", g.size, INK); b.alpha_composite(g); im.paste(b.convert("RGB"), (x, y + 112))
            x += g.width + 30
    for p in tmp.iterdir():
        p.unlink()
    tmp.rmdir()
    im.save(PREVIEW / "ui_meter.png")


def main():
    OUT.mkdir(exist_ok=True)
    rows = []
    for size in GEO:
        for t in (None,) + TIERS:
            p = OUT / (f"mercy_meter_{size}" + (f"_{t}" if t else "") + ".svg")
            p.write_text(build(size, t))
            rows.append((p.name, p.stat().st_size))
    preview()
    md = ["## UI mercy meter", "", "| File | Bytes | Budget 30000 | Result |", "|---|---:|---|---|"]
    md += [f"| `ui/{n}` | {b} | | {'PASS' if b <= 30000 else 'FAIL'} |" for n, b in rows]
    upsert_section(ROOT / "QA.md", "ui:meter", "\n".join(md))
    print(rows)


if __name__ == "__main__":
    main()
