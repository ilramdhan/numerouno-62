"""Sticker drawing kit: parts, die-cut halo, text fitting, shapes. Used by stickers_build.py.

A sticker is a list of parts (dicts). Rendering stacks: ink halo -> paper halo -> parts, so the
union of all halo-flagged parts gets one paper die-cut border with a thin ink outer edge.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_logo as BL  # noqa: E402
from brandlib import fmt, glyph_path, mix, pinwheel_parts, rounded_polygon, text_outline, text_width  # noqa: E402

PAL = BL.P
INK, PAPER, GOLD = BL.INK, BL.PAPER, BL.GOLD
GOLD_LIGHT, GOLD_DARK = BL.GOLD_LIGHT, BL.GOLD_DARK
RED, YEL, GRN, BLU = (PAL["suits"][k]["field"] for k in ("red", "yellow", "green", "blue"))
RED_E, YEL_E, GRN_E, BLU_E = (PAL["suits"][k]["edge"] for k in ("red", "yellow", "green", "blue"))
BROWN = PAL["back"]["field"]
PANEL = PAL["neutrals"]["panel"]
LBLU = mix(BLU, PAPER, 0.62)
COFFEE = "#8A5A3C"
NONE = "none"
CAP = 0.70
M = 10            # paper border width beyond the part's own outline (units)
EDGE = 3          # ink outer edge width


def part(d, fill=NONE, sw=7, stroke=INK, halo=True, tf="", dash=""):
    return dict(d=d, fill=fill, sw=sw, stroke=stroke, halo=halo, tf=tf, dash=dash)


def _attrs(p, fill, stroke, sw):
    a = f'fill="{fill}"'
    if sw > 0 and stroke != NONE:
        a += f' stroke="{stroke}" stroke-width="{fmt(sw, 1)}" stroke-linejoin="round" stroke-linecap="round"'
    if p["dash"] and sw > 0:
        a += f' stroke-dasharray="{p["dash"]}"'
    if p["tf"]:
        a += f' transform="{p["tf"]}"'
    return a


def render(parts, title, tf="", vb="0 0 256 256", size=256):
    halo_i, halo_p, body = [], [], []
    for p in parts:
        if p["halo"]:
            base = max(p["sw"], 0)
            kk = p.get("k", 1.0)
            fl = PAPER if p["fill"] != NONE else NONE
            q = dict(p, dash="")
            halo_i.append(f'<path d="{p["d"]}" {_attrs(q, INK if fl != NONE else NONE, INK, base + 2 * (M + EDGE) / kk)}/>')
            halo_p.append(f'<path d="{p["d"]}" {_attrs(q, fl, PAPER, base + 2 * M / kk)}/>')
        body.append(f'<path d="{p["d"]}" {_attrs(p, p["fill"], p["stroke"], p["sw"])}/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="{vb}">'
            f'<title>{title}</title>' + (f'<g transform="{tf}">' if tf else "") + "".join(halo_i) + "".join(halo_p) + "".join(body)
            + ("</g>" if tf else "") + "</svg>\n")


# ----------------------------------------------------------------------------- paths
def circle(cx, cy, r):
    return (f"M{fmt(cx - r)} {fmt(cy)}a{fmt(r)} {fmt(r)} 0 1 0 {fmt(2 * r)} 0a{fmt(r)} {fmt(r)} 0 1 0 {fmt(-2 * r)} 0Z")


def rrect(x, y, w, h, r):
    return rounded_polygon([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], r)


def poly(pts, r=4):
    return rounded_polygon(pts, r)


def line(*pts):
    return "M" + "L".join(f"{fmt(x)} {fmt(y)}" for x, y in pts)


def R(deg, cx, cy):
    return f"rotate({fmt(deg, 1)} {fmt(cx)} {fmt(cy)})"


def sparkle(cx, cy, s, fill=GOLD_LIGHT, sw=5, tf=""):
    k = .26
    pts = [(0, -1), (k, -k), (1, 0), (k, k), (0, 1), (-k, k), (-1, 0), (-k, -k)]
    return part(poly([(cx + x * s, cy + y * s) for x, y in pts], 1.5), fill, sw, tf=tf)


def drop(cx, cy, s, fill=LBLU, sw=5, tf=""):
    d = (f"M{fmt(cx)} {fmt(cy - 30 * s)}Q{fmt(cx + 4 * s)} {fmt(cy - 14 * s)} {fmt(cx + 15 * s)} {fmt(cy + 6 * s)}"
         f"Q{fmt(cx + 17 * s)} {fmt(cy + 26 * s)} {fmt(cx)} {fmt(cy + 28 * s)}Q{fmt(cx - 17 * s)} {fmt(cy + 26 * s)} {fmt(cx - 15 * s)} {fmt(cy + 6 * s)}"
         f"Q{fmt(cx - 4 * s)} {fmt(cy - 14 * s)} {fmt(cx)} {fmt(cy - 30 * s)}Z")
    return [part(d, fill, sw, tf=tf),
            part(line((cx - 7 * s, cy + 8 * s), (cx - 6 * s, cy + 16 * s)), NONE, max(2.5, 3.2 * s), PAPER, halo=False, tf=tf)]


def tube(d, wide=15, color=PAPER, tf="", halo=True):
    """Outlined thick stroke: ink under, colour over."""
    return [part(d, NONE, wide, INK, halo=halo, tf=tf), part(d, NONE, wide - 8, color, halo=False, tf=tf)]


def glyph(name, cx, cy, size, fill, tf=""):
    s = size / 24
    t = f"translate({fmt(cx - 12 * s)} {fmt(cy - 12 * s)}) scale({fmt(s, 3)})"
    return part(glyph_path(name), fill, 0, halo=False, tf=(tf + " " + t).strip())


def pinwheel(cx, cy, size, tf=""):
    s = size / 24
    t = f"translate({fmt(cx - 12 * s)} {fmt(cy - 12 * s)}) scale({fmt(s, 3)})"
    cols = {"red": RED, "yellow": YEL, "green": GRN, "blue": BLU}
    return [part(d, cols[k], 0, halo=False, tf=(tf + " " + t).strip()) for k, d in pinwheel_parts().items()]


def heart_pts(cx, cy, s, t0=0.0, t1=2 * math.pi, n=70):
    out = []
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        out.append((cx + x * s, cy + y * s))
    return out


def smooth(pts, close=True):
    return "M" + "L".join(f"{fmt(x, 1)} {fmt(y, 1)}" for x, y in pts) + ("Z" if close else "")


def heart(cx, cy, s, fill=RED, sw=6, tf=""):
    return [part(smooth(heart_pts(cx, cy, s)), fill, sw, tf=tf)]


def scallop(cx, cy, a, b, e, n, bulge=0.62):
    base = BL._superellipse(a, b, e, 720)
    seg = [math.dist(base[i], base[(i + 1) % 720]) for i in range(720)]
    tot, acc, cum = sum(seg), 0.0, []
    for s_ in seg:
        cum.append(acc)
        acc += s_
    pts, j = [], 0
    for i in range(n):
        tgt = tot * i / n
        while j + 1 < 720 and cum[j + 1] <= tgt:
            j += 1
        pts.append((cx + base[j][0], cy + base[j][1]))
    r = math.dist(pts[0], pts[1]) * bulge
    d = f"M{fmt(pts[0][0])} {fmt(pts[0][1])}"
    for i in range(1, n + 1):
        p = pts[i % n]
        d += f"A{fmt(r)} {fmt(r)} 0 0 1 {fmt(p[0])} {fmt(p[1])}"
    return d + "Z"


def burst(cx, cy, a, b, e, n, lo, hi, depth, seed, boost=(), lean=0.0, phase=0.0, rt=5, rn=9):
    L = BL.spike_lengths(n, lo, hi, seed, boost=boost)
    pts = BL.burst_points(cx, cy, a, b, e, L, depth, phase=phase, lean=lean)
    return BL.burst_path(pts, rt, rn), L


# ----------------------------------------------------------------------------- text
def fit_size(lines, w, h, tracking=0.02, maxsize=200):
    k = len(lines)
    wmax = max(text_width("bungee", ln, 100, tracking) for ln in lines)
    return min(w / wmax * 100, h / (CAP * k + 0.28 * (k - 1)), maxsize)


def words(lines, cx, cy, w, h, onfield=False, tf="", maxsize=200, tracking=0.02, fill=None, halo=False):
    """Fitted Bungee text block centred at (cx, cy). onfield=True: paper letters with ink outline
    (for red/blue/brown fields); otherwise ink letters."""
    size = fit_size(lines, w, h, tracking, maxsize)
    k = len(lines)
    lh = size * (CAP + 0.28)
    top = cy - (lh * (k - 1) + size * CAP) / 2 + size * CAP
    d = "".join(text_outline("bungee", ln, size, cx, top + i * lh, "middle", tracking)[0] for i, ln in enumerate(lines))
    if onfield:
        return [part(d, NONE, size * .26, INK, halo=False, tf=tf), part(d, fill or PAPER, 0, halo=False, tf=tf)]
    return [part(d, fill or INK, 0, halo=halo, tf=tf)]


RIB_W = 220


def _rib_tw(w, notch, style):
    """Usable text width per banner style."""
    return w - {"notch": 2 * notch + 8, "point": 2 * notch + 2, "slant": notch + 26, "plaque": 30}[style]


def ribbon(cx, cy, w, h, fill, lines, tilt=0.0, onfield=None, notch=16, style="notch"):
    """Banner with text; returns parts. Styles: notch (V-cut ends), point (pointed ends), slant (parallelogram),
    plaque (rounded rectangle with an inner line)."""
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    tf = R(tilt, cx, cy) if tilt else ""
    if onfield is None:
        onfield = fill in (RED, BLU, BROWN, INK)
    if style == "point":
        ps = [part(poly([(x0 + notch, y0), (x1 - notch, y0), (x1, cy), (x1 - notch, y1), (x0 + notch, y1), (x0, cy)], 6), fill, 7, tf=tf)]
    elif style == "slant":
        ps = [part(poly([(x0 + notch, y0), (x1, y0), (x1 - notch, y1), (x0, y1)], 7), fill, 7, tf=tf)]
    elif style == "plaque":
        ps = [part(rrect(x0, y0, w, h, 14), fill, 7, tf=tf),
              part(rrect(x0 + 8, y0 + 8, w - 16, h - 16, 8), NONE, 2.5, PAPER if onfield else {GRN: GRN_E, YEL: YEL_E}.get(fill, INK), halo=False, tf=tf)]
    else:
        ps = [part(poly([(x0, y0), (x1, y0), (x1 - notch, cy), (x1, y1), (x0, y1), (x0 + notch, cy)], 6), fill, 7, tf=tf)]
    ps += words(lines, cx, cy, _rib_tw(w, notch, style), h - (26 if style == "plaque" else 22), onfield, tf=tf, maxsize=50)
    return ps


def ribbon_h(lines, w=RIB_W, notch=16, style="notch"):
    size = fit_size(lines, _rib_tw(w, notch, style), 999, maxsize=50)
    k = len(lines)
    return size * (CAP * k + .28 * (k - 1)) + (30 if style == "plaque" else 26)


def group(parts, tf):
    """Prefix a transform on every part (outer transform)."""
    return [dict(p, tf=(tf + " " + p["tf"]).strip()) for p in parts]


def place(parts, x, y, w_box, h_target, cx=128, top=24):
    """Scale a 200x200-box artwork to fit h_target, centred at cx, top at `top`."""
    k = h_target / w_box
    out = group(parts, f"translate({fmt(cx - 100 * k)} {fmt(top)}) scale({fmt(k, 4)})")
    for p in out:
        p["k"] = k
    return out
