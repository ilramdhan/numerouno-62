"""Arena A2 - Pasar Malam (design/assets/table-arenas.md section 1). Loaded by env_common.py when
ENV_ARENA=pasarmalam; see the "Arena module contract" there. No bpy / PIL imports at module level:
both Blender's Python (build, lights) and the venv (paint, felt) import this file.

Composition (camera never sees above the horizon, see the brief): a hex-paved clearing on a lawn, two
chunky stalls (MARTABAK, SATE) flanking a centre gap; through the gap, over a low fence where the
ground drops away, the hazy far fair and the ferris wheel (animated billboard, hub = pivot). A third
stall (ES TEH) and a round tent close the back corners, the cotton-candy cart frames the left, the
balloon seller the right. Paper-lantern strings run behind and beside the table, never over the ring."""
import math, random

TITLE = "Pasar Malam"
BUDGET = dict(tris=35000, gpu_mb=10, draws=25)

# Extra / overridden palette cells (warung names keep their cell; new names are appended, max 96 cells).
PALETTE = {
    "kerb": "#CFC4CE",
    "ground": "#A3AC96", "ground_far": "#AEB69F", "street": "#978A9D", "tile_a": "#B3A6B7", "tile_b": "#A89BAD", "tile_c": "#BEB2C1",
    "plinth": "#CDC1CB", "stall_wall": "#EFE1CD", "fence": "#E3D8CC",
    "rose": "#DDA5A2", "rose_dk": "#C98E8D", "teal_s": "#93BFB6", "teal_s_dk": "#78A59E",
    "mustard": "#E3C179", "mustard_dk": "#CCA661", "plum": "#B9A0C0", "plum_dk": "#9F86A9",
    "lantern": "#FFD5A4", "lantern_b": "#FFC8A6", "lantern_c": "#FFE3B8", "lant_cap": "#917565",
    "floss_pink": "#F3BECD", "floss_blue": "#BDD8EB",
    "bal_rose": "#E8ABA8", "bal_blue": "#ABC8E1", "bal_cream": "#F4E6C8", "bal_mustard": "#E7C880", "bal_mint": "#ACD6C3", "bal_lilac": "#CBB5DF",
    "far_rose": "#DFC3CF", "far_cream": "#F0E5E1", "far_teal": "#C3D3D6", "far_mustard": "#E9D9B8", "far_wall": "#D5C6D8", "far_frame": "#B7A5C4",
    "martabak": "#E4B366", "sate": "#B67C50", "ember": "#F0AA82", "tea": "#D39C5E",
}
# Painted atlas regions (x, y, w, h) px, top-left origin, y >= 296.
REGIONS = {
    "backdrop": (0, 296, 1024, 400),
    "wheel": (0, 700, 320, 320),
    "sign_martabak": (324, 700, 256, 96), "sign_sate": (584, 700, 256, 96),
    "sign_esteh": (324, 800, 256, 96), "sign_kembang": (584, 800, 256, 96),
    "aframe": (324, 900, 160, 120), "leaf": (888, 700, 128, 256),
}

BACKGROUND = "#D9CDE6"
HORIZON = "#F3DCD8"
SUN_ELEV, SUN_AZ, SUN_COLOR, SUN_SOFT = 30.0, 150.0, "#FFEBDD", 9.0      # faint afterglow from the camera-left front
SKY_TOP, SKY_BOTTOM = (0.88, 0.84, 0.97), (0.86, 0.74, 0.70)             # linear rgb of the bake hemisphere
LIGHT = dict(POOL=1.12, SKY_SHARE=0.31, LAMP_SHARE=0.61, FLOOR=0.18, SUN_TINT=[1.0, 1.0, 1.0], SHADE_TINT=[0.90, 0.93, 1.0],
             LAMP_TINT=[1.0, 0.93, 0.80])
BULB_EMISSIVE, BULB_STRENGTH = [1.0, 0.88, 0.70], 1.18
HUB = (0.2, 0.05, -9.4)
WHEEL_R = 1.4                 # half-size of the billboard; rim radius = 0.80 of it
ANIMATED = [dict(file="ferris_wheel", alpha="BLEND", nodes=[dict(node="ferris_wheel", group="anim_ferris", pivot=HUB)])]
# Suggested game tuning for M4-E1-S01 (lights only shade the dynamic avatars and stools).
GAME = dict(background=BACKGROUND, fog=BACKGROUND, lightMapIntensity="Math.PI",
            sun=dict(color="#FFE2C8", intensity=1.2, position=[-3, 4, 5]), hemi=dict(sky="#E2D8F0", ground="#EBCDB4", intensity=1.9))

DK = {"rose": "rose_dk", "teal_s": "teal_s_dk", "mustard": "mustard_dk", "plum": "plum_dk", "awn_cream": "cream_shadow"}
LAMP_POS = []                 # filled by build(): (pos, watts)


# =============================================================================== textures
def _backdrop(T):
    from PIL import Image, ImageDraw, ImageFilter
    import numpy as np
    W, H = REGIONS["backdrop"][2:]; S = 2
    bg, hz = np.array(T.rgb(BACKGROUND), np.float32), np.array(T.rgb(HORIZON), np.float32)
    t = np.clip((np.arange(H * S) / (H * S) - 0.10) / 0.52, 0, 1)[:, None, None]      # top 10 % = exact BACKGROUND
    t = t * t * (3 - 2 * t)
    im = Image.fromarray(np.broadcast_to(bg * (1 - t) + hz * t, (H * S, W * S, 3)).astype(np.uint8)).convert("RGBA")
    d = ImageDraw.Draw(im)
    r = random.Random(21)
    haze = T.rgb(HORIZON)
    PXM = 80 * S                                           # px per metre; card spans y = -1.6 .. 3.4
    Y = lambda y: (3.4 - y) * PXM
    X = lambda x: x * PXM
    lav, rose, cream, teal, must = (168, 150, 190), (214, 160, 168), (246, 236, 226), (160, 196, 196), (226, 200, 140)
    warm = (255, 238, 204)

    def blob_row(base, hmin, hmax, col, n):
        for _ in range(n):
            x = r.uniform(0, 12.8); h = r.uniform(hmin, hmax); w = r.uniform(0.5, 1.1)
            d.ellipse([X(x - w), Y(base + h), X(x + w), Y(base - 1.5)], fill=col + (255,))

    def tent(x, base, w, h, c1, c2, k=0.5, flag=None):
        """Striped cone roof (c1/c2 mixed toward the haze by k) on a short wall."""
        a, b = T.mix(haze, c1, k), T.mix(haze, c2, k)
        n = 6
        for i in range(n):
            xa, xb = x - w + 2 * w * i / n, x - w + 2 * w * (i + 1) / n
            d.polygon([(X(x), Y(base + h)), (X(xa), Y(base)), (X(xb), Y(base))], fill=(a if i % 2 == 0 else b) + (255,))
            d.pieslice([X(xa), Y(base) - (xb - xa) * PXM * 0.3, X(xb), Y(base) + (xb - xa) * PXM * 0.3], 0, 180, fill=(a if i % 2 == 0 else b) + (255,))
        d.rectangle([X(x - w * 0.9), Y(base) + w * PXM * 0.1, X(x + w * 0.9), Y(-1.7)], fill=T.mix(haze, T.mix(c2, lav, 0.4), k * 0.9) + (255,))
        if flag:
            d.line([(X(x), Y(base + h)), (X(x), Y(base + h + 0.34))], fill=T.mix(haze, lav, k + 0.2) + (255,), width=S * 2)
            d.polygon([(X(x), Y(base + h + 0.34)), (X(x + 0.26), Y(base + h + 0.26)), (X(x), Y(base + h + 0.17))], fill=T.mix(haze, flag, k + 0.25) + (255,))

    def lights(x0, y0, x1, y1, sag, n, k=0.6):
        pts = [(X(x0 + (x1 - x0) * i / n), Y(y0 + (y1 - y0) * i / n - sag * math.sin(math.pi * i / n))) for i in range(n + 1)]
        d.line(pts, fill=T.mix(haze, lav, k) + (255,), width=S)
        for px, py in pts[1:-1]:
            d.ellipse([px - 2.2 * S, py - 0.6 * S, px + 2.2 * S, py + 3.8 * S], fill=warm + (255,))

    # far soft tree line, then two big tops (their peaks only show in portrait, above the stall roofs)
    blob_row(0.2, 0.3, 0.8, T.mix(haze, (176, 186, 172), 0.30), 22)
    tent(3.3, 0.55, 2.3, 1.9, rose, cream, 0.36, flag=must)
    tent(9.6, 0.45, 1.9, 1.5, teal, cream, 0.36, flag=rose)
    for x0, x1 in ((3.3, 0.0), (3.3, 6.5), (9.6, 6.5), (9.6, 12.8)):
        lights(x0, 2.45 if x0 < 5 else 1.95, x1, 0.95, 0.25, 12, 0.35)
    blob_row(-0.3, 0.3, 0.7, T.mix(haze, (170, 182, 166), 0.42), 14)
    # mid tents and stalls
    for x, w, h, c1, c2 in ((0.9, 0.9, 0.7, must, cream), (6.4, 1.1, 0.8, lav, cream), (11.7, 0.9, 0.65, rose, cream), (8.1, 0.7, 0.5, must, cream)):
        tent(x, -0.05 + r.uniform(-0.1, 0.1), w, h, c1, c2, 0.55)
    # poles with strings of tiny lights
    xs = [0.0, 2.1, 4.6, 6.4, 8.7, 10.9, 12.8]
    for x in xs:
        d.rectangle([X(x) - 1.5 * S, Y(1.12), X(x) + 1.5 * S, Y(-1.7)], fill=T.mix(haze, lav, 0.62) + (255,))
    for xa, xb in zip(xs[:-1], xs[1:]):
        lights(xa, 1.08, xb, 1.08, 0.22, 9, 0.62)
    # near low roofs
    for x, w, h, c1, c2 in ((1.9, 0.8, 0.45, teal, cream), (4.4, 1.0, 0.5, rose, cream), (7.4, 0.8, 0.42, must, cream), (10.2, 1.0, 0.5, teal, cream), (12.5, 0.7, 0.4, lav, cream)):
        tent(x, -0.62, w, h, c1, c2, 0.72)
    d.rectangle([0, Y(-1.05), W * S, H * S], fill=T.mix(haze, (176, 160, 190), 0.6) + (255,))
    im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))
    a = np.asarray(im).copy(); a[:int(H * 0.08), :, :3] = T.rgb(BACKGROUND)
    return Image.fromarray(a, "RGBA")


def _wheel(T):
    """Rotationally symmetric ferris wheel, hazy and soft-lit; gondolas are round lantern-like dots."""
    from PIL import Image, ImageDraw
    W = REGIONS["wheel"][2]; S = 4; N = W * S; c = N / 2; R = 0.80 * c
    im = Image.new("RGBA", (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    frame, frame_hi = T.rgb("#A892BA"), T.rgb("#C3B1D2")
    ring = lambda rr, col, w: d.ellipse([c - rr, c - rr, c + rr, c + rr], outline=col + (255,), width=w)
    n = 12
    for i in range(n * 2):                                                # spokes + light bracing
        a = math.pi * i / n
        d.line([(c, c), (c + R * math.cos(a), c + R * math.sin(a))], fill=(frame if i % 2 == 0 else frame_hi) + (255,), width=int((5 if i % 2 == 0 else 3) * S * 0.6))
    ring(R, frame, 5 * S); ring(R * 0.80, frame_hi, 3 * S); ring(R * 0.42, frame_hi, 2 * S)
    for i in range(n * 4):                                                # rim lights
        a = 2 * math.pi * (i + 0.5) / (n * 4)
        x, y = c + R * 0.90 * math.cos(a), c + R * 0.90 * math.sin(a)
        d.ellipse([x - 2.2 * S, y - 2.2 * S, x + 2.2 * S, y + 2.2 * S], fill=(255, 240, 208, 255))
    cols = [T.rgb(T.PALETTE[k]) for k in ("rose", "lantern_c", "teal_s", "mustard", "plum", "lantern_c")]
    for i in range(n):                                                    # gondolas: round paper lanterns
        a = 2 * math.pi * i / n
        x, y = c + R * math.cos(a), c + R * math.sin(a); g = 0.105 * c
        col = cols[i % len(cols)]
        d.ellipse([x - g, y - g, x + g, y + g], fill=T.shade(col, 0.86) + (255,))
        d.ellipse([x - g * 0.8, y - g * 0.8, x + g * 0.8, y + g * 0.8], fill=col + (255,))
        d.ellipse([x - g * 0.38, y - g * 0.38, x + g * 0.38, y + g * 0.38], fill=T.mix(col, (255, 246, 224), 0.75) + (255,))
    h = 0.13 * c
    d.ellipse([c - h, c - h, c + h, c + h], fill=frame + (255,))
    d.ellipse([c - h * 0.6, c - h * 0.6, c + h * 0.6, c + h * 0.6], fill=T.rgb(T.PALETTE["lantern_c"]) + (255,))
    return T.bleed(im.resize((W, W), Image.LANCZOS), rounds=6)


def _aframe(T):
    from PIL import Image, ImageDraw
    W, H = REGIONS["aframe"][2:]
    im = Image.new("RGBA", (W, H), T.rgb(T.PALETTE["cream"]) + (255,)); d = ImageDraw.Draw(im)
    ink, acc = T.rgb(T.PALETTE["ink_soft"]), T.rgb("#B8686A")
    d.rounded_rectangle([4, 4, W - 5, H - 5], radius=10, outline=acc + (255,), width=4)
    d.text((W / 2, 34), "PASAR", font=T.font("bungee", 30), fill=ink + (255,), anchor="mm")
    d.text((W / 2, 68), "MALAM", font=T.font("bungee", 30), fill=acc + (255,), anchor="mm")
    d.text((W / 2, 100), "BUKA TIAP SORE", font=T.font("baloo800", 15), fill=ink + (255,), anchor="mm")
    return im


def paint(atlas, T):
    P = lambda name, im: atlas.paste(im, REGIONS[name][:2])
    P("backdrop", _backdrop(T))
    P("wheel", _wheel(T))
    P("sign_martabak", T.make_label("sign_martabak", T.PALETTE["cream"], [("MARTABAK", "bungee", 36)], "#B8686A"))
    P("sign_sate", T.make_label("sign_sate", T.PALETTE["cream"], [("SATE", "bungee", 52)], "#5F8F88"))
    P("sign_esteh", T.make_label("sign_esteh", T.PALETTE["cream"], [("ES TEH", "bungee", 46)], "#B08A3E"))
    P("sign_kembang", T.make_label("sign_kembang", T.PALETTE["cream"], [("KEMBANG", "bungee", 30), ("GULA", "bungee", 30)], "#5A4E44", accent="#C0707A"))
    P("aframe", _aframe(T))
    P("leaf", T.bleed(T.make_leaf("leaf")))


def felt(T):
    """Soft woven cloth, rose-cream, with a faint quilted diamond lattice (warung = yellow-cream basket weave)."""
    import numpy as np
    N = 1024
    base = np.array(T.rgb("#E7D5C1"), np.float32)
    yy, xx = np.mgrid[0:N, 0:N]
    v = 0.007 * np.sin(2 * np.pi * xx / 8) * np.sin(2 * np.pi * yy / 8)            # plain-weave threads
    d1, d2 = (xx + yy) % 128, (xx - yy) % 128
    line = ((d1 < 2) | (d2 < 2)).astype(np.float32)
    v = v - 0.022 * line + 0.010 * (((d1 >= 2) & (d1 < 4)) | ((d2 >= 2) & (d2 < 4)))   # stitched lattice with a light lip
    c1, c2 = np.abs(d1 - 64), np.abs(d2 - 64)
    v = v + 0.016 * ((c1 + c2) < 8)                                                  # small woven diamond in each cell
    v = v + 0.016 * T.periodic_noise(N, 60, 31) + 0.006 * T.periodic_noise(N, 2, 32)
    tint = T.periodic_noise(N, 90, 33)[..., None] * np.array((1.6, 0.2, -1.4))
    return base * (1 + v[..., None]) + tint


# =============================================================================== geometry helpers
def sphere(B, group, c, r, color, segs=8, rings=5, squash=1.0, **kw):
    prof = [(r * math.sin(math.pi * k / rings), r * squash * (1 - math.cos(math.pi * k / rings))) for k in range(rings + 1)]
    prof[0], prof[-1] = (0, 0), (0, 2 * r * squash)
    B.lathe(group, (c[0], c[1] - r * squash, c[2]), prof, color, segs=segs, **kw)


def lantern(B, p, r=0.12, col="lantern", lamp=0.0):
    """Round paper lantern hanging from point p (emissive body in 'bulbs', caps and tassel in 'props')."""
    x, y, z = p
    wv = B.XF[-1] @ B.g2b((x, y - 0.08 - 0.875 * r, z)); wp = (wv.x, wv.z, -wv.y)           # world, game space
    assert not B.in_clear_ring(wp[0], wp[2], r + 0.02), f"lantern over the ring at {wp}"
    B.cyl('props', (x, y - 0.05, z), 0.01, 0.05, 'wire', segs=4, grad=(0.5, 0.5))
    H = 1.75 * r; top = y - 0.08
    B.cyl('props', (x, top, z), 0.36 * r, 0.03, 'lant_cap', segs=6, grad=(0.5, 0.5))
    B.lathe('bulbs', (x, top - H, z), [(0.38 * r, 0), (0.82 * r, 0.22 * r), (r, 0.62 * r), (r, 1.12 * r), (0.82 * r, 1.52 * r), (0.38 * r, H)],
            col, segs=8, grad=(0.3, 1.0))
    B.cyl('props', (x, top - H - 0.03, z), 0.36 * r, 0.03, 'lant_cap', segs=6, grad=(0.5, 0.5))
    B.cyl('props', (x, top - H - 0.11, z), 0.012, 0.08, 'rose_dk', segs=4, grad=(0.5, 0.5))
    if lamp:
        LAMP_POS.append((wp, lamp))


def lantern_string(B, p0, p1, sag, spacing=0.62, r=0.12, n=14, phase=0.45, lamp=45.0, every=2):
    pts = B.caten(p0, p1, sag, n)
    B.tube('props', pts, 0.011, 'wire', sides=3, grad=(0.5, 0.5))
    cols = ("lantern", "lantern_c", "lantern", "lantern_b")
    acc, nxt, k = 0.0, phase, 0
    for a, b in zip(pts[:-1], pts[1:]):
        dd = math.dist(a, b)
        while nxt <= acc + dd:
            t = (nxt - acc) / dd
            p = tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
            lantern(B, p, r, cols[k % 4], lamp if k % every == 0 else 0.0)
            nxt += spacing; k += 1
        acc += dd


def cone_roof(B, group, apex, r, drop, cols, n=10, valance=0.0, grad=(0.3, 1.0), **kw):
    ax, ay, az = apex
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; am = (a0 + a1) / 2
        p0 = (ax + r * math.cos(a0), ay - drop, az + r * math.sin(a0)); p1 = (ax + r * math.cos(a1), ay - drop, az + r * math.sin(a1))
        c = cols[i % len(cols)]
        B.poly(group, [apex, p0, p1], c, facing=(math.cos(am), 0.8, math.sin(am)), grad=grad, **kw)
        if valance:
            pm = (ax + r * math.cos(am), ay - drop - valance, az + r * math.sin(am))
            B.poly(group, [p0, p1, pm], DK.get(c, c), facing=(math.cos(am), 0.1, math.sin(am)), grad=(0.3, 0.9), **kw)


def post(B, x, z, h=3.05, arm=None):
    B.lathe('props', (x, 0, z), [(0.16, 0), (0.18, 0.04), (0.15, 0.24)], 'plinth', segs=9, grad=(0.3, 0.8))
    B.cyl('props', (x, 0.2, z), 0.05, h - 0.2, 'fence', segs=7, r2=0.04)
    for i, y in enumerate((0.55, 0.85)):
        B.cyl('props', (x, y, z), 0.056, 0.3, 'rose' if i == 0 else 'awn_cream', segs=7, grad=(0.4, 0.8))
    sphere(B, 'props', (x, h + 0.05, z), 0.07, 'mustard', segs=6, rings=4)
    if arm:
        dx, dz = arm
        B.tube('props', [(x, 2.25, z), (x + dx * 0.7, 2.33, z + dz * 0.7), (x + dx, 2.27, z + dz)], 0.018, 'fence', sides=4, grad=(0.5, 0.5))
        lantern(B, (x + dx, 2.27, z + dz), 0.16, 'lantern', lamp=160.0)


def stall(B, pos, yaw, W, a, b, sign, kit, roof_sign=True, sdx=0.0):
    """Chunky booth: striped counter skirt with a signboard, goods on the counter, scalloped striped awning."""
    with B.xform(pos, yaw):
        hw = W / 2
        B.box('props', (0, 0.05, 0.0), (W + 0.3, 0.14, 2.0), 'plinth', bevel=0.03, grad=(0.3, 0.8))
        B.box('props', (0, 0.56, 0.5), (W - 0.16, 0.9, 0.6), DK[a], grad=(0.2, 0.8))
        n = 12; w = (W - 0.16) / n
        for i in range(n):
            xa = -(W - 0.16) / 2 + i * w
            B.poly('props', [(xa, 0.12, 0.806), (xa + w, 0.12, 0.806), (xa + w, 1.0, 0.806), (xa, 1.0, 0.806)], a if i % 2 else b,
                   facing=(0, 0, 1), grad=(0.25, 0.9))
        B.box('props', (sdx, 0.57, 0.815), (1.78, 0.7, 0.03), 'wood_mid', bevel=0.012, grad=(0.3, 0.9))
        B.poly('props', [(sdx - 0.84, 0.255, 0.836), (sdx + 0.84, 0.255, 0.836), (sdx + 0.84, 0.885, 0.836), (sdx - 0.84, 0.885, 0.836)], region=sign, facing=(0, 0, 1))
        B.box('props', (0, 1.04, 0.48), (W, 0.07, 0.82), 'wood_light', bevel=0.02, grad=(0.6, 1))
        B.box('props', (0, 1.5, -0.78), (W - 0.1, 2.8, 0.08), 'stall_wall', grad=(0.15, 0.9))
        for i in range(6):                                                 # wainscot stripes on the back wall
            xa = -(W - 0.1) / 2 + i * (W - 0.1) / 6
            if i % 2 == 0:
                B.poly('props', [(xa, 0.12, -0.734), (xa + (W - 0.1) / 6, 0.12, -0.734), (xa + (W - 0.1) / 6, 1.0, -0.734), (xa, 1.0, -0.734)], b,
                       facing=(0, 0, 1), grad=(0.3, 0.7))
        for sx in (-1, 1):
            B.box('props', (sx * (hw - 0.09), 0.6, -0.08), (0.07, 1.0, 1.36), DK[a], grad=(0.2, 0.8))
            B.cyl('props', (sx * (hw - 0.05), 0.12, 0.8), 0.05, 2.33, 'fence', segs=7, r2=0.045)
            B.cyl('props', (sx * (hw - 0.05), 0.12, -0.74), 0.05, 2.9, 'fence', segs=7, r2=0.045)
        B.box('props', (0, 1.3, -0.6), (W - 0.3, 0.05, 0.3), 'wood_mid', grad=(0.6, 0.6))
        kit(B, W)
        # awning
        yb, yf, zb, zf, ns = 3.02, 2.44, -0.95, 1.22, 10
        x0, x1 = -hw - 0.16, hw + 0.16; w = (x1 - x0) / ns
        row = lambda s: (zb + (zf - zb) * s, yb + (yf - yb) * s - 0.10 * math.sin(math.pi * s))
        for i in range(ns):
            c = b if i % 2 == 0 else a
            xa, xb = x0 + i * w, x0 + (i + 1) * w
            for j in range(4):
                (za, ya), (zc, yc) = row(j / 4), row((j + 1) / 4)
                B.poly('props', [(xa, yc, zc), (xb, yc, zc), (xb, ya, za), (xa, ya, za)], c, facing=(0, 1, 0.2), grad=(0.35 + 0.15 * j, 0.5 + 0.15 * j))
            arc = [(xa + w * (1 - math.cos(math.pi * k / 5)) / 2, yf - 0.12 - 0.14 * math.sin(math.pi * k / 5), zf + 0.03) for k in range(6)]
            B.poly('props', [(xb, yf, zf), (xa, yf, zf)] + arc, DK[c], facing=(0, 0.2, 1), grad=(0.3, 0.9))
        B.box('props', (0, yf - 0.02, zf - 0.02), (x1 - x0, 0.045, 0.045), 'wood_mid', grad=(0.5, 0.5))
        for sx in (-1, 1):                                                 # side gables
            B.poly('props', [(sx * (hw + 0.16), yf, zf), (sx * (hw + 0.16), yb, zb), (sx * (hw + 0.16), yf - 0.2, zb), (sx * (hw + 0.16), yf - 0.2, zf)],
                   DK[a], facing=(sx, 0, 0), grad=(0.3, 0.9))
        rdx = sdx * 1.45
        if roof_sign:                                                      # only the portrait frame reaches this high
            B.box('props', (rdx, 3.5, -0.8), (2.2, 0.86, 0.07), 'wood_mid', bevel=0.02, grad=(0.3, 0.9))
            B.poly('props', [(rdx - 1.04, 3.11, -0.76), (rdx + 1.04, 3.11, -0.76), (rdx + 1.04, 3.89, -0.76), (rdx - 1.04, 3.89, -0.76)], region=sign, facing=(0, 0, 1))
            for sx in (rdx - 0.8, rdx + 0.8):
                B.box('props', (sx, 3.0, -0.82), (0.07, 0.3, 0.05), 'wood_dark', grad=(0.5, 0.5))
        for sx in (-1, 1):                                                 # lanterns over the counter: the stall glows from inside
            lantern(B, (sx * (hw - 0.62), 2.02, 0.42), 0.11, 'lantern_c', lamp=80.0)


def kit_martabak(B, W):
    y = 1.075
    B.box('props', (-0.85, y + 0.05, 0.46), (0.8, 0.1, 0.62), 'soot', bevel=0.02, grad=(0.4, 0.9))              # griddle stove
    B.cyl('props', (-0.85, y + 0.1, 0.46), 0.3, 0.035, 'steel', segs=14, cap_color='coffee', grad=(0.4, 0.9))
    B.cyl('props', (-0.85, y + 0.135, 0.46), 0.25, 0.03, 'martabak', segs=12, cap_color='kerupuk', grad=(0.5, 1))
    B.box('props', (-0.1, y + 0.015, 0.5), (0.62, 0.03, 0.42), 'steel', bevel=0.012, grad=(0.5, 0.9))            # tray of cut pieces
    for i in range(4):
        for j in range(2):
            B.box('props', (-0.31 + i * 0.14, y + 0.07, 0.41 + j * 0.17), (0.115, 0.075, 0.13), 'martabak', bevel=0.015, grad=(0.2, 1))
    for q in range(4):                                                                                           # cardboard boxes
        B.box('props', (0.62, y + 0.04 + q * 0.075, 0.48), (0.34, 0.07, 0.34), 'cream' if q % 2 == 0 else 'rose', bevel=0.012, yaw=q * 7 - 8, grad=(0.3, 1))
    B.jar((1.08, y, 0.5), 'rose_dk', 1.05, 'kerupuk')
    B.jar((1.38, y, 0.42), 'teal_s', 0.9, 'kerupuk_orange')
    B.lathe('props', (-1.38, y, 0.5), [(0.1, 0), (0.15, 0.06), (0.14, 0.15), (0.07, 0.2), (0.03, 0.21), (0.03, 0.24), (0, 0.245)], 'steel', segs=9, grad=(0.2, 1))
    for x, c, h in ((-1.2, 'mustard', 0.26), (-0.85, 'cream', 0.2), (-0.5, 'teal_s', 0.24), (0.4, 'rose', 0.22), (0.85, 'cream', 0.28), (1.2, 'mustard', 0.2)):
        B.box('props', (x, 1.325 + h / 2, -0.6), (0.24, h, 0.2), c, bevel=0.015, grad=(0.3, 1))
    for x in (-0.15, 0.1):
        B.cyl('props', (x, 1.325, -0.6), 0.075, 0.2, 'enamel', segs=8, grad=(0.3, 1))


def kit_sate(B, W):
    y = 1.075
    B.box('props', (-0.6, y + 0.07, 0.48), (1.3, 0.14, 0.36), 'soot', bevel=0.025, grad=(0.4, 0.95))             # charcoal grill
    B.box('props', (-0.6, y + 0.142, 0.48), (1.18, 0.012, 0.24), 'ember', grad=(0.7, 0.7))
    for i in range(11):
        x = -1.14 + i * 0.108
        B.box('props', (x, y + 0.165, 0.5), (0.022, 0.014, 0.56), 'bamboo', grad=(0.7, 0.7))
        B.box('props', (x, y + 0.172, 0.44), (0.05, 0.035, 0.26), 'sate' if i % 3 else 'martabak', bevel=0.01, grad=(0.3, 1))
    B.box('props', (0.42, y + 0.02, 0.5), (0.3, 0.014, 0.28), 'bamboo', yaw=24, grad=(0.6, 0.6))                 # woven hand fan
    B.box('props', (0.56, y + 0.02, 0.3), (0.05, 0.014, 0.2), 'wood_mid', yaw=24, grad=(0.6, 0.6))
    B.lathe('props', (0.92, y, 0.5), [(0.1, 0), (0.2, 0.025), (0.2, 0.04)], 'enamel', segs=10, top_color='leaf_light', grad=(0.5, 1))   # lontong on a leaf
    for a in range(4):
        B.box('props', (0.92 + 0.08 * math.cos(a * 1.57), y + 0.07, 0.5 + 0.08 * math.sin(a * 1.57)), (0.09, 0.06, 0.09), 'cream', bevel=0.012, yaw=a * 20, grad=(0.4, 1))
    B.lathe('props', (1.3, y, 0.42), [(0.06, 0), (0.12, 0.07), (0.125, 0.09)], 'teal_s', segs=9, top_color='bottle', grad=(0.4, 1))     # peanut sauce
    for q in range(5):
        B.cyl('props', (1.32, y + q * 0.028, 0.7), 0.1, 0.02, 'enamel' if q % 2 == 0 else 'teal_light', segs=9, grad=(0.5, 1))
    for x, c, h in ((-1.25, 'teal_s', 0.22), (-0.9, 'cream', 0.28), (0.5, 'mustard', 0.2), (1.2, 'rose', 0.24)):
        B.box('props', (x, 1.325 + h / 2, -0.6), (0.24, h, 0.2), c, bevel=0.015, grad=(0.3, 1))
    for x in (-0.45, -0.2, 0.05):
        B.lathe('props', (x, 1.325, -0.6), [(0.05, 0), (0.05, 0.16), (0.02, 0.24), (0.025, 0.25), (0.025, 0.28)], ['coffee', 'coffee', 'cap', 'cap'], segs=7, grad=(0.4, 1))
    B.jar((0.85, 1.325, -0.6), 'mustard_dk', 0.7, 'kerupuk')


def kit_esteh(B, W):
    y = 1.075
    for x, fill in ((-0.8, 'tea'), (-0.25, 'kerupuk_orange')):                                                   # drink dispensers
        B.lathe('props', (x, y, 0.45), [(0.2, 0), (0.2, 0.05), (0.19, 0.06), (0.21, 0.3), (0.21, 0.42), (0.22, 0.43), (0.22, 0.47), (0.05, 0.5), (0.05, 0.54), (0, 0.545)],
                ['mustard_dk', 'mustard_dk', fill, 'glass', 'cream', 'cream', 'cream', 'cream', 'cream'], segs=11, grad=(0.25, 1))
    B.box('props', (0.5, y + 0.014, 0.5), (0.6, 0.028, 0.4), 'steel', bevel=0.012, grad=(0.5, 0.9))
    for i in range(3):
        for j in range(2):
            B.lathe('props', (0.3 + i * 0.2, y + 0.03, 0.4 + j * 0.2), [(0.04, 0), (0.052, 0.12), (0.054, 0.15)], ['tea', 'glass_hi'], segs=7, top_color='tea', grad=(0.3, 1))
    B.box('props', (1.05, y + 0.14, 0.45), (0.4, 0.28, 0.34), 'teal_light', bevel=0.03, grad=(0.3, 1))           # ice box
    B.box('props', (1.05, y + 0.3, 0.45), (0.43, 0.05, 0.37), 'cream', bevel=0.02, grad=(0.5, 1))
    for x, c, h in ((-0.9, 'mustard', 0.24), (-0.5, 'cream', 0.2), (0.6, 'teal_s', 0.26), (1.0, 'rose', 0.2)):
        B.box('props', (x, 1.325 + h / 2, -0.6), (0.24, h, 0.2), c, bevel=0.015, grad=(0.3, 1))


def candy_cart(B, pos, yaw):
    with B.xform(pos, yaw):
        B.box('props', (0, 0.72, 0), (1.45, 0.56, 0.8), 'rose', bevel=0.05, grad=(0.3, 1))
        B.box('props', (0, 0.5, 0), (1.47, 0.16, 0.82), 'awn_cream', grad=(0.3, 0.8))
        B.poly('props', [(-0.6, 0.6, 0.404), (0.6, 0.6, 0.404), (0.6, 0.97, 0.404), (-0.6, 0.97, 0.404)], region=(B.region_uv('sign_kembang')[0], B.region_uv('sign_kembang')[1] + 0.012,
               B.region_uv('sign_kembang')[2], B.region_uv('sign_kembang')[3] - 0.012), facing=(0, 0, 1))
        B.box('props', (0, 1.03, 0), (1.56, 0.07, 0.9), 'wood_light', bevel=0.02, grad=(0.6, 1))
        for zz in (-0.46, 0.46):                                           # two big wheels
            B.cyl('props', (-0.35, 0.36, zz), 0.36, 0.07, 'lant_cap', segs=14, axis='z', grad=(0.3, 0.9))
            B.cyl('props', (-0.35, 0.36, zz + 0.02 * (1 if zz > 0 else -1)), 0.24, 0.08, 'awn_cream', segs=10, axis='z', grad=(0.4, 0.9))
            B.cyl('props', (-0.35, 0.36, zz + 0.04 * (1 if zz > 0 else -1)), 0.07, 0.08, 'mustard', segs=6, axis='z', grad=(0.4, 0.9))
        B.box('props', (0.6, 0.22, 0), (0.07, 0.44, 0.07), 'rose_dk', grad=(0.3, 0.8))
        for zz in (-0.3, 0.3):
            B.tube('props', [(0.74, 0.98, zz), (1.2, 1.06, zz)], 0.022, 'wood_dark', grad=(0.5, 0.5))
        B.tube('props', [(1.2, 1.06, -0.3), (1.2, 1.06, 0.3)], 0.026, 'wood_dark', grad=(0.5, 0.5))
        # spinner bowl with a cloud of floss
        B.lathe('props', (-0.42, 1.065, 0.02), [(0.16, 0), (0.33, 0.1), (0.35, 0.19), (0.33, 0.2), (0.2, 0.08)], 'steel', segs=12, grad=(0.3, 1))
        sphere(B, 'props', (-0.42, 1.24, 0.02), 0.2, 'floss_pink', segs=8, rings=5, squash=0.7, grad=(0.35, 1))
        # glass case (open frame + pale back pane) with floss on sticks
        for x in (0.1, 0.72):
            for zz in (-0.36, 0.36):
                B.box('props', (x, 1.42, zz), (0.045, 0.72, 0.045), 'awn_cream', grad=(0.3, 0.9))
        B.box('props', (0.41, 1.42, -0.36), (0.6, 0.66, 0.012), 'glass', grad=(0.3, 1))
        B.box('props', (0.41, 1.8, 0), (0.74, 0.06, 0.84), 'rose_dk', bevel=0.02, grad=(0.5, 1))
        B.box('props', (0.41, 1.09, 0), (0.56, 0.05, 0.6), 'cream', grad=(0.5, 0.9))
        k = 0
        for x in (0.25, 0.57):
            for zz in (-0.17, 0.17):
                B.cyl('props', (x, 1.1, zz), 0.012, 0.3, 'kerupuk', segs=4, grad=(0.5, 0.5))
                sphere(B, 'props', (x, 1.5, zz), 0.15, 'floss_pink' if k % 2 == 0 else 'floss_blue', segs=7, rings=4, squash=1.15, grad=(0.3, 1))
                k += 1
        # parasol
        B.cyl('props', (-0.05, 1.06, -0.3), 0.025, 1.6, 'fence', segs=6, grad=(0.3, 0.9))
        cone_roof(B, 'props', (-0.05, 2.7, -0.3), 1.12, 0.36, ('mustard', 'awn_cream'), n=12, valance=0.12, grad=(0.35, 1.0))
        sphere(B, 'props', (-0.05, 2.72, -0.3), 0.05, 'rose_dk', segs=6, rings=4)
        for a in (20, 140, 260):
            lantern(B, (-0.05 + 0.8 * math.cos(math.radians(a)), 2.4, -0.3 + 0.8 * math.sin(math.radians(a))), 0.085, 'lantern_b', lamp=10.0)


def balloons(B, pos):
    r = random.Random(5)
    with B.xform(pos):
        B.box('props', (0, 0.2, 0), (0.62, 0.4, 0.5), 'wood_light', bevel=0.03, yaw=12, grad=(0.2, 1))             # crate + helium tank
        B.box('props', (0, 0.2, 0), (0.64, 0.07, 0.52), 'wood_mid', yaw=12, grad=(0.5, 0.5))
        B.lathe('props', (0.5, 0, -0.15), [(0.13, 0), (0.15, 0.03), (0.15, 0.82), (0.1, 0.95), (0.04, 0.98), (0.04, 1.06), (0.07, 1.06), (0.07, 1.1)],
                ['teal_s_dk', 'teal_s', 'teal_s', 'teal_s_dk', 'steel', 'steel', 'steel'], segs=9, grad=(0.2, 1))
        B.cyl('props', (0, 0.4, 0), 0.03, 0.6, 'fence', segs=6, grad=(0.3, 0.9))
        tie = (0, 1.0, 0)
        cols = ['bal_rose', 'bal_blue', 'bal_cream', 'bal_mustard', 'bal_mint', 'bal_lilac', 'bal_rose', 'bal_cream', 'bal_blue', 'bal_mint']
        spots = [(-0.34, 2.05, 0.1), (0.05, 2.0, 0.3), (0.4, 2.1, 0.05), (-0.15, 2.38, -0.12), (0.26, 2.42, 0.22), (-0.44, 2.44, 0.28),
                 (0.0, 2.72, 0.08), (0.5, 2.56, -0.2), (-0.3, 2.74, -0.22), (0.3, 2.82, -0.05)]
        for (x, y, z), c in zip(spots, cols):
            rr = r.uniform(0.2, 0.235)
            sphere(B, 'props', (x, y, z), rr, c, segs=9, rings=6, squash=1.14, grad=(0.25, 1.0))
            B.cyl('props', (x, y - rr * 1.14 - 0.035, z), 0.035, 0.04, DK.get(c, c), segs=5, r2=0.012, grad=(0.5, 0.5))
            B.tube('props', [tie, ((x + tie[0]) / 2 + 0.03, (y - rr * 1.14 + tie[1]) / 2 - 0.08, (z + tie[2]) / 2), (x, y - rr * 1.14 - 0.03, z)], 0.006, 'cream', sides=3, grad=(0.5, 0.5))


def pinwheels(B, pos):
    with B.xform(pos):
        B.lathe('props', (0, 0, 0), [(0.16, 0), (0.2, 0.03), (0.24, 0.36), (0.25, 0.38)], ['teal_s_dk', 'teal_s', 'teal_s'], segs=10, top_color='coffee', grad=(0.2, 1))
        cols = ('rose', 'awn_cream', 'mustard', 'bal_blue', 'plum', 'awn_cream')
        for i, (x, y, z, R) in enumerate(((-0.12, 1.02, 0.02, 0.17), (0.1, 1.2, -0.04, 0.19), (0.0, 0.84, 0.12, 0.15), (0.2, 0.9, 0.1, 0.15), (-0.2, 1.25, -0.1, 0.17))):
            B.tube('props', [(x * 0.3, 0.36, z * 0.3), (x, y, z - 0.012)], 0.009, 'kerupuk', sides=3, grad=(0.5, 0.5))
            for k in range(6):
                a = math.radians(k * 60 + i * 23)
                p1 = (x + R * math.cos(a), y + R * math.sin(a), z)
                p2 = (x + R * 0.62 * math.cos(a + 0.95), y + R * 0.62 * math.sin(a + 0.95), z + 0.03)
                B.poly('props', [(x, y, z), p1, p2], cols[(k + i) % 2 * 2 + (i % 2)] if k % 2 else cols[(i * 2) % 6], facing=(0, 0, 1), grad=(0.5, 0.9))
            sphere(B, 'props', (x, y, z + 0.02), 0.022, 'mustard_dk', segs=5, rings=3)


def far_tent(B, x, z, top, r, c1, c2, flag='far_rose'):
    cone_roof(B, 'props', (x, top, z), r, r * 0.55, (c1, c2), n=10, valance=r * 0.1, grad=(0.4, 1.0), lm=3)
    B.cyl('props', (x, top - r * 0.55 - 1.6, z), r * 0.9, 1.6, 'far_wall', segs=10, grad=(0.5, 0.9), lm=3)
    B.cyl('props', (x, top - 0.02, z), 0.02, 0.36, 'far_frame', segs=4, grad=(0.5, 0.5), lm=3)
    B.poly('props', [(x, top + 0.34, z), (x + 0.28, top + 0.26, z), (x, top + 0.17, z)], flag, facing=(0, 0, 1), grad=(0.6, 0.6), lm=3)


# =============================================================================== scene
def build(B):
    rnd = random.Random(62)
    LAMP_POS.clear()
    EDGE = -6.6                                           # the ground drops away behind the fence
    # ---- ground: lawn, hex-paved clearing, path to the fence
    xs = [-26, -9, -6, -3, 0, 3, 6, 9, 26]; zs = [EDGE, -3.5, -0.5, 2.5, 6.5, 12.0]
    for za, zb in zip(zs[:-1], zs[1:]):
        for xa, xb in zip(xs[:-1], xs[1:]):
            B.poly('ground', [(xa, -0.02, zb), (xb, -0.02, zb), (xb, -0.02, za), (xa, -0.02, za)], 'ground', facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    AX, AZ, CZ = 6.3, 5.3, 0.2
    AZF = 7.6                                             # the clearing runs further toward the camera (portrait foreground)
    sup = lambda x, z, k=1.0: (abs(x) / (AX * k)) ** 3 + (abs(z - CZ) / ((AZF if z > CZ else AZ) * k)) ** 3
    outline = []
    for i in range(72):
        t = 2 * math.pi * i / 72; c, s = math.cos(t), math.sin(t)
        outline.append((AX * 1.02 * abs(c) ** (2 / 3) * (1 if c >= 0 else -1), -0.008, CZ + (AZF if s >= 0 else AZ) * 1.02 * abs(s) ** (2 / 3) * (1 if s >= 0 else -1)))
    B.poly('ground', outline, 'street', facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    B.poly('ground', [(-1.25, -0.008, -5.17), (1.55, -0.008, -5.17), (1.55, -0.008, EDGE + 0.12), (-1.25, -0.008, EDGE + 0.12)], 'street', facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    R = 0.33; Rd = R * 0.925
    for i in range(-16, 17):
        for j in range(-13, 16):
            x, z = 1.5 * R * i, math.sqrt(3) * R * (j + 0.5 * (i % 2))
            on_path = (-1.05 < x < 1.35 and EDGE + 0.4 < z < -4.3)
            if sup(x, z, 0.97) > 1 and not on_path:
                continue
            c = rnd.choices(['tile_a', 'tile_b', 'tile_c'], [0.55, 0.27, 0.18])[0]
            B.poly('ground', [(x + Rd * math.cos(math.pi * k / 3), 0.0, z + Rd * math.sin(math.pi * k / 3)) for k in range(6)], c, facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    for _ in range(46):                                    # lighter lawn patches outside the clearing
        x, z = rnd.uniform(-10, 10), rnd.uniform(EDGE + 0.3, 6.0)
        if sup(x, z, 1.06) < 1 or (-1.5 < x < 1.8 and z < -4):
            continue
        a0 = rnd.uniform(0, 1); rr = rnd.uniform(0.18, 0.4)
        B.poly('ground', [(x + rr * math.cos(a0 + 2 * math.pi * k / 6) * 1.5, -0.012, z + rr * math.sin(a0 + 2 * math.pi * k / 6)) for k in range(6)], 'ground_far',
               facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    conf = ['rose', 'mustard', 'teal_s', 'awn_cream', 'plum', 'floss_blue']
    for _ in range(150):                                   # confetti, outside the seat ring
        x, z = rnd.uniform(-6, 6), rnd.uniform(-4.2, 6.6)
        if B.in_clear_ring(x, z, 0.1) or sup(x, z, 0.95) > 1 or (abs(x) < 0.95 and 2.9 < z < 4.6):
            continue
        a = rnd.uniform(0, math.pi); s = rnd.uniform(0.028, 0.045); dx, dz = math.cos(a) * s, math.sin(a) * s
        B.poly('ground', [(x - dx + dz, 0.006, z - dz - dx), (x + dx + dz, 0.006, z + dz - dx), (x + dx - dz, 0.006, z + dz + dx), (x - dx - dz, 0.006, z - dz + dx)],
               rnd.choice(conf), facing=(0, 1, 0), lm=1, grad=(0.6, 0.6))
    # round woven mat in front of the local seat (portrait foreground) + sandals
    mc = (0.0, 3.72); rings = [(0.0, 0.16, 'mustard'), (0.16, 0.3, 'awn_cream'), (0.3, 0.44, 'rose'), (0.44, 0.56, 'awn_cream'), (0.56, 0.7, 'teal_s')]
    for r0, r1, c in rings:
        for k in range(20):
            a0, a1 = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
            pts = [(mc[0] + r1 * math.cos(a0), 0.005, mc[1] + r1 * math.sin(a0)), (mc[0] + r1 * math.cos(a1), 0.005, mc[1] + r1 * math.sin(a1))]
            pts += [(mc[0] + r0 * math.cos(a1), 0.005, mc[1] + r0 * math.sin(a1)), (mc[0] + r0 * math.cos(a0), 0.005, mc[1] + r0 * math.sin(a0))] if r0 > 0 else [(mc[0], 0.005, mc[1])]
            B.poly('ground', pts, c, facing=(0, 1, 0), lm=1, grad=(0.35, 0.35))
    B.box('props', (-1.12, 0.016, 3.5), (0.1, 0.028, 0.26), 'plum', bevel=0.012, yaw=16, grad=(0.6, 0.6))
    B.box('props', (-0.95, 0.016, 3.58), (0.1, 0.028, 0.26), 'plum', bevel=0.012, yaw=-8, grad=(0.6, 0.6))

    # ---- drop edge: kerb + low open fence, then the far fair below eye level
    B.box('props', (0, 0.03, EDGE - 0.05), (52, 0.14, 0.3), 'kerb', bevel=0.03, grad=(0.3, 0.8))
    B.box('props', (0, -1.0, EDGE - 0.2), (52, 2.0, 0.05), 'far_wall', grad=(0.5, 0.5), lm=3)
    x = -12.6
    while x < 12.7:
        B.box('props', (x, 0.33, EDGE - 0.05), (0.09, 0.52, 0.09), 'fence', bevel=0.02, grad=(0.2, 1))
        x += 1.4
    for y in (0.27, 0.5):
        B.box('props', (0, y, EDGE - 0.05), (25.4, 0.05, 0.035), 'fence', grad=(0.4, 0.9))
    pen = ['rose', 'awn_cream', 'teal_s', 'mustard', 'plum', 'awn_cream']
    for k in range(84):                                    # pennants on the top rail
        xa = -12.6 + k * 0.3
        B.poly('props', [(xa + 0.03, 0.475, EDGE - 0.028), (xa + 0.27, 0.475, EDGE - 0.028), (xa + 0.15, 0.28, EDGE - 0.028)], pen[k % 6], facing=(0, 0, 1), grad=(0.3, 0.9))
    u0, v0, u1, v1 = B.region_uv('backdrop')
    Wb, zb, yb0, yb1 = 12.8, -10.4, -1.6, 3.4
    for k in range(-3, 3):
        ua, ub = (u0, u1) if k % 2 == 0 else (u1, u0)
        B.poly('props', [(k * Wb, yb0, zb), ((k + 1) * Wb, yb0, zb), ((k + 1) * Wb, yb1, zb), (k * Wb, yb1, zb)], region=(ua, v0, ub, v1), facing=(0, 0, 1), lm=3)
    ut, vt = (u0 + u1) / 2, v1 - 6 / 1024                 # top rows of the region are exactly BACKGROUND
    B.poly('props', [(-38.4, yb1, zb), (38.4, yb1, zb), (38.4, 11.0, zb - 2.0), (-38.4, 11.0, zb - 2.0)], uvl=[(ut, vt)] * 4, facing=(0, 0, 1), lm=3)
    far_tent(B, -9.4, -8.7, 1.1, 1.5, 'far_rose', 'far_cream', 'far_mustard')
    far_tent(B, -7.2, -9.3, 0.7, 1.15, 'far_teal', 'far_cream', 'far_rose')
    far_tent(B, 7.6, -8.8, 1.05, 1.45, 'far_mustard', 'far_cream', 'far_teal')
    far_tent(B, 9.9, -9.4, 0.72, 1.2, 'far_rose', 'far_cream', 'far_mustard')
    far_tent(B, -1.75, -8.5, 0.12, 0.85, 'far_mustard', 'far_cream', 'far_rose')
    far_tent(B, 2.25, -8.6, 0.3, 0.95, 'far_teal', 'far_cream', 'far_mustard')
    # ferris wheel: static A-frame + hub cap here, the rotating billboard in its own glb
    hx, hy, hz = HUB
    for sx in (-1, 1):
        B.poly('props', [(hx - 0.05 * sx, hy + 0.04, hz + 0.04), (hx + 0.06 * sx, hy + 0.04, hz + 0.04), (hx + 0.95 * sx, hy - 1.9, hz + 0.04), (hx + 0.8 * sx, hy - 1.9, hz + 0.04)],
               'far_frame', facing=(0, 0, 1), grad=(0.3, 0.8), lm=3)
    B.cyl('props', (hx, hy, hz + 0.06), 0.09, 0.03, 'far_cream', segs=10, axis='z', grad=(0.6, 0.6), lm=3)
    u0, v0, u1, v1 = B.region_uv('wheel'); r = WHEEL_R
    B.poly('anim_ferris', [(hx - r, hy - r, hz), (hx + r, hy - r, hz), (hx + r, hy + r, hz), (hx - r, hy + r, hz)], region=(u0, v0, u1, v1), facing=(0, 0, 1))

    # ---- stalls
    stall(B, (-2.85, 0, -4.85), 0, 3.3, 'rose', 'awn_cream', 'sign_martabak', kit_martabak, sdx=0.55)
    stall(B, (3.05, 0, -4.85), 0, 3.1, 'teal_s', 'awn_cream', 'sign_sate', kit_sate, sdx=-0.6)
    stall(B, (-6.75, 0, -4.9), 16, 2.9, 'mustard', 'awn_cream', 'sign_esteh', kit_esteh, roof_sign=False)
    # round tent at the back right
    with B.xform((7.3, 0, -5.0)):
        B.cyl('props', (0, 0, 0), 1.25, 1.85, 'stall_wall', segs=12, grad=(0.15, 0.9))
        for k in range(12):
            if k % 2 == 0:
                a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
                B.poly('props', [(1.256 * math.cos(a0), 0, 1.256 * math.sin(a0)), (1.256 * math.cos(a1), 0, 1.256 * math.sin(a1)),
                                 (1.256 * math.cos(a1), 1.85, 1.256 * math.sin(a1)), (1.256 * math.cos(a0), 1.85, 1.256 * math.sin(a0))], 'plum',
                       facing=(math.cos((a0 + a1) / 2), 0, math.sin((a0 + a1) / 2)), grad=(0.2, 0.9))
        cone_roof(B, 'props', (0, 2.75, 0), 1.5, 0.85, ('plum', 'awn_cream'), n=12, valance=0.16)
        sphere(B, 'props', (0, 2.8, 0), 0.08, 'mustard', segs=6, rings=4)
        da = math.radians(118)                               # doorway toward the clearing
        for k in range(5):
            a0, a1 = da - 0.36 + 0.144 * k, da - 0.36 + 0.144 * (k + 1)
            yt = [1.25, 1.5, 1.58, 1.5, 1.25]; ya, yb = (1.0, yt[0]) if k == 0 else (yt[k - 1], yt[k]); ya = yt[k - 1] if k else 1.05; yb = yt[k]
            B.poly('props', [(1.27 * math.cos(a0), 0, 1.27 * math.sin(a0)), (1.27 * math.cos(a1), 0, 1.27 * math.sin(a1)),
                             (1.27 * math.cos(a1), yb, 1.27 * math.sin(a1)), (1.27 * math.cos(a0), ya, 1.27 * math.sin(a0))], 'plum_dk',
                   facing=(math.cos(da), 0, math.sin(da)), grad=(0.2, 0.7))
        lantern(B, (1.42 * math.cos(da - 0.62), 1.75, 1.42 * math.sin(da - 0.62)), 0.11, 'lantern_c', lamp=16.0)
    # benches in front of the two stalls (outside the ring)
    for bx in (-2.85, 3.05):
        B.box('props', (bx, 0.42, -3.28), (2.2, 0.06, 0.3), 'wood_light', bevel=0.02, grad=(0.6, 1))
        for dx in (-0.85, 0.85):
            B.box('props', (bx + dx, 0.2, -3.28), (0.08, 0.4, 0.26), 'wood_mid', grad=(0.2, 0.8))
    B.box('props', (-3.5, 0.55, -3.28), (0.22, 0.2, 0.16), 'kerupuk', bevel=0.02, yaw=14, grad=(0.3, 1))          # paper bag, glasses, plate
    B.box('props', (-3.5, 0.67, -3.28), (0.2, 0.04, 0.14), 'cream_shadow', yaw=14, grad=(0.5, 0.5))
    B.glass((-2.2, 0.45, -3.25), 1.25); B.glass((-2.02, 0.45, -3.32), 1.25)
    B.lathe('props', (3.7, 0.45, -3.28), [(0.07, 0), (0.13, 0.02), (0.13, 0.032)], 'enamel', segs=9, top_color='leaf_light', grad=(0.5, 1))
    for q in range(3):
        B.box('props', (3.66 + q * 0.035, 0.49, -3.28), (0.018, 0.012, 0.2), 'bamboo', yaw=20 + q * 9, grad=(0.6, 0.6))
    B.glass((2.45, 0.45, -3.3), 1.25)
    # planters flanking the path
    for px in (-1.0, 1.35):
        B.box('props', (px, 0.19, -5.3), (0.5, 0.38, 0.5), 'plinth', bevel=0.04, grad=(0.2, 1))
        B.plant((px, 0.1, -5.3), n=7, L=0.62, W=0.24, pot=0)

    # ---- left: cotton-candy cart, A-frame sign, plants
    candy_cart(B, (-5.1, 0, -1.7), 28)
    with B.xform((-4.55, 0, 0.35), 40):
        for sz in (1, -1):
            B.box('props', (0, 0.5, 0.17 * sz), (0.78, 1.0, 0.04), 'wood_mid', bevel=0.012, rot=(-17 * sz, 0, 0), grad=(0.3, 1))
        a = math.radians(17)
        zf = lambda yy: 0.17 + (0.5 - yy) * math.tan(a) + 0.026
        B.poly('props', [(-0.34, 0.3, zf(0.3)), (0.34, 0.3, zf(0.3)), (0.34, 0.81, zf(0.81)), (-0.34, 0.81, zf(0.81))], region='aframe', facing=(0, 0.3, 1))
    B.plant((-5.55, 0, 2.2), n=9, L=0.95, W=0.34, pot=1.05)
    B.plant((-6.45, 0, 0.1), n=7, L=0.7, W=0.26, pot=0.8)
    # ---- right: balloon seller, bench, pinwheels, plant
    balloons(B, (5.3, 0, -2.3))
    with B.xform((4.7, 0, 0.45), 80):
        B.box('props', (0, 0.42, 0), (1.5, 0.06, 0.34), 'wood_light', bevel=0.02, grad=(0.6, 1))
        for dx in (-0.6, 0.6):
            B.box('props', (dx, 0.2, 0), (0.07, 0.4, 0.3), 'wood_mid', grad=(0.2, 0.8))
        B.box('props', (0.3, 0.56, 0.0), (0.2, 0.22, 0.2), 'awn_cream', bevel=0.015, taper=0.75, grad=(0.3, 1))     # popcorn tub
        for sx in (-0.07, 0.07):
            B.box('props', (0.3 + sx, 0.56, 0.0), (0.045, 0.2, 0.205), 'rose', taper=0.75, grad=(0.3, 1))
        sphere(B, 'props', (0.3, 0.69, 0.0), 0.1, 'kerupuk', segs=7, rings=4, squash=0.6)
        B.glass((-0.3, 0.45, 0.03), 1.3)
    pinwheels(B, (4.55, 0, 1.7))
    B.plant((5.6, 0, 2.5), n=8, L=0.8, W=0.3, pot=0.9)

    # ---- lantern strings on posts: behind and beside the table, never over the ring
    BL, BR, FL, FR = (-5.3, -3.35), (5.3, -3.35), (-4.95, 2.9), (4.95, 2.9)
    post(B, *BL, arm=(0.42, 0.25)); post(B, *BR, arm=(-0.42, 0.25)); post(B, *FL, arm=(0.4, -0.2)); post(B, *FR, arm=(-0.4, -0.2))
    top = lambda p, y=3.02: (p[0], y, p[1])
    ML, MR = (-1.3, 3.0, -3.64), (1.6, 3.0, -3.64)       # masts on the inner awning corners: the gap (wheel view) stays clear
    for m in (ML, MR):
        B.cyl('props', (m[0], 2.4, m[2]), 0.04, 0.62, 'fence', segs=6, r2=0.032)
        sphere(B, 'props', (m[0], 3.05, m[2]), 0.06, 'mustard', segs=6, rings=4)
    lantern_string(B, top(BL), ML, 0.42, spacing=0.66, n=12, phase=0.5)
    lantern_string(B, MR, top(BR), 0.42, spacing=0.66, n=12, phase=0.4)
    lantern_string(B, top(BL), top(FL), 0.5, spacing=0.7, n=12, phase=0.55)
    lantern_string(B, top(BR), top(FR), 0.5, spacing=0.7, n=12, phase=0.55)


def lights(B):
    # Soft warm pool over the table: three bake-only lamps high above it, no fixture (the camera never looks up
    # there; nothing may hang over the ring). They stand for the summed glow of the lantern strings around.
    for x in (-1.3, 0.0, 1.3):
        B.lamp((x, 3.6, 0.0), "#FFF1DE", 45.0, 0.6)
    for pos, watts in LAMP_POS:
        B.lamp(pos, "#FFF1DE", watts, 0.14)
