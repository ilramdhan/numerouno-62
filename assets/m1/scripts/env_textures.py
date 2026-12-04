"""Arena textures (BRIEF 4.3): env/warung_atlas.png, env/felt_warung.png, env/blob_shadow.png.
Run: .venv/bin/python -I scripts/env_textures.py   (re-runnable, deterministic)
ENV_ARENA=pasarmalam|rooftop|posronda writes <arena>_atlas.png + felt_<arena>.png to assets/m4/arenas/<arena>/
(palette cells from env_common.PALETTE, painted regions by env_arena_<id>.paint, felt by env_arena_<id>.felt)."""
import sys, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from env_common import *
from brandlib import FONTS

rng = np.random.default_rng(62)


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(c, f):
    return tuple(int(max(0, min(255, round(v * f)))) for v in c)


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def font(key, size):
    return ImageFont.truetype(str(FONTS[key]), size)


def periodic_noise(n, sigma, seed):
    """Tileable smooth noise in -1..1 (FFT low-pass of white noise)."""
    r = np.random.default_rng(seed).standard_normal((n, n))
    fx = np.fft.fftfreq(n)[:, None]; fy = np.fft.fftfreq(n)[None, :]
    f = np.fft.fft2(r) * np.exp(-(fx ** 2 + fy ** 2) * (2 * math.pi * sigma) ** 2 / 2)
    o = np.real(np.fft.ifft2(f))
    return o / np.abs(o).max()


# ------------------------------------------------------------------ atlas
def region_img(name, color=(0, 0, 0, 0)):
    x, y, w, h = REGIONS[name]
    return Image.new("RGBA", (w, h), color)


def paste(atlas, name, im):
    x, y, w, h = REGIONS[name]
    atlas.paste(im, (x, y))


def bleed(im, rounds=12):
    """Push colour under transparent pixels so mips and bilinear taps do not fringe."""
    a = np.asarray(im).astype(np.float32)
    col, al = a[..., :3].copy(), a[..., 3]
    known = al > 8
    for _ in range(rounds):
        acc = np.zeros_like(col); cnt = np.zeros(al.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1)); c = np.roll(col, (dy, dx), (0, 1))
            acc += c * k[..., None]; cnt += k
        new = (~known) & (cnt > 0)
        col[new] = acc[new] / cnt[new][:, None]
        known |= new
    if (~known).any():
        col[~known] = col[known].mean(0)
    out = np.dstack([col, al]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def chalk(im, strength=0.35, seed=1):
    """Erode a drawn layer with grain so it reads as chalk."""
    a = np.asarray(im).astype(np.float32)
    g = np.random.default_rng(seed).random(a.shape[:2])
    g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))) / 255
    a[..., 3] *= np.clip(1 - strength * (g * 2.2 - 0.5), 0.35, 1)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def make_menu():
    W, H = REGIONS["menu"][2:]
    board = rgb(PALETTE["board"])
    base = Image.new("RGBA", (W, H), board + (255,))
    n = periodic_noise(512, 18, 5)[:H, :W]
    arr = np.asarray(base).astype(np.float32)
    arr[..., :3] *= (1 + 0.06 * n[..., None])
    # wiped chalk haze
    haze = Image.new("L", (W, H), 0); d = ImageDraw.Draw(haze)
    for _ in range(14):
        x, y = rng.integers(20, W - 20), rng.integers(20, H - 20)
        d.ellipse([x - 70, y - 18, x + 70, y + 18], fill=int(rng.integers(10, 26)))
    hz = np.asarray(haze.filter(ImageFilter.GaussianBlur(14))) / 255.0
    arr[..., :3] += hz[..., None] * 90
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    paper, gold, pink = (250, 243, 231), (246, 214, 130), (240, 150, 128)
    d.text((W / 2, 46), "MENU", font=font("bungee", 60), fill=gold + (255,), anchor="mm")
    d.line([(60, 88), (W - 60, 88)], fill=paper + (230,), width=4)
    rows = [("KOPI", "5RB", paper), ("TEH MANIS", "4RB", paper), ("MI GORENG", "8RB", pink), ("ES JERUK", "6RB", paper)]
    f = font("baloo800", 54)
    for i, (a, b, c) in enumerate(rows):
        y = 132 + i * 66
        d.text((30, y), a, font=f, fill=c + (255,), anchor="lm")
        d.text((W - 30, y), b, font=f, fill=gold + (255,), anchor="rm")
        x0 = 30 + d.textlength(a, font=f) + 14; x1 = W - 30 - d.textlength(b, font=f) - 14
        for x in range(int(x0), int(x1), 16):
            d.ellipse([x, y + 12, x + 5, y + 17], fill=paper + (170,))
    base.alpha_composite(chalk(lay, 0.4, 3))
    return base


def make_label(name, bg, lines, fg, accent=None, cat=False):
    W, H = REGIONS[name][2:]
    im = Image.new("RGBA", (W, H), rgb(bg) + (255,)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([6, 6, W - 7, H - 7], radius=14, outline=rgb(fg) + (255,), width=5)
    tx = W / 2 + (40 if cat else 0)
    n = len(lines)
    for i, (t, key, size) in enumerate(lines):
        y = H / 2 + (i - (n - 1) / 2) * (H * 0.36)
        d.text((tx, y), t, font=font(key, size), fill=rgb(accent if (accent and i == 0) else fg) + (255,), anchor="mm")
    if cat:   # fictional mascot: a round cat head
        cx, cy, r = 52, H / 2 + 6, 28
        c = rgb(fg)
        d.polygon([(cx - r, cy - 8), (cx - r + 4, cy - r - 14), (cx - 6, cy - r + 4)], fill=c)
        d.polygon([(cx + r, cy - 8), (cx + r - 4, cy - r - 14), (cx + 6, cy - r + 4)], fill=c)
        d.ellipse([cx - r, cy - r, cx + r, cy + r - 4], fill=c)
        for sx in (-1, 1):
            d.ellipse([cx + sx * 11 - 4, cy - 8, cx + sx * 11 + 4, cy], fill=rgb(bg))
    return im


def make_sachets():
    W, H = REGIONS["sachets"][2:]
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cols = ["lid_red", "lid_yellow", "lid_green", "lid_blue", "coral", "lid_yellow"]
    n = 6; ch = H / n
    d.rectangle([W / 2 - 3, 0, W / 2 + 3, H], fill=rgb(PALETTE["cream_shadow"]) + (255,))
    for i in range(n):
        c = rgb(PALETTE[cols[i]]); y0 = i * ch + 5; y1 = (i + 1) * ch - 5
        d.rounded_rectangle([10, y0, W - 10, y1], radius=8, fill=c + (255,))
        d.rounded_rectangle([10, y0, W - 10, y0 + 9], radius=4, fill=shade(c, 0.82) + (255,))
        d.rounded_rectangle([22, y0 + 20, W - 22, y1 - 12], radius=6, fill=rgb(PALETTE["cream"]) + (255,))
        d.ellipse([W / 2 - 9, (y0 + y1) / 2 - 5, W / 2 + 9, (y0 + y1) / 2 + 13], fill=shade(c, 0.9) + (255,))
    return im


def make_leaf(name, tip_curve=0.0):
    W, H = REGIONS[name][2:]
    S = 4
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pts_l, pts_r = [], []
    for i in range(41):
        t = i / 40
        w = math.sin(math.pi * t ** 0.8) ** 0.75 * (0.46 * W)
        y = (0.97 - 0.94 * t) * H
        pts_l.append(((W / 2 - w) * S, y * S)); pts_r.append(((W / 2 + w) * S, y * S))
    d.polygon(pts_l + pts_r[::-1], fill=rgb(PALETTE["leaf"]) + (255,))
    d.polygon([(W / 2 * S, 0.97 * H * S)] + pts_r[::-1], fill=rgb(PALETTE["leaf_dark"]) + (255,))
    d.polygon(pts_l + [(W / 2 * S, 0.03 * H * S)], fill=rgb(PALETTE["leaf"]) + (255,))
    d.line([(W / 2 * S, H * S), (W / 2 * S, 0.05 * H * S)], fill=rgb(PALETTE["leaf_light"]) + (255,), width=int(0.05 * W * S))
    for i in range(3, 38, 5):
        (xl, y), (xr, _) = pts_l[i], pts_r[i]
        d.line([(W / 2 * S, y + 0.05 * H * S), (xl + 0.2 * (W / 2 * S - xl), y)], fill=rgb(PALETTE["leaf_light"]) + (150,), width=S)
        d.line([(W / 2 * S, y + 0.05 * H * S), (xr - 0.2 * (xr - W / 2 * S), y)], fill=rgb(PALETTE["leaf"]) + (170,), width=S)
    return im.resize((W, H), Image.LANCZOS)


def make_fallen():
    W, H = REGIONS["leaf_small"][2:]
    S = 4
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    c = rgb(PALETTE["fallen"])
    d.ellipse([6 * S, 20 * S, (W - 6) * S, (H - 20) * S], fill=c + (255,))
    d.polygon([(2 * S, H / 2 * S), (14 * S, 22 * S), (14 * S, (H - 22) * S)], fill=c + (255,))
    d.polygon([((W - 2) * S, H / 2 * S), ((W - 14) * S, 22 * S), ((W - 14) * S, (H - 22) * S)], fill=c + (255,))
    d.line([(4 * S, H / 2 * S), ((W - 4) * S, H / 2 * S)], fill=shade(c, 0.82) + (255,), width=2 * S)
    return im.resize((W, H), Image.LANCZOS)


def make_skyline():
    """Distant kampung roofline with palms and poles, hazy, alpha above the roofs."""
    W, H = REGIONS["skyline"][2:]
    S = 2
    haze = rgb(PALETTE["haze"]); top = shade(rgb(PALETTE["sky"]), 0.916)   # meets the sky cell's bottom
    g = np.linspace(0, 1, H * S)[:, None, None] ** 1.6
    bg = np.array(top, np.float32) * (1 - g) + np.array(haze, np.float32) * g
    im = Image.fromarray(np.broadcast_to(bg, (H * S, W * S, 3)).astype(np.uint8)).convert("RGBA"); d = ImageDraw.Draw(im)
    r = np.random.default_rng(7)
    far, mid, near = mix(haze, (196, 150, 120), 0.45), mix(haze, (186, 128, 100), 0.7), mix(haze, (150, 132, 108), 0.85)
    roof_far, roof_near = mix(haze, (204, 120, 90), 0.55), mix(haze, (200, 108, 80), 0.85)
    green_far, green = mix(haze, (132, 160, 120), 0.6), mix(haze, (112, 150, 108), 0.9)

    def palm(x, base, h, col):
        d.line([(x, base), (x + h * 0.08, base - h)], fill=col + (255,), width=max(3, int(h * 0.05)))
        cx, cy = x + h * 0.08, base - h
        for a in (-160, -125, -90, -55, -20, 10, 190):
            ex, ey = cx + math.cos(math.radians(a)) * h * 0.42, cy + math.sin(math.radians(a)) * h * 0.3 + h * 0.1
            d.polygon([(cx, cy - h * 0.03), (ex, ey), (cx, cy + h * 0.06)], fill=col + (255,))
            d.ellipse([ex - h * 0.08, ey - h * 0.07, ex + h * 0.08, ey + h * 0.07], fill=col + (255,))

    def tree(x, base, h, col):
        for k in range(4):
            ox, oy, rr = r.uniform(-h * .3, h * .3), r.uniform(-h * .25, h * .1), r.uniform(h * .3, h * .45)
            d.ellipse([x + ox - rr, base - h * .6 + oy - rr, x + ox + rr, base - h * .6 + oy + rr], fill=col + (255,))
        d.rectangle([x - h * .04, base - h * .5, x + h * .04, base], fill=col + (255,))

    def houses(base, hmin, hmax, wall, roof, step):
        x = -20
        while x < W * S + 20:
            w = r.uniform(step * 0.8, step * 1.6); h = r.uniform(hmin, hmax)
            d.rectangle([x, base - h, x + w, base], fill=wall + (255,))
            if r.random() < 0.75:
                rh = r.uniform(0.35, 0.6) * h
                d.polygon([(x - 8, base - h), (x + w / 2, base - h - rh), (x + w + 8, base - h)], fill=roof + (255,))
            else:
                d.rectangle([x - 6, base - h - 10, x + w + 6, base - h], fill=roof + (255,))
            if r.random() < 0.5:
                wx = x + r.uniform(0.2, 0.6) * w
                d.rectangle([wx, base - h * 0.7, wx + w * 0.16, base - h * 0.4], fill=mix(wall, haze, 0.5) + (255,))
            x += w + r.uniform(-6, 26)

    B = H * S
    for x in r.uniform(0, W * S, 9):
        palm(x, B - 60, r.uniform(200, 290), green_far)
    for x in r.uniform(0, W * S, 7):
        tree(x, B - 40, r.uniform(150, 210), green_far)
    houses(B - 20, 90, 170, far, roof_far, 120)
    for x in r.uniform(0, W * S, 6):
        palm(x, B - 20, r.uniform(170, 250), green)
    for x in r.uniform(0, W * S, 6):
        tree(x, B - 10, r.uniform(110, 170), green)
    houses(B, 60, 120, mid, roof_near, 150)
    for x in np.arange(90, W * S, 430):     # power poles + sagging wires
        d.rectangle([x - 4, B - 300, x + 4, B], fill=near + (255,))
        d.rectangle([x - 34, B - 290, x + 34, B - 282], fill=near + (255,))
        pts = [(x + t * 430, B - 286 + 40 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 24)]
        d.line(pts, fill=near + (200,), width=3)
    d.rectangle([0, B - 16, W * S, B], fill=mid + (255,))
    return im.resize((W, H), Image.LANCZOS)


def make_planks(name, base_hex, vary=0.07, seed=1, worn=None):
    W, H = REGIONS[name][2:]
    r = np.random.default_rng(seed)
    base = np.array(rgb(base_hex), np.float32)
    arr = np.zeros((H, W, 3), np.float32)
    x = 0
    edges = []
    while x < W:
        w = int(r.integers(36, 60)); f = 1 + r.uniform(-vary, vary)
        arr[:, x:x + w] = base * f
        edges.append(x); x += w
    n = periodic_noise(512, 3, seed + 9)[:H, :W]
    grain = np.asarray(Image.fromarray(((n + 1) * 127).astype(np.uint8)).resize((W, H * 12)).crop((0, 0, W, H))).astype(np.float32) / 127 - 1
    arr *= (1 + 0.035 * grain[..., None])
    # gentle top-to-bottom gradient (lighter up)
    arr *= np.linspace(1.05, 0.93, H)[:, None, None]
    for e in edges[1:]:
        arr[:, e:e + 2] *= 0.84
        arr[:, e + 2:e + 4] *= 1.05
    if worn is not None:      # worn paint flecks showing wood near the bottom
        m = periodic_noise(512, 5, seed + 3)[:H, :W] + np.linspace(-1.6, 0.05, H)[:, None]
        k = np.clip((m - 0.3) * 6, 0, 1)[..., None] * 0.6
        arr = arr * (1 - k) + np.array(rgb(worn), np.float32) * k
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")


def make_kopi_sign():
    W, H = REGIONS["kopi_sign"][2:]
    im = Image.new("RGBA", (W, H), rgb(PALETTE["cream"]) + (255,)); d = ImageDraw.Draw(im)
    ink, coral = rgb(PALETTE["ink_soft"]), rgb(PALETTE["coral_dark"])
    d.rounded_rectangle([5, 5, W - 6, H - 6], radius=16, outline=coral + (255,), width=6)
    d.text((W / 2, 48), "WARUNG", font=font("bungee", 40), fill=ink + (255,), anchor="mm")
    d.text((W / 2, 98), "KOPI +62", font=font("bungee", 40), fill=coral + (255,), anchor="mm")
    return im


def palette_atlas():
    """Atlas with the palette cells painted (flat colour, lighter top, darker bottom)."""
    atlas = Image.new("RGBA", (ATLAS, ATLAS), rgb(PALETTE["cream_shadow"]) + (255,))
    cw, ch = PAL_CELL
    for i, name in enumerate(PAL_NAMES):
        c = np.array(rgb(PALETTE[name]), np.float32)
        col, row = i % 32, i // 32
        g = np.linspace(1.07, 0.90, ch)[:, None, None]          # lighter top, darker bottom
        cell = np.clip(np.broadcast_to(c, (ch, cw, 3)) * g, 0, 255).astype(np.uint8)
        atlas.paste(Image.fromarray(cell).convert("RGBA"), (col * cw, row * ch))
    return atlas


def build_atlas():
    atlas = palette_atlas()
    paste(atlas, "menu", make_menu())
    paste(atlas, "crate_label", make_label("crate_label", PALETTE["crate"], [("TEH OYEN", "bungee", 30), ("CAP KUCING", "baloo800", 24)], PALETTE["ink_soft"], cat=True))
    paste(atlas, "bakso_sign", make_label("bakso_sign", PALETTE["cream"], [("BAKSO URAT", "bungee", 34)], PALETTE["cart_blue_dark"]))
    paste(atlas, "kopi_sign", make_kopi_sign())
    for name, im in (("sachets", make_sachets()), ("leaf", make_leaf("leaf")), ("leaf_small", make_fallen())):
        paste(atlas, name, bleed(im))
    paste(atlas, "skyline", make_skyline())
    paste(atlas, "planks_teal", make_planks("planks_teal", PALETTE["teal"], 0.06, 2, worn=PALETTE["wood_light"]))
    paste(atlas, "planks_wood", make_planks("planks_wood", PALETTE["cream"], 0.05, 4, worn=PALETTE["cream_shadow"]))
    ENV.mkdir(exist_ok=True); SRC.mkdir(exist_ok=True)
    atlas.save(ENV / "warung_atlas.png", optimize=True)


# ------------------------------------------------------------------ felt (woven pandan mat)
def weave_felt(base_hex="#DDCBA3", cell=32, tint=(2.0, 0.5, -2.5), seed=0):
    """Woven-mat tabletop, tileable, float (1024, 1024, 3) in 0..255. Defaults = the warung pandan mat."""
    N = 1024
    base = np.array(rgb(base_hex), np.float32)
    yy, xx = np.mgrid[0:N, 0:N]
    cx, cy = (xx // cell), (yy // cell)
    horiz = ((cx + cy) % 2 == 0)
    fx, fy = (xx % cell) / cell, (yy % cell) / cell
    along = np.where(horiz, fx, fy); across = np.where(horiz, fy, fx)
    v = 0.022 * np.sin(math.pi * along) - 0.012        # strip dips under its neighbours at both ends
    v += 0.010 * np.cos(2 * math.pi * across * 3)       # fibres along the strip
    v -= 0.030 * (np.minimum(across, 1 - across) < 0.045)  # seam between strips
    strip_id = np.where(horiz, cy, cx) * 7 + horiz * 3
    v += 0.012 * (np.sin(strip_id * 12.9898) * 43758.5453 % 1 - 0.5)   # strip-to-strip tone
    v += 0.020 * periodic_noise(N, 60, 11 + seed) + 0.008 * periodic_noise(N, 2, 12 + seed)
    tint = periodic_noise(N, 90, 13 + seed)[..., None] * np.array(tint)
    return base * (1 + v[..., None]) + tint


def save_felt(out, path):
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(path, optimize=True)
    lum = out @ np.array([.2126, .7152, .0722]) / 255
    return float(lum.std()), float(lum.max() - lum.min())


def build_felt():
    return save_felt(weave_felt(), ENV / "felt_warung.png")


def build_blob():
    n = 128
    yy, xx = np.mgrid[0:n, 0:n]
    r = np.hypot(xx - (n - 1) / 2, yy - (n - 1) / 2) / (n / 2)
    a = np.clip(1 - r, 0, 1); a = a * a * (3 - 2 * a)              # smoothstep falloff, zero at the edge
    a = a ** 1.25
    ink = rgb("#3B332C")
    out = np.dstack([np.full((n, n), c, np.uint8) for c in ink] + [(a * 255).astype(np.uint8)])
    Image.fromarray(out, "RGBA").save(ENV / "blob_shadow.png", optimize=True)


def build_arena():
    """A2-A4: palette cells + the arena module's painted regions and felt."""
    T = sys.modules[__name__]
    OUT.mkdir(parents=True, exist_ok=True); SRC.mkdir(exist_ok=True)
    atlas = palette_atlas()
    A.paint(atlas, T)
    atlas.save(ATLAS_PNG, optimize=True)
    sd, rngv = save_felt(np.asarray(A.felt(T), np.float32), FELT_PNG)
    print(f"{ARENA}: atlas {ATLAS}^2 ({len(PAL_NAMES)} palette cells, {len(REGIONS)} regions), felt luminance sd {sd:.4f} range {rngv:.3f} written to {OUT}")


if __name__ == "__main__" and A is not None:
    build_arena()
elif __name__ == "__main__":
    build_atlas()
    sd, rngv = build_felt()
    build_blob()
    print(f"atlas {ATLAS}^2, felt luminance sd {sd:.4f} range {rngv:.3f}, blob 128^2 written to {ENV}")
