"""ui/mode_{normal,nomercy,expansion,allwild,custom}.webp - 512 px mode tiles.

Signature cards fanned on a warm warung table (planks, light pool, blob shadows), mode name in Baloo 2
ExtraBold (outlined) on an ink plate. Composed at 1024 and downsampled. Faces come from cardlib at run time.
Run: .venv/bin/python -I scripts/ui_modes.py
"""
import io
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import PREVIEW, ROOT, render_svg, svg_wrap, upsert_section  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

OUT = ROOT / "ui"
S = 1024
CARD_W = 318
TMP = Path(tempfile.mkdtemp())
INK = cl.INK
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))  # noqa: E731

MODES = {
    "normal": dict(name=["Normal"], cards=["n7_blue", "skip_red", "n3_yellow", "reverse_green", "draw2_blue", "wild", "wildDraw4"],
                   tint=(255, 214, 150), accent=None),
    "nomercy": dict(name=["Tanpa Ampun"], cards=["n7_red_swap", "n0_blue_rotate", "skipAll_yellow", "discardAll_green",
                                                  "wildRoulette", "wildDraw6", "wildDraw10"],
                    tint=(255, 120, 90), accent=cl.DANGER),
    "expansion": dict(name=["Tanpa Ampun", "+ Ekspansi"], cards=["coinMercy", "wildRevDraw8", "wildFinalAttack",
                                                                  "wildSuddenDeath", "coinNoMercy"],
                      tint=(255, 205, 70), accent=cl.AMBER),
    "allwild": dict(name=["Semua Liar"], cards=["awWild", "awSkip", "awReverse", "awDraw4", "awSwap", "awTargetDraw2", "awSkipTwo"],
                    tint=(196, 190, 300), accent="suits"),
    "custom": dict(name=["Kustom"], cards=["n5_green", "draw2_red", "wild", "reverse_yellow", "awSwap", "n9_blue", "wildDraw4"],
                   tint=(255, 214, 160), accent=None),
}


def ground(tint, seed):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    base = np.array([204, 152, 100], np.float32)
    plank = 190
    idx = (x // plank).astype(int)
    shade = rng.uniform(-14, 14, 8)[idx % 8]
    grain = rng.normal(0, 1, (S // 2, S // 32)).astype(np.float32)
    g = np.asarray(Image.fromarray(((grain - grain.min()) / (np.ptp(grain)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC), np.float32) / 255
    g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
    img = base[None, None, :] + shade[..., None] + (g[..., None] - 0.5) * 26
    seam = np.abs((x % plank) - 0.5) < 3
    seam |= (x % plank) > plank - 3
    img[seam] *= 0.62
    r = np.hypot(x - 512, y - 400) / 620
    light = np.clip(1.22 - 0.85 * r ** 1.4, 0.45, 1.25)
    img *= light[..., None]
    t = np.array(tint, np.float32) / 255
    pool = np.clip(1 - r, 0, 1)[..., None] ** 1.5
    img = img * (1 + (t - 0.8) * 1.1 * pool)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert("RGBA")


def fan(canvas, keys, pivot=(512, 705), dist=262, span=72, cw=None):
    cw = cw or CARD_W
    n = len(keys)
    for i, k in enumerate(keys):
        t = (i - (n - 1) / 2) / ((n - 1) / 2)
        f = cl.face_png(k, cw * 2).resize((cw, round(cw * cl.H / cl.W)), Image.LANCZOS)
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        layer.paste(f, (pivot[0] - f.width // 2, pivot[1] - dist - f.height // 2), f)
        r = layer.rotate(-t * span / 2, resample=Image.BICUBIC, center=pivot)
        blob = Image.new("RGBA", canvas.size, (40, 22, 10, 0))
        blob.putalpha(r.split()[3].point(lambda v: int(v * 0.5)))
        shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        shadow.paste(blob, (12, 22), blob)
        canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(14)))
        canvas.alpha_composite(r)


def svg_layer(body, w=S, h=S):
    f = TMP / "l.svg"
    f.write_text(svg_wrap(body, S, S))
    render_svg(f, TMP / "l.png", width=w, height=h)
    return Image.open(TMP / "l.png").convert("RGBA")


def gear(cx, cy, r, teeth=10):
    pts = []
    for i in range(teeth * 4):
        a = math.tau * i / (teeth * 4)
        rr = r if (i % 4) in (1, 2) else r * 0.8
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "Z"
    return (f'<path d="{d}" fill="{cl.GOLD}" stroke="{INK}" stroke-width="12" stroke-linejoin="round"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r*0.38}" fill="{cl.PAPER}" stroke="{INK}" stroke-width="10"/>')


def sliders(x, y, w):
    out = []
    for i, (kx, c) in enumerate(((0.3, cl.FIELD["red"]), (0.7, cl.FIELD["blue"]), (0.5, cl.FIELD["green"]))):
        yy = y + i * 54
        out.append(f'<rect x="{x}" y="{yy-9}" width="{w}" height="18" rx="9" fill="{cl.PAPER}" stroke="{INK}" stroke-width="7"/>')
        out.append(f'<circle cx="{x + w*kx}" cy="{yy}" r="24" fill="{c}" stroke="{INK}" stroke-width="8"/>')
    return "".join(out)


def plate(lines, accent):
    w, h = 800, 215 if len(lines) == 2 else 150
    x, y = (S - w) / 2, 790 + (0 if len(lines) == 2 else 30)
    defs = ""
    if accent == "suits":   # all-wild: the plate's inner line runs through the four suit colours
        cols = [cl.FIELD[k] for k in ("red", "yellow", "green", "blue")]
        stops = "".join(f'<stop offset="{i / 4}" stop-color="{c}"/><stop offset="{(i + 1) / 4}" stop-color="{c}"/>' for i, c in enumerate(cols))
        defs = f'<defs><linearGradient id="sg" gradientUnits="userSpaceOnUse" x1="{x}" y1="0" x2="{x + w}" y2="0">{stops}</linearGradient></defs>'
        accent = "url(#sg)"
    body = defs + (f'<rect x="{x+8}" y="{y+14}" width="{w}" height="{h}" rx="30" fill="#2a1a0e" opacity="0.35"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="30" fill="{INK}"/>'
            f'<rect x="{x+10}" y="{y+10}" width="{w-20}" height="{h-20}" rx="22" fill="none" stroke="{accent or cl.GOLD}" stroke-width="{7 if defs else 5}"/>')
    if len(lines) == 1:
        d, _, _ = cl.text_c("baloo800", lines[0], 76, S / 2, y + h / 2, maxw=w - 90)
        body += f'<path d="{d}" fill="{cl.PAPER}"/>'
    else:
        d1, _, _ = cl.text_c("baloo800", lines[0], 62, S / 2, y + h * 0.31, maxw=w - 90)
        d2, _, _ = cl.text_c("baloo800", lines[1], 62, S / 2, y + h * 0.70, maxw=w - 90)
        body += f'<path d="{d1}" fill="{cl.PAPER}"/><path d="{d2}" fill="{cl.GOLD}"/>'
    return svg_layer(body)


def tile(mode):
    m = MODES[mode]
    im = ground(m["tint"], list(MODES).index(mode) * 37 + 11)   # fixed seed: str hash() changes per run
    if mode == "expansion":
        fan(im, ["wildRevDraw8", "wildFinalAttack", "wildSuddenDeath"], pivot=(512, 560), dist=240, span=44, cw=270)
        for kind, cx in (("mercy", 318), ("nomercy", 706)):
            coin = svg_layer(cl.coin_face(kind, cx, 600, 172, "x" + kind))
            blob = Image.new("RGBA", im.size, (40, 22, 10, 0))
            blob.putalpha(coin.split()[3].point(lambda v: int(v * 0.5)))
            sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
            sh.paste(blob, (10, 22), blob)
            im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
            im.alpha_composite(coin)
    else:
        fan(im, m["cards"])
    if mode == "custom":
        im.alpha_composite(svg_layer(gear(810, 270, 120) + sliders(70, 170, 190)))
    im.alpha_composite(plate(m["name"], m["accent"]))
    return im.convert("RGB").resize((512, 512), Image.LANCZOS)


def save(im, path):
    for q in (86, 80, 74, 68, 60, 52):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= 58_000:
            break
    Path(path).write_bytes(buf.getvalue())
    return q, buf.tell()


def main():
    res, tiles = {}, []
    for mode in MODES:
        im = tile(mode)
        res[mode] = save(im, OUT / f"mode_{mode}.webp")
        tiles.append(Image.open(OUT / f"mode_{mode}.webp").convert("RGB"))
    paper = rgb(cl.PAPER)
    sheet = Image.new("RGB", (5 * 532 + 20, 512 + 140 + 40), paper)
    for i, t in enumerate(tiles):
        sheet.paste(t, (20 + i * 532, 20))
        sheet.paste(t.resize((120, 120), Image.LANCZOS), (20 + i * 532, 552))
    sheet.save(PREVIEW / "ui_modes.png")
    print(res)


if __name__ == "__main__":
    main()
