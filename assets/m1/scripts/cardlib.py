"""Card art library for the NumeroUno +62 M1 pack: icons, stamps, card faces, coins, back.

Everything is generated SVG with text converted to outlines. Reusable API (UI phase: mode tiles,
legend sheets):

    all_cards()                 -> ordered list of {key, type, color, variant} (97 atlas cells)
    face_svg(key)               -> full standalone SVG string of one face (312 x 440 viewBox)
    face_body(key)              -> (defs, body) fragments, ids prefixed, for composing into a bigger SVG
    face_png(key, width)        -> PIL RGBA image (cached under cards/.cache/)
    ICONS[name](**kw)           -> icon "groups" in a 100 x 100 box; place() / render() draw them
    place(groups, cx, cy, size, col, o_px) / place_mono(groups, cx, cy, size, colour, bg)
    stamp(value, cx, cy, k=1.0) -> the +2/+4/+6/+8/+10 escalation stamp at (cx, cy)
    corner_index(rows, wild=False) and index_rows(card) -> the corner index block
    coin_face(kind, cx, cy, r)  -> coin art (mercy / nomercy)

Icons are lists of groups; a group is drawn in two passes (ink expanded by the outline width, then
the colour fills), so touching parts merge into one outlined silhouette.
"""
from __future__ import annotations

import math
import re
import sys
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import (ROOT, _font, fmt, glyph_path, glyph_runs, load_palette, mix, pinwheel_parts,  # noqa: E402
                      render_svg, rounded_polygon, scale_lightness, shift_lch, svg_wrap, text_outline)
from brand_logo import burst_path, burst_points, spike_lengths  # noqa: E402

P = load_palette()
INK, PAPER, PANEL = P["neutrals"]["ink"], P["neutrals"]["paper"], P["neutrals"]["panel"]
GOLD, DANGER = P["neutrals"]["gold"], P["neutrals"]["danger_fill"]
GOLD_LIGHT, GOLD_DARK, INK_SOFT = P["accents"]["gold_light"], P["accents"]["gold_dark"], P["accents"]["ink_soft"]
AMBER, AMBER_DEEP, AMBER_LIGHT = "#F4A63A", "#E5822B", "#FBD27C"
BACK = P["back"]["field"]
SUITS = ["red", "yellow", "green", "blue"]
FIELD = {s: P["suits"][s]["field"] for s in SUITS}
EDGE = {s: P["suits"][s]["edge"] for s in SUITS}
GLYPH = {"red": "suit_bara", "yellow": "suit_kunyit", "green": "suit_daun", "blue": "suit_laut"}
W, H, RAD = 312, 440, 22           # face art; the atlas cell adds a 4 px gutter
CX, CY, HD = 156, 220, 138         # wajik medallion: centre and half diagonal
CARDS = ROOT / "cards"
CACHE = CARDS / ".cache"
GS = 36.0                          # corner suit glyph size
DIGIT_EM = 0.615                   # Baloo 2 ExtraBold digit height / em


# ----------------------------------------------------------------------------- geometry
def xf(s=1.0, rot=0.0, tx=0.0, ty=0.0):
    """Point transform: scale, rotate (degrees, clockwise in y-down), translate."""
    c, sn = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return lambda p: (tx + s * (p[0] * c - p[1] * sn), ty + s * (p[0] * sn + p[1] * c))


ID = xf()


def line(*pts):
    return "M" + "L".join(f"{fmt(x)} {fmt(y)}" for x, y in pts)


def circ(cx, cy, r):
    return (f"M{fmt(cx - r)} {fmt(cy)}A{fmt(r)} {fmt(r)} 0 1 1 {fmt(cx + r)} {fmt(cy)}"
            f"A{fmt(r)} {fmt(r)} 0 1 1 {fmt(cx - r)} {fmt(cy)}Z")


def rr(cx, cy, w, h):
    return [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]


def dia(cx, cy, a, b=None):
    b = a if b is None else b
    return [(cx - a, cy), (cx, cy - b), (cx + a, cy), (cx, cy + b)]


def poly(pts, r=0.0, f=ID):
    return rounded_polygon([f(p) for p in pts], r)


def star(cx, cy, n, r_out, r_in, rot=-90.0):
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + 180.0 * i / n)
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def scale_path(d, s, tx=0.0, ty=0.0):
    """Uniform scale + translate of absolute M/L/Q/A/Z path data (the brand glyph paths)."""
    tok = re.findall(r"[MLQAZ]|-?\d*\.?\d+(?:e-?\d+)?", d)
    out, i = [], 0
    while i < len(tok):
        c = tok[i]
        i += 1
        if c == "Z":
            out.append("Z")
        elif c == "A":
            v = [float(t) for t in tok[i:i + 7]]
            i += 7
            out.append(f"A{fmt(v[0] * s)} {fmt(v[1] * s)} {fmt(v[2])} {int(v[3])} {int(v[4])} "
                       f"{fmt(v[5] * s + tx)} {fmt(v[6] * s + ty)}")
        else:
            n = {"M": 2, "L": 2, "Q": 4}[c]
            v = [float(t) for t in tok[i:i + n]]
            i += n
            out.append(c + " ".join(fmt(x * s + (tx if k % 2 == 0 else ty)) for k, x in enumerate(v)))
    return "".join(out)


def suit_d(color, cx, cy, size):
    """Suit glyph path centred at (cx, cy) in a `size` box."""
    return scale_path(glyph_path(GLYPH[color]), size / 24, cx - size / 2, cy - size / 2)


# ----------------------------------------------------------------------------- text
@lru_cache(maxsize=None)
def _gb(font, ch):
    from fontTools.pens.boundsPen import BoundsPen
    f, gs, cmap, upm = _font(font)
    bp = BoundsPen(gs)
    gs[cmap[ord(ch)]].draw(bp)
    return bp.bounds, upm


def text_c(font, text, hpx, cx, cy, tracking=0.0, maxw=None, em=DIGIT_EM):
    """Outlined text optically centred on (cx, cy): ink box centred horizontally, digit height
    centred vertically. `hpx` = digit/cap height in px. Returns (path_d, ink_width, height)."""
    size = hpx / em
    for _ in range(2):
        runs, _w = glyph_runs(font, text, size, tracking)
        (b0, upm), (b1, _) = _gb(font, text[0]), _gb(font, text[-1])
        x0 = runs[0]["x"] + b0[0] * size / upm
        x1 = runs[-1]["x"] + b1[2] * size / upm
        if maxw and x1 - x0 > maxw:
            size *= maxw / (x1 - x0)
            continue
        break
    h = size * em
    d, _ = text_outline(font, text, size, cx - (x0 + x1) / 2, cy + h / 2, "start", tracking)
    return d, x1 - x0, h


# ----------------------------------------------------------------------------- icon renderer
def _col(col, key):
    return key if key.startswith("#") or key.startswith("url") else col[key]


def render(groups, col, o=3.5, mono=None, bg=None):
    """Draw icon groups. Items: ('F', d, colour) filled, ('S', d, colour, width) stroked,
    ('P', d, colour) plain fill detail, ('L', d, colour, width) plain stroke detail (no outline).
    mono: single colour silhouette; details and separations are drawn in `bg`."""
    out = []
    oc = bg if mono else INK
    for g in groups:
        for it in g:
            if it[0] == "F" and o > 0:
                out.append(f'<path d="{it[1]}" fill="{oc}" stroke="{oc}" stroke-width="{fmt(2 * o)}" stroke-linejoin="round"/>')
            elif it[0] == "S" and o > 0:
                out.append(f'<path d="{it[1]}" fill="none" stroke="{oc}" stroke-width="{fmt(it[3] + 2 * o)}" '
                           'stroke-linecap="round" stroke-linejoin="round"/>')
        for it in g:
            k = it[0]
            if mono:
                c = bg if (k in "PL" or it[2] == "paper_detail") else mono
            else:
                c = _col(col, it[2])
            if k in "FP":
                out.append(f'<path d="{it[1]}" fill="{c}"/>')
            else:
                out.append(f'<path d="{it[1]}" fill="none" stroke="{c}" stroke-width="{fmt(it[3])}" '
                           'stroke-linecap="round" stroke-linejoin="round"/>')
    return "".join(out)


def place(groups, cx, cy, size, col, o_px=4.5):
    """Icon (100-box) centred at (cx, cy), `size` px across, with an o_px ink outline."""
    k = size / 100
    return (f'<g transform="translate({fmt(cx - size / 2)} {fmt(cy - size / 2)}) scale({fmt(k, 4)})">'
            f'{render(groups, col, o_px / k)}</g>')


def place_mono(groups, cx, cy, size, colour, bg, sep_px=1.6):
    k = size / 100
    return (f'<g transform="translate({fmt(cx - size / 2)} {fmt(cy - size / 2)}) scale({fmt(k, 4)})">'
            f'{render(groups, {}, sep_px / k, mono=colour, bg=bg)}</g>')


# ----------------------------------------------------------------------------- icon parts
def palm_items(f, s=1.0, main="main", splay=0.0):
    """Chunky stop-palm: four finger capsules, thumb, rounded palm. Local origin = palm centre."""
    g = []
    xs, lens = (-18.6, -6.2, 6.2, 18.6), (37, 46, 44, 33)
    for i, (x, ln) in enumerate(zip(xs, lens)):
        a = math.radians(splay * (i - 1.5) * 11)
        bx = x * (1 - 0.12 * splay)
        g.append(("S", line(f((bx, 10)), f((bx + ln * math.sin(a), 10 - ln * math.cos(a)))), main, 9.6 * s))
    g.append(("S", line(f((-19, 17)), f((-34 - 3 * splay, 0))), main, 10.5 * s))
    g.append(("F", poly(rr(0, 15, 47, 38), 13 * s, f), main))
    return g


def card_items(f, s=1.0, fill="main"):
    return [("F", poly(rr(0, 0, 30, 42), 5 * s, f), fill), ("P", poly(dia(0, 0, 8.5), 1.5 * s, f), "paper")]


def arrow_head(tip, direction, length, half, f=ID, r=3.0):
    ux, uy = direction
    n = math.hypot(ux, uy)
    ux, uy = ux / n, uy / n
    b = (tip[0] - ux * length, tip[1] - uy * length)
    return poly([(b[0] - uy * half, b[1] + ux * half), tip, (b[0] + uy * half, b[1] - ux * half)], r, f), b


def arc_arrow(cx, cy, r, a0, a1, w, main="main", head=1.0):
    """Clockwise arc from angle a0 to a1 (degrees, y-down) ending in an arrowhead."""
    p = lambda a: (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
    hl = w * 1.45 * head
    a_end = a1 - math.degrees(hl / r) * 0.85
    s, e = p(a0), p(a_end)
    large = 1 if (a_end - a0) % 360 > 180 else 0
    d = f"M{fmt(s[0])} {fmt(s[1])}A{r} {r} 0 {large} 1 {fmt(e[0])} {fmt(e[1])}"
    t = (-math.sin(math.radians(a_end)), math.cos(math.radians(a_end)))
    tip = (e[0] + t[0] * hl, e[1] + t[1] * hl)
    hd, _ = arrow_head(tip, t, hl, w * 1.25 * head)
    return [("S", d, main, w), ("F", hd, main)]


def bend_arrow(f, w, V, main="main"):
    """Half of the diamond loop: shaft left tip -> top tip, bend, head pointing down-right."""
    L, T = (-V, 0), (0, -V)
    u = (math.sqrt(0.5), math.sqrt(0.5))
    edge = V * math.sqrt(2)
    a = (T[0] + u[0] * edge * 0.50, T[1] + u[1] * edge * 0.50)
    tip = (T[0] + u[0] * edge * 1.04, T[1] + u[1] * edge * 1.04)
    tail = (L[0] + (T[0] - L[0]) * 0.36, L[1] + (T[1] - L[1]) * 0.36)       # leaves a clear gap behind the other head
    hd, _ = arrow_head(tip, u, math.dist(a, tip), w * 1.55, f)
    return [("S", line(f(tail), f(T), f(a)), main, w), ("F", hd, main)]


def spark_d(cx, cy, r):
    return poly(star(cx, cy, 4, r, r * 0.34), r * 0.08)


# ----------------------------------------------------------------------------- icons (100 x 100 box)
def ic_palm(main="main"):
    return [palm_items(xf(1.12, 0, 56, 55), 1.12, main)]


def ic_skip_plain(w=12.0, r=35.0, main="main"):
    k = r * math.sqrt(0.5)
    return [[("S", circ(50, 50, r), main, w), ("S", line((50 - k, 50 - k), (50 + k, 50 + k)), main, w)]]


def ic_skip():
    """Slashed circle over a stop-palm: the slashed ring is the dominant read."""
    return [palm_items(xf(0.66, 0, 53.5, 52), 0.66, "tint")] + ic_skip_plain(11.5, 37.5)


def ic_skip_x(w=11.0, r=36.0, main="main"):
    """Corner mark for skip-all: solid disc with a knocked-out cross (unlike the open slashed ring of skip)."""
    k = r * 0.42
    return [[("F", poly(star(50, 50, 4, (r + w / 2 + 3) / math.cos(math.pi / 8), r + w / 2 + 3, 22.5), 4), main), ("L", line((50 - k, 50 - k), (50 + k, 50 + k)), "paper", w),
             ("L", line((50 + k, 50 - k), (50 - k, 50 + k)), "paper", w)]]


def ic_skip_all():
    """Three stop-palms fanning outward."""
    return [palm_items(xf(0.62, -34, 25, 62), 0.62, "tint"), palm_items(xf(0.62, 34, 79, 62), 0.62, "tint"),
            palm_items(xf(0.78, 0, 54.5, 47), 0.78, "main")]


def ic_skip_two(main="main"):
    a = [[(k, scale_path(d, 0.62, 2, 0), *rest[:1], *(v * 0.62 for v in rest[1:])) for k, d, *rest in g]
         for g in ic_skip_plain(14, 34, main)]
    b = [[(k, scale_path(d, 0.62, 36, 38), *rest[:1], *(v * 0.62 for v in rest[1:])) for k, d, *rest in g]
         for g in ic_skip_plain(14, 34, main)]
    return a + b


def ic_reverse(w=10.5, V=35.0, main="main"):
    """Two arrows chasing each other clockwise round a diamond loop."""
    return [bend_arrow(xf(1, 0, 50, 50), w, V, main) + bend_arrow(xf(1, 180, 50, 50), w, V, main)]


def ic_swap(w=12.0, main="main"):
    h1, b1 = arrow_head((88, 35), (1, 0), 22, 17)
    h2, b2 = arrow_head((12, 67), (-1, 0), 22, 17)
    return [[("S", line((20, 35), b1), main, w), ("F", h1, main)], [("S", line((80, 67), b2), main, w), ("F", h2, main)]]


def ic_loop(w=12.0, main="main"):
    return [arc_arrow(50, 52, 29, -35, 245, w, main)]


def ic_rotate(w=11.0, main="main"):
    return [arc_arrow(50, 50, 32, -75, 75, w, main), arc_arrow(50, 50, 32, 105, 255, w, main)]


def ic_draw(n=2, fills=("main", "main", "main")):
    """n fanned mini cards."""
    gs = []
    for i in range(n):
        ang = (i - (n - 1) / 2) * (24 if n == 2 else 21)
        f = xf(1.42, ang, 50 + 62 * math.sin(math.radians(ang)), 112 - 62 * math.cos(math.radians(ang)))
        gs.append(card_items(f, 1.42, fills[i]))
    return gs


def ic_card(fill="main"):
    return [card_items(xf(1.9, 8, 50, 50), 1.9, fill)]


def ic_tray(w=11.0, main="main"):
    h, b = arrow_head((50, 62), (0, 1), 23, 18)
    return [[("S", line((14, 56), (23, 86), (77, 86), (86, 56)), main, w), ("S", line((50, 12), b), main, w),
             ("F", h, main)]]


def _tray_box(main="ink"):
    h, b = arrow_head((50, 88), (0, 1), 12, 11, r=2)
    return [("F", poly([(8, 60), (92, 60), (82, 94), (18, 94)], 6), main),
            ("P", poly([(45, 66), (55, 66), (55, 77), (45, 77)], 1), "paper"), ("P", h, "paper")]


def ic_discard_all(fills=("main", "main", "main")):
    """Three cards tumbling into a tray marked with a down arrow."""
    gs = [card_items(xf(0.98, a, x, y), 0.98, c) for (a, x, y), c in
          zip(((-27, 24, 40), (5, 50, 30), (30, 76, 41)), fills)]
    return gs + [_tray_box()]


def ic_pinwheel(k=1.0):
    parts = pinwheel_parts()
    s = 100 / 24 * k
    t = 50 - 12 * s
    return [[("F", scale_path(parts[c], s, t, t), c)] for c in SUITS]


def ic_wild_discard():
    """Pinwheel dropping into the tray."""
    pin = [[(k, scale_path(d, 0.56, 22, 0), c) for k, d, c in g] for g in ic_pinwheel()]
    return pin + [_tray_box()]


def ic_rev_pinwheel(main="main"):
    """Chasing arrows around the pinwheel (wild reverse + draw)."""
    pin = [[(k, scale_path(d, 0.40, 30, 30), c) for k, d, c in g] for g in ic_pinwheel()]
    return ic_reverse(10.5, 38, main) + pin


def ic_roulette():
    """Spinner wheel: eight wedges in the four suit colours, hub, pointer."""
    cx, cy, r = 50, 56, 38
    wedges, spokes = [], []
    for i in range(8):
        a0, a1 = math.radians(i * 45 - 90), math.radians(i * 45 - 45)
        p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0))
        p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1))
        wedges.append(("F", f"M{cx} {cy}L{fmt(p0[0])} {fmt(p0[1])}A{r} {r} 0 0 1 {fmt(p1[0])} {fmt(p1[1])}Z", SUITS[i % 4]))
        spokes.append(("L", line((cx, cy), p0), "ink", 2.6))
    return [wedges + spokes, [("F", circ(cx, cy, 8.5), "paper")],
            [("F", poly([(36, 2), (64, 2), (50, 31)], 4), "ink")]]


def ic_burst(n=12, main="gold"):
    return [[("F", poly(star(50, 50, n, 46, 27, -90 + 180 / n), 2.5), main)]]


def ic_final():
    """Fanned open hand over a burst of rays (threat tier)."""
    return [[("F", poly(star(50, 50, 14, 49, 31, -90), 2.5), "amber")], [("P", circ(50, 50, 27), "amber_light")],
            palm_items(xf(0.80, 0, 54, 52), 0.80, "danger", splay=1.0)]


def ic_hourglass():
    glass = "M30 14L70 14L70 28Q70 41 55 50Q70 59 70 72L70 86L30 86L30 72Q30 59 45 50Q30 41 30 28Z"
    return [[("F", glass, "glass"),
             ("P", "M36 28L64 28Q62 39 50 46Q38 39 36 28Z", "amber"),
             ("P", "M35 86Q37 70 50 66Q63 70 65 86Z", "amber"),
             ("L", line((50, 46), (50, 68)), "amber", 3.2)],
            [("S", line((24, 12), (76, 12)), "main", 9), ("S", line((24, 88), (76, 88)), "main", 9)],
            [("F", spark_d(84, 26, 11), "amber")], [("F", spark_d(15, 36, 7.5), "amber")]]


def ic_crosshair(w=8.0, main="main"):
    g = [("S", circ(50, 50, 30), main, w)]
    for a in range(0, 360, 90):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        g.append(("S", line((50 + 19 * c, 50 + 19 * s), (50 + 44 * c, 50 + 44 * s)), main, w))
    g.append(("F", circ(50, 50, 5.5), main))
    return [g]


def ic_target_draw2(fills=("main", "main")):
    cross = [[(k, scale_path(d, 0.84, 8, 4), *rest[:1], *(v * 0.84 for v in rest[1:])) for k, d, *rest in g]
             for g in ic_crosshair(8.5, "accent")]
    return ic_draw(2, fills) + cross


def ic_swap_hands(fills=("red", "blue")):
    """Two hands offering a card each, swap arrows between them."""
    gs = [palm_items(xf(0.46, 0, 24, 82), 0.46, "tint"), card_items(xf(0.95, -9, 23, 58), 0.95, fills[0]),
          palm_items(xf(0.46, 0, 82, 82), 0.46, "tint"), card_items(xf(0.95, 9, 77, 58), 0.95, fills[1])]
    h1, b1 = arrow_head((84, 11), (1, 0), 14, 11, r=2)
    h2, b2 = arrow_head((16, 28), (-1, 0), 14, 11, r=2)
    return gs + [[("S", line((22, 11), b1), "accent", 7.5), ("F", h1, "accent")],
                 [("S", line((78, 28), b2), "accent", 7.5), ("F", h2, "accent")]]


def ic_flame():
    outer = "M50 6C62 24 82 38 82 62C82 81 67 94 50 94C33 94 18 81 18 62C18 50 24 41 31 33C33 44 39 48 43 44C48 35 44 20 50 6Z"
    inner = "M50 46C57 56 64 62 64 73C64 82 58 88 50 88C42 88 36 82 36 73C36 62 44 57 50 46Z"
    return [[("F", outer, "flame")], [("P", inner, "flame_core")]]


def ic_arrow_down(w=13.0, main="main"):
    h, b = arrow_head((50, 90), (0, 1), 30, 25)
    return [[("S", line((50, 12), b), main, w), ("F", h, main)]]


def ic_spark(main="amber"):
    return [[("F", spark_d(50, 50, 44), main)]]


ICONS = {
    "palm": ic_palm, "skip": ic_skip, "skip_plain": ic_skip_plain, "skip_x": ic_skip_x, "skip_all": ic_skip_all,
    "skip_two": ic_skip_two, "reverse": ic_reverse, "swap": ic_swap, "loop": ic_loop, "rotate": ic_rotate,
    "draw2": lambda **k: ic_draw(2, **k), "draw4": lambda **k: ic_draw(3, **k), "card": ic_card, "tray": ic_tray,
    "discard_all": ic_discard_all, "pinwheel": ic_pinwheel, "wild_discard": ic_wild_discard,
    "rev_pinwheel": ic_rev_pinwheel, "roulette": ic_roulette, "burst": ic_burst, "final_attack": ic_final,
    "hourglass": ic_hourglass, "crosshair": ic_crosshair, "target_draw2": ic_target_draw2,
    "swap_hands": ic_swap_hands, "flame": ic_flame, "arrow_down": ic_arrow_down, "spark": ic_spark,
}


def colours(main, tint=None, **kw):
    """Colour roles for the icon renderer."""
    c = {"main": main, "tint": tint or mix(main, PAPER, 0.62), "paper": PAPER, "ink": INK, "gold": GOLD,
         "amber": AMBER, "amber_light": AMBER_LIGHT, "danger": DANGER, "glass": PANEL, "accent": INK,
         "flame": FIELD["red"], "flame_core": FIELD["yellow"], **FIELD}
    c.update(kw)
    return c


# ----------------------------------------------------------------------------- stamps
STAMP = {2: (1.00, 8), 4: (1.15, 10), 6: (1.30, 12), 8: (1.45, 14), 10: (1.60, 16)}
STAMP_R = 74.0   # outer radius at scale 1.00


def stamp(value, cx, cy, k=1.0, uid="s"):
    """Draw-penalty stamp: jagged burst + "+N". Escalates by scale, point count and warmth."""
    sc, n = STAMP[value]
    sc *= k
    lens = spike_lengths(n, 14, 22, seed=value * 7 + 1)
    ba, bb = 52.0, 43.0
    pts = burst_points(0, 0, ba, bb, 2.3, lens, 5.5, phase=0.5)
    d = burst_path(pts, 2.5, 4.0)
    gid = f"{uid}g{value}"
    defs, out = "", []
    if value >= 8:
        top, bot = (GOLD_LIGHT, AMBER) if value == 8 else (AMBER_LIGHT, AMBER_DEEP)
        defs += (f'<linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.15" stop-color="{top}"/>'
                 f'<stop offset="1" stop-color="{bot}"/></linearGradient>')
    if value == 10:
        defs += (f'<radialGradient id="{gid}h"><stop offset="0.45" stop-color="{AMBER}" stop-opacity="0.75"/>'
                 f'<stop offset="1" stop-color="{AMBER}" stop-opacity="0"/></radialGradient>')
        out.append(f'<circle r="106" fill="url(#{gid}h)"/>')
    fill = {2: PAPER, 4: GOLD_LIGHT, 6: GOLD, 8: f"url(#{gid})", 10: f"url(#{gid})"}[value]
    out.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>')
    if value == 6:
        inner = burst_path(burst_points(0, 0, ba, bb, 2.3, lens, 5.5, phase=0.5, grow=-5.5), 2, 3)
        out.append(f'<path d="{d}" fill="{AMBER}"/><path d="{inner}" fill="{fill}"/>')
    else:
        out.append(f'<path d="{d}" fill="{fill}"/>')
    if value == 10:      # cracked edge: short ink cracks running in from the notches
        for i in [j for j in range(1, len(pts), 2) if abs(pts[j][1]) > 30][::2]:
            x, y = pts[i]
            r = math.hypot(x, y)
            ux, uy = x / r, y / r
            a, b = (x - ux * 7 - uy * 4, y - uy * 7 + ux * 4), (x - ux * 12 + uy * 2, y - uy * 12 - ux * 2)
            out.append(f'<path d="{line((x, y), a, b)}" fill="none" stroke="{INK}" stroke-width="2.4" '
                       'stroke-linecap="round" stroke-linejoin="round"/>')
    td, _, _ = text_c("baloo800", f"+{value}", 44, 0, 1, tracking=-0.035, maxw=80)
    out.append(f'<path d="{td}" fill="{INK}"/>')
    if value >= 8:
        for sx, sy, r in ((60, -44, 12), (-64, 36, 9)) if value == 8 else ((64, -46, 11), (-68, 34, 9), (-54, -52, 7)):
            sd = spark_d(sx, sy, r)
            out.append(f'<path d="{sd}" fill="{INK}" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
                       f'<path d="{sd}" fill="{AMBER_LIGHT}"/>')
    return defs, f'<g transform="translate({fmt(cx)} {fmt(cy)}) scale({fmt(sc, 3)})">{"".join(out)}</g>'


# ----------------------------------------------------------------------------- card catalogue
SUITED = [f"n{i}" for i in range(11)] + ["skip", "reverse", "draw2", "draw4", "skipAll", "discardAll"]
VARIANTS = [("n7", "swap"), ("n0", "rotate")]
WILDS = ["wild", "wildDraw4", "wildRevDraw4", "wildDraw6", "wildDraw10", "wildRoulette", "wildDiscardAll",
         "wildRevDraw8", "wildFinalAttack", "wildSuddenDeath", "awWild", "awReverse", "awSkip", "awSkipTwo",
         "awDraw2", "awDraw4", "awTargetDraw2", "awSwap"]
COINS = ["coinNoMercy", "coinMercy"]
THREAT = ("wildFinalAttack", "wildSuddenDeath")


def all_cards():
    """The 97 atlas cells in atlas order (row-major): 4 suits x 19, 18 wilds, 2 coins, back."""
    out = []
    for c in SUITS:
        out += [dict(key=f"{t}_{c}", type=t, color=c, variant=None) for t in SUITED]
        out += [dict(key=f"{t}_{c}_{v}", type=t, color=c, variant=v) for t, v in VARIANTS]
    out += [dict(key=t, type=t, color=None, variant=None) for t in WILDS + COINS]
    out.append(dict(key="back", type="back", color=None, variant=None))
    return out


CARD = {c["key"]: c for c in all_cards()}


# ----------------------------------------------------------------------------- corner index
def index_rows(card):
    """Corner index content for a card: rows of ('text', s) | ('icon', groups) | ('bar',) | ('row', [...])."""
    t, v, c = card["type"], card["variant"], card["color"]
    wild = c is None
    if t in COINS:
        return [("icon", ic_flame(), 50), ("text", "×2", 30)] if t == "coinNoMercy" else [("icon", ic_palm(), 50), ("text", "7", 30)]
    tail = [("row", [("pin",)])] if t.startswith("wild") else [("row", [("four",)])] if wild else None
    if not wild:
        tail = [("row", [("suit", c)])]
    if t.startswith("n"):
        n = t[1:]
        rows = [("text", n)]
        if n in "69":
            rows.append(("bar",))
        mod = {"swap": ic_swap(15), "rotate": ic_rotate(15)}.get(v) or (ic_loop(16) if n == "10" else None)
        return rows + ([("row", [("suit", c), ("mod", mod)])] if mod else tail)
    m = re.search(r"[Dd]raw(\d+)$", t)
    if t in ("wild", "awWild"):
        return [("pinbig",)] + (tail if t == "awWild" else [])
    if t == "awTargetDraw2":
        return [("icon", ic_crosshair(11))] + tail
    if m and "Rev" in t:
        return [("icon", ic_reverse(12.5), 40), ("text", "+" + m.group(1), 36)] + tail
    if m:
        return [("text", "+" + m.group(1))] + tail
    icon = {"skip": ic_skip_plain(14), "awSkip": ic_skip_plain(14), "reverse": ic_reverse(12.5), "awReverse": ic_reverse(12.5),
            "skipAll": ic_skip_x(13), "discardAll": ic_tray(13), "wildDiscardAll": ic_tray(13),
            "wildRoulette": ic_roulette(), "wildFinalAttack": ic_burst(10), "wildSuddenDeath": ic_hourglass(),
            "awSkipTwo": ic_skip_two(), "awSwap": ic_swap(15)}[t]
    return [("icon", icon)] + tail


def corner_index(rows, wild=False, chip_stroke=None, x0=9.0, y0=9.0, aw=False):
    """Top-left corner index block. Suited cards: ink on a rounded paper chip; wilds: paper on the field."""
    col, bg = (PAPER, INK) if wild else (INK, PAPER)
    pad, gap, maxw = 8.0, 5.0, 75.0
    items = []                                   # (w, h, draw(cx, y))
    for r in rows:
        k = r[0]
        if k == "text":
            hpx = r[2] if len(r) > 2 else 54
            d, w, h = text_c("baloo800", r[1], hpx, 0, 0, tracking=-0.035, maxw=maxw)
            items.append((w, h, lambda cx, y, d=d, h=h: f'<path transform="translate({fmt(cx)} {fmt(y + h / 2)})" d="{d}" fill="{col}"/>'))
        elif k == "icon":
            s = r[2] if len(r) > 2 else 54
            items.append((s * 0.94, s * 0.94, lambda cx, y, g=r[1], s=s: place_mono(g, cx, y + s * 0.47, s * 1.12, col, bg)))
        elif k == "pinbig":
            items.append((62, 62, lambda cx, y: place(ic_pinwheel(), cx, y + 31, 68, colours(INK), 0)))
        elif k == "bar":
            items.append((30, 5.5, lambda cx, y: f'<rect x="{fmt(cx - 15)}" y="{fmt(y)}" width="30" height="5.5" rx="2.75" fill="{col}"/>'))
        elif k == "row":
            els = []
            for e in r[1]:
                if e[0] == "suit":
                    els.append((GS, lambda x, y, c=e[1]: f'<path d="{suit_d(c, x + GS / 2, y + GS / 2, GS)}" fill="{col}"/>'))
                elif e[0] == "mod":
                    els.append((24, lambda x, y, g=e[1]: place_mono(g, x + 12, y + 11, 27, col, bg)))
                elif e[0] == "pin":
                    els.append((30, lambda x, y: place(ic_pinwheel(), x + 15, y + 13, 34, colours(INK), 0)))
                elif e[0] == "four":
                    els.append((50, lambda x, y: "".join(
                        f'<path d="{suit_d(c, x + 6 + i * 12.7, y + 11, 11.5)}" fill="{FIELD[c]}"/>' for i, c in enumerate(SUITS))))
            tw = sum(e[0] for e in els) + 5 * (len(els) - 1)

            def draw(cx, y, els=els, tw=tw):
                x, o = cx - tw / 2, []
                for w_, fn in els:
                    o.append(fn(x, y))
                    x += w_ + 5
                return "".join(o)
            items.append((tw, GS if any(e[0] == "suit" for e in r[1]) else 22, draw))
    cw = max(max(i[0] for i in items), 38.0)
    ch = sum(i[1] for i in items) + gap * (len(items) - 1)
    out = []
    if not wild:
        st = f' stroke="{chip_stroke}" stroke-width="2"' if chip_stroke else ""
        out.append(f'<rect x="{fmt(x0)}" y="{fmt(y0)}" width="{fmt(cw + 2 * pad)}" height="{fmt(ch + 2 * pad)}" rx="13" fill="{PAPER}"{st}/>')
    if aw:      # All-Wild deck: index framed in a dark chip with a paper outline
        out.append(f'<rect x="{fmt(x0 + 1)}" y="{fmt(y0 + 1)}" width="{fmt(cw + 2 * pad - 2)}" height="{fmt(ch + 2 * pad - 2)}" rx="12" '
                   f'fill="#4A4038" stroke="{PAPER}" stroke-width="2.6"/>')
    y, cx = y0 + pad, x0 + pad + cw / 2
    if wild and not aw:
        y, cx = y0 + 5, x0 + 5 + cw / 2
    for w_, h_, fn in items:
        out.append(fn(cx, y))
        y += h_ + gap
    return "".join(out)


# ----------------------------------------------------------------------------- face parts
def _pattern(pid, colour, opacity):
    return (f'<pattern id="{pid}" width="30" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">'
            f'<path d="M2 8q6.5-8 13 0t13 0" fill="none" stroke="{colour}" stroke-width="3.2" stroke-linecap="round" opacity="{opacity}"/>'
            f'<circle cx="15" cy="19" r="2" fill="{colour}" opacity="{opacity}"/></pattern>')


def _base(pid, top, bottom, edge, pat_col, pat_op, edge_w=2.0):
    defs = (f'<linearGradient id="{pid}f" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="{top}"/>'
            f'<stop offset="1" stop-color="{bottom}"/></linearGradient>' + _pattern(pid + "p", pat_col, pat_op))
    e = edge_w / 2
    body = (f'<rect width="{W}" height="{H}" rx="{RAD}" fill="url(#{pid}f)"/>'
            f'<rect width="{W}" height="{H}" rx="{RAD}" fill="url(#{pid}p)"/>'
            f'<rect x="{e}" y="{e}" width="{W - edge_w}" height="{H - edge_w}" rx="{RAD - e}" fill="none" stroke="{edge}" stroke-width="{edge_w}"/>')
    return defs, body


def _medallion(kind, color=None):
    """Wajik medallion. kind: 'suit' (paper), 'wild' (paper, four-colour rim), 'aw' (dark, four-colour rim),
    'threat' (paper, danger rim)."""
    if kind == "suit":
        return (f'<path d="{poly(dia(CX, CY, HD), 15)}" fill="{PAPER}" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>'
                f'<path d="{poly(dia(CX, CY, HD - 11), 9)}" fill="none" stroke="{FIELD[color]}" stroke-width="2.5" opacity="0.85"/>')
    out = [f'<path d="{poly(dia(CX, CY, HD), 15)}" fill="{INK}" stroke="{PAPER if kind != "threat" else DANGER}" '
           f'stroke-width="{2.5 if kind != "threat" else 3.5}" stroke-linejoin="round"/>']
    o, i, g = HD - 5.5, HD - 31, 5.5
    bands = {"red": [(-o + g, -g), (-g, -o + g), (-g, -i - g), (-i - g, -g)],
             "yellow": [(g, -o + g), (o - g, -g), (i + g, -g), (g, -i - g)],
             "green": [(o - g, g), (g, o - g), (g, i + g), (i + g, g)],
             "blue": [(-g, o - g), (-o + g, g), (-i - g, g), (-g, i + g)]}
    for c, pts in bands.items():
        out.append(f'<path d="{poly([(CX + x, CY + y) for x, y in pts], 3)}" fill="{DANGER if kind == "threat" else FIELD[c]}"/>')
    inner = "#4A4038" if kind == "aw" else PAPER
    out.append(f'<path d="{poly(dia(CX, CY, HD - 35), 8)}" fill="{inner}"/>')
    return "".join(out)


def _numeral(text, hpx, cx, cy, maxw=None, tracking=-0.02):
    d, w, h = text_c("baloo800", text, hpx, cx, cy, tracking=tracking, maxw=maxw)
    return (f'<path d="{d}" fill="{PAPER}" stroke="{PAPER}" stroke-width="11" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{INK}"/>'), w, h


def _tip_glyph(color, y=327.0, size=25.0):
    return f'<path d="{suit_d(color, CX, y, size)}" fill="{INK}"/>'


def _suited_centre(card):
    t, v, c = card["type"], card["variant"], card["color"]
    col = colours(FIELD[c])
    defs, out = "", []
    if t.startswith("n"):
        n = t[1:]
        mod = {"swap": (ic_swap(13), 86), "rotate": (ic_rotate(12), 78)}.get(v) or ((ic_loop(13), 72) if n == "10" else None)
        if mod:
            s, _, _ = _numeral(n, 150 if n != "10" else 132, CX, 183, maxw=205)
            out += [s, place(mod[0], CX, 303, mod[1], col, 4.0)]
        elif n in "69":
            s, w, h = _numeral(n, 178, CX, 194)
            bar = f'M{CX - 42} 301L{CX + 42} 301'
            out += [s, f'<path d="{bar}" stroke="{PAPER}" stroke-width="22" stroke-linecap="round"/>'
                       f'<path d="{bar}" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>', _tip_glyph(c, 334, 22)]
        else:
            s, _, _ = _numeral(n, 198, CX, 207)
            out += [s, _tip_glyph(c, 332, 24)]
    elif t == "skip":
        out += [place(ic_skip(), CX, 210, 196, col, 5), _tip_glyph(c)]
    elif t == "reverse":
        out += [place(ic_reverse(), CX, 210, 200, col, 5), _tip_glyph(c, 330)]
    elif t in ("draw2", "draw4"):
        n = int(t[-1])
        out.append(place(ic_draw(2 if n == 2 else 3), CX, 150, 142, col, 4.5))
        defs, s = stamp(n, CX, 264, 1.0, card["key"])
        out.append(s)
    elif t == "skipAll":
        out += [place(ic_skip_all(), CX, 208, 196, col, 4.5), _tip_glyph(c)]
    elif t == "discardAll":
        out += [place(ic_discard_all(), CX, 206, 176, col, 4.5), _tip_glyph(c, 330)]
    return defs, "".join(out)


def _sparks(seed, n, colour, lo=5, hi=10):
    import random
    rng, out = random.Random(seed), []
    while len(out) < n:
        x, y = rng.uniform(20, W - 20), rng.uniform(20, H - 20)
        if abs(x - CX) + abs(y - CY) < HD + 18 or (x < 110 and y < 125) or (x > W - 110 and y > H - 125):
            continue
        out.append(f'<path d="{spark_d(x, y, rng.uniform(lo, hi))}" fill="{colour}"/>')
    return "".join(out)


def _cracks(seed):
    """Warm glowing cracks running from the medallion to the card edge (threat tier)."""
    import random
    rng, glow, core = random.Random(seed), [], []
    for a in (18, 62, 118, 160, 205, 248, 300, 338):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        r0 = HD / (abs(ca) + abs(sa)) - 4
        pts, r = [], r0
        while True:
            j = rng.uniform(-9, 9) if pts else 0
            x, y = CX + r * ca - sa * j, CY + r * sa + ca * j
            pts.append((x, y))
            if not (0 < x < W and 0 < y < H):
                break
            r += rng.uniform(16, 28)
        glow.append(f'<path d="{line(*pts)}" fill="none" stroke="{AMBER_DEEP}" stroke-width="9" opacity="0.35" stroke-linejoin="round"/>')
        core.append(f'<path d="{line(*pts)}" fill="none" stroke="{AMBER_LIGHT}" stroke-width="2.6" stroke-linejoin="round"/>')
    return "".join(glow + core)


def _wild_centre(card):
    t = card["type"]
    aw = t.startswith("aw")
    col = colours(PAPER, tint=mix(PAPER, INK, 0.25), accent=PAPER) if aw else colours(INK, tint=PANEL)
    wf = [FIELD["red"], FIELD["yellow"], FIELD["blue"]]
    defs, out = "", []
    m = re.search(r"Draw(\d+)$", t)
    n = int(m.group(1)) if m else 0
    if t in ("wild", "awWild"):
        out.append(place(ic_pinwheel(), CX, CY, 178, col, 5))
    elif t in ("wildDraw4", "wildDraw6", "wildDraw10"):
        y_pin, s_pin, y_st = {4: (163, 92, 281), 6: (158, 84, 278), 10: (113, 68, 250)}[n]
        defs, s = stamp(n, CX, y_st, 1.0, t)
        out += [s, place(ic_pinwheel(), CX, y_pin, s_pin, col, 4)]
    elif t in ("wildRevDraw4", "wildRevDraw8"):
        # gold arrows so they read on the paper medallion and over the dark rim alike
        y_ic, s_ic, y_st = {4: (152, 124, 280), 8: (138, 112, 274)}[n]
        defs, s = stamp(n, CX, y_st, 1.0, t)
        out += [s, place(ic_reverse(11, 35, "gold"), CX, y_ic, s_ic, col, 4.5)]
    elif t == "wildRoulette":
        out.append(place(ic_roulette(), CX, CY - 4, 176, col, 5))
    elif t == "wildDiscardAll":
        out.append(place(ic_wild_discard(), CX, CY - 2, 170, col, 4.5))
    elif t == "wildFinalAttack":
        out.append(place(ic_final(), CX, CY, 190, col, 5))
    elif t == "wildSuddenDeath":
        out.append(place(ic_hourglass(), CX, CY, 180, col, 5))
    elif t == "awReverse":
        out.append(place(ic_reverse(), CX, CY, 190, col, 4.5))
    elif t == "awSkip":
        out.append(place(ic_skip_plain(13, 36), CX, CY, 180, col, 4.5))
    elif t == "awSkipTwo":
        out.append(place(ic_skip_two(), CX, CY, 196, col, 4.5))
    elif t in ("awDraw2", "awDraw4"):
        out.append(place(ic_draw(2 if n == 2 else 3, wf), CX, 150, 142, col, 4.5))
        defs, s = stamp(n, CX, 264, 1.0, t)
        out.append(s)
    elif t == "awTargetDraw2":
        out.append(place(ic_target_draw2(wf), CX, 150, 142, col, 4.5))
        defs, s = stamp(2, CX, 268, 1.0, t)
        out.append(s)
    elif t == "awSwap":
        out.append(place(ic_swap_hands(), CX, CY - 2, 172, col, 4.5))
    return defs, "".join(out)


def coin_face(kind, cx, cy, r, uid="c"):
    """Gold coin: 'nomercy' = flame + x2, 'mercy' = open palm + 7."""
    out = [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{GOLD_DARK}" stroke="{INK}" stroke-width="{fmt(r * 0.045)}"/>']
    for i in range(40):
        a = math.radians(i * 9)
        out.append(f'<path d="{line((cx + r * 0.9 * math.cos(a), cy + r * 0.9 * math.sin(a)), (cx + r * 0.975 * math.cos(a), cy + r * 0.975 * math.sin(a)))}" '
                   f'stroke="{P["accents"]["gold_deep"]}" stroke-width="{fmt(r * 0.035)}" stroke-linecap="round"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{fmt(r * 0.86)}" fill="{GOLD}" stroke="{INK}" stroke-width="{fmt(r * 0.03)}"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{fmt(r * 0.76)}" fill="{GOLD_LIGHT}" stroke="{GOLD_DARK}" stroke-width="{fmt(r * 0.03)}"/>')
    col = colours(PAPER)
    if kind == "nomercy":
        out.append(place(ic_flame(), cx - r * 0.02, cy - r * 0.2, r * 0.9, col, r * 0.035))
        d, _, _ = text_c("baloo800", "×2", r * 0.3, cx, cy + r * 0.47, tracking=-0.02)
    else:
        out.append(place(ic_palm(), cx - r * 0.03, cy - r * 0.2, r * 0.92, col, r * 0.035))
        d, _, _ = text_c("baloo800", "7", r * 0.3, cx, cy + r * 0.47)
    out.append(f'<path d="{d}" fill="{INK}"/>')
    return "".join(out)


def _back():
    pid = "bk"
    lat, edge = P["back"]["lattice"], scale_lightness(BACK, 0.75)
    g = 34
    defs = (f'<pattern id="{pid}k" width="{g}" height="{g}" patternUnits="userSpaceOnUse" patternTransform="translate({CX} {CY})">'
            + "".join(f'<circle cx="{x}" cy="{y}" r="{g * 0.62:.2f}" fill="none" stroke="{lat}" stroke-width="2.4"/>'
                      for x in (0, g) for y in (0, g))
            + f'<circle cx="{g / 2}" cy="{g / 2}" r="3" fill="{lat}"/></pattern>'
            f'<clipPath id="{pid}c"><rect x="14" y="14" width="{W - 28}" height="{H - 28}" rx="11"/></clipPath>')
    body = [f'<rect width="{W}" height="{H}" rx="{RAD}" fill="{BACK}"/>',
            f'<rect width="{W}" height="{H}" fill="url(#{pid}k)" clip-path="url(#{pid}c)"/>',
            f'<rect x="1" y="1" width="{W - 2}" height="{H - 2}" rx="{RAD - 1}" fill="none" stroke="{edge}" stroke-width="2"/>',
            f'<rect x="12.5" y="12.5" width="{W - 25}" height="{H - 25}" rx="12" fill="none" stroke="{GOLD}" stroke-width="3"/>',
            f'<path d="{poly(dia(CX, CY, 118), 12)}" fill="{BACK}" stroke="{GOLD}" stroke-width="3"/>']
    half = spike_lengths(7, 14, 24, seed=62)
    pts = burst_points(CX, CY, 66, 52, 2.5, half + half, 7, phase=0.5)     # 2-fold symmetric burst
    pts = pts[:len(pts) // 2]
    pts = pts + [(2 * CX - x, 2 * CY - y) for x, y in pts]              # exact point symmetry
    d = burst_path(pts, 3, 5)
    body.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/><path d="{d}" fill="{GOLD}"/>')
    nd, nw, nh = text_c("bungee", "N", 62, CX, CY, em=0.72)      # N is point-symmetric: reads the same at 180 degrees
    sp = spark_d(CX + 52, CY - 20, 9) + spark_d(CX - 52, CY + 20, 9)
    # the N is clipped to its upper half and repeated rotated, so the mark is exactly symmetric whatever the font does
    half = f'<path d="{nd}" fill="{INK}" clip-path="url(#{pid}h)"/>'
    defs += f'<clipPath id="{pid}h"><rect x="0" y="0" width="{W}" height="{CY + 0.05}"/></clipPath>'
    body.append(half + f'<g transform="rotate(180 {CX} {CY})">{half}</g><path d="{sp}" fill="{INK}"/>')
    return defs, "".join(body)


# ----------------------------------------------------------------------------- faces
def face_body(key):
    """(defs, body) of a face in the 312 x 440 box. All ids are prefixed with the card key."""
    card = CARD[key]
    t, c = card["type"], card["color"]
    pid = re.sub(r"[^A-Za-z0-9]", "", key)
    if t == "back":
        return _back()
    if t in COINS:
        defs, body = _base(pid, shift_lch(INK, dL=3), shift_lch(INK, dL=-3), P["wild"]["edge"], PAPER, 0.05)
        ring = f'<path d="{poly(dia(CX, CY, 150), 16)}" fill="none" stroke="{GOLD}" stroke-width="3" opacity="0.7"/>'
        idx = corner_index(index_rows(card), wild=True)
        return defs, (body + ring + coin_face("nomercy" if t == "coinNoMercy" else "mercy", CX, CY, 112, pid)
                      + idx + f'<g transform="rotate(180 {CX} {CY})">{idx}</g>')
    if c:
        f = FIELD[c]
        defs, body = _base(pid, shift_lch(f, dL=3, dH=2), shift_lch(f, dL=-3, dH=-2), EDGE[c], INK, 0.06)
        d2, centre = _suited_centre(card)
        idx = corner_index(index_rows(card), chip_stroke=EDGE[c])
        med = _medallion("suit", c)
        extra = ""
    else:
        threat = t in THREAT
        defs, body = _base(pid, shift_lch(INK, dL=3), shift_lch(INK, dL=-3), DANGER if threat else P["wild"]["edge"],
                           PAPER, 0.05, 7.0 if threat else 2.0)
        d2, centre = _wild_centre(card)
        idx = corner_index(index_rows(card), wild=True, x0=11 if threat else 9, y0=11 if threat else 9, aw=t.startswith("aw"))
        med = _medallion("threat" if threat else "aw" if t.startswith("aw") else "wild")
        extra = _cracks(len(t)) if threat else _sparks(10, 9, AMBER) if t == "wildDraw10" else ""
    body += extra + med + centre + idx + f'<g transform="rotate(180 {CX} {CY})">{idx}</g>'
    return defs + d2, body


def face_svg(key):
    defs, body = face_body(key)
    return svg_wrap(f"<defs>{defs}</defs>{body}", W, H)


def face_path(key):
    c = CARD[key]
    return CARDS / "src" / "faces" / f"{key}.svg"


def face_png(key, width=312):
    """PIL RGBA render of a face (rounded corners transparent). Cached by the build script at 312 and 624 px."""
    from PIL import Image
    CACHE.mkdir(parents=True, exist_ok=True)
    base = 624 if width > 312 else 312
    png = CACHE / f"{key}@{base}.png"
    src = face_path(key)
    if not png.exists() or png.stat().st_mtime < src.stat().st_mtime:
        render_svg(src, png, width=base)
    im = Image.open(png).convert("RGBA")
    if width != base:
        im = im.resize((width, round(width * H / W)), Image.LANCZOS)
    return im
