"""Arena A3 - Rooftop Jakarta (design/assets/table-arenas.md section 1). Loaded by env_common.py when
ENV_ARENA=rooftop; see the "Arena module contract" there. No bpy / PIL imports at module level:
both Blender's Python (build) and the venv (paint, felt) import this file.

Composition (game space, +Z to the player): the flat roof of a kampung building. Pale screed floor with
a tiled sitting area under the table; cream parapet on three sides whose middle back section is a low
upstand with a painted steel railing, so the camera looks THROUGH it and down onto the neighbours' lower
roofs (3D), then two hazy skyline billboards and the haze card. Left back: stair-head hut and the laundry
line; right back: squat water tank on a steel stand. Sun low from the back-right, so every tall thing
stands where its long shadow misses the table."""
import math

TITLE = "Rooftop Jakarta"
BUDGET = dict(tris=20000, gpu_mb=9, draws=18)

# Extra / overridden palette cells (warung names keep their cell; new names are appended, max 96 cells).
PALETTE = {
    "screed": "#C6B8A3", "screed_light": "#D0C3AE", "screed_dark": "#B7A994", "drain": "#9C9082",
    "rtile_a": "#D0B59E", "rtile_b": "#C5A890", "rtile_c": "#D8BFA9", "rtile_edge": "#AF957F",
    "parapet": "#EADBC1", "parapet_shade": "#D8C6AC", "coping": "#F2E7CF", "rail": "#86A8A2",
    "tank": "#A9CFC5", "tank_dark": "#86B3A9", "pipe": "#BCC6C8", "ac": "#E4E1D5",
    "roof_tile": "#C98F74", "roof_tile_dark": "#B67D67", "nb_wall": "#E2CCAF", "nb_wall_shade": "#CDB49C",
    "violet": "#9C86A8", "mustard": "#D9B25E", "mat_a": "#9FC0B8", "door": "#6F9A90", "bougain": "#D68CA0",
    "bougain_dark": "#BE7189", "paint_can": "#D7D2C4",
}
# Painted atlas regions (x, y, w, h) px, top-left origin, y >= 296.
REGIONS = {
    "far": (0, 296, 1024, 256), "near": (0, 556, 1024, 184),
    "leaf": (0, 744, 128, 256), "sarong": (136, 744, 160, 224), "tshirt": (304, 744, 176, 176),
    "towel": (488, 744, 112, 208), "shorts": (608, 744, 128, 112), "socks": (608, 864, 96, 96),
    "kite_a": (744, 744, 96, 120), "kite_b": (848, 744, 96, 120),
    "sign_door": (744, 872, 208, 64), "tin": (744, 944, 112, 72),
}

BACKGROUND = "#F6DFC0"
HAZE_LOW = "#EFC79F"
SUN_ELEV, SUN_AZ, SUN_COLOR, SUN_SOFT = 26.0, -55.0, "#FFE9C8", 5.0      # low golden key from the back-right
SKY_TOP, SKY_BOTTOM = (0.93, 0.93, 1.0), (0.86, 0.70, 0.52)               # linear rgb of the bake hemisphere
LIGHT = dict(POOL=1.24, SKY_SHARE=0.50, FLOOR=0.20, SUN_TINT=[1.0, 0.86, 0.66], SHADE_TINT=[0.98, 0.88, 1.0])
GROUND_RECT = (-5.8, -4.7, 5.8, 6.5)        # the planar ground lightmap covers just the roof slab (about 2.3 cm per texel)
KITE0, KITE1 = (0.95, 1.0, -7.9), (3.25, 0.96, -8.05)
ANIMATED = [dict(file="kites", alpha="MASK", nodes=[dict(node="kite_0", group="anim_kite_0", pivot=KITE0),
                                                    dict(node="kite_1", group="anim_kite_1", pivot=KITE1)])]
# Suggested game tuning for M4-E1-S01 (lights only shade the dynamic avatars and stools).
GAME = dict(background=BACKGROUND, fog=BACKGROUND, lightMapIntensity="Math.PI",
            sun=dict(color="#FFE2B8", intensity=2.0, position=[4.2, 2.5, -2.9]),
            hemi=dict(sky="#EEF0FF", ground="#E6C7A2", intensity=1.7))

# far card: 16 m x 4 m per tile, y -0.8..3.2 at z -9.4; near card: 12.8 m x 2.3 m, y -1.6..0.7 at z -8.2
FAR_Y0, FAR_Y1, FAR_W, FAR_Z = -0.8, 3.2, 16.0, -9.4
NEAR_Y0, NEAR_Y1, NEAR_W, NEAR_Z = -1.6, 0.7, 12.8, -8.2


# =============================================================================== textures
def _far(T):
    """Far skyline: hazy tall towers and one plain tapering pillar with a tiny cap (generic, far away)."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    W, H = REGIONS["far"][2:]; S = 2
    bg, hz = np.array(T.rgb(BACKGROUND), np.float32), np.array(T.rgb(HAZE_LOW), np.float32)
    t = (np.clip((np.arange(H * S) / (H * S) - 0.06) / 0.94, 0, 1) ** 1.25)[:, None, None]
    grad = bg * (1 - t) + hz * t
    im = Image.fromarray(np.broadcast_to(grad, (H * S, W * S, 3)).astype(np.uint8)).convert("RGBA"); d = ImageDraw.Draw(im)
    ppm = W / FAR_W * S
    X = lambda m: m * ppm
    Y = lambda m: (FAR_Y1 - m) * ppm
    r = np.random.default_rng(31)
    haze = T.rgb(HAZE_LOW)

    def tower(x, w, h, k, crown=0):
        body, lit = T.mix(haze, (168, 140, 166), k), T.mix(haze, (236, 196, 160), 0.35 + k * 0.5)
        x0, x1, yt, yb = X(x), X(x + w), Y(h), Y(FAR_Y0)
        d.rectangle([x0, yt, x1, yb], fill=body + (255,))
        d.rectangle([x0 + (x1 - x0) * 0.62, yt, x1, yb], fill=lit + (255,))
        if crown == 1:                                   # set-back top
            d.rectangle([x0 + (x1 - x0) * 0.2, yt - X(0.14), x1 - (x1 - x0) * 0.2, yt], fill=body + (255,))
            d.rectangle([x0 + (x1 - x0) * 0.62, yt - X(0.14), x1 - (x1 - x0) * 0.2, yt], fill=lit + (255,))
        elif crown == 2:                                 # mast
            d.rectangle([(x0 + x1) / 2 - 2, yt - X(0.3), (x0 + x1) / 2 + 2, yt], fill=body + (255,))
        elif crown == 3:                                 # sloped top
            d.polygon([(x0, yt), (x1, yt), (x1, yt - X(0.16))], fill=lit + (255,))
        win = T.mix(body, (140, 116, 150), 0.35)
        for yy in np.arange(yt + X(0.07), yb, X(0.085)):
            d.line([(x0 + 3, yy), (x0 + (x1 - x0) * 0.58, yy)], fill=win + (150,), width=2)

    # farthest, palest row: the tall ones (portrait sees them whole, landscape only their feet)
    for x in np.arange(-0.4, FAR_W, 1.05):
        tower(x + r.uniform(-0.3, 0.3), r.uniform(0.34, 0.6), r.choice([0.75, 0.9, 1.05, 1.2, 1.7, 2.2, 2.7, 2.95], p=[.2, .2, .16, .14, .1, .08, .07, .05]), 0.2, int(r.integers(0, 4)))
    # the generic far monument: plain tapering pillar on a low plinth, tiny cap
    px = 6.0 - 0.75                                      # tile x = 6.0 is world x = 0
    col, lit = T.mix(haze, (182, 150, 160), 0.42), T.mix(haze, (250, 214, 170), 0.8)
    d.polygon([(X(px - 0.42), Y(0.36)), (X(px + 0.42), Y(0.36)), (X(px + 0.3), Y(0.47)), (X(px - 0.3), Y(0.47))], fill=col + (255,))
    d.polygon([(X(px - 0.1), Y(0.45)), (X(px + 0.1), Y(0.45)), (X(px + 0.04), Y(1.12)), (X(px - 0.04), Y(1.12))], fill=col + (255,))
    d.polygon([(X(px + 0.02), Y(0.45)), (X(px + 0.1), Y(0.45)), (X(px + 0.04), Y(1.12)), (X(px + 0.01), Y(1.12))], fill=lit + (255,))
    d.ellipse([X(px) - X(0.05), Y(1.22), X(px) + X(0.05), Y(1.1)], fill=lit + (255,))
    # nearer row: mid-rise slabs whose tops sit in the band the landscape camera sees
    for x in np.arange(-0.6, FAR_W, 0.8):
        if abs(x + 0.3 - px) < 0.95:
            continue
        tower(x + r.uniform(-0.2, 0.2), r.uniform(0.42, 0.74), r.uniform(0.3, 0.92), 0.4, int(r.choice([0, 0, 1, 2, 3])))
    for x in r.uniform(0, FAR_W, 16):                    # tree puffs between the blocks
        if abs(x - px) < 0.6:
            continue
        g = T.mix(haze, (150, 160, 124), 0.5); rr = r.uniform(0.1, 0.19)
        for k in range(4):
            ox, oy = r.uniform(-rr, rr), r.uniform(-rr * 0.4, rr * 0.4)
            d.ellipse([X(x + ox - rr), Y(0.3 + oy + rr), X(x + ox + rr), Y(0.3 + oy - rr)], fill=g + (255,))
    # ground mist: everything sinks into the haze toward its foot
    a = np.asarray(im).astype(np.float32)
    rows = np.arange(H * S)[:, None]
    m = np.clip((rows - Y(1.5)) / (Y(FAR_Y0) - Y(1.5)), 0, 1) ** 1.4 * 0.62 + 0.1
    a[..., :3] = a[..., :3] * (1 - m[..., None]) + hz * m[..., None]
    im = Image.fromarray(a.astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(1.1 * S)).resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 7], fill=T.rgb(BACKGROUND) + (255,))     # top rows = exactly BACKGROUND
    return im


def _near(T):
    """Near skyline: lower kampung roofs, water tanks, antennas, a few mid-rise blocks. Alpha above the roofline."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    W, H = REGIONS["near"][2:]; S = 2
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    ppm = W / NEAR_W * S
    X = lambda m: m * ppm
    Y = lambda m: (NEAR_Y1 - m) * ppm
    r = np.random.default_rng(17)
    haze = T.rgb(HAZE_LOW)
    hz = lambda c, k=0.3: T.mix(c, haze, k)
    wall, wall_sh = hz((232, 200, 170)), hz((198, 164, 158))
    roof, roof_sh = hz((206, 138, 108)), hz((176, 118, 112))
    zinc, tankc, tank_sh = hz((196, 190, 186)), hz((170, 200, 190)), hz((140, 168, 166))
    ink, green, green_sh = hz((150, 120, 124), 0.2), hz((150, 172, 124)), hz((122, 148, 116))
    win = hz((176, 140, 140))
    yb = Y(NEAR_Y0)

    def block(x, w, h, floors=True):
        x0, x1, yt = X(x), X(x + w), Y(h)
        d.rectangle([x0, yt, x1, yb], fill=wall_sh + (255,))
        d.rectangle([x0 + (x1 - x0) * 0.55, yt, x1, yb], fill=wall + (255,))
        d.rectangle([x0 - 3, yt - 7, x1 + 3, yt], fill=wall + (255,))
        if floors:
            for yy in np.arange(yt + X(0.12), yb, X(0.2)):
                for xx in np.arange(x0 + 8, x0 + (x1 - x0) * 0.5, X(0.14)):
                    d.rectangle([xx, yy, xx + X(0.07), yy + X(0.09)], fill=win + (255,))

    def gable(x, w, eave, rise):
        x0, x1, ye = X(x), X(x + w), Y(eave)
        d.rectangle([x0, ye, x1, yb], fill=wall_sh + (255,))
        d.polygon([(x0 - 8, ye), ((x0 + x1) / 2, Y(eave + rise)), (x1 + 8, ye)], fill=roof_sh + (255,))
        d.polygon([((x0 + x1) / 2, Y(eave + rise)), (x1 + 8, ye), ((x0 + x1) / 2 + 6, ye)], fill=roof + (255,))

    def shed(x, w, eave, rise):
        x0, x1 = X(x), X(x + w)
        d.polygon([(x0 - 6, Y(eave)), (x1 + 6, Y(eave + rise)), (x1 + 6, yb), (x0 - 6, yb)], fill=zinc + (255,))
        d.polygon([(x0 - 6, Y(eave) + 10), (x1 + 6, Y(eave + rise) + 10), (x1 + 6, yb), (x0 - 6, yb)], fill=wall_sh + (255,))

    def tank(x, base):
        x0 = X(x)
        for dx in (-0.1, 0.1):
            d.rectangle([x0 + X(dx) - 2, Y(base + 0.22), x0 + X(dx) + 2, Y(base)], fill=ink + (255,))
        d.rectangle([x0 - X(0.14), Y(base + 0.24), x0 + X(0.14), Y(base + 0.2)], fill=ink + (255,))
        d.rounded_rectangle([x0 - X(0.12), Y(base + 0.5), x0 + X(0.12), Y(base + 0.24)], radius=8, fill=tank_sh + (255,))
        d.rounded_rectangle([x0, Y(base + 0.5), x0 + X(0.12), Y(base + 0.24)], radius=8, fill=tankc + (255,))

    def antenna(x, base, h):
        x0 = X(x)
        d.rectangle([x0 - 2, Y(base + h), x0 + 2, Y(base)], fill=ink + (255,))
        for k, wd in enumerate((0.16, 0.12, 0.09)):
            yy = Y(base + h - 0.03 - k * 0.07)
            d.rectangle([x0 - X(wd), yy - 2, x0 + X(wd), yy + 2], fill=ink + (255,))

    def tree(x, base, h):
        for k in range(5):
            ox, oy, rr = r.uniform(-h * .3, h * .3), r.uniform(-h * .2, h * .12), r.uniform(h * .26, h * .4)
            d.ellipse([X(x + ox - rr), Y(base + h * .7 + oy + rr), X(x + ox + rr), Y(base + h * .7 + oy - rr)], fill=(green_sh if k < 2 else green) + (255,))

    # back row: mid-rise blocks and trees, then the roofs in front
    x = -0.3
    while x < NEAR_W:
        w = r.uniform(0.7, 1.3); k = r.random()
        if abs(x + w / 2 - 8.3) < 1.1:
            k = 1.0
        if k < 0.45:
            h = r.uniform(-0.15, 0.34); block(x, w, h)
            if h < 0.16 and r.random() < 0.7:
                tank(x + r.uniform(0.25, w - 0.25), h + 0.02)
            if r.random() < 0.5:
                antenna(x + r.uniform(0.15, w - 0.15), h, r.uniform(0.2, 0.34))
        elif k < 0.7:
            tree(x + w / 2, -0.5, r.uniform(0.5, 0.8))
        x += w + r.uniform(0.1, 0.6)
    x = -0.4
    while x < NEAR_W:
        w = r.uniform(0.9, 1.7); k = r.random()
        if k < 0.5:
            e = r.uniform(-0.75, -0.42); gable(x, w, e, r.uniform(0.22, 0.36))
        elif k < 0.75:
            e = r.uniform(-0.7, -0.4); shed(x, w, e, r.uniform(0.08, 0.2))
        else:
            h = r.uniform(-0.62, -0.3); block(x, w, h, floors=False); tank(x + w * r.uniform(0.3, 0.7), h + 0.02)
        if r.random() < 0.35 and abs(x + w / 2 - 8.3) > 1.1:
            antenna(x + r.uniform(0.1, w - 0.1), -0.45, r.uniform(0.3, 0.5))
        x += w * r.uniform(0.75, 1.0)
    d.rectangle([0, Y(-0.8), W * S, yb], fill=wall_sh + (255,))
    im = im.filter(ImageFilter.GaussianBlur(0.9 * S)).resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)                # warm mist toward the foot of the layer
    rows = np.arange(H)[:, None]
    m = np.clip((rows - H * 0.45) / (H * 0.55), 0, 1) * 0.45
    a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.array(haze, np.float32) * m[..., None]
    a[-3:, :, 3] = 0                                     # see _rim()
    return T.bleed(Image.fromarray(a.astype(np.uint8), "RGBA"))


def _rim(im, n=3):
    """Transparent rim: Cycles bakes vertex AO = 0 at transparent card corners and env_build.py then leaves the
    whole cutout mesh unshaded; one opaque corner would switch the AO darkening on for every leaf and cloth."""
    from PIL import Image
    a = im.getchannel("A"); w, h = im.size
    m = Image.new("L", (w, h), 0); m.paste(a.crop((n, n, w - n, h - n)), (n, n)); im.putalpha(m)


def _laundry(T):
    """Five garments, each its own alpha-masked region (hung as flat cards on the line)."""
    from PIL import Image, ImageDraw
    out = {}
    cream, ink = T.rgb("#F1E5CB"), T.rgb("#5A4E44")
    # sarong: original plaid with a zigzag head panel
    W, H = REGIONS["sarong"][2:]
    base = T.rgb(PALETTE["violet"])
    im = Image.new("RGBA", (W, H), base + (255,)); d = ImageDraw.Draw(im, "RGBA")
    for x in range(0, W, 40):
        d.rectangle([x + 4, 0, x + 13, H], fill=T.rgb("#F1E5CB") + (150,))
        d.rectangle([x + 24, 0, x + 28, H], fill=T.rgb("#5E9086") + (200,))
    for y in range(0, H, 40):
        d.rectangle([0, y + 6, W, y + 15], fill=T.rgb("#F1E5CB") + (120,))
        d.rectangle([0, y + 26, W, y + 30], fill=T.rgb("#5E9086") + (170,))
    d.rectangle([58, 0, 102, H], fill=T.shade(base, 0.86) + (255,))
    for y in range(0, H, 22):
        d.polygon([(60, y), (100, y), (80, y + 16)], fill=T.rgb(PALETTE["mustard"]) + (255,))
    d.rectangle([0, 0, W, 9], fill=T.shade(base, 0.8) + (255,)); d.rectangle([0, H - 7, W, H], fill=T.shade(base, 0.86) + (255,))
    _rim(im); out["sarong"] = im
    # t-shirt with a "+62" print
    W, H = REGIONS["tshirt"][2:]
    c = T.rgb("#A9C6D6")
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im, "RGBA")
    d.polygon([(44, 10), (4, 48), (26, 74), (44, 60)], fill=T.shade(c, 0.92) + (255,))
    d.polygon([(W - 44, 10), (W - 4, 48), (W - 26, 74), (W - 44, 60)], fill=T.shade(c, 0.92) + (255,))
    d.rounded_rectangle([40, 8, W - 40, H - 4], radius=8, fill=c + (255,))
    d.rectangle([40, H - 16, W - 40, H - 10], fill=T.shade(c, 0.9) + (255,))
    d.ellipse([W / 2 - 22, -16, W / 2 + 22, 24], fill=(0, 0, 0, 0)); d.arc([W / 2 - 24, -18, W / 2 + 24, 26], 0, 180, fill=T.shade(c, 0.82) + (255,), width=5)
    d.text((W / 2, 86), "+62", font=T.font("bungee", 38), fill=cream + (255,), anchor="mm")
    out["tshirt"] = im
    # towel: broad stripes, fringe
    W, H = REGIONS["towel"][2:]
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im, "RGBA")
    d.rectangle([6, 0, W - 7, H - 14], fill=cream + (255,))
    for y in (22, 56, 150):
        d.rectangle([6, y, W - 7, y + 20], fill=T.rgb("#E08A70") + (255,))
    d.rectangle([6, 96, W - 7, 132], fill=T.rgb(PALETTE["mustard"]) + (255,))
    for x in range(8, W - 10, 9):
        d.rectangle([x, H - 14, x + 4, H - 1], fill=cream + (255,))
    _rim(im); out["towel"] = im
    # shorts with polka dots
    W, H = REGIONS["shorts"][2:]
    c = T.rgb("#6FA59A")
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im, "RGBA")
    d.polygon([(10, 4), (W - 10, 4), (W - 2, H - 4), (W / 2 + 8, H - 4), (W / 2, 46), (W / 2 - 8, H - 4), (2, H - 4)], fill=c + (255,))
    for j, y in enumerate(range(26, H - 8, 18)):
        for x in range(14 + (j % 2) * 9, W - 10, 18):
            if abs(x - W / 2) > 10 or y < 40:
                d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=cream + (255,))
    d.rectangle([10, 4, W - 10, 16], fill=T.shade(c, 0.8) + (255,))
    msk = Image.new("L", (W, H), 0); ImageDraw.Draw(msk).polygon([(10, 4), (W - 10, 4), (W - 2, H - 4), (W / 2 + 8, H - 4), (W / 2, 46), (W / 2 - 8, H - 4), (2, H - 4)], fill=255)
    im.putalpha(msk)
    out["shorts"] = im
    # a pair of socks that do not match
    W, H = REGIONS["socks"][2:]
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im, "RGBA")
    for x0, c, stripe in ((6, cream, T.rgb("#E08A70")), (52, T.rgb(PALETTE["mustard"]), None)):
        d.rounded_rectangle([x0, 2, x0 + 22, 70], radius=6, fill=c + (255,))
        d.rounded_rectangle([x0, 60, x0 + 38, 90], radius=12, fill=c + (255,))
        d.rectangle([x0, 2, x0 + 22, 12], fill=T.shade(c, 0.84) + (255,))
        if stripe:
            for y in (20, 32, 44):
                d.rectangle([x0, y, x0 + 22, y + 5], fill=stripe + (255,))
        else:
            d.ellipse([x0 - 2, 56, x0 + 14, 76], fill=T.rgb("#5E9086") + (255,))
    out["socks"] = im
    return out


def _kite(T, name, ca, cb):
    from PIL import Image, ImageDraw
    W, H = REGIONS[name][2:]; S = 4
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    top, rgt, bot, lft, mid = (W / 2, 2), (W - 2, H * 0.38), (W / 2, H - 2), (2, H * 0.38), (W / 2, H * 0.38)
    P = lambda *pts: [(x * S, y * S) for x, y in pts]
    a, b = T.rgb(ca), T.rgb(cb)
    d.polygon(P(top, mid, lft), fill=a + (255,)); d.polygon(P(top, rgt, mid), fill=b + (255,))
    d.polygon(P(lft, mid, bot), fill=T.shade(b, 0.93) + (255,)); d.polygon(P(mid, rgt, bot), fill=T.shade(a, 0.93) + (255,))
    spar = T.rgb("#7A6A5C")
    d.line(P(top, bot), fill=spar + (255,), width=2 * S); d.line(P(lft, rgt), fill=spar + (255,), width=2 * S)
    return T.bleed(im.resize((W, H), Image.LANCZOS))


def paint(atlas, T):
    atlas.paste(_far(T), REGIONS["far"][:2])
    atlas.paste(_near(T), REGIONS["near"][:2])
    atlas.paste(T.bleed(T.make_leaf("leaf")), REGIONS["leaf"][:2])     # B.plant() needs a 'leaf' region
    for name, im in _laundry(T).items():
        atlas.paste(T.bleed(im), REGIONS[name][:2])
    atlas.paste(_kite(T, "kite_a", "#E36F58", "#F6EAD0"), REGIONS["kite_a"][:2])
    atlas.paste(_kite(T, "kite_b", "#5E9086", "#F0D48A"), REGIONS["kite_b"][:2])
    atlas.paste(T.make_label("sign_door", "#F1E5CB", [("AWAS KEPALA", "bungee", 21)], "#C75A4B"), REGIONS["sign_door"][:2])
    atlas.paste(T.make_label("tin", "#F1E5CB", [("KERUPUK", "bungee", 19)], "#5A4E44"), REGIONS["tin"][:2])


def felt(T):
    """Pale sage plastic tikar: fine 2/2 twill (diagonal ribs) with faint broad bands. Tileable, sd about 1 %."""
    import numpy as np
    N, cell = 1024, 16
    base = np.array(T.rgb("#D4DED3"), np.float32)
    yy, xx = np.mgrid[0:N, 0:N]
    cx, cy = xx // cell, yy // cell
    horiz = ((cx + cy) % 4 < 2)
    fx, fy = (xx % cell) / cell, (yy % cell) / cell
    along = np.where(horiz, fx, fy); across = np.where(horiz, fy, fx)
    v = 0.016 * np.sin(math.pi * along) - 0.009
    v -= 0.022 * (np.minimum(across, 1 - across) < 0.07)
    v += 0.006 * np.cos(2 * math.pi * across * 2)
    v += 0.007 * np.sign(np.sin(2 * math.pi * xx / 256.0)) * (np.abs(np.sin(2 * math.pi * xx / 256.0)) > 0.92)   # thin tikar lines
    v += 0.014 * T.periodic_noise(N, 70, 41) + 0.006 * T.periodic_noise(N, 2, 42)
    tint = T.periodic_noise(N, 90, 43)[..., None] * np.array((-1.5, 0.6, 1.8))
    return base * (1 + v[..., None]) + tint


# =============================================================================== geometry
class _Frame:
    """Local frame with a full rotation (Blender-space euler, degrees): tilted dishes, leaning things."""
    def __init__(s, B, pos, rot=(0, 0, 0), scale=1.0):
        s.B = B
        s.m = B.Matrix.Translation(B.g2b(pos)) @ B.Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ B.Matrix.Scale(scale, 4)

    def __enter__(s):
        s.B.XF.append(s.B.XF[-1] @ s.m)

    def __exit__(s, *a):
        s.B.XF.pop()


def _quad_y(B, group, x0, x1, z0, z1, y, color, **kw):
    B.poly(group, [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], color, facing=(0, 1, 0), **kw)


def _floor(B):
    r = B.rnd
    # screed slab in cast panels (lighter / darker patches), 2 cm under the tiled area
    # No floor vertex may sit under other geometry: vertex AO would bake 0 there and smear a dark gradient
    # over the whole panel. So the slab is a grid that stops at the wall faces and around the tile field,
    # with narrow strips along the walls that keep the corner darkening where it belongs.
    YS, YO = -0.008, -0.004                              # screed level, overlays 4 mm above it
    xs = [-5.485, -5.2, -4.43, -4.02, -2.0, 0.0, 2.0, 4.02, 5.2, 5.485]
    zs = [-4.385, -4.16, -3.0, -2.82, -0.9, 0.9, 2.82, 4.6, 6.5, 11.0]
    JX, JZ, g = (-2.0, 0.0, 2.0), (-0.9, 0.9, 4.6, 6.5), 0.012      # expansion joints = real gaps over a darker bed
    _quad_y(B, 'ground', -5.5, 5.5, -4.4, 11.0, YS - 0.005, 'screed_dark', lm=1, grad=(0.25, 0.25))
    tone = {}
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            xa, xb, za, zb = xs[i], xs[i + 1], zs[j], zs[j + 1]
            if (xa >= -4.02 and xb <= 4.02 and za >= -2.82 and zb <= 2.82) or (xb <= -4.43 and zb <= -3.0):
                continue                                 # tile field / hut and its step
            key = (max(1, min(i, 7)), max(1, j))         # wall strips take the tone of the panel they belong to
            if key not in tone:
                tone[key] = r.choices(['screed', 'screed_light', 'screed_dark'], [0.62, 0.26, 0.12])[0]
            c = 'drain' if (j == 0 and xa >= -4.43) else tone[key]
            _quad_y(B, 'ground', xa + g * (xa in JX), xb - g * (xb in JX), za + g * (za in JZ), zb - g * (zb in JZ), YS, c, lm=1, grad=(0.5, 0.5))
    _quad_y(B, 'ground', -5.485, -4.43, -3.45, -3.0, YS, 'screed', lm=1, grad=(0.5, 0.5))      # landing in front of the hut door
    # tiled sitting area: soft checker, 13 x 9 tiles of 0.6 m, darker border course
    step, tile = 0.6, 0.578
    _quad_y(B, 'ground', -4.02, 4.02, -2.82, 2.82, YS, 'rtile_edge', lm=1, grad=(0.5, 0.5))
    for i in range(-6, 7):
        for j in range(-4, 5):
            x, z = i * step, j * step
            c = 'rtile_a' if (i + j) % 2 == 0 else 'rtile_b'
            if r.random() < 0.07:
                c = 'rtile_c'
            h = tile / 2
            _quad_y(B, 'ground', x - h, x + h, z - h, z + h, 0.0, c, lm=1, grad=(0.5, 0.5))
    # drain channel along the back parapet with a grate, repair patches
    for k in range(5):
        _quad_y(B, 'ground', 2.3 + k * 0.09, 2.34 + k * 0.09, -4.35, -4.2, YO, 'rubber', lm=1, grad=(0.8, 0.8))
    for (x, z, w, d_, c) in ((4.5, -1.9, 0.6, 0.8, 'screed_dark'),):
        _quad_y(B, 'ground', x - w / 2, x + w / 2, z - d_ / 2, z + d_ / 2, YO, c, lm=1, grad=(0.5, 0.5))
    # tikar in front of the local seat, sandals, a spare kite lying flat with its string
    for i in range(12):
        xa = -0.9 + i * 0.15
        _quad_y(B, 'ground', xa, xa + 0.15, 3.2, 4.1, 0.0, ('coping', 'mat_a', 'coping', 'violet')[i % 4], lm=1, grad=(0.4, 0.4))
    for z in (3.2, 4.07):
        _quad_y(B, 'ground', -0.9, 0.9, z, z + 0.03, 0.004, 'tank_dark', lm=1, grad=(0.4, 0.4))
    B.box('props', (1.28, 0.0, 3.42), (0.1, 0.03, 0.26), 'coral', bevel=0.012, yaw=16, grad=(0.6, 0.6))
    B.box('props', (1.46, 0.0, 3.5), (0.1, 0.03, 0.26), 'coral', bevel=0.012, yaw=-8, grad=(0.6, 0.6))
    u0, v0, u1, v1 = B.region_uv('kite_b'); cx, cz, a = -1.75, 3.7, math.radians(28)
    def kp(dx, dz):
        return (cx + dx * math.cos(a) - dz * math.sin(a), 0.004, cz + dx * math.sin(a) + dz * math.cos(a))
    B.poly('cutout', [kp(-0.3, 0.38), kp(0.3, 0.38), kp(0.3, -0.38), kp(-0.3, -0.38)], region=(u0, v0, u1, v1), facing=(0, 1, 0), lm=3)   # lm=1 would bake its clear corners into the floor texels
    pts = [(-1.75, 0.0, 3.7), (-1.5, 0.0, 4.15), (-1.9, 0.0, 4.5), (-1.6, 0.0, 4.9), (-2.1, 0.0, 5.3)]
    for p, q in zip(pts[:-1], pts[1:]):
        dx, dz = q[0] - p[0], q[2] - p[2]; n = math.hypot(dx, dz); ox, oz = -dz / n * 0.007, dx / n * 0.007
        B.poly('ground', [(p[0] - ox, p[1], p[2] - oz), (p[0] + ox, p[1], p[2] + oz), (q[0] + ox, q[1], q[2] + oz), (q[0] - ox, q[1], q[2] - oz)],
               'coping', facing=(0, 1, 0), lm=1, grad=(0.9, 0.9))


def _stack(B, cx, cz, sx, sz, bands):
    """Boxes stacked flush, never nested: a vertex inside another box bakes AO = 0 and the per-vertex AO would
    then grey the whole face. bands = [(y0, y1, colour, grad)]."""
    for y0, y1, c, gr in bands:
        B.box('props', (cx, (y0 + y1) / 2, cz), (sx, y1 - y0, sz), c, grad=gr)


def _wall(B, x0, x1, z0, z1, h=0.9):
    """Chunky parapet run: darker base course, wall, a short top band that takes the coping's contact shadow,
    rounded coping."""
    cx, cz, sx, sz = (x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(z1 - z0)
    _stack(B, cx, cz, sx, sz, [(-0.03, 0.14, 'parapet_shade', (0.3, 0.7)), (0.14, h - 0.09, 'parapet', (0.3, 0.9)), (h - 0.09, h, 'parapet', (0.9, 0.95))])
    B.box('props', (cx, h + 0.045, cz), (sx + 0.1, 0.09, sz + 0.1), 'coping', bevel=0.035, grad=(0.6, 1.0))


def _parapets(B):
    _wall(B, -4.45, -1.9, -4.65, -4.4)                   # back left (behind the laundry)
    _wall(B, 3.4, 5.75, -4.65, -4.4)                     # back right (behind the tank)
    _wall(B, -5.75, -5.5, -3.45, 8.0)                    # left side
    _wall(B, 5.5, 5.75, -4.65, 8.0)                      # right side
    _wall(B, -1.6, 3.1, -4.65, -4.4, h=0.5)              # low upstand under the railing
    for x in (-1.75, 3.25):                              # piers
        _stack(B, x, -4.525, 0.32, 0.32, [(-0.03, 0.14, 'parapet_shade', (0.3, 0.7)), (0.14, 0.97, 'parapet', (0.3, 0.9)), (0.97, 1.06, 'parapet', (0.9, 0.95))])
        B.box('props', (x, 1.1, -4.525), (0.4, 0.08, 0.4), 'coping', bevel=0.03, grad=(0.6, 1.0))
    # painted steel railing: two rails, square balusters
    for y, s in ((1.0, 0.055), (0.78, 0.04)):
        B.box('props', (0.75, y, -4.525), (4.7, s, s), 'rail', bevel=0.012, grad=(0.4, 0.9))
    n = 19
    for i in range(1, n):
        x = -1.6 + i * 4.7 / n
        B.box('props', (x, 0.79, -4.525), (0.03, 0.4, 0.03), 'rail', grad=(0.2, 0.9))
    # weep holes / stains on the side walls, a few bricks showing where the render fell off
    for x, z in ((-5.5, -1.2), (5.5, -2.6)):
        sx = 1 if x < 0 else -1
        for k, (dz, dy) in enumerate(((0, 0.3), (0.22, 0.3), (0.11, 0.39), (0.33, 0.39), (0.22, 0.48))):
            B.poly('props', [(x + sx * 0.005, dy, z + dz + (0.2 if sx > 0 else 0)), (x + sx * 0.005, dy, z + dz + (0 if sx > 0 else 0.2)),
                             (x + sx * 0.005, dy + 0.075, z + dz + (0 if sx > 0 else 0.2)), (x + sx * 0.005, dy + 0.075, z + dz + (0.2 if sx > 0 else 0))],
                   'roof_tile' if k % 2 else 'roof_tile_dark', facing=(sx, 0, 0), grad=(0.5, 0.5))


def _hut(B):
    """Stair-head hut in the back-left corner: low door, zinc awning, a hand-painted warning."""
    x0, x1, z0, z1, h = -5.95, -4.45, -5.15, -3.45, 2.3
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    _stack(B, cx, cz, x1 - x0, z1 - z0, [(-0.03, 0.7, 'tank', (0.25, 0.85)), (0.7, 0.74, 'tank_dark', (0.5, 0.5)), (0.74, h - 0.12, 'parapet', (0.3, 0.92)),
                                         (h - 0.12, h, 'parapet', (0.9, 0.95))])
    B.box('props', (cx, h + 0.05, cz + 0.05), (x1 - x0 + 0.24, 0.1, z1 - z0 + 0.3), 'kerb', bevel=0.03, grad=(0.5, 1.0))
    dx = cx + 0.05
    B.box('props', (dx, 0.9, z1 + 0.012), (0.82, 1.8, 0.03), 'parapet_shade', grad=(0.3, 0.9))          # frame
    B.box('props', (dx, 0.88, z1 + 0.03), (0.68, 1.7, 0.035), 'door', bevel=0.012, grad=(0.2, 0.95))    # door leaf
    for y in (0.5, 1.25):
        B.box('props', (dx, y, z1 + 0.05), (0.5, 0.55, 0.012), 'teal_dark', bevel=0.004, grad=(0.3, 0.8))
    B.cyl('props', (dx + 0.25, 0.9, z1 + 0.075), 0.03, 0.035, 'gold', segs=7, axis='z', grad=(0.5, 1))
    B.box('props', (dx, 0.05, z1 + 0.2), (1.0, 0.1, 0.4), 'kerb', bevel=0.025, grad=(0.4, 0.9))         # step
    # zinc awning (corrugation = alternating value steps), brackets, the sign on its lip
    ax0, ax1, n = x0 + 0.05, x1 + 0.1, 12
    w = (ax1 - ax0) / n
    for i in range(n):
        xa, xb = ax0 + i * w, ax0 + (i + 1) * w; up = i % 2 == 0
        ya, yb = (0.0, 0.03) if up else (0.03, 0.0)
        B.poly('props', [(xa, 1.9 + ya, z1 + 0.62), (xb, 1.9 + yb, z1 + 0.62), (xb, 2.1 + yb, z1), (xa, 2.1 + ya, z1)],
               'rust' if i in (3, 4) else ('zinc' if up else 'zinc_dark'), facing=(0, 1, 0.2), grad=(0.3, 0.95))
    for x in (ax0 + 0.12, ax1 - 0.12):
        B.tube('props', [(x, 1.55, z1 + 0.01), (x, 1.9, z1 + 0.56)], 0.018, 'zinc_dark', grad=(0.5, 0.5))
    B.box('props', ((ax0 + ax1) / 2, 1.9, z1 + 0.62), (ax1 - ax0, 0.035, 0.035), 'zinc_dark', grad=(0.5, 0.5))
    B.box('props', (dx, 1.76, z1 + 0.635), (0.8, 0.25, 0.025), 'wood_mid', bevel=0.008, grad=(0.3, 0.9))
    B.poly('props', [(dx - 0.385, 1.645, z1 + 0.652), (dx + 0.385, 1.645, z1 + 0.652), (dx + 0.385, 1.875, z1 + 0.652), (dx - 0.385, 1.875, z1 + 0.652)],
           region='sign_door', facing=(0, 0, 1))
    # little louvre window on the sunny side wall, a broom leaning by the door
    B.box('props', (x1 + 0.012, 1.45, cz), (0.03, 0.5, 0.6), 'parapet_shade', grad=(0.4, 0.8))
    for k in range(4):
        B.box('props', (x1 + 0.03, 1.28 + k * 0.115, cz), (0.03, 0.02, 0.52), 'door', rot=(0, 0, 0), grad=(0.5, 0.9))
    B.tube('props', [(-4.62, 0.0, -3.1), (-4.5, 1.35, -3.4)], 0.016, 'bamboo', sides=4, grad=(0.5, 0.5))
    with _Frame(B, (-4.63, 0.0, -3.08), (12, 0, 0)):
        B.lathe('props', (0, 0, 0), [(0.1, 0), (0.035, 0.28), (0.03, 0.34)], ['kerupuk', 'wood_dark'], segs=6, squash=(1.5, 0.5), grad=(0.3, 1))


def _laundry_line(B):
    z, xa, xb, yl = -3.85, -4.3, -1.72, 1.92
    for x in (xa, xb):                                   # bamboo poles set in old paint cans of concrete
        B.lathe('props', (x, 0, z), [(0.15, 0), (0.16, 0.02), (0.16, 0.24), (0.165, 0.25), (0.165, 0.27), (0.13, 0.27)],
                ['paint_can', 'paint_can', 'steel', 'steel', 'kerb'], segs=10, top_color='kerb', grad=(0.3, 1))
        B.cyl('props', (x, 0.2, z), 0.036, yl + 0.1 - 0.2, 'bamboo', segs=7, r2=0.03)
        for y in (0.85, 1.5):
            B.cyl('props', (x, y, z), 0.041, 0.025, 'wood_light', segs=7, grad=(0.5, 0.5))
        B.cyl('props', (x, yl - 0.03, z), 0.012, 0.3, 'wood_dark', segs=5, axis='z')
    line = B.caten((xa, yl, z + 0.1), (xb, yl, z + 0.1), 0.07, 14)
    B.tube('props', line, 0.009, 'cream_shadow', sides=3, grad=(0.5, 0.5))
    def ly(x):
        return yl - 0.07 * math.sin(math.pi * (x - xa) / (xb - xa))
    zl = z + 0.1
    items = [("towel", -4.19, 0.34, 0.64, 4, 'lid_blue'), ("tshirt", -3.8, 0.56, 0.56, -5, 'lid_yellow'), ("socks", -3.17, 0.24, 0.24, 6, 'lid_red'),
             ("shorts", -2.88, 0.4, 0.35, -4, 'lid_green'), ("sarong", -2.42, 0.6, 0.84, 3, 'lid_yellow')]
    for name, x0, w, h, sway, peg in items:
        x1 = x0 + w; y0, y1 = ly(x0), ly(x1)
        dz = 0.012 * sway                                 # bottoms swing a little, each its own way
        B.poly('cutout', [(x0, y0 - h, zl + dz), (x1, y1 - h, zl + dz * 0.6), (x1, y1 + 0.005, zl), (x0, y0 + 0.005, zl)], region=name, facing=(0, 0, 1), lm=3)
        for xp in (x0 + w * 0.14, x1 - w * 0.14):        # clothes pegs
            B.box('props', (xp, ly(xp) + 0.005, zl + 0.012), (0.022, 0.075, 0.03), peg, grad=(0.4, 0.9))


def _tank(B):
    """Squat pale-teal water tank on a short steel stand, back-right; plain, no brand."""
    cx, cz = 4.62, -3.72
    for sx in (-1, 1):
        for sz in (-1, 1):
            B.box('props', (cx + sx * 0.4, 0.26, cz + sz * 0.4), (0.06, 0.52, 0.06), 'zinc_dark', grad=(0.2, 0.9))
        B.box('props', (cx + sx * 0.4, 0.22, cz), (0.035, 0.035, 0.8), 'zinc_dark', grad=(0.5, 0.5))
        B.box('props', (cx, 0.22, cz + sx * 0.4), (0.8, 0.035, 0.035), 'zinc_dark', grad=(0.5, 0.5))
    B.box('props', (cx, 0.535, cz), (1.0, 0.05, 1.0), 'zinc', bevel=0.012, grad=(0.5, 1))
    prof = [(0.46, 0), (0.52, 0.03), (0.52, 0.27), (0.545, 0.29), (0.545, 0.33), (0.52, 0.35), (0.52, 0.58), (0.545, 0.6), (0.545, 0.64), (0.52, 0.66),
            (0.5, 0.82), (0.36, 0.95), (0.19, 1.0), (0.19, 1.04), (0.17, 1.06), (0, 1.07)]
    cols = ['tank_dark', 'tank', 'tank', 'tank_light_', 'tank', 'tank', 'tank', 'tank_light_', 'tank', 'tank', 'tank', 'tank', 'tank_dark', 'tank_dark', 'tank_dark']
    cols = [c if c != 'tank_light_' else 'teal_light' for c in cols]
    B.lathe('props', (cx, 0.56, cz), prof, cols, segs=22, grad=(0.15, 1.0))
    # outlet pipe along the parapet to a tap, bucket and dipper under it
    B.tube('props', [(cx - 0.5, 0.66, cz + 0.15), (cx - 0.72, 0.66, cz + 0.15), (cx - 0.72, 0.66, -4.33), (3.3, 0.66, -4.33)], 0.028, 'pipe', sides=5, grad=(0.5, 0.5))
    B.tube('props', [(3.6, 0.66, -4.33), (3.6, 0.66, -4.2), (3.6, 0.52, -4.2)], 0.022, 'pipe', sides=5, grad=(0.5, 0.5))
    B.box('props', (3.6, 0.7, -4.22), (0.1, 0.03, 0.03), 'coral', grad=(0.6, 0.6))
    B.lathe('props', (3.62, 0, -4.0), [(0.13, 0), (0.15, 0.02), (0.19, 0.3), (0.2, 0.31), (0.2, 0.33), (0.17, 0.33), (0.165, 0.28)],
            ['cart_blue_dark', 'cart_blue', 'cart_blue_dark', 'cart_blue_dark', 'cart_blue_dark', 'glass_hi'], segs=12, top_color='glass', grad=(0.25, 1))
    with B.xform((3.95, 0, -3.62), 35):                  # gayung (dipper)
        B.lathe('props', (0, 0, 0), [(0.07, 0), (0.09, 0.1), (0.095, 0.11)], 'coral', segs=8, top_color='coral_dark', grad=(0.3, 1))
        B.box('props', (0.16, 0.095, 0), (0.16, 0.02, 0.035), 'coral', grad=(0.7, 0.7))


def _pot(B, pos, s, style):
    """Mismatched pots: terracotta, paint tin, plastic, glazed."""
    if style == 'tin':
        B.lathe('props', pos, [(0.19, 0), (0.2, 0.02), (0.2, 0.4), (0.21, 0.41), (0.21, 0.44), (0.18, 0.44), (0.175, 0.4)],
                ['paint_can', 'paint_can', 'steel', 'steel', 'coffee', 'coffee'], segs=12, scale=s, top_color='coffee', grad=(0.25, 1))
        return 0.4 * s
    if style == 'blue':
        B.lathe('props', pos, [(0.16, 0), (0.18, 0.03), (0.25, 0.34), (0.27, 0.35), (0.27, 0.39), (0.23, 0.39), (0.22, 0.35)],
                ['cart_blue_dark', 'cart_blue', 'cart_blue_dark', 'cart_blue_dark', 'coffee', 'coffee'], segs=12, scale=s, top_color='coffee', grad=(0.25, 1))
        return 0.35 * s
    if style == 'cream':
        B.lathe('props', pos, [(0.15, 0), (0.24, 0.1), (0.27, 0.28), (0.22, 0.4), (0.24, 0.43), (0.2, 0.43), (0.19, 0.38)],
                ['cream_shadow', 'cream', 'cream', 'teal', 'coffee', 'coffee'], segs=12, scale=s, top_color='coffee', grad=(0.25, 1))
        return 0.39 * s
    B.lathe('props', pos, [(0.2, 0), (0.24, 0.05), (0.31, 0.42), (0.34, 0.43), (0.34, 0.5), (0.27, 0.5), (0.25, 0.45)],
            ['terracotta_dark', 'terracotta', 'terracotta', 'terracotta_dark', 'coffee', 'coffee'], segs=12, scale=s, top_color='coffee', grad=(0.2, 1))
    return 0.46 * s


def _plant(B, pos, style, s=1.0, kind='leafy', **kw):
    y = _pot(B, pos, s, style)
    p = (pos[0], pos[1] + y, pos[2])
    if kind == 'leafy':
        B.plant(p, pot=0, **kw)
    elif kind == 'snake':                                # lidah mertua: stiff upright blades
        B.plant(p, pot=0, lean=(84, 80), **kw)
    elif kind == 'chili':                                # cabe rawit bush with a few red fruits
        B.cyl('props', p, 0.015, 0.22 * s, 'wood_dark', segs=5)
        for (dx, dy, dz, rr) in ((0, 0.34, 0, 0.2), (0.11, 0.26, 0.05, 0.14), (-0.1, 0.28, -0.04, 0.15), (0.02, 0.26, -0.11, 0.13), (-0.03, 0.47, 0.03, 0.12)):
            B.lathe('props', (p[0] + dx * s, p[1] + (dy - rr * 0.8) * s, p[2] + dz * s),
                    [(0, 0), (rr * 0.8, rr * 0.3), (rr, rr * 0.85), (rr * 0.75, rr * 1.4), (0, rr * 1.65)], ['leaf_dark', 'leaf', 'leaf', 'leaf_light'], segs=7, scale=s, grad=(0.2, 1))
        for a in range(7):
            ang = a * 0.9 + 0.3; rr = (0.17 + 0.03 * (a % 3)) * s
            B.box('props', (p[0] + rr * math.cos(ang), p[1] + (0.2 + 0.05 * (a % 4)) * s, p[2] + rr * math.sin(ang)), (0.025, 0.07, 0.025), 'coral', bevel=0.008, grad=(0.5, 1))
    elif kind == 'bougain':                              # bougainvillea spilling toward the parapet
        B.tube('props', [p, (p[0] + 0.03, p[1] + 0.35 * s, p[2] - 0.05), (p[0] - 0.05, p[1] + 0.62 * s, p[2] - 0.15)], 0.02, 'wood_dark', sides=4, grad=(0.5, 0.5))
        blobs = ((0, 0.62, -0.12, 0.26, 'bougain'), (0.2, 0.5, -0.05, 0.2, 'leaf'), (-0.22, 0.55, -0.1, 0.21, 'bougain_dark'), (0.05, 0.84, -0.2, 0.2, 'bougain'),
                 (-0.12, 0.38, 0.08, 0.17, 'leaf_dark'), (0.26, 0.74, -0.24, 0.16, 'bougain_dark'), (-0.3, 0.8, -0.26, 0.15, 'bougain'))
        for dx, dy, dz, rr, c in blobs:
            B.lathe('props', (p[0] + dx * s, p[1] + (dy - rr * 0.8) * s, p[2] + dz * s),
                    [(0, 0), (rr * 0.8, rr * 0.3), (rr, rr * 0.85), (rr * 0.75, rr * 1.4), (0, rr * 1.65)], c, segs=7, scale=s, grad=(0.25, 1))


def _greenery(B):
    z = -3.98
    _plant(B, (-1.2, 0, z), 'tin', 1.0, 'snake', n=9, L=0.72, W=0.15)
    _plant(B, (-0.55, 0, z + 0.05), 'blue', 0.9, 'chili')
    _plant(B, (0.32, 0, z), 'terra', 0.72, 'leafy', n=9, L=0.52, W=0.2)
    _plant(B, (2.27, 0, z + 0.03), 'cream', 0.9, 'leafy', n=10, L=0.58, W=0.22, lean=(62, 20))
    _plant(B, (2.86, 0, z), 'terra', 0.76, 'chili')
    _plant(B, (3.12, 0, z + 0.5), 'tin', 0.7, 'snake', n=7, L=0.5, W=0.12)
    _plant(B, (5.05, 0, -2.4), 'terra', 0.95, 'bougain')
    # small pots on the upstand coping, either side of the cat
    for x, st, kind, kw in ((-0.9, 'cream', 'leafy', dict(n=7, L=0.3, W=0.12)), (1.85, 'terra', 'leafy', dict(n=7, L=0.26, W=0.11, lean=(70, 40))),
                            (2.45, 'blue', 'snake', dict(n=6, L=0.3, W=0.07))):
        _plant(B, (x, 0.58, -4.5), st, 0.38, kind, **kw)
    B.build_cat((0.72, 0.58, -4.5), 12)                  # the warung's orange cat naps here in the afternoon
    # left: under the laundry and by the side wall
    _plant(B, (-2.5, 0, -4.1), 'blue', 0.75, 'leafy', n=8, L=0.42, W=0.17)
    _plant(B, (-5.0, 0, -2.38), 'cream', 1.05, 'leafy', n=10, L=0.8, W=0.3)
    _plant(B, (-5.1, 0, -1.55), 'tin', 0.8, 'chili')
    _plant(B, (-4.7, 0, -0.55), 'terra', 1.12, 'leafy', n=11, L=1.0, W=0.35)
    # right front
    _plant(B, (4.95, 0, 1.2), 'terra', 0.9, 'leafy', n=9, L=0.8, W=0.3)
    _plant(B, (5.05, 0, 0.35), 'blue', 0.7, 'snake', n=7, L=0.5, W=0.12)
    # watering can by the left pots
    with B.xform((-4.45, 0, -2.05), -30):
        B.lathe('props', (0, 0, 0), [(0.13, 0), (0.15, 0.02), (0.15, 0.24), (0.11, 0.28), (0.11, 0.3)], ['tank_dark', 'tank', 'tank', 'tank_dark'], segs=10, top_color='tank_dark', grad=(0.25, 1))
        B.tube('props', [(0.13, 0.08, 0), (0.3, 0.2, 0), (0.4, 0.31, 0)], 0.022, 'tank', sides=5, grad=(0.5, 0.5))
        B.lathe('props', (0.4, 0.29, 0), [(0.02, 0), (0.05, 0.04)], 'tank_dark', segs=6, grad=(0.5, 1))
        B.tube('props', [(-0.13, 0.22, 0), (-0.24, 0.2, 0), (-0.24, 0.1, 0), (-0.14, 0.06, 0)], 0.016, 'tank_dark', sides=4, grad=(0.5, 0.5))


def _right_side(B):
    # AC outdoor unit on low feet against the right wall, facing the table
    with B.xform((5.22, 0, -1.42)):
        for dz in (-0.3, 0.3):
            B.box('props', (0, 0.05, dz), (0.34, 0.1, 0.07), 'zinc_dark', grad=(0.5, 0.5))
        B.box('props', (0, 0.4, 0), (0.34, 0.6, 0.86), 'ac', bevel=0.03, grad=(0.3, 1))
        B.cyl('props', (-0.17, 0.4, -0.12), 0.23, 0.02, 'zinc', segs=14, axis='x', cap_color='zinc_dark', grad=(0.4, 0.9))
        B.cyl('props', (-0.185, 0.4, -0.12), 0.07, 0.02, 'ac', segs=8, axis='x', grad=(0.6, 0.9))
        for k in range(3):
            B.box('props', (-0.175, 0.2 + k * 0.1, 0.3), (0.012, 0.02, 0.16), 'zinc_dark', grad=(0.5, 0.5))
        B.tube('props', [(0.1, 0.55, 0.43), (0.1, 0.6, 0.6), (0.2, 0.95, 0.6)], 0.018, 'pipe', sides=4, grad=(0.5, 0.5))
    # satellite dish on the back-right pier corner, looking up at the sun side
    B.cyl('props', (5.4, 0.99, -4.5), 0.03, 0.42, 'zinc_dark', segs=6)
    with _Frame(B, (5.4, 1.5, -4.47), (-52, 0, -28)):
        B.lathe('props', (0, 0, 0), [(0, 0), (0.2, 0.025), (0.36, 0.085), (0.4, 0.11)], ['steel', 'enamel', 'enamel'], segs=14, grad=(0.3, 1))
        B.lathe('props', (0, 0, 0), [(0.4, 0.11), (0.385, 0.1)], 'steel', segs=14, grad=(0.5, 0.5))
        B.tube('props', [(0.0, -0.3, 0.02), (0.0, -0.1, 0.3)], 0.012, 'zinc_dark', sides=4, grad=(0.5, 0.5))
        B.box('props', (0, 0.3, 0.1), (0.05, 0.05, 0.07), 'zinc_dark', grad=(0.5, 0.5))
    # folded plastic chair leaning on the wall
    with _Frame(B, (5.33, 0.0, -0.5), (0, -14, 0)):
        B.box('props', (0, 0.45, 0), (0.05, 0.9, 0.46), 'lid_green', bevel=0.02, grad=(0.25, 1))
        B.box('props', (-0.04, 0.3, 0), (0.04, 0.5, 0.4), 'leaf_dark', bevel=0.015, grad=(0.3, 0.9))
        for dz in (-0.2, 0.2):
            B.box('props', (-0.075, 0.42, dz), (0.03, 0.84, 0.035), 'leaf_dark', grad=(0.3, 0.9))
    # low bench with the kerupuk tin and a glass of tea
    with B.xform((4.72, 0, -0.1), 84):
        B.box('props', (0, 0.4, 0), (1.3, 0.06, 0.34), 'wood_light', bevel=0.02, grad=(0.6, 1))
        for x in (-0.52, 0.52):
            B.box('props', (x, 0.19, 0), (0.07, 0.38, 0.3), 'wood_mid', grad=(0.2, 0.8))
        B.box('props', (0.3, 0.6, 0), (0.3, 0.34, 0.28), 'steel', bevel=0.02, grad=(0.3, 1))
        B.poly('props', [(0.452, 0.48, 0.11), (0.452, 0.48, -0.11), (0.452, 0.73, -0.11), (0.452, 0.73, 0.11)], 'kerupuk', facing=(1, 0, 0), grad=(0.4, 1))
        B.poly('props', [(0.19, 0.5, 0.145), (0.41, 0.5, 0.145), (0.41, 0.64, 0.145), (0.19, 0.64, 0.145)], region='tin', facing=(0, 0, 1))
        B.box('props', (0.3, 0.79, 0), (0.32, 0.05, 0.3), 'coral', bevel=0.015, grad=(0.5, 1))
        B.cyl('props', (0.3, 0.81, 0), 0.03, 0.035, 'coral_dark', segs=6)
        B.glass((-0.25, 0.43, 0.02), 1.3)
        B.cyl('props', (-0.42, 0.43, -0.03), 0.07, 0.012, 'enamel', segs=8, grad=(0.6, 0.9))
    # a stack of spare roof tiles and two bricks in the back-right corner
    for k in range(5):
        B.box('props', (5.28, 0.03 + k * 0.045, -3.6 + (k % 2) * 0.02), (0.3, 0.04, 0.42), 'roof_tile' if k % 2 else 'roof_tile_dark', grad=(0.5, 0.8), yaw=(k - 2) * 3)


def _neighbours(B):
    """Lower roofs just beyond the back edge (3D, lit): they sell 'we are high up' through the railing."""
    def gable(x0, x1, zf, zb, eave, ridge, rows=5):
        zm = (zf + zb) / 2
        for side, (za, zb_) in enumerate(((zf, zm), (zb, zm))):
            for k in range(rows):
                t0, t1 = k / rows, (k + 1) / rows
                z0, z1 = za + (zb_ - za) * t0, za + (zb_ - za) * t1
                y0, y1 = eave + (ridge - eave) * t0, eave + (ridge - eave) * t1
                B.poly('props', [(x0, y0 + 0.03, z0), (x1, y0 + 0.03, z0), (x1, y1, z1), (x0, y1, z1)], 'roof_tile' if k % 2 == 0 else 'roof_tile_dark',
                       facing=(0, 1, 0), grad=(0.35, 0.95))
        B.box('props', ((x0 + x1) / 2, ridge + 0.02, zm), (x1 - x0 + 0.06, 0.08, 0.16), 'roof_tile_dark', bevel=0.03, grad=(0.5, 1))
        for x, sx in ((x0, -1), (x1, 1)):
            B.poly('props', [(x, eave, zf), (x, eave, zb), (x, ridge, zm)], 'nb_wall', facing=(sx, 0, 0), grad=(0.3, 0.9))
            B.poly('props', [(x, eave - 1.2, zf), (x, eave - 1.2, zb), (x, eave, zb), (x, eave, zf)], 'nb_wall_shade' if sx < 0 else 'nb_wall', facing=(sx, 0, 0), grad=(0.2, 0.8))
        B.poly('props', [(x0, eave - 1.2, zf), (x1, eave - 1.2, zf), (x1, eave, zf), (x0, eave, zf)], 'nb_wall_shade', facing=(0, 0, 1), grad=(0.2, 0.8))

    def tank(x, y, z, s=1.0):
        for sx in (-1, 1):
            for sz in (-1, 1):
                B.box('props', (x + sx * 0.2 * s, y + 0.2 * s, z + sz * 0.2 * s), (0.04, 0.4 * s, 0.04), 'zinc_dark', grad=(0.3, 0.8))
        B.box('props', (x, y + 0.41 * s, z), (0.52 * s, 0.03, 0.52 * s), 'zinc', grad=(0.6, 0.6))
        B.lathe('props', (x, y + 0.425 * s, z), [(0.24, 0), (0.27, 0.03), (0.27, 0.36), (0.2, 0.46), (0.1, 0.48), (0, 0.5)], ['cream', 'cream', 'cream', 'cream_shadow', 'cream_shadow'],
                segs=10, scale=s, grad=(0.2, 1))

    def antenna(x, y, z, h=1.0):
        B.cyl('props', (x, y, z), 0.018, h, 'bamboo', segs=5)
        for k, w in enumerate((0.42, 0.34, 0.26, 0.2)):
            B.box('props', (x, y + h - 0.04 - k * 0.1, z), (w, 0.018, 0.018), 'steel', grad=(0.6, 0.6))
        B.box('props', (x, y + h - 0.2, z), (0.018, 0.4, 0.018), 'steel', rot=(90, 0, 0), grad=(0.6, 0.6))

    gable(-3.6, 0.9, -5.15, -7.3, -0.62, 0.3, rows=7)
    antenna(-2.7, 0.3, -6.25, 0.85)
    gable(-9.5, -4.4, -5.6, -7.6, -0.3, 0.55, rows=4)
    # flat concrete roof with its own little parapet, tank tower, a drying rack
    B.box('props', (4.3, -0.55, -6.3), (5.6, 1.4, 2.3), 'nb_wall', grad=(0.2, 0.9))
    gx, gz = [1.62, 1.95, 6.65, 6.98], [-7.34, -7.0, -5.6, -5.26]
    for i in range(3):
        for j in range(3):
            _quad_y(B, 'props', gx[i], gx[i + 1], gz[j], gz[j + 1], 0.156, 'screed_light', grad=(0.5, 0.5))
    for (cx, cz, sx, sz) in ((4.3, -5.2, 5.6, 0.12), (4.3, -7.4, 5.6, 0.12), (1.56, -6.3, 0.12, 2.3), (7.04, -6.3, 0.12, 2.3)):
        B.box('props', (cx, 0.27, cz), (sx, 0.26, sz), 'parapet_shade', grad=(0.3, 0.9))
    tank(2.6, 0.15, -6.7, 1.0)
    B.box('props', (5.6, 0.55, -6.9), (1.3, 0.8, 0.9), 'nb_wall_shade', grad=(0.2, 0.9))
    for i in range(7):
        xa = 4.9 + i * 0.2; up = i % 2 == 0
        B.poly('props', [(xa, 0.98 + (0 if up else 0.03), -6.35), (xa + 0.2, 0.98 + (0.03 if up else 0), -6.35), (xa + 0.2, 1.12 + (0.03 if up else 0), -7.4), (xa, 1.12 + (0 if up else 0.03), -7.4)],
               'zinc' if up else 'zinc_dark', facing=(0, 1, 0), grad=(0.3, 0.95))
    antenna(6.4, 1.05, -7.0, 0.7)
    for x in (3.5, 4.5):                                 # the neighbours' laundry too: two poles, a line, three cloth cards
        B.cyl('props', (x, 0.15, -5.75), 0.02, 0.85, 'bamboo', segs=5)
    B.tube('props', [(3.5, 0.98, -5.75), (4.0, 0.95, -5.75), (4.5, 0.98, -5.75)], 0.008, 'cream_shadow', grad=(0.5, 0.5))
    for x, w, h, c in ((3.6, 0.22, 0.34, 'coral'), (3.88, 0.26, 0.26, 'cream'), (4.2, 0.2, 0.4, 'mustard')):
        B.poly('props', [(x, 0.96 - h, -5.745), (x + w, 0.96 - h, -5.745), (x + w, 0.965, -5.745), (x, 0.965, -5.745)], c, facing=(0, 0, 1), grad=(0.3, 1), lm=3)
    # far left / far right masses that close the corners beyond the side walls
    B.box('props', (9.6, -0.3, -5.4), (3.6, 1.6, 3.2), 'nb_wall_shade', grad=(0.2, 0.9))
    tank(8.6, 0.5, -5.2, 1.1)
    B.box('props', (-8.6, 0.0, -3.4), (3.0, 2.2, 3.0), 'nb_wall', grad=(0.2, 0.9))


def _extras(B):
    """Small life: bird cage on the laundry pole, laundry basket, jerry cans, a spare kite and its spool."""
    # bamboo bird cage hanging from an arm on the right laundry pole
    cx, cz, yt = -1.36, -3.85, 1.74
    B.tube('props', [(-1.72, 1.97, cz), (cx, 1.9, cz)], 0.016, 'bamboo', sides=4, grad=(0.5, 0.5))
    B.tube('props', [(cx, 1.9, cz), (cx, yt + 0.06, cz)], 0.006, 'wire', sides=3, grad=(0.5, 0.5))
    B.lathe('props', (cx, yt - 0.36, cz), [(0.15, 0), (0.16, 0.012), (0.16, 0.03), (0.02, 0.03)], 'wood_mid', segs=12, top_color='kerupuk', grad=(0.4, 0.9))
    B.lathe('props', (cx, yt - 0.1, cz), [(0.15, 0), (0.15, 0.015), (0.11, 0.07), (0.04, 0.1), (0.012, 0.16)], ['wood_mid', 'bamboo', 'bamboo', 'wood_mid'], segs=12, grad=(0.4, 1))
    for k in range(12):
        a = 2 * math.pi * k / 12
        B.box('props', (cx + 0.15 * math.cos(a), yt - 0.22, cz + 0.15 * math.sin(a)), (0.01, 0.25, 0.01), 'bamboo', grad=(0.3, 0.9))
    B.lathe('props', (cx - 0.01, yt - 0.3, cz), [(0, 0), (0.035, 0.015), (0.045, 0.05), (0.03, 0.085), (0, 0.1)], 'mustard', segs=7, squash=(1.25, 0.9), grad=(0.3, 1))
    B.lathe('props', (cx + 0.035, yt - 0.235, cz), [(0, 0), (0.025, 0.012), (0.027, 0.035), (0, 0.05)], 'kerupuk', segs=6, grad=(0.5, 1))
    B.box('props', (cx + 0.068, yt - 0.212, cz), (0.022, 0.012, 0.012), 'coral', grad=(0.6, 0.6))
    # laundry basket with a heap still to hang, two jerry cans
    B.lathe('props', (-3.2, 0, -3.42), [(0.19, 0), (0.21, 0.02), (0.26, 0.26), (0.28, 0.27), (0.28, 0.3), (0.24, 0.3), (0.235, 0.27)],
            ['bougain_dark', 'bougain', 'bougain_dark', 'bougain_dark', 'bougain_dark', 'cream'], segs=12, top_color='cream', grad=(0.25, 1))
    B.lathe('props', (-3.17, 0.24, -3.43), [(0.2, 0), (0.21, 0.05), (0.13, 0.12), (0, 0.14)], ['cream', 'cream', 'awn_cream'], segs=9, squash=(1.0, 0.9), grad=(0.5, 1))
    B.box('props', (-3.28, 0.38, -3.38), (0.2, 0.05, 0.16), 'mat_a', bevel=0.02, yaw=25, grad=(0.5, 1))
    for (x, z, c, yaw) in ((-3.72, -4.12, 'mustard', 8), (-3.42, -4.14, 'cart_blue', -6)):
        with B.xform((x, 0, z), yaw):
            B.box('props', (0, 0.19, 0), (0.24, 0.38, 0.16), c, bevel=0.035, grad=(0.25, 1))
            B.cyl('props', (-0.06, 0.37, 0), 0.03, 0.04, 'cream', segs=6)
            B.box('props', (0.05, 0.385, 0), (0.1, 0.025, 0.03), c, grad=(0.8, 0.8))
    # a spare kite leaning on the upstand, the string spool beside it
    u0, v0, u1, v1 = B.region_uv('kite_a')
    B.poly('cutout', [(1.22, 0.0, -4.0), (1.66, 0.0, -4.0), (1.66, 0.52, -4.36), (1.22, 0.52, -4.36)], region=(u0, v0, u1, v1), facing=(0, 0.5, 1))
    with B.xform((1.02, 0, -3.78), 20):
        B.cyl('props', (0, 0.07, 0), 0.07, 0.012, 'coral', segs=10, axis='x', grad=(0.4, 0.9))
        B.cyl('props', (0.11, 0.07, 0), 0.07, 0.012, 'coral', segs=10, axis='x', grad=(0.4, 0.9))
        B.cyl('props', (0.055, 0.07, 0), 0.045, 0.1, 'cream', segs=8, axis='x', grad=(0.4, 0.9))
    # on the side copings: sneakers put out to dry, a bamboo tray of chillies in the sun
    for k, (z, yaw) in enumerate(((-2.45, 80), (-2.2, 97))):
        with B.xform((-5.62, 0.97, z), yaw):
            B.box('props', (0, 0.015, 0), (0.27, 0.03, 0.1), 'coral', bevel=0.012, grad=(0.5, 0.5))
            B.box('props', (-0.01, 0.06, 0), (0.25, 0.07, 0.09), 'cream', bevel=0.025, grad=(0.4, 1))
            B.box('props', (-0.08, 0.1, 0), (0.1, 0.05, 0.085), 'cream', bevel=0.02, grad=(0.5, 1))
    B.lathe('props', (5.62, 0.97, -1.15), [(0.2, 0), (0.24, 0.012), (0.25, 0.035), (0.225, 0.035), (0.21, 0.018)], ['bamboo', 'bamboo', 'wood_light', 'kerupuk'], segs=14, top_color='kerupuk', grad=(0.4, 1))
    rr = B.rnd
    for k in range(16):
        a, d = rr.uniform(0, 2 * math.pi), rr.uniform(0.02, 0.18)
        B.box('props', (5.62 + d * math.cos(a), 0.995, -1.15 + d * math.sin(a)), (0.05, 0.016, 0.018), 'coral' if k % 4 else 'coral_dark', yaw=rr.uniform(0, 180), grad=(0.6, 0.6))
    # generic small gas cylinder and a kettle by the bench (somebody is making tea)
    B.lathe('props', (4.35, 0, -1.25), [(0.13, 0), (0.17, 0.04), (0.17, 0.3), (0.12, 0.4), (0.06, 0.43), (0.06, 0.5)], ['leaf', 'leaf', 'leaf', 'leaf_dark', 'steel'], segs=10, grad=(0.25, 1))
    # pigeon loft on the neighbours' flat roof
    with B.xform((6.35, 0.15, -5.75), -12):
        for sx in (-0.22, 0.22):
            B.box('props', (sx, 0.2, 0), (0.04, 0.4, 0.04), 'wood_dark', grad=(0.3, 0.8))
        B.box('props', (0, 0.6, 0), (0.6, 0.42, 0.36), 'wood_mid', bevel=0.015, grad=(0.3, 1))
        for k in range(3):
            B.box('props', (-0.18 + k * 0.18, 0.58, 0.185), (0.1, 0.14, 0.012), 'coffee', grad=(0.5, 0.5))
        B.box('props', (0, 0.84, 0.02), (0.72, 0.035, 0.5), 'zinc', rot=(8, 0, 0), grad=(0.5, 0.9))


def _skyline(B):
    # near layer (alpha), far layer (opaque haze gradient), haze card above - all full-bright
    u0, v0, u1, v1 = B.region_uv('near')
    for k in range(-3, 3):
        xa = -9.0 + k * NEAR_W
        ua, ub = (u0, u1) if k % 2 == 0 else (u1, u0)
        B.poly('cutout', [(xa, NEAR_Y0, NEAR_Z), (xa + NEAR_W, NEAR_Y0, NEAR_Z), (xa + NEAR_W, NEAR_Y1, NEAR_Z), (xa, NEAR_Y1, NEAR_Z)],
               region=(ua, v0, ub, v1), facing=(0, 0, 1), lm=3)
        B.poly('props', [(xa, -3.4, NEAR_Z - 0.02), (xa + NEAR_W, -3.4, NEAR_Z - 0.02), (xa + NEAR_W, NEAR_Y0 + 0.1, NEAR_Z - 0.02), (xa, NEAR_Y0 + 0.1, NEAR_Z - 0.02)],
               uvl=[(ua, v0 + 0.006), (ub, v0 + 0.006), (ub, v0 + 0.007), (ua, v0 + 0.007)], facing=(0, 0, 1), lm=3)
    u0, v0, u1, v1 = B.region_uv('far')
    for k in range(-2, 2):
        xa = -6.0 + k * FAR_W
        ua, ub = (u0, u1) if k % 2 == 0 else (u1, u0)
        B.poly('props', [(xa, FAR_Y0, FAR_Z), (xa + FAR_W, FAR_Y0, FAR_Z), (xa + FAR_W, FAR_Y1, FAR_Z), (xa, FAR_Y1, FAR_Z)],
               region=(ua, v0, ub, v1), facing=(0, 0, 1), lm=3)
        B.poly('props', [(xa, -3.6, FAR_Z), (xa + FAR_W, -3.6, FAR_Z), (xa + FAR_W, FAR_Y0, FAR_Z), (xa, FAR_Y0, FAR_Z)],
               uvl=[(ua, v0 + 0.002), (ub, v0 + 0.002), (ub, v0 + 0.003), (ua, v0 + 0.003)], facing=(0, 0, 1), lm=3)
    um, vt = (u0 + u1) / 2, v1 - 0.003                   # texel rows that hold exactly BACKGROUND
    # The haze card leans back at 45 degrees: a tall upright card would throw a 26-degree-sun shadow right
    # across the roof and the table (it is in the bake). Leaning, its shadow stays behind the roof edge.
    B.poly('props', [(-38, FAR_Y1, FAR_Z), (26, FAR_Y1, FAR_Z), (26, 8.0, FAR_Z - 4.8), (-38, 8.0, FAR_Z - 4.8)],
           uvl=[(um, vt)] * 4, facing=(0, 0, 1), lm=3)


def _kites(B):
    """Two layang-layang against the haze. Each group is one node whose pivot is the kite's centre."""
    specs = ((KITE0, 'kite_a', 0.27, 0.34, -16, 'coral', 'awn_cream'), (KITE1, 'kite_b', 0.23, 0.29, 20, 'teal', 'gold'))
    for nd, (piv, reg, w, h, ang, c1, c2) in zip(ANIMATED[0]["nodes"], specs):
        g = nd["group"]; px, py, pz = piv; a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
        def P(dx, dy, dz=0.0):
            return (px + dx * ca - dy * sa, py + dx * sa + dy * ca, pz + dz)
        cy = h * (0.5 - 0.38)                             # the spar crossing is the pivot
        B.poly(g, [P(-w, -h - cy), P(w, -h - cy), P(w, h - cy), P(-w, h - cy)], region=reg, facing=(0, 0, 1))
        tip = (-h - cy) * 0.985                           # tail: a ribbon of bows, zigzagging down from the bottom tip
        x, y = 0.0, tip
        for k in range(6):
            nx, ny = (0.05 if k % 2 == 0 else -0.04) + 0.012 * k * (1 if ang < 0 else -1), y - 0.13
            ww = 0.02
            B.poly(g, [P(x - ww, y, -0.004), P(x + ww, y, -0.004), P(nx + ww, ny, -0.004), P(nx - ww, ny, -0.004)], c1 if k % 2 == 0 else c2, facing=(0, 0, 1), grad=(0.6, 0.6))
            x, y = nx, ny
        sx = -0.55 if px < 2 else 0.8                     # flying line, down to a lower roof out of sight
        B.poly(g, [(px - 0.006, py, pz + 0.004), (px + 0.006, py, pz + 0.004), (px + sx * 0.9 + 0.006, -1.7, pz + 0.35), (px + sx * 0.9 - 0.006, -1.7, pz + 0.35)],
               'cream', facing=(0, 0, 1), grad=(0.8, 0.8))


def build(B):
    _floor(B); _parapets(B); _hut(B); _laundry_line(B); _tank(B); _greenery(B); _right_side(B); _extras(B); _neighbours(B); _skyline(B); _kites(B)
