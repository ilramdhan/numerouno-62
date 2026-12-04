"""Avatar 2D assets (BRIEF 5): palette strip + palette.json, faces atlas (SVG -> PNG -> KTX2),
faces_atlas.json, bot_presets.json. Re-runnable:  .venv/bin/python -I scripts/avatar_textures.py"""
import json, math, shutil, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from PIL import Image
import numpy as np
from brandlib import hex_to_rgb, shift_lch, render_svg, svg_wrap, fmt
from avatar_common import *

AV.mkdir(exist_ok=True); AV_SRC.mkdir(exist_ok=True)


# ------------------------------------------------------------------ palette strip
def pad(lst, n):
    return [lst[i] if i < len(lst) else lst[i % len(lst)] for i in range(n)]


def row_variants():
    """slot -> list of hex per variant (8 for body/hair rows, 4 for top rows)."""
    r = {
        "skin": pad([h for _, h in SKINS], 8), "pants": [PANTS] * 8, "shoe": [SHOE] * 8,
        "hair": pad([h for _, h in HAIRS], 8), "peci": pad(PECI, 8), "hijab": pad(HIJAB, 8),
        "hijab_inner": pad(HIJAB_INNER, 8), "bucket": pad(BUCKET, 8), "bucket_band": pad(BUCKET_BAND, 8),
        "tee_main": [t[1] for t in TEE], "tee_trim": [t[2] for t in TEE],
        "batik_trim": [b[1] for b in BATIK],
        "jacket_main": [j[1] for j in JACKET], "jacket_trim": [j[2] for j in JACKET],
        "jacket_inner": [j[3] for j in JACKET], "ink": [INK] * 8,
        # M4-E1-S04
        "helm": pad(HELM, 8), "helm_trim": pad(HELM_TRIM, 8), "hair_tie": pad(HAIR_TIE, 8),
        "cap": pad(CAP, 8), "cap_brim": pad(CAP_BRIM, 8),
        "jersey_main": [j[1] for j in JERSEY], "jersey_stripe": [j[2] for j in JERSEY], "jersey_trim": [j[3] for j in JERSEY],
        "koko_main": [k[1] for k in KOKO], "koko_trim": [k[2] for k in KOKO],
        "hoodie_main": [h[1] for h in HOODIE], "hoodie_trim": [h[2] for h in HOODIE],
        "glasses": [g[1] for g in GLASSES], "phones_band": [x[1] for x in PHONES], "phones_cup": [x[2] for x in PHONES],
        "towel": [t[1] for t in TOWEL], "towel_stripe": [t[2] for t in TOWEL], "lolli": [l[1] for l in LOLLI],
        "paper": [PAPER] * 8,
        "flair_a": [h for _, h in FLAIR_COLOURS[:8]], "flair_b": [h for _, h in FLAIR_COLOURS[8:]],
    }
    assert set(r) == set(ROWS), set(r) ^ set(ROWS)
    return r


def batik_tile_svg(base, motif, accent):
    """Original geometric motif on a 64-unit tile that repeats: a lattice of wajik diamonds (the
    card medallion shape) with a seed dot, small four-dot clusters between them and short diagonal
    ticks. Inspired by lattice + dot batik structure; not a traditional or sacred pattern."""
    b = [f'<rect width="64" height="64" fill="{base}"/>']
    for cx in (0, 32, 64):
        for cy in (0, 32, 64):
            b.append(f'<path d="M{cx} {cy - 10.5}L{cx + 8} {cy}L{cx} {cy + 10.5}L{cx - 8} {cy}Z" fill="none" stroke="{motif}" stroke-width="2.6" stroke-linejoin="round"/>')
            b.append(f'<circle cx="{cx}" cy="{cy}" r="2.4" fill="{accent}"/>')
    for cx in (16, 48):
        for cy in (16, 48):
            for dx, dy in ((0, -3.6), (3.6, 0), (0, 3.6), (-3.6, 0)):
                b.append(f'<circle cx="{cx + dx}" cy="{cy + dy}" r="1.7" fill="{motif}"/>')
            b.append(f'<circle cx="{cx}" cy="{cy}" r="1.2" fill="{accent}"/>')
    for cx, cy in ((16, 0), (48, 0), (16, 32), (48, 32), (16, 64), (48, 64), (0, 16), (32, 16), (64, 16), (0, 48), (32, 48), (64, 48)):
        b.append(f'<path d="M{cx - 3} {cy + 3}L{cx + 3} {cy - 3}" stroke="{accent}" stroke-width="1.8" stroke-linecap="round"/>')
    return svg_wrap("".join(b), 64, 64)


def build_strip():
    im = np.zeros((STRIP_H, STRIP, 3), np.uint8)
    im[:] = np.round(hex_to_rgb(INK) * 255)          # the 4 spare px under the last row
    rows = row_variants()
    for ri, slot in enumerate(ROWS):
        v = rows[slot]; w = STRIP // len(v)
        for vi, hx in enumerate(v):
            hi, lo = hex_to_rgb(shift_lch(hx, dL=3.5)), hex_to_rgb(shift_lch(hx, dL=-5.0))
            for y in range(ROW_H):
                t = min(1.0, max(0.0, (y - 2.5) / (ROW_H - 5)))
                c = np.array(hi) * (1 - t) + np.array(lo) * t
                im[row_y(slot) + y, vi * w:(vi + 1) * w] = np.clip(np.round(c * (255 if max(hi) <= 1.0 else 1)), 0, 255)
    for i, (_, base, motif, accent) in enumerate(BATIK):
        s = AV_SRC / f"batik_tile_{i}.svg"; s.write_text(batik_tile_svg(base, motif, accent))
        p = AV_SRC / f"batik_tile_{i}.png"; render_svg(s, p, 256, 256)
        t = Image.open(p).convert("RGB").resize((64, 64), Image.LANCZOS)
        im[BATIK_Y0:BATIK_Y0 + 64, i * 64:(i + 1) * 64] = np.asarray(t)
    Image.fromarray(im, "RGB").save(AV / "palette_strip.png", optimize=True)

    def offs(n, step):
        return [round(i * step, 6) for i in range(n)]
    pj = {
        "meta": {"generated_by": "scripts/avatar_textures.py", "texture": "avatars/palette_strip.png", "size": STRIP, "width": STRIP, "height": STRIP_H,
                 "colour_space": "sRGB", "filter": "LinearFilter, generateMipmaps = false, ClampToEdge (cells are 12 px tall: mips would bleed)",
                 "mechanism": "Meshes carry TEXCOORD_0 in variant 0 of every slot row. Pick a variant by adding uOffset to U "
                              "(three.js: a cloned material whose map is a clone of the texture with offset.x = uOffset, or one "
                              "shader uniform / instanced attribute). One offset per mesh: body = skin, hair mesh = hair/headwear, top mesh = colourway, "
                              "accessory mesh = accessory variant (step 1/4, like tops). Table flair (material avatar_flair) is never offset.",
                 "layout": "256 wide x 512 tall. Rows 0-15 (the M1 slots) at y = row * 12; batik tiles at y 192-256; rows 16+ at y = 256 + (row - 16) * 12. "
                           "The width is unchanged from M1, so every M1 uOffset is unchanged; V is baked into the glbs.",
                 "row_height_px": ROW_H, "rows": ROWS, "row_y_px": {r: row_y(r) for r in ROWS},
                 "batik_tiles_px": {"y": BATIK_Y0, "size": 64, "count": 4}},
        "skin": [{"id": n, "hex": h, "uOffset": o} for (n, h), o in zip(SKINS, offs(6, BODY_STEP))],
        "hair": {
            "note": "slick, hijab, curly and ponytail are one primitive (material avatar_palette). hair_peci, hair_bucket, hair_helm_ojek and hair_cap have two primitives: the headwear "
                    "(material avatar_palette, offsets below) and the hair under it (material avatar_hair, offsets = hair.underHair), so the two are chosen independently.",
            "underHair": [{"id": n, "hair": h, "uOffset": o, "material": "avatar_hair"} for (n, h), o in zip(HAIRS, offs(6, BODY_STEP))],
            "slick": [{"id": n, "hair": h, "uOffset": o} for (n, h), o in zip(HAIRS, offs(6, BODY_STEP))],
            "peci": [{"id": f"peci_{i}", "peci": PECI[i], "uOffset": o} for i, o in enumerate(offs(6, BODY_STEP))],
            "hijab": [{"id": f"hijab_{i}", "hijab": HIJAB[i], "inner": HIJAB_INNER[i], "uOffset": o} for i, o in enumerate(offs(6, BODY_STEP))],
            "bucket": [{"id": f"bucket_{i}", "hat": BUCKET[i], "band": BUCKET_BAND[i], "uOffset": o} for i, o in enumerate(offs(6, BODY_STEP))],
            "helm_ojek": [{"id": f"helm_{i}", "shell": HELM[i], "stripe": HELM_TRIM[i], "visor": INK, "uOffset": o} for i, o in enumerate(offs(6, BODY_STEP))],
            "curly": [{"id": n, "hair": h, "uOffset": o} for (n, h), o in zip(HAIRS, offs(6, BODY_STEP))],
            "ponytail": [{"id": n, "hair": h, "tie": HAIR_TIE[i], "uOffset": o} for i, ((n, h), o) in enumerate(zip(HAIRS, offs(6, BODY_STEP)))],
            "cap": [{"id": f"cap_{i}", "cap": CAP[i], "brim": CAP_BRIM[i], "uOffset": o} for i, o in enumerate(offs(6, BODY_STEP))],
            "withUnderHair": UNDER_HAIR,
        },
        "tops": {
            "tee": [{"id": n, "main": m, "trim": t, "uOffset": o} for (n, m, t), o in zip(TEE, offs(4, TOP_STEP))],
            "batik": [{"id": n, "base": b, "motif": m, "accent": a, "uOffset": o} for (n, b, m, a), o in zip(BATIK, offs(4, TOP_STEP))],
            "jacket": [{"id": n, "main": m, "trim": t, "inner": i, "uOffset": o} for (n, m, t, i), o in zip(JACKET, offs(4, TOP_STEP))],
            "jersey": [{"id": n, "main": m, "stripe": s_, "trim": t, "uOffset": o} for (n, m, s_, t), o in zip(JERSEY, offs(4, TOP_STEP))],
            "koko": [{"id": n, "main": m, "trim": t, "uOffset": o} for (n, m, t), o in zip(KOKO, offs(4, TOP_STEP))],
            "hoodie": [{"id": n, "main": m, "trim": t, "uOffset": o} for (n, m, t), o in zip(HOODIE, offs(4, TOP_STEP))],
        },
        "accessories": {
            "note": "One primitive each, material avatar_palette (the same strip, so the game's attach + no-mips path works unchanged), skinned to the "
                    "shared 18 joints. Variant = uOffset, step 1/4. 'none' has no mesh. incompatibleHair lists hair kinds that clip.",
            "kinds": ["none"] + ACC_KINDS,
            "none": {"mesh": None},
            "glasses": {"mesh": "avatars/acc_glasses.glb", "bone": "head", "incompatibleHair": ACC_INCOMPAT.get("glasses", []),
                        "variants": [{"id": n, "frame": h, "uOffset": o} for (n, h), o in zip(GLASSES, offs(4, TOP_STEP))]},
            "headphones": {"mesh": "avatars/acc_headphones.glb", "bone": "head", "incompatibleHair": ACC_INCOMPAT.get("headphones", []),
                           "variants": [{"id": n, "band": b, "pads": c, "uOffset": o} for (n, b, c), o in zip(PHONES, offs(4, TOP_STEP))]},
            "towel_shoulder": {"mesh": "avatars/acc_towel_shoulder.glb", "bone": "spine2", "incompatibleHair": ACC_INCOMPAT.get("towel_shoulder", []),
                               "variants": [{"id": n, "cloth": c, "stripe": s_, "uOffset": o} for (n, c, s_), o in zip(TOWEL, offs(4, TOP_STEP))]},
            "lollipop": {"mesh": "avatars/acc_lollipop.glb", "bone": "head", "incompatibleHair": ACC_INCOMPAT.get("lollipop", []),
                         "variants": [{"id": n, "candy": h, "stick": PAPER, "uOffset": o} for (n, h), o in zip(LOLLI, offs(4, TOP_STEP))]},
        },
        "incompatible": [{"accessory": a, "hair": h} for a, hs in ACC_INCOMPAT.items() for h in hs],
        "flair": {
            "note": "Static table props: 4 unskinned meshes in ONE file sharing ONE material (avatar_flair, the same strip texture, never offset) "
                    "so the game can merge or instance them: no draw call per seat. Mesh origin = contact point on the table top, front = +Z.",
            "mesh": "avatars/flair.glb", "material": "avatar_flair", "kinds": FLAIR_KINDS,
            "nodes": {k: f"flair_{k}" for k in FLAIR_KINDS},
            "placement": "table top y = 0.75 m; suggested anchor in the seat's local frame: 0.30 m to the avatar's right, 0.16 m inside the table edge",
            "colours": {n: h for n, h in FLAIR_COLOURS},
        },
        "fixed": {"pants": PANTS, "shoe": SHOE, "ink": INK},
    }
    (AV / "palette.json").write_text(json.dumps(pj, indent=2) + "\n")


# ------------------------------------------------------------------ faces
BLUSH, TEAR, RED, TONGUE = "#E8836F", "#8FC4EA", "#D84436", "#E8705F"
EL, ER, EY, MY = 82, 174, 112, 180       # eye x left / right, eye y, mouth y in the 256 cell


class Face:
    """Collects shapes; every ink shape is drawn twice: a paper halo underneath (so features read on
    the darkest skin) and the ink on top."""
    def __init__(self):
        self.under, self.halo, self.ink, self.over = [], [], [], []

    def line(self, d, w=9, col=INK):
        self.halo.append(f'<path d="{d}" fill="none" stroke="{PAPER}" stroke-width="{w + 9}" stroke-linecap="round" stroke-linejoin="round"/>')
        self.ink.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>')

    def fill(self, d, col=INK, w=0):
        self.halo.append(f'<path d="{d}" fill="{PAPER}" stroke="{PAPER}" stroke-width="{w + 9}" stroke-linejoin="round"/>')
        self.ink.append(f'<path d="{d}" fill="{col}"' + (f' stroke="{INK}" stroke-width="{w}" stroke-linejoin="round"' if w else "") + "/>")

    def top(self, d, col, w=0, stroke=INK):
        self.over.append(f'<path d="{d}" fill="{col}"' + (f' stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"' if w else "") + "/>")

    def blush(self, k=1.0, dy=0):
        for x in (52, 204):
            self.under.append(f'<ellipse cx="{x}" cy="{152 + dy}" rx="{20 * k:.1f}" ry="{12 * k:.1f}" fill="{BLUSH}" opacity="0.55"/>')

    def svg(self, ox, oy):
        halo = f'<g opacity="0.7">{"".join(self.halo)}</g>'
        k = 1.12        # features scaled up about the face centre
        return (f'<g transform="translate({ox} {oy})"><g transform="translate({128 * (1 - k):.2f} {138 * (1 - k):.2f}) scale({k})">'
                f'{"".join(self.under)}{halo}{"".join(self.ink)}{"".join(self.over)}</g></g>')


def ell(cx, cy, rx, ry):
    return f"M{cx - rx} {cy}a{rx} {ry} 0 1 0 {2 * rx} 0a{rx} {ry} 0 1 0 {-2 * rx} 0Z"


def eye(f, cx, rx=17, ry=24, cy=EY, look=(0, 0)):
    f.fill(ell(cx, cy, rx, ry))
    f.top(ell(cx - 5 + look[0], cy - 9 + look[1], 6, 7), PAPER)


def eyes(f, **k):
    eye(f, EL, **k); eye(f, ER, **k)


def arc_eye(f, cx, up=True, w=26, cy=EY, h=16):
    s = -1 if up else 1
    f.line(f"M{cx - w} {cy - s * h * 0.3}Q{cx} {cy + s * h * 1.5 - (0 if up else 0)} {cx + w} {cy - s * h * 0.3}", 10)


def brow(f, cx, tilt=0.0, y=72, w=24, lift=0):
    """tilt > 0: inner end lower (angry). cx side decides which end is inner."""
    inner = 1 if cx < 128 else -1
    x0, x1 = cx - w, cx + w
    y0 = y - lift + (tilt * 14 if inner < 0 else -tilt * 14)
    y1 = y - lift + (tilt * 14 if inner > 0 else -tilt * 14)
    f.line(f"M{x0} {y0}L{x1} {y1}", 10)


def smile(f, w=30, d=16, y=MY, cx=128):
    f.line(f"M{cx - w} {y - d * 0.4}Q{cx} {y + d * 1.4} {cx + w} {y - d * 0.4}", 9)


def open_mouth(f, w=40, h=38, y=MY - 8, teeth=True, tongue=True, cx=128, flat_top=True):
    if flat_top:      # D shape: flat top, round bottom
        d = f"M{cx - w} {y}L{cx + w} {y}Q{cx + w} {y + h} {cx} {y + h}Q{cx - w} {y + h} {cx - w} {y}Z"
    else:
        d = ell(cx, y + h / 2, w, h / 2)
    f.fill(d, "#5A2B2E", 8)
    cid = f"c{len(f.over)}_{int(cx)}_{int(y)}_{int(w)}_{int(h)}"
    inner = ""
    if tongue:
        inner += f'<ellipse cx="{cx}" cy="{y + h}" rx="{w * 0.62:.1f}" ry="{h * 0.42:.1f}" fill="{TONGUE}"/>'
    if teeth and flat_top:
        inner += f'<rect x="{cx - w}" y="{y}" width="{2 * w}" height="{h * 0.3:.1f}" fill="{PAPER}"/>'
    f.over.append(f'<clipPath id="{cid}"><path d="{d}"/></clipPath><g clip-path="url(#{cid})">{inner}</g>'
                  f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>')


def drop(f, x, y, s=1.0, col=TEAR):
    f.top(f"M{x} {y - 20 * s}C{x + 4 * s} {y - 8 * s} {x + 12 * s} {y - 2 * s} {x + 12 * s} {y + 8 * s}A{12 * s} {12 * s} 0 1 1 {x - 12 * s} {y + 8 * s}C{x - 12 * s} {y - 2 * s} {x - 4 * s} {y - 8 * s} {x} {y - 20 * s}Z", col, 5)


def heart(cx, cy, s):
    return (f"M{cx} {cy + 22 * s}C{cx - 34 * s} {cy - 2 * s} {cx - 24 * s} {cy - 30 * s} {cx} {cy - 12 * s}"
            f"C{cx + 24 * s} {cy - 30 * s} {cx + 34 * s} {cy - 2 * s} {cx} {cy + 22 * s}Z")


def spiral(cx, cy, r=22, turns=2.1):
    pts = []
    for i in range(41):
        t = i / 40; a = t * turns * 2 * math.pi; rr = r * (0.12 + 0.88 * t)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts)


def star(cx, cy, r, n=4, k=0.42, rot=0.0):
    pts = []
    for i in range(2 * n):
        a = rot + math.pi * i / n - math.pi / 2; rr = r if i % 2 == 0 else r * k
        pts.append(f"{cx + rr * math.cos(a):.1f} {cy + rr * math.sin(a):.1f}")
    return "M" + "L".join(pts) + "Z"


def face(name):
    f = Face()
    if name == "neutral":
        f.blush(); eyes(f); smile(f)
    elif name == "blink":
        f.blush(); arc_eye(f, EL, up=False, h=9); arc_eye(f, ER, up=False, h=9); smile(f)
    elif name == "grin":
        f.blush(); eyes(f); open_mouth(f, 44, 40, tongue=True)
    elif name == "smug":
        for cx in (EL, ER):
            f.fill(f"M{cx - 19} {EY - 2}L{cx + 19} {EY - 2}Q{cx + 19} {EY + 24} {cx} {EY + 24}Q{cx - 19} {EY + 24} {cx - 19} {EY - 2}Z")
            f.top(ell(cx + 6, EY + 7, 5, 5), PAPER)
            f.line(f"M{cx - 24} {EY - 4}L{cx + 24} {EY - 4}", 9)
        brow(f, EL, 0.0, y=74); brow(f, ER, -0.5, y=62)
        f.line(f"M96 {MY + 4}Q132 {MY + 16} 166 {MY - 12}", 9); f.blush(0.8)
    elif name == "shock":
        for cx in (EL, ER):
            f.fill(ell(cx, EY, 25, 29), PAPER, 8); f.top(ell(cx, EY + 2, 8, 10), INK)
        brow(f, EL, -0.4, y=62, lift=4); brow(f, ER, -0.4, y=62, lift=4)
        open_mouth(f, 20, 44, y=MY - 12, flat_top=False, tongue=False)
    elif name == "dizzy":
        f.line(spiral(EL, EY), 7); f.line(spiral(ER, EY, turns=-2.1), 7)
        f.line(f"M88 {MY + 2}q10 -14 20 0t20 0t20 0t20 0", 9)
        f.top(star(206, 62, 15), "#F2C230", 5); f.top(star(40, 84, 11, rot=0.5), "#F2C230", 5)
    elif name == "cry":
        arc_eye(f, EL, up=False, h=12); arc_eye(f, ER, up=False, h=12)
        brow(f, EL, -0.6, y=74); brow(f, ER, -0.6, y=74)
        for cx in (EL, ER):
            f.top(f"M{cx - 12} {EY + 12}L{cx + 12} {EY + 12}L{cx + 15} 226Q{cx} 240 {cx - 15} 226Z", TEAR, 5)
        open_mouth(f, 32, 40, y=MY - 8, teeth=False, flat_top=False, tongue=True)
    elif name == "laugh":
        for cx, s in ((EL, 1), (ER, -1)):
            f.line(f"M{cx - 20 * s} {EY - 17}L{cx + 16 * s} {EY}L{cx - 20 * s} {EY + 17}", 10)
        open_mouth(f, 50, 50, y=MY - 18); f.blush(1.0, -6)
        drop(f, 222, 98, 0.75); drop(f, 34, 98, 0.75)
    elif name == "angry":
        for cx in (EL, ER):
            f.fill(ell(cx, EY + 6, 15, 18)); f.top(ell(cx - 4, EY, 5, 5), PAPER)
        brow(f, EL, 1.1, y=82, w=28); brow(f, ER, 1.1, y=82, w=28)
        d = f"M88 {MY - 6}Q128 {MY - 22} 168 {MY - 6}L164 {MY + 22}Q128 {MY + 10} 92 {MY + 22}Z"
        f.fill(d, PAPER, 8); f.top(f"M90 {MY + 6}Q128 {MY - 8} 166 {MY + 6}M110 {MY - 12}L110 {MY + 14}M128 {MY - 14}L128 {MY + 12}M146 {MY - 12}L146 {MY + 14}", "none", 5)
        f.top("M196 36L206 52M222 46L208 58M226 74L210 68M200 86L204 70", "none", 7, RED)
    elif name == "shout":
        for cx, s in ((EL, 1), (ER, -1)):
            f.line(f"M{cx - 22 * s} {EY - 12}L{cx + 16 * s} {EY + 2}L{cx - 22 * s} {EY + 14}", 10)
        brow(f, EL, 0.7, y=74, w=26); brow(f, ER, 0.7, y=74, w=26)
        open_mouth(f, 52, 70, y=MY - 34)
    elif name == "sweat":
        eyes(f, rx=15, ry=20); brow(f, EL, -0.5, y=70); brow(f, ER, -0.5, y=70)
        f.line(f"M96 {MY}q8 -12 16 0t16 0t16 0t16 0", 9); drop(f, 214, 78, 1.25)
    elif name == "sleep":
        arc_eye(f, EL, up=False, h=10); arc_eye(f, ER, up=False, h=10)
        f.fill(ell(128, MY, 11, 13), "#5A2B2E", 7); f.blush()
        f.line("M176 62L200 62L176 88L200 88", 8); f.line("M208 26L226 26L208 46L226 46", 7)
    elif name == "sulk":
        for cx in (EL, ER):
            f.fill(f"M{cx - 18} {EY}L{cx + 18} {EY}Q{cx + 18} {EY + 24} {cx} {EY + 24}Q{cx - 18} {EY + 24} {cx - 18} {EY}Z")
            f.top(ell(cx + 8, EY + 9, 5, 5), PAPER)
        brow(f, EL, 0.5, y=84); brow(f, ER, 0.5, y=84)
        f.line(f"M100 {MY + 10}Q128 {MY - 12} 156 {MY + 10}", 9); f.blush(1.25, 6)
    elif name == "determined":
        eyes(f, ry=21, cy=EY + 4); brow(f, EL, 0.75, y=76, w=27); brow(f, ER, 0.75, y=76, w=27)
        f.line(f"M100 {MY - 2}Q130 {MY + 10} 160 {MY - 8}", 10)
        f.top(star(216, 50, 17), "#F2C230", 5)
    elif name == "wink":
        f.blush(); eye(f, EL); f.line(f"M{ER + 20} {EY - 15}L{ER - 14} {EY}L{ER + 20} {EY + 15}", 10)
        open_mouth(f, 34, 30, y=MY - 6, teeth=False)
        f.top(star(222, 74, 14), "#F2C230", 5)
    elif name == "love":
        f.blush(1.1)
        for cx in (EL, ER):
            f.fill(heart(cx, EY, 1.12), RED, 7)
            f.top(ell(cx - 12, EY - 10, 5, 6), PAPER)
        open_mouth(f, 36, 34, y=MY - 6, teeth=False)
        f.top(heart(214, 46, 0.5), RED, 5)
    return f


def build_faces():
    body = "".join(face(n).svg((i % 4) * 256, (i // 4) * 256) for i, n in enumerate(FACES))
    svg = AV_SRC / "faces_atlas.svg"; svg.write_text(svg_wrap(body, 1024, 1024))
    render_svg(svg, AV / "faces_atlas.png", 1024, 1024)
    # readability sheet: every face on every skin at 48 px and one row at 128 px
    cell = Image.open(AV / "faces_atlas.png").convert("RGBA")
    sheet = Image.new("RGB", (16 * 56 + 8, 6 * 56 + 8 + 2 * 136), PAPER)
    for si, (_, hx) in enumerate(SKINS):
        for i in range(16):
            c = cell.crop(((i % 4) * 256, (i // 4) * 256, (i % 4) * 256 + 256, (i // 4) * 256 + 256)).resize((48, 48), Image.LANCZOS)
            bg = Image.new("RGBA", (48, 48), hx); bg.alpha_composite(c)
            sheet.paste(bg.convert("RGB"), (8 + i * 56, 8 + si * 56))
    for r, hx in enumerate((SKINS[1][1], SKINS[5][1])):
        for i in range(8):
            for half in range(2):
                k = i + half * 8
                c = cell.crop(((k % 4) * 256, (k // 4) * 256, (k % 4) * 256 + 256, (k // 4) * 256 + 256)).resize((52, 52), Image.LANCZOS)
                bg = Image.new("RGBA", (52, 52), hx); bg.alpha_composite(c)
                sheet.paste(bg.convert("RGB"), (8 + k * 56, 6 * 56 + 12 + r * 136 + 0))
    big = Image.new("RGB", (8 * 136 + 8, 2 * 136 + 8), PAPER)
    for i in range(16):
        c = cell.crop(((i % 4) * 256, (i // 4) * 256, (i % 4) * 256 + 256, (i // 4) * 256 + 256)).resize((128, 128), Image.LANCZOS)
        bg = Image.new("RGBA", (128, 128), SKINS[(i * 5) % 6][1]); bg.alpha_composite(c)
        big.paste(bg.convert("RGB"), (8 + (i % 8) * 136, 8 + (i // 8) * 136))
    out = Image.new("RGB", (max(sheet.width, big.width), 6 * 56 + 16 + big.height), PAPER)
    out.paste(sheet.crop((0, 0, sheet.width, 6 * 56 + 8)), (0, 0)); out.paste(big, (0, 6 * 56 + 16))
    out.save(PREVIEW / "avatars_faces.png")
    fj = {"texture": "avatars/faces_atlas.png", "ktx2": "avatars/faces_atlas.ktx2", "size": 1024, "grid": [4, 4], "cell_px": 256,
          "alpha": "straight; use alphaTest 0.5 or blending", "order": "row-major from the top-left",
          "mechanism": "The face plane's TEXCOORD_0 covers cell 0 (neutral). Show face i by offsetting UV by (col * 0.25, row * 0.25) "
                       "in glTF UV space (three.js, flipY = false: map.offset.set(col / 4, row / 4)). The plane is skinned 100 % to bone 'face', "
                       "so the game may also nudge / squash that bone.",
          "faces": [{"id": n, "index": i, "col": i % 4, "row": i // 4, "uvOffset": [(i % 4) * 0.25, (i // 4) * 0.25]} for i, n in enumerate(FACES)]}
    (AV / "faces_atlas.json").write_text(json.dumps(fj, indent=2) + "\n")
    exe = shutil.which("basisu") or "/opt/homebrew/bin/basisu"
    r = subprocess.run([exe, "-ktx2", "-uastc", "-uastc_level", "2", "-mipmap", "-mip_clamp", str(AV / "faces_atlas.png"), "-output_file", str(AV / "faces_atlas.ktx2")], capture_output=True, text=True)
    print("basisu faces:", r.returncode, (AV / "faces_atlas.ktx2").stat().st_size if (AV / "faces_atlas.ktx2").exists() else "MISSING")


# ------------------------------------------------------------------ bots
def build_bots():
    B = [  # name, skin, hair kind, hair / headwear variant, top kind, colourway, hair colour under headwear, accessory, its variant, flair
        ("Mas Bejo", 2, "curly", 0, "batik", 0, None, "towel_shoulder", 0, "kopi"),
        ("Mbak Sari", 1, "hijab", 0, "tee", 2, None, "glasses", 0, "teh"),
        ("Bang Ucok", 4, "helm_ojek", 0, "jacket", 2, 0, "none", 0, "kopi"),
        ("Kak Dewi", 0, "ponytail", 2, "hoodie", 1, None, "headphones", 1, "es_jeruk"),
        ("Pak Jaya", 3, "peci", 3, "koko", 0, 3, "glasses", 1, "teh"),
        ("Dek Tole", 2, "cap", 0, "jersey", 1, 1, "lollipop", 0, "es_jeruk"),
        ("Teh Rina", 1, "slick", 4, "jacket", 3, None, "none", 0, "es_jeruk"),
        ("Cak Budi", 5, "bucket", 1, "tee", 3, 0, "none", 0, "gorengan"),
        ("Bu Tini", 3, "hijab", 2, "batik", 3, None, "none", 0, "gorengan"),
        ("Bli Wayan", 4, "slick", 1, "jersey", 0, None, "headphones", 2, "kopi")]
    TOPS = {"tee": TEE, "batik": BATIK, "jacket": JACKET, "jersey": JERSEY, "koko": KOKO, "hoodie": HOODIE}
    out = []
    for name, skin, hair, hv, top, cw, hc, acc, av, flair in B:
        assert hair in HAIR_KINDS and top in TOP_KINDS and flair in FLAIR_KINDS and (acc == "none" or acc in ACC_KINDS)
        assert (hc is not None) == (hair in UNDER_HAIR), name
        assert hair not in ACC_INCOMPAT.get(acc, []), name
        cwname = TOPS[top][cw][0]
        out.append({"name": name, "skin": SKINS[skin][0], "skinIndex": skin, "skinUOffset": skin * BODY_STEP,
                    "hair": hair, "hairMesh": f"avatars/hair_{hair}.glb", "hairVariant": hv, "hairUOffset": hv * BODY_STEP,
                    "underHairVariant": hc, "underHairUOffset": None if hc is None else hc * BODY_STEP,
                    "top": top, "topMesh": f"avatars/top_{top}.glb", "colourway": cwname, "colourwayIndex": cw, "topUOffset": cw * TOP_STEP,
                    "acc": acc, "accMesh": None if acc == "none" else f"avatars/acc_{acc}.glb", "accVariant": av, "accUOffset": av * TOP_STEP,
                    "flair": flair, "flairMesh": "avatars/flair.glb", "flairNode": f"flair_{flair}"})
    (AV / "bot_presets.json").write_text(json.dumps({"note": "Friendly everyday Indonesian forms of address + common given names; no real people.", "bots": out}, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    build_strip(); build_faces(); build_bots()
    print("avatar textures done")
