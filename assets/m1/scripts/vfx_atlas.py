"""vfx/vfx_atlas.png (512x512 RGBA) + vfx_atlas.json + vfx/vignette.png + preview/vfx_atlas.png.

Every sprite is drawn as SVG (house style: ink outline, palette colours, glyphs from brand/glyphs),
rasterised with resvg and packed on a fixed grid. Re-run: .venv/bin/python -I scripts/vfx_atlas.py
"""
import json
import math
import random
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brand_logo import burst_path, burst_points, spike_lengths  # noqa: E402
from brandlib import FONTS, PREVIEW, ROOT, fmt, glyph_path, load_palette, mix, render_svg, svg_wrap  # noqa: E402

P = load_palette()
N, A = P["neutrals"], P["accents"]
INK, PAPER, PANEL, MIST, GOLD = N["ink"], N["paper"], N["panel"], N["mist"], N["gold"]
GOLD_LIGHT = A["gold_light"]
SUIT = {k: P["suits"][k]["field"] for k in ("red", "yellow", "green", "blue")}
GLYPH = {"red": "suit_bara", "yellow": "suit_kunyit", "green": "suit_daun", "blue": "suit_laut"}
OUT = ROOT / "vfx"
SIZE = 512
TMP = Path(tempfile.mkdtemp(prefix="vfx_"))


def raster(body: str, w: int, h: int, vb=None) -> Image.Image:
    f = TMP / "s.svg"
    f.write_text(svg_wrap(body, w, h, vb))
    render_svg(f, TMP / "s.png", width=w, height=h)
    return Image.open(TMP / "s.png").convert("RGBA")


# ----------------------------------------------------------------------------- sprites
def dust(frame: int) -> str:
    """Cartoon dust puff with ink outline: lobed cloud, flat-ish base, shaded lower-right.
    Frames: 0 small tight 5-lobe puff, 1 bigger 7 lobes, 2 big 8 lobes with a ragged top and a hole,
    3 broken into separate thin puffs (alpha .8)."""
    rng = random.Random(77 + frame)
    cx, cy = 56, 62
    cs = []
    if frame == 0:
        cs = [(cx, cy + 2, 17)] + [(cx + dx, cy + dy, r) for dx, dy, r in ((-17, 6, 11), (17, 6, 11), (-9, -8, 12), (10, -9, 11), (0, 12, 10))]
    elif frame == 1:
        cs = [(cx, cy, 22)] + [(cx + dx, cy + dy, r) for dx, dy, r in ((-27, 8, 14), (27, 8, 14), (-20, -13, 15), (19, -15, 14), (0, -22, 13), (-8, 19, 12), (12, 19, 12))]
    elif frame == 2:
        cs = [(cx - 8, cy, 17)] + [(cx + dx, cy + dy, r) for dx, dy, r in ((-36, 10, 11), (34, 9, 12), (-30, -14, 12), (28, -15, 12), (-8, -30, 10), (14, -29, 9), (-18, 22, 9), (20, 24, 9), (44, -2, 6))]
    else:
        cs = []
        for (px, py, k) in ((-40, 6, 1.0), (38, 8, .9), (-24, -26, .8), (22, -28, .75), (0, 30, .7), (52, -12, .45), (-50, -14, .45), (-6, -42, .4)):
            px, py = px * .8, py * .8          # keep every puff (and its outline) inside the 112 px cell
            cs += [(cx + px, cy + py, 8 * k), (cx + px + 8 * k, cy + py + 3 * k, 6 * k), (cx + px - 6 * k, cy + py + 4 * k, 5.5 * k)]
    sw = 3.6 if frame == 3 else 4.5
    ink = "".join(f'<circle cx="{fmt(x)}" cy="{fmt(y)}" r="{fmt(r + sw)}"/>' for x, y, r in cs)
    shade = "".join(f'<circle cx="{fmt(x)}" cy="{fmt(y)}" r="{fmt(r)}"/>' for x, y, r in cs)
    body = "".join(f'<circle cx="{fmt(x - r * .14)}" cy="{fmt(y - r * .16)}" r="{fmt(r * .9)}"/>' for x, y, r in cs)
    # small ink swirl ticks on the biggest lobes give the cartoon "fold" lines
    folds = ""
    if frame < 3:
        for x, y, r in sorted(cs, key=lambda c: -c[2])[:3]:
            folds += (f'<path d="M{fmt(x - r * .35)} {fmt(y + r * .1)}Q{fmt(x - r * .05)} {fmt(y + r * .45)} {fmt(x + r * .4)} {fmt(y + r * .25)}" '
                      f'fill="none" stroke="{MIST}" stroke-width="2.4" stroke-linecap="round"/>')
    op = (1, 1, .92, .8)[frame]
    return (f'<g opacity="{op}"><g fill="{INK}">{ink}</g><g fill="{PANEL}">{shade}</g>'
            f'<g fill="{PAPER}">{body}</g>{folds}</g>')


def spark() -> str:
    """Four-point sparkle fleck: long vertical/horizontal rays, concave sides."""
    d = "M32 3Q35 29 61 32Q35 35 32 61Q29 35 3 32Q29 29 32 3Z"
    small = "M50 11Q51.2 19 59 20Q51.2 21 50 29Q48.8 21 41 20Q48.8 19 50 11Z"
    return (f'<path d="{d}" fill="{GOLD_LIGHT}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
            f'<path d="M32 15Q33.4 30.6 49 32Q33.4 33.4 32 49Q30.6 33.4 15 32Q30.6 30.6 32 15Z" fill="{PAPER}"/>'
            f'<path d="{small}" fill="{GOLD}" stroke="{INK}" stroke-width="1.6" stroke-linejoin="round" transform="translate(-30 22) scale(.9)"/>')


def glyph_sprite(suit: str, size: int, pad: float, sw=1.3) -> str:
    s = (size - 2 * pad) / 24
    return (f'<g transform="translate({fmt(pad)} {fmt(pad)}) scale({fmt(s)})"><path d="{glyph_path(GLYPH[suit])}" '
            f'fill="{SUIT[suit]}" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round"/></g>')


def confetti(kind: str) -> str:
    if kind in SUIT:
        return glyph_sprite(kind, 48, 4.5, 1.85)   # ~3 px outline, same weight as the gold strip/dot
    if kind == "gold_strip":
        return (f'<rect x="4" y="15" width="40" height="18" rx="5" fill="{GOLD}" stroke="{INK}" stroke-width="3"/>'
                f'<rect x="8" y="19" width="32" height="5" rx="2.5" fill="{GOLD_LIGHT}"/>')
    return (f'<circle cx="24" cy="24" r="12" fill="{GOLD}" stroke="{INK}" stroke-width="3"/>'
            f'<circle cx="20" cy="20" r="4" fill="{GOLD_LIGHT}"/>')


def burst_sprite(size: int, n: int, seed: int, a: float, outline: float, lo, hi, depth, blank=False, block=None) -> str:
    c = size / 2 - (block[0] / 2 if block else 0)
    L = spike_lengths(n, lo, hi, seed)
    outer = burst_path(burst_points(c, c, a, a * .96, 2.25, L, depth, phase=.3, lean=.05), 3.5, 6)
    inner = burst_path(burst_points(c, c, a, a * .96, 2.25, [l * (.5 if blank else .62) for l in L], depth,
                                    phase=.3, lean=.05, grow=-(14 if blank else 12)), 3, 5)
    o = ""
    if block:   # the logo burst's offset ink block
        o += f'<path d="{outer}" fill="{INK}" stroke="{INK}" stroke-width="{outline}" stroke-linejoin="round" transform="translate({block[0]} {block[1]})"/>'
    o += (f'<path d="{outer}" fill="{GOLD}" stroke="{INK}" stroke-width="{outline}" stroke-linejoin="round"/>'
          f'<path d="{inner}" fill="{GOLD_LIGHT}"/>')
    if blank:
        o += (f'<path d="{inner}" fill="none" stroke="{GOLD}" stroke-width="2.5" transform="translate({c} {c}) scale(.86) translate({-c} {-c})"/>')
    return o


def crack() -> str:
    """Floor crack decal: tapered jagged fractures from the impact point, ink at 85 % alpha."""
    rng = random.Random(9)
    c = 96
    polys = []

    def fracture(x, y, ang, length, w0, depth):
        pts, steps = [(x, y)], max(3, int(length / 16))
        for i in range(steps):
            ang += rng.uniform(-.7, .7)
            step = length / steps * rng.uniform(.7, 1.15)
            x, y = x + math.cos(ang) * step, y + math.sin(ang) * step
            pts.append((x, y))
            if depth and i > 0 and rng.random() < .3:
                fracture(x, y, ang + rng.choice((-1, 1)) * rng.uniform(.6, 1.0), length * .5, w0 * .6, depth - 1)
        left, right = [], []
        for i, (px, py) in enumerate(pts):
            q = pts[min(i + 1, len(pts) - 1)]
            r = pts[max(i - 1, 0)]
            tx, ty = q[0] - r[0], q[1] - r[1]
            tl = math.hypot(tx, ty) or 1
            nx, ny = -ty / tl, tx / tl
            w = w0 * (1 - i / len(pts)) ** 1.1 / 2
            left.append((px + nx * w, py + ny * w))
            right.append((px - nx * w, py - ny * w))
        polys.append(left + right[::-1])

    for k in range(6):
        fracture(c, c, 2 * math.pi * k / 6 + rng.uniform(-.25, .25), rng.uniform(56, 84), rng.uniform(13, 17), 1)
    d = "".join("M" + "L".join(f"{fmt(x, 1)} {fmt(y, 1)}" for x, y in p) + "Z" for p in polys)
    hub = burst_path(burst_points(c, c, 13, 13, 2.4, [12, 20, 10, 18, 13, 21], 4, phase=.2), 1, 1.5)
    # paper lip offset down-right under the ink: reads as a lit edge, keeps the decal visible on dark felt/wood
    return (f'<g opacity=".5" fill="{PAPER}" transform="translate(1.6 2.2)"><path d="{d}"/><path d="{hub}"/></g>'
            f'<g opacity=".88" fill="{INK}"><path d="{d}"/><path d="{hub}"/></g>')


# ----------------------------------------------------------------------------- layout
SPRITES = []   # (name, x, y, w, h, body)


def layout():
    for i in range(4):
        SPRITES.append((f"dust_{i}", i * 112, 0, 112, 112, dust(i), (56, 60)))
    SPRITES.append(("spark", 448, 0, 64, 64, spark(), (32, 32)))
    names = ["confetti_red", "confetti_yellow", "confetti_green", "confetti_blue", "confetti_gold_strip", "confetti_gold_dot"]
    kinds = ["red", "yellow", "green", "blue", "gold_strip", "gold_dot"]
    for i, (n, k) in enumerate(zip(names, kinds)):
        SPRITES.append((n, i * 48, 112, 48, 48, confetti(k), (24, 24)))
    for i, k in enumerate(("red", "yellow", "green", "blue")):
        SPRITES.append((f"glyph_{GLYPH[k][5:]}", i * 80 + 0, 168, 80, 80, glyph_sprite(k, 80, 4, 1.25), (40, 40)))
    SPRITES.append(("burst", 0, 256, 192, 192, burst_sprite(192, 14, 11, 61, 6, 20, 33, 11, block=(5, 7)), (93, 96)))
    SPRITES.append(("crack", 192, 256, 192, 192, crack(), (96, 96)))
    SPRITES.append(("stamp_blank", 384, 256, 128, 128, burst_sprite(128, 16, 5, 39, 5, 12, 21, 8, blank=True), (64, 64)))


def build_atlas():
    layout()
    atlas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    meta = {}
    for name, x, y, w, h, body, pivot in SPRITES:
        atlas.alpha_composite(raster(body, w, h), (x, y))
        meta[name] = {"x": x, "y": y, "w": w, "h": h, "pivot": list(pivot),
                      "uv": [x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE]}
    OUT.mkdir(exist_ok=True)
    atlas.save(OUT / "vfx_atlas.png", optimize=True)
    doc = {"image": "vfx_atlas.png", "size": [SIZE, SIZE], "origin": "top-left, y down",
           "alpha": "straight (not premultiplied)",
           "notes": {"dust_0..3": "play in order, ~0.35 s; tint multiplies (white-ish source)",
                     "confetti_*": "suit colours baked, gold strip + dot",
                     "glyph_*": "colour-pick orbit sprites, one per suit",
                     "stamp_blank": "numeral goes in the paper panel",
                     "crack": "ink at 88 % alpha over a 50 % paper lip (offset down-right); alpha-blend, or multiply on light ground"},
           "sprites": meta}
    (OUT / "vfx_atlas.json").write_text(json.dumps(doc, indent=1))
    return atlas, meta


def vignette():
    s = 256
    y, x = np.mgrid[0:s, 0:s]
    r = np.hypot((x - s / 2 + .5) / (s / 2), (y - s / 2 + .5) / (s / 2))      # 0 centre, 1.41 corner
    t = np.clip((r - .35) / (1.2 - .35), 0, 1)
    alpha = (t * t * (3 - 2 * t)) * 0.62
    col = np.array([int(P["back"]["field"][i:i + 2], 16) for i in (1, 3, 5)], float)
    # warm tint: pull the colour toward the paper-gold at the centre of the ramp
    tint = np.array([int(GOLD[i:i + 2], 16) for i in (1, 3, 5)], float)
    rgb = col[None, None, :] * (1 - 0.0) * np.ones((s, s, 1))
    mixk = np.clip(1 - t * 1.6, 0, 1)[..., None] * .35
    rgb = rgb * (1 - mixk) + tint * mixk
    im = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
    Image.fromarray(im, "RGBA").save(OUT / "vignette.png", optimize=True)


def checker(size, a, b, step=16):
    im = Image.new("RGB", (size, size), a)
    d = ImageDraw.Draw(im)
    for yy in range(0, size, step):
        for xx in range(0, size, step):
            if (xx // step + yy // step) % 2:
                d.rectangle([xx, yy, xx + step - 1, yy + step - 1], fill=b)
    return im


def preview(atlas):
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 18)
    W = 512 * 2 + 3 * 24 + 280
    im = Image.new("RGB", (W, 512 + 130), PAPER)
    d = ImageDraw.Draw(im)
    d.text((24, 16), "vfx_atlas.png on dark checker", font=f, fill=INK)
    d.text((24 + 512 + 24, 16), "on light checker", font=f, fill=INK)
    for i, (bg, a_, b_) in enumerate((("dark", "#2B2622", "#3A332D"), ("light", "#F4EEE2", "#DDD3C0"))):
        c = checker(512, a_, b_).convert("RGBA")
        c.alpha_composite(atlas)
        im.paste(c.convert("RGB"), (24 + i * (512 + 24), 48))
    # dust frames in sequence on ground colour + vignette sample
    x0 = 24 + 2 * (512 + 24)
    d.text((x0, 16), "vignette.png over a mid-brown", font=f, fill=INK)
    v = Image.open(OUT / "vignette.png").convert("RGBA")
    base = Image.new("RGBA", (256, 256), "#8A6642")
    base.alpha_composite(v)
    im.paste(base.convert("RGB"), (x0, 48))
    d.text((x0, 320), "dust 0..3 at 1:1 on ground", font=f, fill=INK)
    g = Image.new("RGBA", (112 * 4 // 2 + 8, 70), "#8A6642")
    for i in range(4):
        t = atlas.crop((i * 112, 0, i * 112 + 112, 112)).resize((56, 56), Image.LANCZOS)
        g.alpha_composite(t, (i * 56 + 4, 6))
    im.paste(g.convert("RGB"), (x0, 346))
    d.text((24, 512 + 62), "Grid: dust 4x112, spark 64, confetti 6x48, glyphs 4x80, burst 192, crack 192, stamp_blank 128.", font=f, fill=INK)
    im.save(PREVIEW / "vfx_atlas.png")


if __name__ == "__main__":
    atlas, meta = build_atlas()
    vignette()
    preview(atlas)
    print(len(meta), "sprites;", (OUT / "vfx_atlas.png").stat().st_size, "bytes")
