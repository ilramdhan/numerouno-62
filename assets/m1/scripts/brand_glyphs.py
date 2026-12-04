"""Suit glyphs and the wild pinwheel: 24x24 viewBox, one filled path each, no strokes.

Run: .venv/bin/python -I scripts/brand_glyphs.py
Shapes are chunky, slightly rounded and chosen to differ in silhouette at 12 px:
triangle (flat base, one apex), circle (no corners), diamond (taller than wide, four points),
star (five points, deep notches).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import BRAND, fmt, rounded_polygon  # noqa: E402

OUT = BRAND / "glyphs"


def triangle(cx=12.0, cy=12.0, s=1.0, rot=0.0):
    pts = [(0, -9.6), (10.6, 8.6), (-10.6, 8.6)]
    return rounded_polygon(_tx(pts, cx, cy + 0.9 * s, s, rot), 2.3 * s)


def circle(cx=12.0, cy=12.0, s=1.0, rot=0.0):
    r = 9.7 * s
    return (f"M{fmt(cx - r)} {fmt(cy)}A{fmt(r)} {fmt(r)} 0 1 1 {fmt(cx + r)} {fmt(cy)}"
            f"A{fmt(r)} {fmt(r)} 0 1 1 {fmt(cx - r)} {fmt(cy)}Z")


def diamond(cx=12.0, cy=12.0, s=1.0, rot=0.0):
    pts = [(0, -11.2), (8.6, 0), (0, 11.2), (-8.6, 0)]
    return rounded_polygon(_tx(pts, cx, cy, s, rot), 1.7 * s)


def star(cx=12.0, cy=12.0, s=1.0, rot=0.0):
    pts = []
    for i in range(10):
        r = 11.6 if i % 2 == 0 else 5.5
        a = math.radians(-90 + i * 36)
        pts.append((r * math.cos(a), r * math.sin(a)))
    radii = [1.5 * s if i % 2 == 0 else 0.9 * s for i in range(10)]
    return rounded_polygon(_tx(pts, cx, cy + 0.9 * s, s, rot), radii)


def _tx(pts, cx, cy, s, rot):
    c, n = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return [(cx + s * (x * c - y * n), cy + s * (x * n + y * c)) for x, y in pts]


def pinwheel():
    """Four shapes orbiting the centre, each turned a quarter more than the last so the group spins clockwise.
    Sub-path order = engine suit order: red triangle, yellow circle, green diamond, blue star."""
    R, s = 7.0, 0.43
    parts = []
    for k, fn in enumerate((triangle, circle, diamond, star)):
        ang = -135 + 90 * k            # top-left, top-right, bottom-right, bottom-left
        cx = 12 + R * math.cos(math.radians(ang))
        cy = 12 + R * math.sin(math.radians(ang))
        parts.append(fn(cx, cy, s, rot=90 * k + 14))
    return "".join(parts)


GLYPHS = {
    "suit_bara": ("Bara - triangle", triangle),
    "suit_kunyit": ("Kunyit - circle", circle),
    "suit_daun": ("Daun - diamond", diamond),
    "suit_laut": ("Laut - star", star),
    "wild_pinwheel": ("Wild - pinwheel of the four suit shapes", pinwheel),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    symbols = []
    for name, (title, fn) in GLYPHS.items():
        d = fn()
        (OUT / f"{name}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">'
            f'<title>{title}</title><path fill="#3B332C" d="{d}"/></svg>\n')
        symbols.append(f'<symbol id="{name}" viewBox="0 0 24 24"><title>{title}</title><path d="{d}"/></symbol>')
        print(f"{name}.svg  {len(d)} chars")
    (OUT / "glyphs_sprite.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + "".join(symbols) + "</svg>\n")


if __name__ == "__main__":
    main()
