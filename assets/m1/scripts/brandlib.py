"""Shared helpers for the NumeroUno +62 M1 asset pack (brand, cards, UI phases).

Reusable API
------------
Paths      : ROOT, BRAND, FONT_SRC, PREVIEW, FONTS (name -> static TTF path)
Colour     : hex_to_rgb, rgb_to_hex, lab, lch_to_hex, wcag_contrast, de2000, simulate_cvd,
             adjust_lightness (HSL), mix
Palette    : load_palette() -> dict (brand/palette.json)
Text       : text_outline(font_key, text, size, x, y, anchor, tracking) -> (path_d, width)
             glyph_runs(font_key, text, size, tracking) -> per-glyph outlines for custom layout
             text_width(font_key, text, size, tracking)
Geometry   : rounded_polygon(points, radius) -> path d, fmt(number)
Glyphs     : glyph_path(name) -> path d in a 24x24 box (reads brand/glyphs/*.svg)
Render     : render_svg(svg_path, png_path, width=None, height=None)  (resvg, cairosvg fallback)
"""
from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / "brand"
FONT_SRC = BRAND / "fonts" / "src"
PREVIEW = ROOT / "preview"

#: static TTF instances kept for text-to-outline conversion (not shipped)
FONTS = {
    "bungee": FONT_SRC / "Bungee-Regular.ttf",
    "baloo600": FONT_SRC / "Baloo2-SemiBold.ttf",
    "baloo800": FONT_SRC / "Baloo2-ExtraBold.ttf",
    "jakarta400": FONT_SRC / "PlusJakartaSans-Regular.ttf",
    "jakarta600": FONT_SRC / "PlusJakartaSans-SemiBold.ttf",
    "jakarta700": FONT_SRC / "PlusJakartaSans-Bold.ttf",
}


# ----------------------------------------------------------------------------- colour
def hex_to_rgb(h: str) -> np.ndarray:
    """'#RRGGBB' -> float sRGB array in 0..1."""
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=float) / 255.0


def rgb_to_hex(rgb) -> str:
    """float sRGB 0..1 -> '#RRGGBB' (clipped, rounded)."""
    v = np.clip(np.round(np.asarray(rgb, dtype=float) * 255.0), 0, 255).astype(int)
    return "#{:02X}{:02X}{:02X}".format(*v)


def _lin(c):
    c = np.asarray(c, dtype=float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _unlin(c):
    c = np.clip(np.asarray(c, dtype=float), 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def rel_luminance(h: str) -> float:
    """WCAG 2.x relative luminance."""
    r, g, b = _lin(hex_to_rgb(h))
    return float(0.2126 * r + 0.7152 * g + 0.0722 * b)


def wcag_contrast(a: str, b: str) -> float:
    """WCAG 2.x contrast ratio between two hex colours."""
    la, lb = rel_luminance(a), rel_luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def lab(h: str) -> np.ndarray:
    """CIELAB (D65, 2 deg) of a hex colour."""
    from skimage.color import rgb2lab
    return rgb2lab(hex_to_rgb(h).reshape(1, 1, 3)).reshape(3)


def lch_to_hex(L: float, C: float, H: float):
    """CIELCh -> hex; returns (hex, in_gamut)."""
    from skimage.color import lab2rgb
    a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        rgb = lab2rgb(np.array([[[L, a, b]]], dtype=float)).reshape(3)
    hx = rgb_to_hex(rgb)
    back = lab(hx)
    ok = abs(back[0] - L) < 1.0 and math.hypot(back[1] - a, back[2] - b) < 2.0
    return hx, ok


def de2000(a: str, b: str) -> float:
    """CIEDE2000 colour difference between two hex colours."""
    from skimage.color import deltaE_ciede2000
    return float(deltaE_ciede2000(lab(a), lab(b)))


#: Machado, Oliveira & Fernandes 2009, severity 1.0, applied in linear RGB
CVD_MATRICES = {
    "protan": np.array([[0.152286, 1.052583, -0.204868],
                        [0.114503, 0.786281, -0.100784],
                        [-0.003882, -0.048116, 1.051998]]),
    "deutan": np.array([[0.367322, 0.860646, -0.227968],
                        [0.280085, 0.672501, -0.047413],
                        [-0.011820, 0.042940, 0.968881]]),
    "tritan": np.array([[1.255528, -0.076749, -0.178779],
                        [-0.078411, 0.930809, 0.147602],
                        [0.004733, 0.691367, 0.303900]]),
}


def simulate_cvd(h: str, kind: str) -> str:
    """Simulate dichromacy ('protan' | 'deutan' | 'tritan') for a hex colour."""
    return rgb_to_hex(_unlin(CVD_MATRICES[kind] @ _lin(hex_to_rgb(h))))


def adjust_lightness(h: str, delta: float) -> str:
    """Shift HSL lightness by an absolute amount: -0.25 turns HSL L 0.56 into 0.31."""
    import colorsys
    r, g, b = hex_to_rgb(h)
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    return rgb_to_hex(colorsys.hls_to_rgb(hh, min(1.0, max(0.0, l + delta)), s))


def scale_lightness(h: str, factor: float) -> str:
    """Multiply HSL lightness: factor 0.75 = 'field minus 25 % lightness'."""
    import colorsys
    r, g, b = hex_to_rgb(h)
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    return rgb_to_hex(colorsys.hls_to_rgb(hh, min(1.0, max(0.0, l * factor)), s))


def mix(a: str, b: str, t: float) -> str:
    """Linear sRGB mix, t = 0 gives a, t = 1 gives b."""
    return rgb_to_hex(hex_to_rgb(a) * (1 - t) + hex_to_rgb(b) * t)


def load_palette() -> dict:
    """Read brand/palette.json (neutrals, suits with field/edge/gradient/index, wild, back)."""
    return json.loads((BRAND / "palette.json").read_text())


# ----------------------------------------------------------------------------- numbers / geometry
def fmt(v: float, nd: int = 2) -> str:
    """Compact number for SVG path data."""
    s = f"{v:.{nd}f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def rounded_polygon(points, radius) -> str:
    """Closed SVG path through `points` with each corner rounded.

    `radius` is a number or one value per vertex; it is clamped to 45 % of the shorter
    adjacent edge. Corners are quadratic Beziers, which works for convex and concave corners.
    """
    n = len(points)
    radii = [radius] * n if isinstance(radius, (int, float)) else list(radius)
    segs = []
    for i in range(n):
        p0, p1, p2 = points[i - 1], points[i], points[(i + 1) % n]
        v1 = (p0[0] - p1[0], p0[1] - p1[1])
        v2 = (p2[0] - p1[0], p2[1] - p1[1])
        l1, l2 = math.hypot(*v1), math.hypot(*v2)
        r = min(radii[i], 0.45 * l1, 0.45 * l2)
        a = (p1[0] + v1[0] / l1 * r, p1[1] + v1[1] / l1 * r)
        b = (p1[0] + v2[0] / l2 * r, p1[1] + v2[1] / l2 * r)
        segs.append((a, p1, b))
    d = [f"M{fmt(segs[0][0][0])} {fmt(segs[0][0][1])}"]
    for i, (a, c, b) in enumerate(segs):
        if i:
            d.append(f"L{fmt(a[0])} {fmt(a[1])}")
        if math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6:
            d.append(f"Q{fmt(c[0])} {fmt(c[1])} {fmt(b[0])} {fmt(b[1])}")
    d.append("Z")
    return "".join(d)


# ----------------------------------------------------------------------------- text -> outlines
@lru_cache(maxsize=None)
def _font(key: str):
    from fontTools.ttLib import TTFont
    path = FONTS.get(key, key)
    f = TTFont(str(path))
    return f, f.getGlyphSet(), f.getBestCmap(), f["head"].unitsPerEm


@lru_cache(maxsize=None)
def _kern_pairs(key: str):
    """Pair kerning from GPOS 'kern' (PairPos formats 1 and 2), best effort."""
    f = _font(key)[0]
    pairs = {}
    if "GPOS" not in f:
        return pairs
    gpos = f["GPOS"].table
    if not gpos.FeatureList or not gpos.LookupList:
        return pairs
    idx = set()
    for fr in gpos.FeatureList.FeatureRecord:
        if fr.FeatureTag == "kern":
            idx.update(fr.Feature.LookupListIndex)
    for i in sorted(idx):
        for st in gpos.LookupList.Lookup[i].SubTable:
            if st.LookupType == 9:
                st = st.ExtSubTable
            if st.LookupType != 2:
                continue
            cov = st.Coverage.glyphs
            if st.Format == 1:
                for g1, ps in zip(cov, st.PairSet):
                    for rec in ps.PairValueRecord:
                        v = rec.Value1.XAdvance if rec.Value1 else 0
                        if v:
                            pairs.setdefault((g1, rec.SecondGlyph), v)
            elif st.Format == 2:
                c1, c2 = st.ClassDef1.classDefs, st.ClassDef2.classDefs
                by2 = {}
                for g, c in c2.items():
                    by2.setdefault(c, []).append(g)
                for g1 in cov:
                    row = st.Class1Record[c1.get(g1, 0)].Class2Record
                    for cls, rec in enumerate(row):
                        v = rec.Value1.XAdvance if rec.Value1 else 0
                        if v and cls:
                            for g2 in by2.get(cls, []):
                                pairs.setdefault((g1, g2), v)
    return pairs


def glyph_runs(font_key: str, text: str, size: float, tracking: float = 0.0, kern: bool = True):
    """Lay text out on a baseline at the origin.

    Returns (runs, width). Each run is a dict {char, x, advance, d} where `d` is the glyph
    outline as SVG path data in a y-down space with the glyph origin at (0, 0) and already
    scaled to `size`; `x` is the pen position. `tracking` is extra advance in em.
    """
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    f, gs, cmap, upm = _font(font_key)
    s = size / upm
    kp = _kern_pairs(font_key) if kern else {}
    runs, x, prev = [], 0.0, None
    for ch in text:
        gn = cmap.get(ord(ch))
        if gn is None:
            raise KeyError(f"{font_key} has no glyph for {ch!r}")
        if prev is not None:
            x += kp.get((prev, gn), 0) * s
        pen = SVGPathPen(gs, ntos=lambda v: fmt(v))
        gs[gn].draw(TransformPen(pen, (s, 0, 0, -s, 0, 0)))
        adv = gs[gn].width * s
        runs.append({"char": ch, "x": x, "advance": adv, "d": pen.getCommands()})
        x += adv + tracking * size
        prev = gn
    width = x - tracking * size if runs else 0.0
    return runs, width


def text_width(font_key: str, text: str, size: float, tracking: float = 0.0) -> float:
    """Advance width of a string."""
    return glyph_runs(font_key, text, size, tracking)[1]


def text_outline(font_key: str, text: str, size: float, x: float = 0.0, y: float = 0.0,
                 anchor: str = "start", tracking: float = 0.0):
    """Convert a string to one SVG path (no <text>, no font dependency).

    (x, y) is the baseline anchor; anchor is 'start' | 'middle' | 'end'.
    Returns (path_d, width).
    """
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    f, gs, cmap, upm = _font(font_key)
    s = size / upm
    runs, width = glyph_runs(font_key, text, size, tracking)
    x0 = x - {"start": 0.0, "middle": width / 2, "end": width}[anchor]
    pen = SVGPathPen(gs, ntos=lambda v: fmt(v))
    for r in runs:
        gs[cmap[ord(r["char"])]].draw(TransformPen(pen, (s, 0, 0, -s, x0 + r["x"], y)))
    return pen.getCommands(), width


def font_metrics(font_key: str, size: float) -> dict:
    """capHeight / xHeight / ascender / descender scaled to `size` (positive up)."""
    f, _, _, upm = _font(font_key)
    os2, s = f["OS/2"], size / upm
    return {"cap": getattr(os2, "sCapHeight", 0) * s, "x": getattr(os2, "sxHeight", 0) * s,
            "asc": f["hhea"].ascent * s, "desc": f["hhea"].descent * s}


# ----------------------------------------------------------------------------- glyphs
def glyph_path(name: str) -> str:
    """Path data of a brand glyph ('suit_bara', ..., 'wild_pinwheel') in its 24x24 box."""
    svg = (BRAND / "glyphs" / f"{name}.svg").read_text()
    return re.search(r'<path[^>]*\sd="([^"]+)"', svg).group(1)


# ----------------------------------------------------------------------------- render
def render_svg(svg_path, png_path, width: int | None = None, height: int | None = None) -> None:
    """Rasterise an SVG with resvg (cairosvg fallback)."""
    svg_path, png_path = str(svg_path), str(png_path)
    exe = shutil.which("resvg") or ("/opt/homebrew/bin/resvg" if Path("/opt/homebrew/bin/resvg").exists() else None)
    if exe:
        cmd = [exe]
        if width:
            cmd += ["-w", str(width)]
        if height:
            cmd += ["-h", str(height)]
        subprocess.run(cmd + [svg_path, png_path], check=True, capture_output=True)
        return
    import cairosvg
    cairosvg.svg2png(url=svg_path, write_to=png_path, output_width=width, output_height=height)


# ----------------------------------------------------------------------------- additions (brand phase)
def lch(h: str):
    """CIELCh (L, C, H degrees) of a hex colour."""
    L, a, b = lab(h)
    return float(L), float(math.hypot(a, b)), float(math.degrees(math.atan2(b, a)) % 360)


def shift_lch(h: str, dL: float = 0.0, dC: float = 0.0, dH: float = 0.0) -> str:
    """Move a colour in CIELCh (perceptual lighten/darken); chroma is reduced until in gamut."""
    L, C, H = lch(h)
    L, C, H = min(100.0, max(0.0, L + dL)), max(0.0, C + dC), H + dH
    while C > 0:
        hx, ok = lch_to_hex(L, C, H)
        if ok:
            return hx
        C -= 1.0
    return lch_to_hex(L, 0, H)[0]


def pinwheel_parts() -> dict:
    """wild_pinwheel split into its four sub-paths, keyed by engine suit id, so the cards
    phase can colour each shape (red triangle, yellow circle, green diamond, blue star)."""
    d = glyph_path("wild_pinwheel")
    parts = ["M" + p for p in d.split("M") if p]
    return dict(zip(("red", "yellow", "green", "blue"), parts))


def upsert_section(md_path, key: str, text: str) -> None:
    """Insert or replace a marked section in a shared Markdown ledger (STATE/QA/...).

    Sections are wrapped in <!-- key:start --> / <!-- key:end --> so scripts are re-runnable
    and never touch other phases' sections.
    """
    md_path = Path(md_path)
    a, b = f"<!-- {key}:start -->", f"<!-- {key}:end -->"
    block = f"{a}\n{text.strip()}\n{b}\n"
    old = md_path.read_text() if md_path.exists() else ""
    if a in old and b in old:
        new = old[:old.index(a)] + block.rstrip("\n") + old[old.index(b) + len(b):]
    else:
        new = (old.rstrip("\n") + "\n\n" if old.strip() else "") + block
    md_path.write_text(new)


def svg_wrap(body: str, w: float, h: float, vb: str | None = None, extra: str = "") -> str:
    """Minimal standalone SVG document."""
    vb = vb or f"0 0 {fmt(w)} {fmt(h)}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{fmt(w)}" height="{fmt(h)}" '
            f'viewBox="{vb}"{extra}>{body}</svg>\n')


def text_outline_warped(font_key: str, text: str, sizes, x: float, y: float, warp,
                        anchor: str = "middle", tracking: float = 0.0, nd: int = 1):
    """Text to one outline path with a point warp, for arced wordmarks.

    `sizes` is one size or one size per character (shared baseline). `warp(px, py)` maps
    every outline point; a pure y-offset warp (y += f(x)) keeps stems vertical, i.e. the
    letters stay upright while the word follows an arc. Returns (path_d, width).
    """
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.filterPen import FilterPen

    class _Warp(FilterPen):
        def moveTo(self, pt): self._outPen.moveTo(warp(*pt))
        def lineTo(self, pt): self._outPen.lineTo(warp(*pt))
        def curveTo(self, *pts): self._outPen.curveTo(*[warp(*p) for p in pts])
        def qCurveTo(self, *pts): self._outPen.qCurveTo(*[warp(*p) if p is not None else None for p in pts])

    f, gs, cmap, upm = _font(font_key)
    if isinstance(sizes, (int, float)):
        sizes = [sizes] * len(text)
    kp = _kern_pairs(font_key)
    pos, pen_x, prev, prev_s = [], 0.0, None, None
    for ch, size in zip(text, sizes):
        gn = cmap[ord(ch)]
        s = size / upm
        if prev is not None:
            pen_x += kp.get((prev, gn), 0) * (s + prev_s) / 2 + tracking * size
        pos.append((gn, s, pen_x))
        pen_x += gs[gn].width * s
        prev, prev_s = gn, s
    width = pen_x
    x0 = x - {"start": 0.0, "middle": width / 2, "end": width}[anchor]
    out = SVGPathPen(gs, ntos=lambda v: fmt(v, nd))
    for gn, s, gx in pos:
        gs[gn].draw(TransformPen(_Warp(out), (s, 0, 0, -s, x0 + gx, y)))
    return out.getCommands(), width
