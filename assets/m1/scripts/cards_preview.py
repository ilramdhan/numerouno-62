"""Card previews: hero sheet, full contact sheet (+ CVD / grey), fan test, icon + stamp sheet.

Run after cards_build.py: .venv/bin/python -I scripts/cards_preview.py [hero|all|fan|icons]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import CVD_MATRICES, PREVIEW, hex_to_rgb, render_svg, svg_wrap  # noqa: E402

TABLE = (226, 196, 150)      # light wooden table stand-in
PAPER = tuple(int(v * 255) for v in hex_to_rgb(cl.PAPER))
HERO = ["reverse_red", "skip_blue", "draw2_yellow", "draw4_green", "wild", "wildDraw4",
        "wildDraw10", "wildRoulette", "n7_red", "n6_green", "n9_blue", "back", "wildFinalAttack", "n10_yellow", "wildRevDraw8", "awSwap"]
FAN = ["n7_red", "skip_blue", "n6_green", "draw2_yellow", "wildDraw4", "reverse_green", "n9_yellow",
       "discardAll_red", "wildRoulette", "n10_blue"]


def sheet(keys, width, cols, pad, bg=PAPER):
    h = round(width * cl.H / cl.W)
    rows = -(-len(keys) // cols)
    im = Image.new("RGB", (pad + cols * (width + pad), pad + rows * (h + pad)), bg)
    for i, k in enumerate(keys):
        f = cl.face_png(k, width)
        im.paste(f, (pad + (i % cols) * (width + pad), pad + (i // cols) * (h + pad)), f)
    return im


def cvd(im, kind):
    a = np.asarray(im, dtype=float) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    if kind == "grey":
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        lin = np.repeat(y[..., None], 3, axis=2)
    else:
        lin = np.clip(lin @ CVD_MATRICES[kind].T, 0, 1)
    out = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))


def hero():
    im = sheet(HERO, 320, 8, 24, TABLE)
    im.save(PREVIEW / "cards_hero.png")


def all_sheets():
    keys = [c["key"] for c in cl.all_cards()]
    im = sheet(keys, 160, 13, 10, TABLE)
    im.save(PREVIEW / "cards_all.png")
    for k in ("protan", "deutan", "tritan", "grey"):
        cvd(im, k).save(PREVIEW / f"cards_all_{k}.png")


def fan():
    """Hand of 10 at phone scale (110 px cards, 35 % of each visible), flat and arced, plus a 2x zoom."""
    w, h = 110, round(110 * cl.H / cl.W)
    step = round(w * 0.35)
    cw = step * (len(FAN) - 1) + w
    im = Image.new("RGB", (cw + 60, h * 2 + 150), TABLE)
    for i, k in enumerate(FAN):
        f = cl.face_png(k, w)
        im.paste(f, (30 + i * step, 24), f)
    for i, k in enumerate(FAN):                      # arced hand, as held
        t = i - (len(FAN) - 1) / 2
        f = cl.face_png(k, w).rotate(-t * 4.5, resample=Image.BICUBIC, expand=True)
        x = 30 + i * step + (w - f.width) // 2
        y = h + 70 + round(t * t * 1.6)
        im.paste(f, (x, y), f)
    big = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
    out = Image.new("RGB", (big.width, big.height + im.height + 10), TABLE)
    out.paste(im, (0, 0))
    out.paste(big, (0, im.height + 10))
    out.save(PREVIEW / "cards_fan.png")


def icons():
    names = list(cl.ICONS)
    tiles, n, s = [], len(names), 96
    col = cl.colours(cl.FIELD["blue"])
    for i, nm in enumerate(names):
        tiles.append(cl.place(cl.ICONS[nm](), 60 + (i % 10) * 108, 60 + (i // 10) * 108, 84, col, 3.4))
    y0 = 12 + (-(-n // 10)) * 108
    for i, nm in enumerate(names):                   # 48 px legibility row
        tiles.append(cl.place(cl.ICONS[nm](), 30 + i * 38, y0 + 17, 30, col, 1.25))
    x = 12
    for v in cl.STAMP:
        d, b = cl.stamp(v, x + 105, y0 + 160, 1.0, "pv")
        tiles.append(f"<defs>{d}</defs>{b}")
        x += 216
    wv, hv = 1100, y0 + 290
    tmp = cl.CACHE / "icons_sheet.svg"
    tmp.write_text(svg_wrap(f'<rect width="{wv}" height="{hv}" fill="{cl.PAPER}"/>' + "".join(tiles), wv, hv,
                            extra=' xmlns:xlink="http://www.w3.org/1999/xlink"'))
    render_svg(tmp, PREVIEW / "cards_icons.png")


if __name__ == "__main__":
    what = sys.argv[1:] or ["hero", "all", "fan", "icons"]
    for w in what:
        {"hero": hero, "all": all_sheets, "fan": fan, "icons": icons}[w]()
    print("previews:", what)
