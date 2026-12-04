"""Arena A4 - Pos Ronda (design/assets/table-arenas.md section 1). Loaded by env_common.py when
ENV_ARENA=posronda; see the "Arena module contract" there. No bpy / PIL imports at module level:
both Blender's Python (build, gobo, lights) and the venv (paint, felt) import this file.

Composition: a swept packed-earth yard at the edge of a kampung. Behind the table the pos ronda (raised plank
platform, four posts, slatted railing on three sides, clay-tile gable roof); the kentongan hangs from the front
beam, the mosquito coil smokes on the platform edge. Beyond a grass verge the ground drops 0.3 m to rice paddies
(unlit flat planes), then a painted hazy tree line and hills that fade into BACKGROUND. Low golden sun from the
left, slightly behind (az 72), so the hut's long shadow falls to the right and never touches the table."""
import math, random

TITLE = "Pos Ronda"
BUDGET = dict(tris=22000, gpu_mb=8, draws=18)


def _hx(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def _mixh(a, b, t):
    a, b = _hx(a), _hx(b)
    return "#%02X%02X%02X" % tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


BACKGROUND = "#F7E2B2"
_HAZE = "#F1DCA8"
# Extra / overridden palette cells (warung names keep their cell; new names are appended, max 96 cells).
PALETTE = {
    "sky": BACKGROUND, "haze": _HAZE, "ground": "#C5AC87",
    "earth": "#C5AC87", "earth_light": "#CDB590", "earth_dark": "#B89E79", "stone": "#CDBFA6", "stone_dark": "#B9AB93",
    "honey": "#D6A561", "honey_light": "#E3BB7B", "honey_dark": "#B88548", "tile_light": "#D88E6C",
    "grass": "#93B267", "grass_dark": "#7FA05E", "trunk": "#A8906E",
    "paddy": "#9CC25A", "paddy_gold": "#CFC05A", "paddy_young": "#B9D680", "paddy_deep": "#7DAE58",
    "water": "#E4E6BE", "glint": "#FFF6D6", "dike": "#B0A26A",
    "tea": "#D99A52", "sarong": "#6F8FA6", "ember": "#FFB060", "rooster": "#C9713F", "rooster_dark": "#6E5A4C",
    "kent": "#946540", "kent_dark": "#6E4C38", "kent_light": "#AD7C50",
}
for _n in ("paddy", "paddy_gold", "paddy_young", "paddy_deep", "water", "dike"):
    PALETTE[_n + "_far"] = _mixh(PALETTE[_n], _HAZE, 0.36)

# Painted atlas regions (x, y, w, h) px, top-left origin, y >= 296.
REGIONS = {
    "backdrop": (0, 296, 1024, 224),
    "sign_pos": (0, 528, 512, 128), "smoke": (520, 528, 96, 256), "frond": (624, 528, 96, 256),
    "sarong": (728, 528, 128, 128), "leaf_small": (728, 664, 64, 64), "leaf": (896, 528, 128, 256),
    "roster": (0, 664, 256, 192), "sign_tamu": (264, 664, 256, 144),
}

SUN_ELEV, SUN_AZ, SUN_COLOR, SUN_SOFT = 22.0, 72.0, "#FFE9C4", 4.0
SKY_TOP, SKY_BOTTOM = (1.0, 0.90, 0.70), (0.70, 0.66, 0.36)       # linear rgb of the bake hemisphere: cream-gold over green-gold
LIGHT = dict(POOL=1.26, SKY_SHARE=0.42, LAMP_SHARE=0.05, LAMP_REF=0.15, FLOOR=0.15, SUN_TINT=[1.0, 0.91, 0.72],
             SHADE_TINT=[0.97, 0.98, 0.90], LAMP_TINT=[1.0, 0.80, 0.52])
BULB_EMISSIVE, BULB_STRENGTH = [1.0, 0.80, 0.50], 1.1

# ---- hut layout (shared by build / lights / ANIMATED)
HX, HZF, HZB, HFLOOR, HBEAM = 2.2, -3.5, -6.0, 0.5, 2.45
ROOF_ZF = -3.1                          # front eave line
KENT = (-1.5, 2.44, -3.34)              # top of the kentongan rope, on the peg of the front beam
COIL_C = (1.72, HFLOOR + 0.045, -3.66)   # centre of the mosquito coil
LANTERN = (2.68, 1.50, -3.45)


def _coil_pts(n=30, turns=2.4, r0=0.022, r1=0.105):
    return [(COIL_C[0] + (r0 + (r1 - r0) * k / n) * math.cos(2 * math.pi * turns * k / n + 0.9), COIL_C[1],
             COIL_C[2] + (r0 + (r1 - r0) * k / n) * math.sin(2 * math.pi * turns * k / n + 0.9)) for k in range(n + 1)]


COIL_TIP = tuple(round(c, 4) for c in _coil_pts()[-1])
ANIMATED = [dict(file="kentongan", alpha="OPAQUE", nodes=[dict(node="kentongan", group="anim_kentongan", pivot=KENT)]),
            dict(file="coil_smoke", alpha="BLEND", nodes=[dict(node="coil_smoke", group="anim_smoke", pivot=COIL_TIP)])]
# Suggested game tuning for M4-E1-S01 (lights only shade the dynamic avatars and stools).
GAME = dict(background=BACKGROUND, fog=BACKGROUND, lightMapIntensity="Math.PI",
            sun=dict(color="#FFE2B0", intensity=2.0, position=[-6.2, 2.6, -2.0]), hemi=dict(sky="#FBEBC6", ground="#C9C38A", intensity=1.45))


# =============================================================================== textures
def _backdrop(T):
    """Far paddies, a hazy palm/tree line and hills, fading to BACKGROUND at the top. Mirrored when tiled."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    W, H = REGIONS["backdrop"][2:]; S = 2
    top, haze = T.rgb(BACKGROUND), T.rgb(_HAZE)
    g = np.clip((np.linspace(0, 1, H * S) - 0.16) / 0.84, 0, 1)[:, None, None] ** 1.4
    bg = np.array(top, np.float32) * (1 - g) + np.array(T.mix(haze, (236, 208, 150), 0.5), np.float32) * g
    im = Image.fromarray(np.broadcast_to(bg, (H * S, W * S, 3)).astype(np.uint8)).convert("RGBA"); d = ImageDraw.Draw(im)
    r = np.random.default_rng(462)
    Bm = H * S

    def hills(base, hmin, hmax, col, n):
        xs = np.linspace(-60, W * S + 60, n); pts = [(xs[0], base)]
        for i, x in enumerate(xs):
            hgt = hmin + (hmax - hmin) * (0.5 + 0.5 * math.sin(i * 1.7 + n)) * r.uniform(0.75, 1.0)
            pts.append((x, base - hgt))
        pts.append((xs[-1], base))
        lay = Image.new("RGBA", im.size, (0, 0, 0, 0)); ImageDraw.Draw(lay).polygon(pts, fill=col + (255,))
        im.alpha_composite(lay.filter(ImageFilter.GaussianBlur(5)))

    def palm(x, base, h, col):
        d.line([(x, base), (x + h * 0.07, base - h)], fill=col + (255,), width=max(3, int(h * 0.05)))
        cx, cy = x + h * 0.07, base - h
        for a in (-165, -130, -95, -60, -25, 8, 188):
            ex, ey = cx + math.cos(math.radians(a)) * h * 0.40, cy + math.sin(math.radians(a)) * h * 0.26 + h * 0.10
            d.polygon([(cx, cy - h * 0.03), (ex, ey), (cx, cy + h * 0.06)], fill=col + (255,))
            d.ellipse([ex - h * 0.07, ey - h * 0.06, ex + h * 0.07, ey + h * 0.06], fill=col + (255,))

    def tree(x, base, h, col):
        for _ in range(4):
            ox, oy, rr = r.uniform(-h * .3, h * .3), r.uniform(-h * .25, h * .1), r.uniform(h * .3, h * .45)
            d.ellipse([x + ox - rr, base - h * .6 + oy - rr, x + ox + rr, base - h * .6 + oy + rr], fill=col + (255,))

    hills(Bm - 150, 70, 150, T.mix(top, (196, 190, 150), 0.38), 9)
    hills(Bm - 130, 30, 90, T.mix(top, (170, 184, 132), 0.42), 13)
    d = ImageDraw.Draw(im)
    g_far, g_mid, g_near = T.mix(haze, (140, 170, 110), 0.5), T.mix(haze, (118, 158, 98), 0.72), T.mix(haze, (104, 148, 90), 0.9)
    base = Bm - 96
    for x in r.uniform(0, W * S, 16):
        tree(x, base - 6, r.uniform(70, 120), g_far)
    for x in r.uniform(0, W * S, 9):
        palm(x, base, r.uniform(150, 230), g_far)
    for x in r.uniform(0, W * S, 14):
        tree(x, base + 8, r.uniform(60, 100), g_mid)
    for x in r.uniform(0, W * S, 6):
        palm(x, base + 10, r.uniform(120, 190), g_mid)
    d.rectangle([0, base - 6, W * S, base + 18], fill=g_mid + (255,))
    # a few terracotta roofs of the next kampung tucked into the trees
    for x in r.uniform(60, W * S - 60, 5):
        w, hh = r.uniform(60, 100), r.uniform(26, 36)
        d.polygon([(x, base + 6), (x + w * 0.3, base + 6 - hh), (x + w * 0.7, base + 6 - hh), (x + w, base + 6)], fill=T.mix(haze, (206, 128, 96), 0.7) + (255,))
    for x in r.uniform(0, W * S, 12):
        tree(x, base + 30, r.uniform(40, 64), g_near)
    # far paddies: thin bands, each a little paler than the one in front
    cols = [PALETTE["paddy_far"], PALETTE["paddy_gold_far"], PALETTE["paddy_young_far"], PALETTE["paddy_deep_far"], PALETTE["water_far"]]
    y = base + 14; k = 0
    while y < Bm:
        hh = 8 + k * 5; x = -r.uniform(0, 200)
        while x < W * S:
            w = r.uniform(180, 420); c = T.mix(T.rgb(cols[int(r.integers(0, 5 if k > 1 else 4))]), haze, max(0.0, 0.42 - 0.07 * k))
            d.polygon([(x, y), (x + w, y), (x + w + 30, y + hh), (x + 30, y + hh)], fill=c + (255,))
            x += w
        d.line([(0, y), (W * S, y)], fill=T.mix(T.rgb(PALETTE["dike_far"]), haze, 0.3) + (255,), width=3)
        y += hh; k += 1
    return im.resize((W, H), Image.LANCZOS)


def _sign_pos(T):
    from PIL import Image, ImageDraw
    W, H = REGIONS["sign_pos"][2:]
    ink, accent = T.rgb("#5A4E44"), T.rgb(PALETTE["honey_dark"])
    im = Image.new("RGBA", (W, H), T.rgb("#F3E7C6") + (255,)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([5, 5, W - 6, H - 6], radius=12, outline=T.shade(accent, 0.9) + (255,), width=6)
    d.text((W / 2, 46), "POS RONDA", font=T.font("bungee", 60), fill=ink + (255,), anchor="mm")
    d.text((W / 2, 99), "RT 06 / RW 02", font=T.font("baloo800", 34), fill=T.rgb("#A8693C") + (255,), anchor="mm")
    for x in (40, W - 40):
        d.ellipse([x - 9, 90, x + 9, 108], fill=T.rgb("#A8693C") + (255,))
    return im


def _sign_tamu(T):
    from PIL import Image, ImageDraw
    W, H = REGIONS["sign_tamu"][2:]
    im = Image.new("RGBA", (W, H), T.rgb("#F3E7C6") + (255,)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([5, 5, W - 6, H - 6], radius=12, outline=T.rgb("#A8693C") + (255,), width=6)
    d.text((W / 2, 36), "TAMU 1x24 JAM", font=T.font("bungee", 25), fill=T.rgb("#A8693C") + (255,), anchor="mm")
    d.text((W / 2, 88), "WAJIB", font=T.font("bungee", 44), fill=T.rgb("#5A4E44") + (255,), anchor="mm")
    d.text((W / 2, 122), "LAPOR", font=T.font("baloo800", 30), fill=T.rgb("#5A4E44") + (255,), anchor="mm")
    return im


def _roster(T):
    """Duty roster: day names in chalk, scribbles where the names would be (no personal names)."""
    from PIL import Image, ImageDraw
    import numpy as np
    W, H = REGIONS["roster"][2:]; S = 2
    im = Image.new("RGBA", (W * S, H * S), T.rgb("#66756A") + (255,)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W * S - 1, H * S - 1], outline=T.rgb(PALETTE["honey"]) + (255,), width=14)
    lay = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    paper, gold = (250, 243, 231), (246, 214, 130)
    d.text((W * S / 2, 50), "JADWAL RONDA", font=T.font("bungee", 46), fill=gold + (255,), anchor="mm")
    d.line([(36, 84), (W * S - 36, 84)], fill=paper + (230,), width=4)
    r = np.random.default_rng(7); f = T.font("baloo800", 36)
    for i, day in enumerate(("SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU", "MINGGU")):
        y = 110 + i * 38
        d.text((34, y), day, font=f, fill=paper + (255,), anchor="lm")
        x = 220
        while x < W * S - 60:
            w = r.uniform(50, 110)
            pts = [(x + t * w, y + 7 * math.sin(t * w * 0.22 + i) * r.uniform(0.5, 1.2)) for t in np.linspace(0, 1, 9)]
            d.line(pts, fill=paper + (220,), width=5); x += w + 22
    im.alpha_composite(T.chalk(lay, 0.35, 5))
    return im.resize((W, H), Image.LANCZOS)


def _smoke(T):
    """Soft pale wisp, widest and faintest at the top; the card's bottom centre is the coil tip."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    W, H = REGIONS["smoke"][2:]; S = 4
    a = Image.new("L", (W * S, H * S), 0); d = ImageDraw.Draw(a)
    for k in range(60):
        t = k / 59
        y = (0.97 - 0.90 * t) * H * S
        x = (0.5 + 0.20 * t * math.sin(t * 7.5) + 0.06 * math.sin(t * 17)) * W * S
        rr = (2.0 + 9.0 * t) * S
        d.ellipse([x - rr, y - rr * 1.6, x + rr, y + rr * 1.6], fill=int(150 * (1 - t) ** 0.7 * min(1, t * 12 + 0.25)))
    a = a.filter(ImageFilter.GaussianBlur(3 * S)).resize((W, H), Image.LANCZOS)
    al = np.asarray(a).astype(np.float32) * 1.25
    al[:3] = 0; al[:, :3] = 0; al[:, -3:] = 0
    out = np.dstack([np.full((H, W), c, np.uint8) for c in (250, 244, 228)] + [np.clip(al, 0, 150).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def _frond(T):
    """Coconut frond: a rib with feathered leaflets, alpha cut-out. Base at the bottom."""
    from PIL import Image, ImageDraw
    W, H = REGIONS["frond"][2:]; S = 4
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    c1, c2, c3 = T.rgb(PALETTE["leaf"] if "leaf" in PALETTE else "#74A86C"), T.rgb("#52845B"), T.rgb("#9CC47F")
    n = 13
    for i in range(n):
        t = i / (n - 1)
        y = (0.93 - 0.86 * t) * H * S
        w = (0.16 + 0.27 * math.sin(math.pi * min(1, t * 1.15) ** 0.7)) * W * S
        hh = 0.085 * H * S
        for sx, col in ((-1, c1), (1, c2)):
            d.polygon([(W * S / 2, y + hh * 0.5), (W * S / 2 + sx * w, y - hh * 0.9), (W * S / 2 + sx * w * 0.9, y - hh * 0.2), (W * S / 2, y - hh * 0.35)], fill=col + (255,))
    d.line([(W * S / 2, H * S), (W * S / 2, 0.05 * H * S)], fill=c3 + (255,), width=int(0.06 * W * S))
    return im.resize((W, H), Image.LANCZOS)


def _sarong(T):
    from PIL import Image, ImageDraw
    W, H = REGIONS["sarong"][2:]
    base = T.rgb(PALETTE["sarong"])
    im = Image.new("RGBA", (W, H), base + (255,)); d = ImageDraw.Draw(im)
    for k in range(0, W, 32):
        d.rectangle([k + 4, 0, k + 13, H], fill=T.shade(base, 0.84) + (255,))
        d.rectangle([0, k + 4, W, k + 13], fill=T.shade(base, 0.84) + (255,))
        d.line([(k + 22, 0), (k + 22, H)], fill=T.rgb("#F1E5CB") + (255,), width=2)
        d.line([(0, k + 22), (W, k + 22)], fill=T.rgb("#F1E5CB") + (255,), width=2)
        d.line([(k + 27, 0), (k + 27, H)], fill=T.rgb("#D99A52") + (255,), width=2)
        d.line([(0, k + 27), (W, k + 27)], fill=T.rgb("#D99A52") + (255,), width=2)
    return im


def paint(atlas, T):
    atlas.paste(_backdrop(T), REGIONS["backdrop"][:2])
    atlas.paste(_sign_pos(T), REGIONS["sign_pos"][:2])
    atlas.paste(_sign_tamu(T), REGIONS["sign_tamu"][:2])
    atlas.paste(_roster(T), REGIONS["roster"][:2])
    atlas.paste(_sarong(T), REGIONS["sarong"][:2])
    atlas.paste(T.bleed(_smoke(T)), REGIONS["smoke"][:2])
    atlas.paste(T.bleed(_frond(T)), REGIONS["frond"][:2])
    atlas.paste(T.bleed(T.make_leaf("leaf")), REGIONS["leaf"][:2])
    atlas.paste(T.bleed(T.make_fallen()), REGIONS["leaf_small"][:2])


def felt(T):
    """Tikar pandan in a warm sage/olive-cream, fine weave, with a barely-there sarong plaid every 27.5 cm."""
    import numpy as np
    out = T.weave_felt("#D9D6BF", cell=16, tint=(1.2, 0.8, -1.6), seed=40)
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N]

    def band(c, period, width):
        dd = np.abs(((c + period / 2) % period) - period / 2)
        return np.clip(1 - dd / width, 0, 1)
    v = 0.020 * (band(xx, 256, 9) + band(yy, 256, 9)) + 0.012 * (band(xx - 30, 256, 3) + band(yy - 30, 256, 3))
    return out * (1 - v[..., None] * np.array([1.25, 0.7, 1.2]))


# =============================================================================== geometry
def _blob(B, R, group, cx, cz, rx, rz, color, y, n=10, jit=0.18, t=0.5, **kw):
    a0 = R.uniform(0, 6.28)
    pts = []
    for k in range(n):
        a = a0 + 2 * math.pi * k / n; j = 1 + R.uniform(-jit, jit)
        pts.append((cx + rx * j * math.cos(a), y, cz + rz * j * math.sin(a)))
    B.poly(group, pts, color, facing=(0, 1, 0), grad=(t, t), **kw)


def _fan(B, R, pos, n, L, W, lean, region='leaf', group='cutout', young=True, y0=0.0):
    """Rosette of two-segment leaf cards (same construction as env_build.plant, any region)."""
    from mathutils import Vector
    u0, v0, u1, v1 = B.region_uv(region); vm = (v0 + v1) / 2
    with B.xform(pos):
        for i in range(n):
            a = 2 * math.pi * i / n + R.uniform(-0.25, 0.25)
            l = L * R.uniform(0.8, 1.12); w = W * R.uniform(0.85, 1.1) / 2
            e1, e2 = math.radians(lean[0] + R.uniform(-12, 14)), math.radians(lean[1] + R.uniform(-14, 12))
            if young and i % 4 == 3:
                e1, e2 = math.radians(76), math.radians(50)
            dv = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-math.sin(a), 0, math.cos(a)))
            p0 = Vector((0, y0, 0)) + dv * 0.04
            p1 = p0 + dv * (l / 2 * math.cos(e1)) + Vector((0, l / 2 * math.sin(e1), 0))
            p2 = p1 + dv * (l / 2 * math.cos(e2)) + Vector((0, l / 2 * math.sin(e2), 0))
            q = lambda p, k: tuple(p + s * k)
            B.poly(group, [q(p0, -w * .35), q(p0, w * .35), q(p1, w), q(p1, -w)], region=(u0, v0, u1, vm), facing=(0, 1, 0))
            B.poly(group, [q(p1, -w), q(p1, w), q(p2, w * .9), q(p2, -w * .9)], region=(u0, vm, u1, v1), facing=(0, 1, 0))


def _ground(B, R):
    """Base yard polys keep their vertices clear of anything lying on them (a covered vertex bakes a dark AO
    value that smears across the whole polygon); decals are small and sit in open ground."""
    x0, z0, x1, z1 = B.GROUND_RECT
    ZV, ZE = -6.5, -6.9                                   # verge starts / yard edge; beyond it the bank drops to the paddies
    xs = [-26, x0, -6.0, -3.2, 3.2, 6.4, x1, 26]
    for za, zb in ((ZV, z1), (z1, 11.0)):
        for xa, xb in zip(xs[:-1], xs[1:]):
            zf = -4.0 if (xa >= 6.4 and za == ZV) else za  # the house stands on the far-right corner
            B.poly('ground', [(xa, -0.02, zb), (xb, -0.02, zb), (xb, -0.02, zf), (xa, -0.02, zf)], 'earth', facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    B.poly('ground', [(6.4, -0.02, -4.0), (6.72, -0.02, -4.0), (6.72, -0.02, ZV), (6.4, -0.02, ZV)], 'earth', facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    xg = [-26, x0, -6.0, -3.2, 3.2, 6.4]
    for xa, xb in zip(xg[:-1], xg[1:]):                   # grass verge, then the bank
        B.poly('ground', [(xa, -0.02, ZV), (xb, -0.02, ZV), (xb, -0.02, ZE), (xa, -0.02, ZE)], 'grass', facing=(0, 1, 0), lm=1, grad=(0.6, 0.6))
    for xa, xb in zip(xs[:-1], xs[1:]):
        B.poly('ground', [(xa, -0.02, ZE), (xb, -0.02, ZE), (xb, -0.30, -7.45), (xa, -0.30, -7.45)], 'grass_dark', facing=(0, 1, 0.3), lm=1, grad=(0.3, 0.8))
    x = -13.0
    while x < 6.2:                                        # grass creeping into the yard
        w = R.uniform(0.5, 1.1); d = R.uniform(0.12, 0.34)
        B.poly('ground', [(x, 0.0, ZV - 0.02), (x + w * R.uniform(0.3, 0.7), 0.0, ZV + d), (x + w, 0.0, ZV - 0.02)], 'grass', facing=(0, 1, 0), lm=1, grad=(0.6, 0.6))
        x += w * R.uniform(0.7, 1.0)
    # stepping stones: from the front edge to the local seat, and around the right to the hut step
    path = [(0.55, 5.75), (0.05, 5.05), (0.5, 4.35), (0.1, 3.65), (0.75, 3.05), (1.75, 3.0), (2.75, 2.85), (3.55, 2.25), (3.95, 1.45), (4.05, 0.55),
            (4.0, -0.4), (3.85, -1.3), (3.45, -2.15), (2.75, -2.75), (1.85, -3.0)]
    for i, (x, z) in enumerate(path):
        if B.in_clear_ring(x, z, 0.38):
            continue
        _blob(B, R, 'ground', x, z, R.uniform(0.27, 0.34), R.uniform(0.22, 0.28), 'stone' if i % 3 else 'stone_dark', 0.014, n=7, jit=0.12, t=R.uniform(0.35, 0.75), lm=1)
    for _ in range(22):                                   # fallen leaves, outside the seat ring
        x, z = R.uniform(-6.5, 6.5), R.uniform(-3.0, 5.4)
        if B.in_clear_ring(x, z, 0.15) or (-2.3 < x < -0.55 and 3.95 < z < 5.5):
            continue
        a = R.uniform(0, math.pi); s = R.uniform(0.07, 0.11)
        dx, dz = math.cos(a) * s, math.sin(a) * s
        B.poly('cutout', [(x - dx + dz * .6, 0.02, z - dz - dx * .6), (x + dx + dz * .6, 0.02, z + dz - dx * .6),
                          (x + dx - dz * .6, 0.02, z + dz + dx * .6), (x - dx - dz * .6, 0.02, z - dz + dx * .6)], region='leaf_small', facing=(0, 1, 0), lm=1)
    # gabah (unhusked rice) drying on a pandan mat, raked into rows - flat, in front of the table
    mx0, mx1, mz0, mz1 = -2.1, -0.75, 4.15, 5.3
    B.poly('ground', [(mx0, 0.008, mz1), (mx1, 0.008, mz1), (mx1, 0.008, mz0), (mx0, 0.008, mz0)], 'cream_shadow', facing=(0, 1, 0), lm=1, grad=(0.2, 0.2))
    B.poly('ground', [(mx0 + 0.12, 0.014, mz1 - 0.1), (mx1 - 0.1, 0.014, mz1 - 0.14), (mx1 - 0.14, 0.014, mz0 + 0.1), (mx0 + 0.1, 0.014, mz0 + 0.13)], 'bamboo', facing=(0, 1, 0), lm=1, grad=(0.8, 0.8))
    for i in range(7):
        x = mx0 + 0.22 + i * 0.16
        B.poly('ground', [(x, 0.02, mz1 - 0.2), (x + 0.05, 0.02, mz1 - 0.2), (x + 0.05, 0.02, mz0 + 0.2), (x, 0.02, mz0 + 0.2)], 'bamboo', facing=(0, 1, 0), lm=1, grad=(0.0, 0.0))
    # sandals by the local seat
    B.box('props', (-0.72, 0.016, 3.5), (0.1, 0.028, 0.26), 'teal_dark', bevel=0.012, yaw=12, grad=(0.7, 0.7))
    B.box('props', (-0.55, 0.016, 3.58), (0.1, 0.028, 0.26), 'teal_dark', bevel=0.012, yaw=-8, grad=(0.7, 0.7))


def _paddies(B, R):
    Y = -0.30
    rows = [(-7.45, -8.5), (-8.5, -9.45), (-9.45, -10.25), (-10.25, -10.9), (-10.9, -11.45)]
    hues = ['paddy', 'paddy_gold', 'paddy_young', 'paddy_deep']
    water_at = {0: 4.6, 1: -5.6, 3: 1.0}
    egrets = []
    for ri, (za, zb) in enumerate(rows):
        suf = '_far' if ri >= 2 else ''
        wmin, wmax = (4.2, 7.0) if ri < 2 else (2.6, 4.6)
        x = -27.0; last = None; cut = (x, x)
        while x < 26:
            w = R.uniform(wmin, wmax); sk = R.uniform(-0.5, 0.5)
            nxt = (x + w, x + w + sk)
            wx = water_at.get(ri)
            if wx is not None and cut[0] < wx < nxt[0]:
                c = 'water'
            else:
                c = R.choice([h for h in hues if h != last]); last = c
            t = R.uniform(0.3, 0.7)
            B.poly('props', [(cut[0], Y, za), (nxt[0], Y, za), (nxt[1], Y, zb), (cut[1], Y, zb)], c + suf, facing=(0, 1, 0), lm=3, grad=(t, t))
            wd = 0.11 if ri < 2 else 0.07                  # pematang between plots
            B.poly('props', [(nxt[0] - wd / 2, Y + 0.03, za), (nxt[0] + wd / 2, Y + 0.03, za), (nxt[1] + wd / 2, Y + 0.03, zb), (nxt[1] - wd / 2, Y + 0.03, zb)],
                   'dike' + suf, facing=(0, 1, 0), lm=3, grad=(0.5, 0.5))
            if ri == 0 and -12 < cut[0] and nxt[0] < 12:
                if c == 'water':                           # freshly planted: seedling rows + sun glints
                    k = cut[0] + 0.35
                    while k < nxt[0] - 0.3:
                        B.poly('props', [(k, Y + 0.012, za - 0.12), (k + 0.07, Y + 0.012, za - 0.12), (k + 0.07, Y + 0.012, zb + 0.1), (k, Y + 0.012, zb + 0.1)], 'paddy_deep', facing=(0, 1, 0), lm=3, grad=(0.6, 0.6))
                        k += 0.36
                    egrets.append(((cut[0] + nxt[0]) / 2 + 0.5, (za + zb) / 2 - 0.1))
                else:                                      # rice rows: a second tone of the same green
                    k = cut[0] + 0.3
                    while k < nxt[0] - 0.25:
                        B.poly('props', [(k, Y + 0.012, za - 0.06), (k + 0.11, Y + 0.012, za - 0.06), (k + 0.11, Y + 0.012, zb + 0.06), (k, Y + 0.012, zb + 0.06)], c, facing=(0, 1, 0), lm=3, grad=(0.98, 0.98))
                        k += 0.32
            if c == 'water':
                for _ in range(5 if ri < 2 else 3):
                    gx, gz = R.uniform(cut[0] + 0.6, nxt[0] - 0.9), R.uniform(zb + 0.15, za - 0.15); gw = R.uniform(0.25, 0.6)
                    B.poly('props', [(gx, Y + 0.02, gz), (gx + gw, Y + 0.02, gz), (gx + gw + 0.05, Y + 0.02, gz - 0.035), (gx + 0.05, Y + 0.02, gz - 0.035)], 'glint', facing=(0, 1, 0), lm=3, grad=(0.8, 0.8))
            x += w; cut = nxt
        wd = 0.16 - 0.022 * ri                            # pematang between rows
        B.poly('props', [(-27, Y + 0.035, zb + wd / 2), (27, Y + 0.035, zb + wd / 2), (27, Y + 0.035, zb - wd / 2), (-27, Y + 0.035, zb - wd / 2)], 'dike' + suf, facing=(0, 1, 0), lm=3, grad=(0.6, 0.6))
    egrets.append((-4.4, -8.05))
    # irrigation ditch at the foot of the bank, catching the sun
    B.poly('props', [(-27, Y + 0.016, -7.45), (27, Y + 0.016, -7.45), (27, Y + 0.016, -7.63), (-27, Y + 0.016, -7.63)], 'water', facing=(0, 1, 0), lm=3, grad=(0.35, 0.35))
    for _ in range(12):
        gx = R.uniform(-11, 11); gw = R.uniform(0.3, 0.8)
        B.poly('props', [(gx, Y + 0.022, -7.51), (gx + gw, Y + 0.022, -7.51), (gx + gw, Y + 0.022, -7.56), (gx, Y + 0.022, -7.56)], 'glint', facing=(0, 1, 0), lm=3, grad=(0.8, 0.8))
    for x, z, sc in ((8.3, -8.05, 1.0), (9.2, -8.5, 0.8), (-10.6, -8.9, 0.9)):       # rice-straw stacks
        B.lathe('props', (x, Y, z), [(0.5, 0), (0.56, 0.12), (0.42, 0.6), (0.12, 0.95), (0, 1.0)], ['paddy_gold', 'paddy_gold', 'bamboo', 'bamboo'], segs=9, scale=sc, lm=3, grad=(0.2, 1))
    with B.xform((-7.9, Y, -8.0), -20):                   # scarecrow (orang-orangan sawah)
        B.tube('props', [(0, 0, 0), (0, 1.25, 0)], 0.025, 'wood_dark', sides=4, lm=3)
        B.tube('props', [(-0.42, 0.95, 0), (0.42, 0.95, 0)], 0.022, 'wood_dark', sides=4, lm=3)
        B.box('props', (0, 0.82, 0), (0.5, 0.42, 0.06), 'cream_shadow', bevel=0.02, taper=1.15, lm=3, grad=(0.3, 0.9))
        B.box('props', (-0.33, 0.93, 0), (0.2, 0.13, 0.05), 'cream_shadow', lm=3, grad=(0.5, 0.5))
        B.box('props', (0.33, 0.93, 0), (0.2, 0.13, 0.05), 'cream_shadow', lm=3, grad=(0.5, 0.5))
        B.lathe('props', (0, 1.08, 0), [(0, 0), (0.09, 0.03), (0.1, 0.1), (0, 0.17)], 'kerupuk', segs=7, lm=3, grad=(0.4, 1))
        B.lathe('props', (0, 1.2, 0), [(0.27, 0), (0.05, 0.14), (0, 0.16)], 'bamboo', segs=9, top_color='bamboo', lm=3, grad=(0.3, 1))
    with B.xform((6.6, Y, -10.1), 12):                    # little field shelter (gubuk) far out
        for x in (-0.4, 0.4):
            for z in (-0.3, 0.3):
                B.tube('props', [(x, 0, z), (x, 0.7, z)], 0.025, 'paddy_gold_far', sides=3, lm=3)
        B.box('props', (0, 0.28, 0), (0.95, 0.04, 0.75), 'dike_far', lm=3, grad=(0.6, 0.6))
        B.poly('props', [(-0.6, 0.68, 0.5), (0.6, 0.68, 0.5), (0.6, 0.98, 0), (-0.6, 0.98, 0)], 'dike', facing=(0, 1, 1), lm=3, grad=(0.3, 0.6))
        B.poly('props', [(-0.6, 0.68, -0.5), (0.6, 0.68, -0.5), (0.6, 0.98, 0), (-0.6, 0.98, 0)], 'dike_far', facing=(0, 1, -1), lm=3, grad=(0.3, 0.6))
    for i, (x, z) in enumerate(egrets[:3]):               # egrets (kuntul) wading
        with B.xform((x, Y, z), 30 + 110 * i):
            B.lathe('props', (0, 0.2, 0), [(0, 0), (0.07, 0.03), (0.085, 0.09), (0.05, 0.16), (0, 0.18)], 'enamel', segs=7, squash=(1.5, 0.8), grad=(0.6, 1), lm=3)
            B.tube('props', [(0.1, 0.33, 0), (0.15, 0.45, 0), (0.13, 0.56, 0), (0.19, 0.58, 0)], 0.022, 'enamel', sides=4, lm=3)
            B.tube('props', [(0.19, 0.58, 0), (0.3, 0.55, 0)], 0.012, 'crate', sides=3, lm=3)
            for zz in (-0.03, 0.03):
                B.tube('props', [(0, 0.0, zz), (0.01, 0.24, zz)], 0.01, 'ink_soft', sides=3, lm=3)
    # hazy tree line + hills, then the haze fading into BACKGROUND
    u0, v0, u1, v1 = B.region_uv('backdrop')
    W, Hh, zb, yb = 12.5, 2.74, -11.5, Y - 0.02
    for k in range(-3, 3):
        ua, ub = (u0, u1) if k % 2 == 0 else (u1, u0)
        B.poly('props', [(k * W, yb, zb), ((k + 1) * W, yb, zb), ((k + 1) * W, yb + Hh, zb), (k * W, yb + Hh, zb)], region=(ua, v0, ub, v1), facing=(0, 0, 1), lm=3)
    dv = 3.0 / 1024
    B.poly('props', [(-38, yb + Hh, zb), (38, yb + Hh, zb), (38, 9.5, zb - 2.0), (-38, 9.5, zb - 2.0)], region=(u0 + 0.2, v1 - 2 * dv, u0 + 0.21, v1 - dv), facing=(0, 0, 1), lm=3)


def _hut(B, R):
    X, ZF, ZB, F = HX, HZF, HZB, HFLOOR
    ZM = (ZF + ZB) / 2
    # platform on stone footings
    for x in (-X + 0.1, 0.0, X - 0.1):
        for z in (ZF - 0.02, ZB + 0.02):
            B.box('props', (x, 0.06, z), (0.34, 0.14, 0.34), 'stone', bevel=0.03, grad=(0.3, 0.8))
            B.box('props', (x, 0.25, z), (0.17, 0.26, 0.17), 'wood_dark', grad=(0.3, 0.8))
    B.box('props', (0, F - 0.07, ZM), (2 * X + 0.24, 0.13, ZF - ZB + 0.2), 'honey_dark', bevel=0.015, grad=(0.3, 0.8))
    n = 16; w = (2 * X + 0.2) / n
    for i in range(n):                                   # floor boards
        xa = -X - 0.1 + i * w
        B.poly('props', [(xa + 0.008, F + 0.005, ZF + 0.08), (xa + w - 0.008, F + 0.005, ZF + 0.08), (xa + w - 0.008, F + 0.005, ZB - 0.08), (xa + 0.008, F + 0.005, ZB - 0.08)],
               R.choice(['honey', 'honey', 'honey_light']), facing=(0, 1, 0), grad=(0.3 + 0.4 * R.random(),) * 2)
    # step
    B.box('props', (0.0, 0.2, ZF + 0.45), (1.5, 0.07, 0.36), 'honey', bevel=0.015, grad=(0.6, 1))
    for x in (-0.55, 0.55):
        B.box('props', (x, 0.085, ZF + 0.45), (0.14, 0.17, 0.3), 'stone_dark', bevel=0.02, grad=(0.3, 0.8))
    # posts, beams
    for x in (-X, X):
        for z in (ZF, ZB):
            B.box('props', (x, (F + HBEAM) / 2 + 0.07, z), (0.15, HBEAM - F + 0.14, 0.15), 'wood_mid', bevel=0.02, grad=(0.15, 0.95))
    for z in (ZF, ZM, ZB):
        B.box('props', (0, HBEAM + 0.075, z), (2 * X + 0.5, 0.15, 0.13), 'wood_mid', bevel=0.015, grad=(0.3, 0.8))
    for x in (-X, X):
        B.box('props', (x, HBEAM + 0.075, ZM), (0.13, 0.15, ZF - ZB + 0.5), 'wood_mid', bevel=0.015, grad=(0.3, 0.8))
        for z, sz in ((ZF, -1), (ZB, 1)):                # knee braces
            B.tube('props', [(x, HBEAM - 0.42, z), (x, HBEAM, z + sz * 0.42)], 0.04, 'wood_mid', sides=4)
        B.tube('props', [(x, HBEAM - 0.42, ZF), (x - math.copysign(0.42, x), HBEAM, ZF)], 0.04, 'wood_mid', sides=4)
    # railing on three sides: top + bottom rail, slats
    def rail(p, q):
        (xa, za), (xb, zb) = p, q; L = math.hypot(xb - xa, zb - za); along_x = abs(xb - xa) > abs(zb - za)
        cx, cz = (xa + xb) / 2, (za + zb) / 2
        for y, hh, c in ((F + 0.52, 0.07, 'honey'), (F + 0.1, 0.05, 'honey_dark')):
            B.box('props', (cx, y, cz), (L, hh, 0.07) if along_x else (0.07, hh, L), c, bevel=0.012, grad=(0.5, 0.9))
        k = int(L / 0.27)
        for i in range(1, k):
            t = i / k
            B.box('props', (xa + (xb - xa) * t, F + 0.31, za + (zb - za) * t), (0.1, 0.38, 0.028) if along_x else (0.028, 0.38, 0.1), 'honey_light', grad=(0.25, 0.9))
    rail((-X, ZF), (-X, ZB)); rail((X, ZF), (X, ZB)); rail((-X, ZB), (X, ZB))
    # bench along the back
    B.box('props', (-0.55, F + 0.37, ZB + 0.3), (3.0, 0.055, 0.42), 'honey_light', bevel=0.015, grad=(0.6, 1))
    for x in (-1.9, -0.55, 0.8):
        B.box('props', (x, F + 0.18, ZB + 0.3), (0.07, 0.36, 0.36), 'honey_dark', grad=(0.2, 0.8))
    by = F + 0.4
    # folded sarongs on the bench
    u0, v0, u1, v1 = B.region_uv('sarong')
    for k, (dx, c) in enumerate(((0.0, 'sarong'), (0.02, 'coral_dark'))):
        B.box('props', (-1.55 + dx, by + 0.035 + k * 0.07, ZB + 0.3), (0.44 - k * 0.04, 0.07, 0.3 - k * 0.02), c, bevel=0.02, grad=(0.4, 1))
    B.poly('props', [(-1.74, by + 0.075, ZB + 0.44), (-1.36, by + 0.075, ZB + 0.44), (-1.36, by + 0.075, ZB + 0.17), (-1.74, by + 0.075, ZB + 0.17)], region=(u0, v0, u1, v1), facing=(0, 1, 0))
    B.box('props', (-1.53, by + 0.105, ZB + 0.3), (0.4, 0.07, 0.28), 'cream', bevel=0.02, grad=(0.5, 1))
    # old radio on the floor at the back right
    rx, rz_ = 1.55, ZB + 0.75
    B.box('props', (rx, F + 0.135, rz_), (0.42, 0.26, 0.14), 'wood_dark', bevel=0.025, grad=(0.3, 1))
    B.poly('props', [(rx - 0.18, F + 0.055, rz_ + 0.075), (rx + 0.07, F + 0.055, rz_ + 0.075), (rx + 0.07, F + 0.225, rz_ + 0.075), (rx - 0.18, F + 0.225, rz_ + 0.075)], 'cream_shadow', facing=(0, 0, 1), grad=(0.5, 0.5))
    B.cyl('props', (rx + 0.14, F + 0.15, rz_ + 0.08), 0.04, 0.02, 'gold', segs=7, axis='z', grad=(0.6, 0.6))
    B.tube('props', [(rx + 0.17, F + 0.26, rz_ - 0.02), (rx + 0.33, F + 0.62, rz_ - 0.04)], 0.008, 'steel', sides=3)
    # rolled tikar along the left rail
    B.cyl('props', (-X + 0.3, F + 0.11, ZM - 0.3), 0.1, 1.5, 'kerupuk', segs=9, axis='z', cap_color='kerupuk_orange', grad=(0.25, 1))
    for dz in (-0.45, 0.45):
        B.cyl('props', (-X + 0.3, F + 0.11, ZM - 0.3 + dz), 0.106, 0.05, 'coral', segs=9, axis='z', grad=(0.3, 1))
    # tea: thermos, tray of glasses, plate of gorengan
    B.lathe('props', (0.42, F + 0.005, ZF - 0.62), [(0.1, 0), (0.115, 0.02), (0.115, 0.3), (0.085, 0.36), (0.06, 0.37), (0.06, 0.43), (0, 0.45)],
            ['coral', 'coral', 'coral_dark', 'enamel', 'enamel', 'enamel'], segs=9, scale=1.2, grad=(0.3, 1))
    B.box('props', (0.59, F + 0.24, ZF - 0.62), (0.04, 0.2, 0.035), 'enamel', grad=(0.5, 0.9))
    B.box('props', (1.05, F + 0.022, ZF - 0.5), (0.56, 0.03, 0.38), 'steel', bevel=0.012, grad=(0.5, 0.9))
    for dx, dz in ((-0.17, -0.08), (0.02, -0.09), (0.19, -0.07), (-0.08, 0.08), (0.12, 0.09)):
        B.lathe('props', (1.05 + dx, F + 0.037, ZF - 0.5 + dz), [(0.036, 0), (0.045, 0.09), (0.047, 0.125)], ['tea', 'glass_hi'], segs=8, scale=1.3, top_color='tea', grad=(0.3, 1))
    B.lathe('props', (0.95, F + 0.005, ZF - 1.0), [(0.09, 0), (0.18, 0.022), (0.18, 0.036)], 'enamel', segs=10, top_color='enamel', grad=(0.5, 1))
    for a in range(5):
        B.lathe('props', (0.95 + 0.08 * math.cos(a * 1.26), F + 0.04, ZF - 1.0 + 0.08 * math.sin(a * 1.26)), [(0, 0), (0.05, 0.02), (0.045, 0.05), (0, 0.065)], 'kerupuk_orange', segs=6, grad=(0.2, 1))
    # chessboard mid-game on the floor (the classic way to stay awake on watch)
    cx, cz, sq = -0.95, ZF - 1.15, 0.055
    B.box('props', (cx, F + 0.02, cz), (8 * sq + 0.05, 0.03, 8 * sq + 0.05), 'honey_dark', bevel=0.008, grad=(0.5, 0.8))
    B.poly('props', [(cx - 4 * sq, F + 0.04, cz + 4 * sq), (cx + 4 * sq, F + 0.04, cz + 4 * sq), (cx + 4 * sq, F + 0.04, cz - 4 * sq), (cx - 4 * sq, F + 0.04, cz - 4 * sq)], 'cream', facing=(0, 1, 0), grad=(0.4, 0.4))
    for i in range(8):
        for j in range(8):
            if (i + j) % 2 == 0:
                xa, za = cx - 4 * sq + i * sq, cz - 4 * sq + j * sq
                B.poly('props', [(xa, F + 0.045, za + sq), (xa + sq, F + 0.045, za + sq), (xa + sq, F + 0.045, za), (xa, F + 0.045, za)], 'coffee', facing=(0, 1, 0), grad=(0.6, 0.6))
    for i, j, c, hh in ((0, 0, 'cream', 1.0), (2, 1, 'cream', 0.8), (3, 3, 'cream', 1.25), (5, 2, 'cream', 0.8), (6, 0, 'cream', 1.0), (1, 6, 'rubber', 0.8), (3, 7, 'rubber', 1.25),
                        (4, 5, 'rubber', 1.0), (6, 6, 'rubber', 0.8), (7, 7, 'rubber', 1.0), (4, 4, 'rubber', 0.8)):
        B.lathe('props', (cx - 3.5 * sq + i * sq, F + 0.045, cz - 3.5 * sq + j * sq), [(0.02, 0), (0.012, 0.03), (0.016, 0.05), (0, 0.065)], c, segs=6, scale=hh, grad=(0.4, 1))
    # sandals left at the step
    B.box('props', (0.42, 0.012, ZF + 0.82), (0.1, 0.028, 0.25), 'coral_dark', bevel=0.012, yaw=8, grad=(0.7, 0.7))
    B.box('props', (0.58, 0.012, ZF + 0.86), (0.1, 0.028, 0.25), 'coral_dark', bevel=0.012, yaw=-12, grad=(0.7, 0.7))
    # flashlight
    B.cyl('props', (-0.55, F + 0.05, ZF - 0.42), 0.035, 0.26, 'steel', segs=7, axis='x', grad=(0.3, 1))
    B.cyl('props', (-0.72, F + 0.058, ZF - 0.42), 0.055, 0.09, 'zinc_dark', segs=8, axis='x', cap_color='glass_hi', grad=(0.3, 1))
    # mosquito coil on its tin stand, on an enamel saucer
    B.lathe('props', (COIL_C[0], F + 0.005, COIL_C[2]), [(0.07, 0), (0.135, 0.014), (0.135, 0.022)], 'enamel', segs=10, top_color='zinc', grad=(0.5, 1))
    B.cyl('props', (COIL_C[0], F + 0.02, COIL_C[2]), 0.012, 0.03, 'steel', segs=5, grad=(0.5, 0.9))
    cp = _coil_pts()
    B.tube('props', cp, 0.011, 'leaf_dark', sides=4, grad=(0.7, 0.7))
    B.box('bulbs', cp[-1], (0.028, 0.028, 0.028), 'ember', grad=(0.5, 0.5))
    # signboard hung under the front eave (nothing can hide it from the steeper portrait camera)
    sz = ROOF_ZF - 0.03
    B.box('props', (0, 2.17, sz), (1.92, 0.5, 0.045), 'honey_dark', bevel=0.012, grad=(0.3, 0.9))
    B.poly('props', [(-0.9, 1.945, sz + 0.028), (0.9, 1.945, sz + 0.028), (0.9, 2.395, sz + 0.028), (-0.9, 2.395, sz + 0.028)], region='sign_pos', facing=(0, 0, 1))
    for x in (-0.8, 0.8):
        B.box('props', (x, 2.43, sz), (0.05, 0.08, 0.05), 'wood_dark', grad=(0.5, 0.5))
    # peg for the kentongan
    B.box('props', (KENT[0], KENT[1] + 0.03, (KENT[2] + ZF) / 2), (0.07, 0.06, abs(KENT[2] - ZF) + 0.1), 'wood_dark', bevel=0.01, grad=(0.5, 0.5))
    # duty roster at the back right, on two battens
    rx0, rx1, ry0, ry1, rz = 1.2, 2.1, F + 0.3, F + 0.96, ZB + 0.085
    for x in (rx0 + 0.08, rx1 - 0.08):
        B.box('props', (x, (F + 0.5 + HBEAM) / 2, ZB + 0.03), (0.06, HBEAM - F - 0.5, 0.04), 'honey_dark', grad=(0.3, 0.9))
    B.box('props', ((rx0 + rx1) / 2, (ry0 + ry1) / 2, rz - 0.02), (rx1 - rx0 + 0.04, ry1 - ry0 + 0.04, 0.03), 'honey_dark', grad=(0.4, 0.8))
    B.poly('props', [(rx0, ry0, rz + 0.006), (rx1, ry0, rz + 0.006), (rx1, ry1, rz + 0.006), (rx0, ry1, rz + 0.006)], region='roster', facing=(0, 0, 1))
    # "guests report" board on the left front post
    B.box('props', (-X - 0.47, 1.52, ZF + 0.02), (0.8, 0.47, 0.04), 'honey_dark', bevel=0.012, grad=(0.3, 0.9))
    B.poly('props', [(-X - 0.84, 1.318, ZF + 0.046), (-X - 0.12, 1.318, ZF + 0.046), (-X - 0.12, 1.722, ZF + 0.046), (-X - 0.84, 1.722, ZF + 0.046)], region='sign_tamu', facing=(0, 0, 1))
    # hurricane lamp on a bracket of the right front post
    lx, ly, lz = LANTERN
    B.box('props', ((X + lx) / 2 + 0.03, ly + 0.56, lz), (lx - X + 0.1, 0.05, 0.05), 'wood_mid', grad=(0.5, 0.5))
    B.tube('props', [(X + 0.04, ly + 0.26, lz), (lx - 0.06, ly + 0.54, lz)], 0.022, 'wood_mid', sides=4)
    B.tube('props', [(lx, ly + 0.54, lz), (lx, ly + 0.44, lz)], 0.008, 'wire', sides=3, grad=(0.5, 0.5))
    B.tube('props', [(lx - 0.1, ly + 0.1, lz), (lx - 0.105, ly + 0.3, lz), (lx, ly + 0.45, lz), (lx + 0.105, ly + 0.3, lz), (lx + 0.1, ly + 0.1, lz)], 0.009, 'wire', sides=3, grad=(0.5, 0.5))
    B.lathe('props', (lx, ly, lz), [(0.07, 0), (0.1, 0.02), (0.1, 0.08), (0.05, 0.115)], 'teal_dark', segs=9, grad=(0.3, 1))
    B.lathe('bulbs', (lx, ly, lz), [(0.045, 0.115), (0.078, 0.2), (0.062, 0.3), (0.042, 0.33)], 'bulb', segs=8, grad=(0.3, 1.0))
    B.lathe('props', (lx, ly, lz), [(0.05, 0.33), (0.062, 0.345), (0.03, 0.395), (0, 0.4)], 'teal_dark', segs=9, grad=(0.3, 1))


def _roof(B, R):
    XL, XR, ZF, ZR, ZBk, YE, YR = -2.9, 2.9, ROOF_ZF, -4.75, -6.55, 2.5, 3.85
    n, nx = 8, 20
    for j in range(n):
        s0, s1 = j / n, (j + 1) / n
        z0, z1 = ZF + (ZR - ZF) * s0, ZF + (ZR - ZF) * s1
        y0, y1 = YE + (YR - YE) * s0, YE + (YR - YE) * s1
        edges = [XL] + [XL + (XR - XL) * (i + (0.5 if j % 2 else 0.0)) / nx for i in range(1 if j % 2 == 0 else 0, nx)] + [XR]
        for xa, xb in zip(edges[:-1], edges[1:]):
            c = R.choices(['terracotta', 'terracotta_dark', 'tile_light'], [0.55, 0.27, 0.18])[0]
            B.poly('props', [(xa, y0 + 0.04, z0), (xb, y0 + 0.04, z0), (xb, y1, z1), (xa, y1, z1)], c, facing=(0, 1, 1), grad=(0.95, 0.3))
        B.poly('props', [(XL, y0 - 0.005, z0 + 0.002), (XR, y0 - 0.005, z0 + 0.002), (XR, y0 + 0.04, z0 + 0.002), (XL, y0 + 0.04, z0 + 0.002)], 'terracotta_dark', facing=(0, 0, 1), grad=(0.15, 0.15))
    B.poly('props', [(XL, YE, ZBk), (XR, YE, ZBk), (XR, YR, ZR), (XL, YR, ZR)], 'terracotta_dark', facing=(0, 1, -1), grad=(0.3, 0.8))
    B.box('props', (0, YR + 0.02, ZR), (XR - XL + 0.12, 0.11, 0.24), 'terracotta_dark', bevel=0.035, grad=(0.4, 1))
    B.box('props', (0, YE - 0.02, ZF - 0.01), (XR - XL, 0.09, 0.04), 'honey_dark', grad=(0.4, 0.8))
    for x in (XL + 0.14, XR - 0.14):                      # gable infill + barge boards
        B.poly('props', [(x, HBEAM + 0.15, HZF), (x, HBEAM + 0.15, HZB), (x, YR - 0.12, ZR)], 'honey', facing=(-1 if x < 0 else 1, 0, 0), grad=(0.3, 0.9))
    for x in (XL, XR):
        B.tube('props', [(x, YE - 0.03, ZF), (x, YR - 0.03, ZR), (x, YE - 0.03, ZBk)], 0.055, 'honey_dark', sides=4)


def _kentongan(B):
    """Unlit (animated): colours are chosen as they should look in the hut's shade."""
    g = 'anim_kentongan'; px, py, pz = KENT
    L, top = 0.95, py - 0.3                               # drum hangs on 0.3 m of rope
    B.tube(g, [(px, py, pz), (px, top - 0.03, pz)], 0.018, 'kerupuk', sides=4, grad=(0.1, 0.1))
    B.lathe(g, (px, top - L, pz), [(0, 0), (0.1, 0.015), (0.155, 0.08), (0.172, 0.22), (0.172, 0.64), (0.155, 0.77), (0.1, 0.85), (0.065, 0.87), (0.065, 0.92), (0.035, 0.95), (0, 0.95)],
            ['kent_dark', 'kent', 'kent', 'kent_light', 'kent', 'kent', 'kent_dark', 'kent_dark', 'kent_dark', 'kent_dark'], segs=10, grad=(0.2, 1))
    for y in (0.1, 0.76):                                 # carved bands
        B.cyl(g, (px, top - L + y, pz), 0.176 if y > 0.5 else 0.168, 0.035, 'kent_dark', segs=10, grad=(0.4, 0.4))
    B.box(g, (px, top - L + 0.43, pz + 0.158), (0.1, 0.56, 0.04), 'kent_dark', bevel=0.014, grad=(0.5, 0.9))    # carved lip
    B.box(g, (px, top - L + 0.43, pz + 0.166), (0.05, 0.48, 0.03), 'rubber', bevel=0.01, grad=(0.3, 0.5))        # the slit
    # beater on its own cord, beside the drum
    bx = px + 0.31
    B.tube(g, [(px + 0.03, py, pz), (bx, top - 0.2, pz)], 0.009, 'kerupuk', sides=3, grad=(0.1, 0.1))
    B.lathe(g, (bx, top - 0.7, pz), [(0, 0), (0.045, 0.012), (0.055, 0.08), (0.045, 0.15), (0.022, 0.17), (0.02, 0.5), (0, 0.51)],
            ['kent_dark', 'kent_dark', 'kent_dark', 'kent_light', 'kent_light', 'kent_light'], segs=7, grad=(0.3, 1))


def _smoke_card(B):
    u0, v0, u1, v1 = B.region_uv('smoke', 2.0); px, py, pz = COIL_TIP; r, h = 0.15, 0.8
    B.poly('anim_smoke', [(px - r, py, pz), (px + r, py, pz), (px + r, py + h, pz), (px - r, py + h, pz)], region=(u0, v0, u1, v1), facing=(0, 0, 1))


def _fence(B, R, a, b, h=0.95):
    (xa, za), (xb, zb) = a, b; L = math.hypot(xb - xa, zb - za); n = max(2, round(L / 1.1))
    P = lambda t, y: (xa + (xb - xa) * t, y, za + (zb - za) * t)
    for i in range(n + 1):
        t = i / n
        B.cyl('props', P(t, 0), 0.042, h + 0.12, 'bamboo', segs=6, r2=0.036, grad=(0.2, 1))
    for y in (h * 0.3, h * 0.8):
        B.tube('props', [P(0, y), P(1, y)], 0.028, 'bamboo', sides=4)
    k = int(L / 0.2)
    for i in range(k):
        t = (i + 0.5) / k; top = h + R.uniform(-0.05, 0.06)
        B.tube('props', [P(t, 0.03), P(t, top)], 0.02, R.choice(['bamboo', 'bamboo', 'kerupuk']), sides=3)


def _bike(B, pos, yaw):
    Rw = 0.33
    with B.xform(pos, yaw):
        for cx in (-0.53, 0.53):
            B.tube('props', [(cx + Rw * math.cos(2 * math.pi * k / 14), Rw + Rw * math.sin(2 * math.pi * k / 14), 0) for k in range(15)], 0.024, 'rubber', sides=4)
            B.cyl('props', (cx, Rw, 0), 0.035, 0.07, 'steel', segs=6, axis='z', grad=(0.5, 0.9))
            for k in range(3):
                a = math.pi * k / 3 + 0.3
                B.tube('props', [(cx - Rw * math.cos(a), Rw - Rw * math.sin(a), 0), (cx + Rw * math.cos(a), Rw + Rw * math.sin(a), 0)], 0.007, 'metal', sides=3, grad=(0.6, 0.6))
            B.tube('props', [(cx + (Rw + 0.04) * math.cos(math.radians(a)), Rw + (Rw + 0.04) * math.sin(math.radians(a)), 0) for a in range(20, 181, 32)], 0.03, 'teal_dark', sides=3)   # mudguard
        bb, st, ht, hb, rh, fh = (-0.08, 0.3), (-0.2, 0.84), (0.34, 0.9), (0.37, 0.72), (-0.53, Rw), (0.53, Rw)
        for p, q in ((bb, st), (st, ht), (bb, hb), (rh, bb), (rh, st), (hb, fh), (ht, hb)):
            B.tube('props', [(p[0], p[1], 0), (q[0], q[1], 0)], 0.022, 'teal_dark', sides=4)
        B.tube('props', [(ht[0], ht[1], 0), (0.31, 1.04, 0)], 0.018, 'steel', sides=4)
        B.tube('props', [(0.2, 1.02, -0.26), (0.31, 1.05, -0.12), (0.31, 1.05, 0.12), (0.2, 1.02, 0.26)], 0.018, 'steel', sides=4)
        B.box('props', (-0.24, 0.9, 0), (0.28, 0.07, 0.17), 'seat', bevel=0.025, grad=(0.4, 1))
        B.box('props', (-0.58, 0.72, 0), (0.4, 0.03, 0.2), 'metal', grad=(0.6, 0.6))
        B.tube('props', [(-0.75, 0.72, 0.08), (-0.53, Rw, 0.06)], 0.012, 'metal', sides=3)
        B.tube('props', [(-0.75, 0.72, -0.08), (-0.53, Rw, -0.06)], 0.012, 'metal', sides=3)
        B.tube('props', [(-0.05, 0.3, 0.05), (-0.2, 0.0, 0.24)], 0.014, 'metal', sides=3)
        B.cyl('props', (-0.08, 0.3, 0.05), 0.085, 0.02, 'steel', segs=8, axis='z', grad=(0.5, 0.9))


def _rooster(B, pos, yaw, s=1.0):
    with B.xform(pos, yaw, s):
        for zz in (-0.05, 0.05):
            B.tube('props', [(0.0, 0.0, zz), (0.0, 0.2, zz)], 0.014, 'crate', sides=3, grad=(0.5, 0.5))
            B.box('props', (0.035, 0.012, zz), (0.1, 0.02, 0.05), 'crate', grad=(0.5, 0.5))
        B.lathe('props', (0, 0.17, 0), [(0, 0), (0.1, 0.03), (0.14, 0.11), (0.1, 0.2), (0, 0.23)], 'rooster', segs=8, squash=(1.35, 0.85), grad=(0.25, 1))
        B.tube('props', [(0.12, 0.33, 0), (0.19, 0.45, 0), (0.2, 0.55, 0)], 0.055, 'kerupuk_orange', sides=5)
        B.lathe('props', (0.2, 0.5, 0), [(0, 0), (0.055, 0.02), (0.06, 0.07), (0, 0.11)], 'kerupuk_orange', segs=7, grad=(0.5, 1))
        B.box('props', (0.2, 0.635, 0), (0.1, 0.06, 0.025), 'coral', bevel=0.01, grad=(0.5, 1))
        B.box('props', (0.275, 0.55, 0), (0.06, 0.025, 0.03), 'crate', taper=0.6, grad=(0.5, 0.5))
        B.box('props', (0.245, 0.5, 0), (0.03, 0.05, 0.025), 'coral', grad=(0.5, 0.5))
        for k, (a, c) in enumerate(((62, 'rooster_dark'), (42, 'teal_dark'), (24, 'rooster_dark'))):
            e = math.radians(a); l = 0.3 - 0.03 * k
            B.tube('props', [(-0.13, 0.33, 0), (-0.13 - 0.5 * l * math.cos(e), 0.33 + 0.75 * l * math.sin(e), 0.02 * (k - 1)), (-0.13 - l * math.cos(e) * 1.15, 0.33 + l * math.sin(e) * 0.75, 0.03 * (k - 1))], 0.035, c, sides=4)


def _hen(B, pos, yaw, s=1.0):
    with B.xform(pos, yaw, s):
        B.lathe('props', (0, 0.03, 0), [(0, 0), (0.1, 0.03), (0.13, 0.1), (0.09, 0.18), (0, 0.2)], 'kerupuk', segs=8, squash=(1.35, 0.9), grad=(0.25, 1))
        B.lathe('props', (0.15, 0.17, 0), [(0, 0), (0.05, 0.02), (0.055, 0.07), (0, 0.11)], 'kerupuk', segs=7, grad=(0.5, 1))
        B.box('props', (0.15, 0.29, 0), (0.05, 0.03, 0.02), 'coral', bevel=0.008, grad=(0.5, 1))
        B.box('props', (0.215, 0.225, 0), (0.045, 0.02, 0.025), 'crate', taper=0.6, grad=(0.5, 0.5))
        B.tube('props', [(-0.13, 0.17, 0), (-0.24, 0.27, 0)], 0.04, 'cream_shadow', sides=4)


def _kurungan(B, pos, r=0.44, h=0.62):
    """Dome cage of split bamboo (kurungan ayam)."""
    with B.xform(pos):
        for k in range(10):
            a = 2 * math.pi * k / 10
            B.tube('props', [(r * math.cos(t) * math.cos(a), h * math.sin(t), r * math.cos(t) * math.sin(a)) for t in [i * math.pi / 2 / 5 for i in range(6)]], 0.011, 'bamboo', sides=3)
        for t in (0.0, 0.5, 0.95, 1.3):
            rr, y = r * math.cos(t), h * math.sin(t)
            B.tube('props', [(rr * math.cos(2 * math.pi * k / 12), y + 0.01, rr * math.sin(2 * math.pi * k / 12)) for k in range(13)], 0.013, 'kerupuk', sides=3)


def _palm(B, R, pos, h, bend, n=9):
    x, y, z = pos
    pts = [(x + bend * (t ** 1.6), y + h * t, z + 0.3 * bend * t) for t in (0, 0.25, 0.5, 0.75, 1.0)]
    B.tube('props', pts, 0.11, 'trunk', sides=6)
    B.lathe('props', (x, y - 0.02, z), [(0.2, 0), (0.15, 0.25)], 'trunk', segs=6, grad=(0.2, 0.7))
    tx, ty, tz = pts[-1]
    _fan(B, R, (tx, ty - 0.05, tz), n, 1.9, 0.52, (32, -38), region='frond', young=True)
    for a in (0.3, 2.4, 4.4):
        B.lathe('props', (tx + 0.13 * math.cos(a), ty - 0.2, tz + 0.13 * math.sin(a)), [(0, 0), (0.08, 0.03), (0.09, 0.1), (0, 0.17)], 'leaf_light', segs=6, grad=(0.3, 1))


def _sides(B, R):
    # ---- left: bamboo fence, bicycle, banana plants, water jar, pots, broom
    fa, fb = (-7.0, -6.3), (-5.35, -0.9)
    _fence(B, R, fa, fb)
    _fence(B, R, (-7.0, -6.3), (-12.0, -5.9))
    yaw = math.degrees(math.atan2(-(fb[1] - fa[1]), fb[0] - fa[0]))
    _bike(B, (-5.5, 0, -3.25), yaw)
    for (x, z, hh, L) in ((-4.15, -5.75, 1.25, 1.75), (-4.85, -6.25, 0.95, 1.45)):
        B.cyl('props', (x, 0, z), 0.15, hh + 0.45, 'leaf_light', segs=8, r2=0.085, grad=(0.2, 0.9))
        _fan(B, R, (x, hh, z), 8, L, 0.58, (50, -5))
    B.lathe('props', (-3.25, 0, -3.3), [(0.2, 0), (0.33, 0.12), (0.4, 0.4), (0.36, 0.62), (0.26, 0.72), (0.28, 0.76), (0.3, 0.77), (0.3, 0.8)],
            ['terracotta_dark', 'terracotta', 'terracotta', 'terracotta', 'terracotta_dark', 'wood_mid', 'wood_mid'], segs=14, top_color='wood_light', grad=(0.15, 1))
    B.lathe('props', (-3.2, 0.8, -3.28), [(0.05, 0), (0.1, 0.02), (0.11, 0.1)], 'cart_blue', segs=8, top_color='cart_blue_dark', grad=(0.4, 1))   # gayung
    B.tube('props', [(-3.1, 0.88, -3.28), (-2.88, 0.93, -3.2)], 0.014, 'cart_blue', sides=4)
    B.plant((-4.75, 0, 1.35), n=10, L=1.0, W=0.36, pot=1.1)
    B.plant((-5.45, 0, 0.35), n=8, L=0.7, W=0.26, pot=0.75)
    B.plant((-4.3, 0, 2.45), n=7, L=0.55, W=0.22, pot=0.6)
    # sapu lidi leaning on the fence end
    B.tube('props', [(-5.0, 0.0, -0.75), (-5.3, 1.05, -0.9)], 0.02, 'wood_light', sides=4)
    B.lathe('props', (-4.97, 0, -0.74), [(0.16, 0), (0.05, 0.4), (0.03, 0.42)], 'kerupuk', segs=7, grad=(0.3, 0.9))
    # bamboo clump closing the far-left corner
    for i in range(6):
        x, z = -8.4 + R.uniform(-0.3, 0.3), -5.4 + R.uniform(-0.3, 0.3); hh = R.uniform(2.6, 3.6)
        B.tube('props', [(x, 0, z), (x + R.uniform(-0.2, 0.2), hh * 0.5, z), (x + R.uniform(-0.5, 0.5), hh, z + R.uniform(-0.3, 0.3))], 0.045, 'bamboo', sides=5)
        _fan(B, R, (x, hh * 0.72, z), 5, 0.8, 0.2, (20, -30), young=False)
    # ---- right: kampung house wall with a bamboo bench, caping, hoe; rooster and its cage; pots
    wx = 6.9
    B.box('props', (wx + 2.5, 0.06, -5.9), (5.4, 0.16, 3.7), 'stone', bevel=0.03, grad=(0.3, 0.8))
    B.box('props', (wx + 2.6, 1.6, -5.9), (5.0, 3.0, 3.2), 'cream', grad=(0.1, 0.9))
    B.box('props', (wx + 2.6, 0.4, -5.9), (5.04, 0.55, 3.24), 'cream_shadow', grad=(0.3, 0.8))
    for z in (-7.48, -4.32):
        B.box('props', (wx + 0.1, 1.6, z), (0.12, 3.0, 0.12), 'honey_dark', grad=(0.2, 0.9))
    # window with shutters on the wall facing the yard (-x)
    B.box('props', (wx + 0.08, 1.55, -5.4), (0.06, 0.95, 1.0), 'honey_dark', bevel=0.012, grad=(0.3, 0.9))
    for z in (-5.66, -5.14):
        B.box('props', (wx + 0.045, 1.55, z), (0.03, 0.8, 0.4), 'leaf_dark', grad=(0.3, 0.9))
        for y in (1.3, 1.47, 1.64, 1.81):
            B.box('props', (wx + 0.03, y, z), (0.02, 0.035, 0.34), 'leaf', grad=(0.6, 0.6))
    with B.xform((wx - 0.42, 0, -6.2), 90):               # lincak (bamboo bench) along the wall
        for x in (-0.75, 0.75):
            for z in (-0.2, 0.2):
                B.cyl('props', (x, 0, z), 0.035, 0.42, 'bamboo', segs=6, grad=(0.2, 1))
        for z in (-0.2, 0.2):
            B.tube('props', [(-0.85, 0.36, z), (0.85, 0.36, z)], 0.03, 'bamboo', sides=4)
        for i in range(7):
            B.box('props', (0, 0.43, -0.24 + i * 0.08), (1.75, 0.03, 0.07), 'kerupuk' if i % 2 else 'bamboo', grad=(0.5, 1))
        B.lathe('props', (0.3, 0.445, 0), [(0.3, 0), (0.05, 0.16), (0, 0.19)], 'kerupuk', segs=10, top_color='bamboo', grad=(0.3, 1))     # caping
    B.tube('props', [(wx - 0.06, 1.25, -4.75), (wx - 0.42, 0.0, -4.6)], 0.022, 'wood_light', sides=4)                 # hoe (cangkul)
    B.box('props', (wx - 0.4, 0.07, -4.52), (0.2, 0.03, 0.24), 'zinc_dark', rot=(25, 0, 0), grad=(0.5, 0.9))
    B.plant((wx - 0.45, 0, -3.9), n=8, L=0.75, W=0.28, pot=0.85)
    _kurungan(B, (5.05, 0, -2.5))
    _rooster(B, (4.35, 0, -1.25), 150, 1.25)
    _hen(B, (5.55, 0, -1.2), 20, 1.0)
    for x, z, a in ((5.3, -0.75, 80), (5.75, -0.7, 200), (5.05, -1.05, 310)):
        with B.xform((x, 0, z), a):
            B.lathe('props', (0, 0.01, 0), [(0, 0), (0.045, 0.015), (0.055, 0.06), (0, 0.1)], 'lid_yellow', segs=6, squash=(1.2, 0.9), grad=(0.3, 1))
            B.lathe('props', (0.05, 0.07, 0), [(0, 0), (0.03, 0.01), (0.032, 0.04), (0, 0.065)], 'lid_yellow', segs=6, grad=(0.5, 1))
            B.box('props', (0.09, 0.105, 0), (0.025, 0.012, 0.015), 'kerupuk_orange', grad=(0.5, 0.5))
    B.plant((5.05, 0, 1.45), n=9, L=0.95, W=0.34, pot=1.05)
    B.plant((4.5, 0, 2.5), n=7, L=0.6, W=0.24, pot=0.65)
    B.lathe('props', (5.75, 0, 0.55), [(0.13, 0), (0.17, 0.02), (0.2, 0.3), (0.21, 0.31)], 'cart_blue', segs=10, top_color='cart_blue_dark', grad=(0.3, 1))   # bucket
    # ---- along the verge: young coconut palms, grass tufts
    _palm(B, R, (-3.3, -0.05, -7.0), 2.5, 0.35)
    _palm(B, R, (3.5, -0.05, -7.1), 2.9, -0.45)
    _palm(B, R, (8.6, -0.05, -7.0), 2.4, 0.3, n=8)
    _palm(B, R, (-10.2, -0.05, -7.0), 2.7, -0.3, n=8)
    for i in range(31):                                   # whitewashed stones marking the yard edge (kampung tidy-up pride)
        x = -12.4 + i * 0.62
        if abs(x) < 2.95:
            continue
        B.lathe('props', (x, -0.02, -6.42 + R.uniform(-0.03, 0.03)), [(0.1, 0), (0.125, 0.05), (0.085, 0.13), (0, 0.16)], 'cream' if i % 2 else 'enamel', segs=6, yaw=R.uniform(0, 60), squash=(1.15, 0.9), grad=(0.3, 1))
    for (x, z) in ((-6.7, -5.2), (-6.2, -3.6), (-5.75, -2.0), (-5.25, -0.7), (-8.9, -5.9), (6.35, -4.05), (2.95, -6.2), (-2.95, -6.25)):
        _fan(B, R, (x, 0.0, z), 6, R.uniform(0.32, 0.5), 0.11, (62, 30), young=False)
    for _ in range(26):
        x = R.uniform(-12, 6.3)
        _fan(B, R, (x, 0.0, R.uniform(-6.85, -6.55)), 5, R.uniform(0.3, 0.45), 0.1, (62, 35), young=False)


def build(B):
    R = random.Random(462)
    _ground(B, R)
    _paddies(B, R)
    _hut(B, R)
    _roof(B, R)
    _sides(B, R)
    _kentongan(B)
    _smoke_card(B)


def gobo(B):
    """Bake-only canopy of an unseen tree at the front-left: soft dapples on the yard in front of the table only."""
    from mathutils import Vector
    s = Vector(B.sun_dir()); up = Vector((0, 1, 0))
    right = up.cross(s).normalized(); upv = s.cross(right)
    r = random.Random(11)
    for _ in range(110):
        hx, hz = r.uniform(-9.0, 7.5), r.uniform(3.9, 8.5)           # where the leaf's shadow lands on the ground
        if hz > 6.2 or r.random() > min(0.8, 0.25 + (hz - 3.9) * 0.25) or (abs(hx - 0.3) < 2.7 and r.random() > 0.3):
            continue
        P = Vector((hx, 0, hz)) + s * (r.uniform(3.4, 5.2) / s.y)
        rad_ = r.uniform(0.3, 0.7); a0 = r.uniform(0, math.pi)
        pts = [tuple(P + right * (math.cos(a0 + k * math.pi / 3) * rad_ * 1.5) + upv * (math.sin(a0 + k * math.pi / 3) * rad_)) for k in range(6)]
        B.poly('gobo', pts, 'leaf', facing=tuple(s))


def lights(B):
    B.lamp((LANTERN[0], LANTERN[1] + 0.2, LANTERN[2] + 0.12), "#FFC98A", 30, 0.09)
