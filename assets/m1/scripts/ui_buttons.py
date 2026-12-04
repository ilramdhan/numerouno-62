"""ui/btn_ampun_{idle,hover,pressed,disabled,catch}.svg - the MERCY (AMPUN!) call button.

Built from the logo burst. The five states differ without colour:
  idle      jagged burst, ink offset block (6,9), parang ticks under the label
  hover     burst scaled up and lifted, offset block grows (10,15), shine ticks both sides, spark
  pressed   burst pushed down onto its block (no block visible), thick outline, diagonal hatch fill
  disabled  dashed outline, no block, flat (no jag-fill), hollow label, padlock badge
  catch     Bara-red burst with more spikes, ink TANGKAP! on an upright paper rounded-rectangle plate, target badge
The paper die-cut keyline is real geometry (the silhouette paths stroked wider in paper, underneath): no SVG filters.
All text is outlined. viewBox 400x232 (render >= 64 px high). Also writes preview/ui_buttons.png.
Run: .venv/bin/python -I scripts/ui_buttons.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_logo as BL  # noqa: E402
from brand_logo import burst_path, burst_points, parang_ticks, spike_lengths  # noqa: E402
from brandlib import FONTS, PREVIEW, ROOT, fmt, load_palette, mix, render_svg, svg_wrap, text_outline, upsert_section  # noqa: E402

P = load_palette()
INK, PAPER, PANEL, MIST, GOLD = (P["neutrals"][k] for k in ("ink", "paper", "panel", "mist", "gold"))
GOLD_LIGHT, GOLD_DARK = P["accents"]["gold_light"], P["accents"]["gold_dark"]
RED = P["suits"]["red"]["field"]
TICK = BL.TICK
W, H, CX, CY = 400, 232, 200, 112
OUT = ROOT / "ui"


def silhouette(a=152, b=64, n=14, lo=18, hi=34, seed=62, depth=13, grow=0.0, inner_k=.62, boost=((11, 8), (4, 6)), phase=.35, lean=.04, cy=CY, rt=4, rn=7):
    L = spike_lengths(n, lo, hi, seed, boost=boost)
    flip = lambda q: [(x, 2 * cy - y) for x, y in q][::-1]  # noqa: E731
    o = flip(burst_points(CX, cy, a, b, 2.6, L, depth, phase=phase, lean=lean, grow=grow))
    i = flip(burst_points(CX, cy, a, b, 2.6, [l * inner_k for l in L], depth, phase=phase, lean=lean, grow=-16 + grow))
    o, i = o[1:] + o[:1], i[1:] + i[:1]
    return burst_path(o, rt, rn), burst_path(i, 3, 5)


def label(text, size, y, fill=INK, stroke=None, sw=0, x=CX, tracking=.02):
    d, tw = text_outline("bungee", text, size, x, y, "middle", tracking)
    s = ""
    if stroke:
        s = f'<path d="{d}" fill="{stroke}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'
    return s + f'<path d="{d}" fill="{fill}"/>', d


KL = 7   # paper keyline width beyond the ink outline (about 2 px at 64 px high)


def kl(d, sw, tf="", r=KL):
    """Paper keyline as geometry: the same path, filled and stroked in paper, 2r wider than its ink outline."""
    t = f' transform="{tf}"' if tf else ""
    return f'<path d="{d}" fill="{PAPER}" stroke="{PAPER}" stroke-width="{fmt(sw + 2 * r)}" stroke-linejoin="round" stroke-linecap="round"{t}/>'


def kl_circle(x, y, r):
    return f'<circle cx="{fmt(x)}" cy="{fmt(y)}" r="{fmt(r + KL)}" fill="{PAPER}"/>'


def lock_icon(x, y, s, col):
    """Padlock (Lucide-like, own geometry) on a 24 grid, centred at x,y."""
    return (f'<g transform="translate({fmt(x - 12 * s)} {fmt(y - 12 * s)}) scale({s})" fill="none" stroke="{col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'
            f'<rect x="4.5" y="11" width="15" height="10" rx="2.5" fill="{col}"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></g>')


def target_icon(x, y, s, col, bg):
    return (f'<g transform="translate({fmt(x)} {fmt(y)}) scale({s})"><circle r="15" fill="{bg}" stroke="{INK}" stroke-width="4"/>'
            f'<circle r="7" fill="none" stroke="{col}" stroke-width="3.4"/><circle r="2.2" fill="{col}"/>'
            + "".join(f'<path d="M{fmt(math.cos(a) * 8)} {fmt(math.sin(a) * 8)}L{fmt(math.cos(a) * 14.5)} {fmt(math.sin(a) * 14.5)}" stroke="{col}" stroke-width="3.2" stroke-linecap="round"/>'
                      for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2)) + "</g>")


def btn(state):
    o, k = [], []          # artwork, keyline geometry (drawn first)
    if state == "idle":
        outer, inner = silhouette()
        k += [kl(outer, 9, "translate(6 9)"), kl(outer, 9)]
        o.append(f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="9" stroke-linejoin="round" transform="translate(6 9)"/>')
        o.append(f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/>')
        o.append(f'<path d="{inner}" fill="{GOLD_LIGHT}"/>')
        o.append(f'<path d="{parang_ticks(CX, CY + 42, 82, 6, 11, 9, 5.5)}" fill="{TICK}"/>')
        o.append(label("AMPUN!", 52, CY + 19)[0])
    elif state == "hover":
        outer, inner = silhouette(grow=2)
        gtf = f'translate({CX} {CY}) scale(1.03) translate({-CX} {-CY - 3})'
        k.append(f'<g transform="{gtf}">' + kl(outer, 9, "translate(9 13)") + kl(outer, 9) + "</g>")
        o.append(f'<g transform="{gtf}">')
        o.append(f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="9" stroke-linejoin="round" transform="translate(9 13)"/>')
        o.append(f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/>')
        o.append(f'<path d="{inner}" fill="{PAPER}"/>')
        o.append(f'<path d="{parang_ticks(CX, CY + 42, 82, 6, 11, 9, 5.5)}" fill="{TICK}"/>')
        o.append(label("AMPUN!", 52, CY + 19)[0])
        o.append("</g>")
        for sx in (-1, 1):
            for ang in (-158, -135, -112):
                a = math.radians(ang if sx < 0 else 180 - ang)
                bx, by = CX + sx * 138, CY - 70
                td = f"M{fmt(bx + math.cos(a) * 16)} {fmt(by + math.sin(a) * 16)}L{fmt(bx + math.cos(a) * 34)} {fmt(by + math.sin(a) * 34)}"
                k.append(kl(td, 7))
                o.append(f'<path d="{td}" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>')
    elif state == "pressed":
        outer, inner = silhouette(grow=-3)
        k.append(kl(outer, 13, "translate(5 8)"))
        o.append(f'<g transform="translate(5 8)">')
        o.append(f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="13" stroke-linejoin="round"/>')
        o.append(f'<defs><clipPath id="c"><path d="{inner}"/></clipPath></defs>')
        o.append(f'<path d="{inner}" fill="{GOLD}"/>')
        hatch = "".join(f"M{x} 20L{x + 40} 200" for x in range(-20, 440, 17))
        o.append(f'<g clip-path="url(#c)"><path d="{hatch}" stroke="{GOLD_DARK}" stroke-width="5"/></g>')
        o.append(label("AMPUN!", 50, CY + 21, stroke=GOLD, sw=9)[0])
        o.append("</g>")
    elif state == "disabled":
        outer, inner = silhouette(grow=-2)
        k += [kl(outer, 4), kl_circle(CX + 128, CY + 52, 24.5)]
        o.append(f'<path d="{outer}" fill="{PANEL}"/>')
        o.append(f'<path d="{outer}" fill="none" stroke="{INK}" stroke-width="4" stroke-linejoin="round" stroke-dasharray="16 11"/>')
        d, _ = text_outline("bungee", "AMPUN!", 52, CX, CY + 19, "middle", .02)
        o.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>')
        o.append(f'<circle cx="{CX + 128}" cy="{CY + 52}" r="22" fill="{PAPER}" stroke="{INK}" stroke-width="5"/>')
        o.append(lock_icon(CX + 128, CY + 52, 1.0, INK))
    elif state == "catch":
        # No oval, no white-on-red lettering: jagged Bara burst, ink label on an upright paper plate (rounded rectangle).
        cy = 120
        outer, inner = silhouette(a=142, b=50, n=18, lo=22, hi=34, seed=31, depth=15, boost=((2, 10), (9, 8)), phase=.1, lean=-.06, cy=cy)
        k += [kl(outer, 9, "translate(6 9)"), kl(outer, 9), kl_circle(CX, 24, 17)]
        o.append(f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="9" stroke-linejoin="round" transform="translate(6 9)"/>')
        o.append(f'<path d="{outer}" fill="{RED}" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/>')
        o.append(f'<path d="{inner}" fill="{P["suits"]["red"]["gradient"]["from"]}"/>')
        pw, ph = 244, 62
        px, py = CX - pw / 2, cy - ph / 2
        o.append(f'<rect x="{fmt(px + 4)}" y="{fmt(py + 6)}" width="{pw}" height="{ph}" rx="13" fill="{INK}" stroke="{INK}" stroke-width="6"/>')
        o.append(f'<rect x="{fmt(px)}" y="{fmt(py)}" width="{pw}" height="{ph}" rx="13" fill="{PAPER}" stroke="{INK}" stroke-width="6"/>')
        o.append(f'<path d="{parang_ticks(CX, cy + 22, 86, 0, 11, 6, 4.5)}" fill="{TICK}"/>')
        o.append(label("TANGKAP!", 37, cy + 10)[0])
        o.append(target_icon(CX, 24, 1.0, INK, PAPER))
    return svg_wrap(f'<title>ampun button - {state}</title>' + "".join(k) + "".join(o), W, H)


STATES = ("idle", "hover", "pressed", "disabled", "catch")


def preview():
    from PIL import Image, ImageDraw, ImageFont
    tmp = PREVIEW / "_btn"
    tmp.mkdir(exist_ok=True)
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 18)
    BR = "#5A4636"
    colw = 400 * 160 // 232 + 40
    rows = [("160 px paper", 160, PAPER), ("96 px paper", 96, PAPER), ("64 px paper", 64, PAPER),
            ("64 px WARUNG BROWN", 64, BR), ("64 px ink", 64, INK), ("96 px brown", 96, BR), ("160 px greyscale", 160, "gray")]
    Wp = 170 + colw * 5
    Hh = 50 + sum(h + 26 for _, h, _ in rows)
    im = Image.new("RGB", (Wp, Hh), PAPER)
    d = ImageDraw.Draw(im)
    for i, st in enumerate(STATES):
        d.text((170 + i * colw, 14), st, font=f, fill=INK)
    y = 44
    for lab, h, bg in rows:
        grey = bg == "gray"
        bgc = PAPER if grey else bg
        d.rectangle([0, y - 8, Wp, y + h + 8], fill=bgc)
        d.text((16, y + h // 2 - 10), lab, font=f, fill=PAPER if bgc in (BR, INK) else INK)
        for i, st in enumerate(STATES):
            png = tmp / "x.png"
            render_svg(OUT / f"btn_ampun_{st}.svg", png, height=h)
            g = Image.open(png).convert("RGBA")
            b = Image.new("RGBA", g.size, bgc); b.alpha_composite(g)
            b = b.convert("L").convert("RGB") if grey else b.convert("RGB")
            im.paste(b, (170 + i * colw, y))
        y += h + 26
    for p in tmp.iterdir():
        p.unlink()
    tmp.rmdir()
    im.save(PREVIEW / "ui_buttons.png")


def main():
    OUT.mkdir(exist_ok=True)
    rows = []
    for s in STATES:
        p = OUT / f"btn_ampun_{s}.svg"
        p.write_text(btn(s))
        rows.append((p.name, p.stat().st_size))
    preview()
    md = ["## UI buttons", "", "| File | Bytes | Budget 30000 | Result |", "|---|---:|---|---|"]
    md += [f"| `ui/{n}` | {b} | | {'PASS' if b <= 30000 else 'FAIL'} |" for n, b in rows]
    upsert_section(ROOT / "QA.md", "ui:buttons", "\n".join(md))
    print(rows)


if __name__ == "__main__":
    main()
