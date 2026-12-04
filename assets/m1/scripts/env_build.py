"""Builds the arena geometry, bakes vertex AO and the raw lightmap passes, exports glbs.
Run: blender -b -P scripts/env_build.py      (after env_textures.py; then env_lightmap.py)
Env: ENV_SAMPLES (default 192) lightmap samples; ENV_STAGE=geo skips the bakes.
ENV_ARENA=pasarmalam|rooftop|posronda builds that arena from scripts/env_arena_<id>.py (default: warung).
Everything is modelled in game space (Y-up, +Z to the local player) and converted on emit."""
import bpy, bmesh, sys, os, math, random
from pathlib import Path
from mathutils import Vector, Matrix, Euler
sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_common import *
import numpy as np

STAGE = os.environ.get("ENV_STAGE", "full")
SAMPLES = int(os.environ.get("ENV_SAMPLES", "192"))
rnd = random.Random(62)
pi, cos, sin, rad = math.pi, math.cos, math.sin, math.radians


def g2b(p):
    return Vector((p[0], -p[2], p[1]))


class Acc:
    def __init__(s):
        s.v, s.f, s.uv, s.sm, s.lm, s.mat = [], [], [], [], [], []


G = {}
XF = [Matrix.Identity(4)]


class xform:
    """Local frame for a prop: position (game), yaw about the vertical, uniform scale."""
    def __init__(s, pos, yaw=0.0, scale=1.0):
        s.m = Matrix.Translation(g2b(pos)) @ Matrix.Rotation(rad(yaw), 4, 'Z') @ Matrix.Scale(scale, 4)

    def __enter__(s):
        XF.append(XF[-1] @ s.m)

    def __exit__(s, *a):
        XF.pop()


def emit(group, verts, faces, colors=None, uvs=None, smooth=False, lm=0, grad=(0.0, 1.0), mat=0):
    """verts: Blender-space local points; faces: index lists; colors: palette name(s) or uvs per face."""
    a = G.setdefault(group, Acc()); base = len(a.v); m = XF[-1]
    wv = [m @ Vector(v) for v in verts]
    a.v += wv
    zs = [v.z for v in wv]; z0, z1 = min(zs), max(zs); dz = z1 - z0
    for i, f in enumerate(faces):
        a.f.append([base + k for k in f])
        if uvs is not None:
            a.uv.append(list(uvs[i]))
        else:
            c = colors if isinstance(colors, str) else colors[i]
            a.uv.append([pal_uv(c, (grad[0] + grad[1]) / 2 if dz < 1e-4 else grad[0] + (grad[1] - grad[0]) * (wv[k].z - z0) / dz) for k in f])
        a.sm.append(smooth if isinstance(smooth, bool) else smooth[i]); a.lm.append(lm); a.mat.append(mat)


def box(group, c, size, color, bevel=0.0, yaw=0.0, rot=None, taper=1.0, **kw):
    """Box centred at c, size (x, height, z). taper < 1 narrows the bottom."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        t = v.co.z + 0.5
        v.co.x *= sx; v.co.y *= sz; v.co.z *= sy
        if taper != 1.0:
            k = taper + (1 - taper) * t; v.co.x *= k; v.co.y *= k
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
    M = Matrix.Translation(g2b(c)) @ Matrix.Rotation(rad(yaw), 4, 'Z')
    if rot:
        M = M @ Euler([rad(r) for r in rot]).to_matrix().to_4x4()
    bm.verts.index_update()
    verts = [M @ v.co for v in bm.verts]; faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    emit(group, verts, faces, color, **kw)


def cyl(group, base, r, h, color, segs=10, r2=None, axis='y', cap_color=None, yaw=0.0, **kw):
    """Cylinder/cone. axis 'y': base at `base`; 'x'/'z': centred on `base`, lying down."""
    r2 = r if r2 is None else r2
    zoff = 0.0 if axis == 'y' else -h / 2
    verts = [Vector((rr * cos(2 * pi * i / segs), rr * sin(2 * pi * i / segs), z + zoff)) for rr, z in ((r, 0), (r2, h)) for i in range(segs)]
    faces = [[i, (i + 1) % segs, segs + (i + 1) % segs, segs + i] for i in range(segs)]
    faces += [list(range(segs - 1, -1, -1)), list(range(segs, 2 * segs))]
    A = {'y': Matrix.Identity(4), 'x': Matrix.Rotation(pi / 2, 4, 'Y'), 'z': Matrix.Rotation(pi / 2, 4, 'X')}[axis]
    M = Matrix.Translation(g2b(base)) @ Matrix.Rotation(rad(yaw), 4, 'Z') @ A
    emit(group, [M @ v for v in verts], faces, [color] * segs + [cap_color or color] * 2, smooth=[True] * segs + [False, False], **kw)


def lathe(group, base, profile, colors, segs=10, scale=1.0, top_color=None, yaw=0.0, squash=(1, 1), **kw):
    """Revolve profile [(radius, y)] bottom to top. colors: one name or one per band."""
    verts, ring = [], []
    for r, y in profile:
        if r <= 1e-6:
            ring.append((len(verts), 1)); verts.append(Vector((0, 0, y * scale)))
        else:
            ring.append((len(verts), segs))
            verts += [Vector((r * scale * squash[0] * cos(2 * pi * i / segs), r * scale * squash[1] * sin(2 * pi * i / segs), y * scale)) for i in range(segs)]
    faces, cols, sm = [], [], []
    for j in range(len(profile) - 1):
        (a, na), (b, nb) = ring[j], ring[j + 1]
        c = colors if isinstance(colors, str) else colors[j]
        for i in range(segs):
            i2 = (i + 1) % segs
            if na == 1 and nb == 1:
                continue
            f = [a, b + i2, b + i] if na == 1 else ([a + i, a + i2, b] if nb == 1 else [a + i, a + i2, b + i2, b + i])
            faces.append(f); cols.append(c); sm.append(True)
    if ring[0][1] > 1:
        faces.append(list(range(ring[0][0] + segs - 1, ring[0][0] - 1, -1))); cols.append(colors if isinstance(colors, str) else colors[0]); sm.append(False)
    if ring[-1][1] > 1:
        faces.append(list(range(ring[-1][0], ring[-1][0] + segs))); cols.append(top_color or (colors if isinstance(colors, str) else colors[-1])); sm.append(False)
    M = Matrix.Translation(g2b(base)) @ Matrix.Rotation(rad(yaw), 4, 'Z')
    emit(group, [M @ v for v in verts], faces, cols, smooth=sm, **kw)


def poly(group, pts, color=None, region=None, facing=(0, 0, 1), uvl=None, **kw):
    """Flat polygon from game-space points; winding is fixed so the normal follows `facing`.
    region: atlas region name or (u0, v0, u1, v1) mapped to a quad given as bl, br, tr, tl."""
    P = [g2b(p) for p in pts]
    n = Vector((0, 0, 0))
    for i in range(len(P)):
        n += (P[i] - P[0]).cross(P[(i + 1) % len(P)] - P[0])
    idx = list(range(len(P)))
    if region is not None:
        u0, v0, u1, v1 = region_uv(region) if isinstance(region, str) else region
        uvl = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    if n.dot(g2b(facing)) < 0:
        idx = idx[::-1]
    emit(group, P, [idx], color, uvs=[[uvl[k] for k in idx]] if uvl else None, **kw)


def tube(group, pts, r, color, sides=3, **kw):
    P = [g2b(p) for p in pts]; verts, faces = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        s = t.cross(Vector((0, 0, 1))); s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0))
        u = t.cross(s)
        verts += [p + s * cos(2 * pi * k / sides) * r + u * sin(2 * pi * k / sides) * r for k in range(sides)]
    for i in range(len(P) - 1):
        for k in range(sides):
            faces.append([i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k])
    f = faces[0]; nrm = (verts[f[1]] - verts[f[0]]).cross(verts[f[3]] - verts[f[0]])
    if nrm.dot((verts[f[0]] + verts[f[1]]) / 2 - P[0]) < 0:
        faces = [x[::-1] for x in faces]
    emit(group, verts, faces, color, smooth=True, **kw)


def caten(p0, p1, sag, n=12):
    return [tuple(p0[k] + (p1[k] - p0[k]) * t - (sag * sin(pi * t) if k == 1 else 0) for k in range(3)) for t in [i / n for i in range(n + 1)]]


# =============================================================================== scene
def build_ground():
    x0, z0, x1, z1 = GROUND_RECT
    bands = [(z0, -8.3, 'ground_far'), (-8.3, -5.75, 'street'), (-5.75, z1, 'ground'), (z1, 11.0, 'ground')]
    xs = [-26, x0] + [x0 + 3 * i for i in range(1, 6)] + [x1, 26]
    for za, zb, c in bands:
        for xa, xb in zip(xs[:-1], xs[1:]):
            poly('ground', [(xa, -0.02, zb), (xb, -0.02, zb), (xb, -0.02, za), (xa, -0.02, za)], c, facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    step, tile = 0.62, 0.59
    for i in range(-10, 11):
        for j in range(-8, 10):
            x, z = i * step, j * step + 0.25
            if (abs(x) / 5.5) ** 3 + (abs(z - 0.3) / 4.5) ** 3 > 1 or (z < -3.35 and -5.9 < x < 1.5):
                continue
            if rnd.random() < 0.03:
                continue
            c = rnd.choices(['tile_a', 'tile_b', 'tile_c'], [0.6, 0.25, 0.15])[0]
            h = tile / 2
            poly('ground', [(x - h, 0, z + h), (x + h, 0, z + h), (x + h, 0, z - h), (x - h, 0, z - h)], c, facing=(0, 1, 0), lm=1, grad=(0.5, 0.5))
    for _ in range(26):                                  # fallen leaves, outside the seat ring
        x, z = rnd.uniform(-6.5, 6.5), rnd.uniform(-3.2, 5.2)
        if in_clear_ring(x, z, 0.15):
            continue
        a = rnd.uniform(0, pi); s = rnd.uniform(0.07, 0.11)
        dx, dz = cos(a) * s, sin(a) * s
        poly('cutout', [(x - dx + dz * .6, 0.006, z - dz - dx * .6), (x + dx + dz * .6, 0.006, z + dz - dx * .6),
                        (x + dx - dz * .6, 0.006, z + dz + dx * .6), (x - dx - dz * .6, 0.006, z - dz + dx * .6)],
             region='leaf_small', facing=(0, 1, 0), lm=1)
    for xa, xb in ((1.6, 26), (-26, -6.2)):              # kerb along the street
        box('props', ((xa + xb) / 2, 0.05, -5.75), (xb - xa, 0.14, 0.26), 'kerb', bevel=0.03)
    box('props', (0, 0.22, -8.75), (52, 0.5, 0.22), 'kerb', bevel=0.04)      # low wall on the far side
    for i in range(8):                                   # woven floor mat at the entrance + sandals
        xa = -0.8 + i * 0.2
        poly('ground', [(xa, 0.004, 4.05), (xa + 0.2, 0.004, 4.05), (xa + 0.2, 0.004, 3.15), (xa, 0.004, 3.15)],
             'coral' if i % 2 else 'awn_cream', facing=(0, 1, 0), lm=1, grad=(0.3, 0.3))
    box('props', (-1.3, 0.018, 3.3), (0.1, 0.03, 0.26), 'cart_blue', bevel=0.012, yaw=14, grad=(0.6, 0.6))
    box('props', (-1.12, 0.018, 3.36), (0.1, 0.03, 0.26), 'cart_blue', bevel=0.012, yaw=-9, grad=(0.6, 0.6))
    # backdrop: hazy kampung roofline, then the pale sky card
    u0, v0, u1, v1 = region_uv('skyline')
    W, Hh, zb = 10.2, 2.0, -9.3
    for k in range(-3, 3):
        ua, ub = (u0, u1) if k % 2 == 0 else (u1, u0)
        poly('props', [(k * W, 0.2, zb), ((k + 1) * W, 0.2, zb), ((k + 1) * W, 0.2 + Hh, zb), (k * W, 0.2 + Hh, zb)],
             region=(ua, v0, ub, v1), facing=(0, 0, 1), lm=3)
    poly('props', [(-26, 0.2 + Hh, zb), (26, 0.2 + Hh, zb), (26, 8.0, zb - 1.5), (-26, 8.0, zb - 1.5)], 'sky', facing=(0, 0, 1), lm=3)


def build_table(g='table'):
    N = 48
    def ring(d, y):
        return [Vector(g2b(((TABLE_A - d) * cos(2 * pi * i / N), y, (TABLE_B - d) * sin(2 * pi * i / N)))) for i in range(N)]
    # felt (material slot 1): centre fan + one ring, UV tiles every 1.1 m
    fv = [Vector(g2b((0, TABLE_Y, 0)))] + ring(1.0, TABLE_Y) + ring(0.10, TABLE_Y)
    ff = [[0, 1 + (i + 1) % N, 1 + i] for i in range(N)] + [[1 + i, 1 + (i + 1) % N, 1 + N + (i + 1) % N, 1 + N + i] for i in range(N)]
    def fuv(f):
        return [(fv[k].x / 1.1, fv[k].y / 1.1) for k in f]
    n0 = (fv[ff[0][1]] - fv[ff[0][0]]).cross(fv[ff[0][2]] - fv[ff[0][0]])
    if n0.z < 0:
        ff = [f[::-1] for f in ff]
    emit(g, fv, ff, uvs=[fuv(f) for f in ff], lm=2, mat=1)
    prof = [(0.10, TABLE_Y, 'table_wood'), (0.08, TABLE_Y + 0.008, 'table_wood'), (0.014, TABLE_Y + 0.008, 'table_wood'),
            (0.0, TABLE_Y - 0.006, 'table_wood'), (0.0, 0.685, 'table_wood_dark'), (0.035, 0.665, 'table_wood_dark')]
    rings = [ring(d, y) for d, y, _ in prof]
    for j in range(len(prof) - 1):
        verts = rings[j] + rings[j + 1]
        faces = [[i, N + i, N + (i + 1) % N, (i + 1) % N] for i in range(N)]
        n0 = (verts[faces[0][1]] - verts[faces[0][0]]).cross(verts[faces[0][3]] - verts[faces[0][0]])
        outward = Vector((1, 0, 0.3))
        if n0.dot(outward) < 0:
            faces = [f[::-1] for f in faces]
        t = (0.85, 0.85) if j < 2 else ((0.2, 0.75) if j == 3 else (0.5, 0.5))
        emit(g, verts, faces, prof[j + 1][2] if j >= 3 else 'table_wood', smooth=(j in (1, 2, 3)), lm=2 if j < 2 else 0, grad=t)
    under = ring(0.035, 0.665)
    emit(g, under, [list(range(N))], 'table_wood_dark', grad=(0.2, 0.2))            # underside (faces down)
    M = 24                                                                          # apron
    ap = [[Vector(g2b(((TABLE_A - 0.42) * cos(2 * pi * i / M), y, (TABLE_B - 0.42) * sin(2 * pi * i / M)))) for i in range(M)] for y in (0.665, 0.56)]
    emit(g, ap[0] + ap[1], [[i, (i + 1) % M, M + (i + 1) % M, M + i] for i in range(M)], 'table_wood_dark', smooth=True, grad=(0.1, 0.6))
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(g, (sx * 1.38, 0.31, sz * 0.80), (0.17, 0.62, 0.17), 'table_leg', bevel=0.03, taper=0.72, rot=(sz * 4, sx * 4, 0), grad=(0.15, 0.85))
        box(g, (sx * 1.38, 0.2, 0), (0.07, 0.08, 1.55), 'table_wood_dark', grad=(0.4, 0.4))
    box(g, (0, 0.2, 0), (2.76, 0.07, 0.08), 'table_wood_dark', grad=(0.4, 0.4))


def build_stool(g='stool'):
    """Chunky plastic warung stool: closed seat slab with a dished top, four solid tapered splayed
    legs, apron with an arch between legs. Seat top y = 0.45, footprint 0.34 m. All quads/tris."""
    S = 16
    def pt(k, r, y, e=5.0):
        a = 2 * pi * k / S; c, s = cos(a), sin(a)
        d = (abs(c) ** e + abs(s) ** e) ** (-1 / e)
        return Vector(g2b((r * d * c, y, r * d * s)))
    rings = [(0.150, 0.385), (0.170, 0.398), (0.170, 0.436), (0.156, 0.450), (0.100, 0.450)]
    verts = [p for r, y in rings for p in (pt(k, r, y) for k in range(S))]
    I = lambda j, k: j * S + (k % S)
    faces = []
    for j in range(len(rings) - 1):
        faces += [[I(j, k), I(j, k + 1), I(j + 1, k + 1), I(j + 1, k)] for k in range(S)]
    c_top = len(verts); verts.append(Vector(g2b((0, 0.441, 0))))
    faces += [[I(4, k), I(4, k + 1), c_top] for k in range(S)]
    c_bot = len(verts); verts.append(Vector(g2b((0, 0.385, 0))))
    faces += [[I(0, k + 1), I(0, k), c_bot] for k in range(S)]
    f = faces[0]; n0 = (verts[f[1]] - verts[f[0]]).cross(verts[f[3]] - verts[f[0]])
    if n0.dot(verts[f[0]]) < 0:
        faces = [x[::-1] for x in faces]
    emit(g, verts, faces, 'white', grad=(0.5, 0.5))
    for sx in (-1, 1):                                   # solid legs (closed frusta)
        for sz in (-1, 1):
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
            for v in bm.verts:
                t = v.co.z + 0.5
                half = 0.038 + (0.056 - 0.038) * t
                cx = (0.132 + (0.104 - 0.132) * t) * sx; cz = (0.132 + (0.104 - 0.132) * t) * sz
                v.co = g2b((cx + (1 if v.co.x > 0 else -1) * half, 0.40 * t, cz + (1 if v.co.y < 0 else -1) * half))
            bm.normal_update()
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.verts.index_update()
            emit(g, [v.co.copy() for v in bm.verts], [[v.index for v in fc.verts] for fc in bm.faces], 'white', grad=(0.5, 0.5))
            bm.free()
    xs = [-0.06, -0.032, 0.0, 0.032, 0.06]; drop = [0.085, 0.045, 0.032, 0.045, 0.085]     # apron with arch
    for q in range(4):
        with xform((0, 0, 0), 90 * q):
            for i in range(4):
                poly(g, [(xs[i], 0.39 - drop[i], 0.147), (xs[i + 1], 0.39 - drop[i + 1], 0.147), (xs[i + 1], 0.39, 0.147), (xs[i], 0.39, 0.147)],
                     'white', facing=(0, 0, 1), grad=(0.5, 0.5))


def jar(pos, lid, s=1.0, fill='kerupuk'):
    lathe('props', pos, [(0.12, 0), (0.15, 0.03), (0.155, 0.17), (0.155, 0.27), (0.11, 0.32), (0.125, 0.325), (0.125, 0.375), (0.04, 0.39), (0.04, 0.42), (0, 0.425)],
          [fill, fill, 'glass', 'glass_hi', lid, lid, lid, lid, lid], segs=10, scale=s, grad=(0.25, 1.0))


def glass(pos, s=1.0):
    lathe('props', pos, [(0.036, 0), (0.045, 0.09), (0.047, 0.125)], ['coffee', 'glass_hi'], segs=8, scale=s, top_color='coffee', grad=(0.3, 1))


def bulbs(pts, spacing=0.5, phase=0.25):
    tube('props', pts, 0.012, 'wire', sides=3, grad=(0.5, 0.5))
    acc_d, nxt = 0.0, phase
    for a, b in zip(pts[:-1], pts[1:]):
        d = math.dist(a, b)
        while nxt <= acc_d + d:
            t = (nxt - acc_d) / d
            p = tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
            cyl('props', (p[0], p[1] - 0.06, p[2]), 0.022, 0.06, 'wire', segs=5, grad=(0.5, 0.5))
            lathe('bulbs', (p[0], p[1] - 0.17, p[2]), [(0, 0), (0.05, 0.022), (0.062, 0.062), (0.035, 0.105), (0.02, 0.115)], 'bulb', segs=7, grad=(0.3, 1.0))
            nxt += spacing
        acc_d += d


def pole(x, z, h=3.0):
    lathe('props', (x, 0, z), [(0.17, 0), (0.19, 0.04), (0.17, 0.26)], 'kerb', segs=9, grad=(0.3, 0.8))
    cyl('props', (x, 0.2, z), 0.05, h - 0.2, 'bamboo', segs=7, r2=0.042)
    for y in (0.9, 1.7, 2.45):
        cyl('props', (x, y, z), 0.057, 0.03, 'wood_light', segs=7, grad=(0.5, 0.5))


def plant(pos, n=9, L=0.9, W=0.34, pot=1.0, lean=(55, 15), group='cutout'):
    with xform(pos):
        if pot:
            lathe('props', (0, 0, 0), [(0.2, 0), (0.24, 0.05), (0.31, 0.42), (0.34, 0.43), (0.34, 0.5), (0.27, 0.5), (0.25, 0.45)],
                  ['terracotta_dark', 'terracotta', 'terracotta', 'terracotta_dark', 'coffee', 'coffee'], segs=10, scale=pot, top_color='coffee', grad=(0.2, 1))
        y0 = 0.46 * pot
        u0, v0, u1, v1 = region_uv('leaf'); vm = (v0 + v1) / 2
        for i in range(n):
            a = 2 * pi * i / n + rnd.uniform(-0.25, 0.25)
            l = L * rnd.uniform(0.75, 1.15); w = W * rnd.uniform(0.85, 1.1) / 2
            e1, e2 = rad(lean[0] + rnd.uniform(-14, 18)), rad(lean[1] + rnd.uniform(-18, 14))
            if i % 3 == 2:
                e1, e2 = rad(78), rad(55)                       # a few upright young leaves
            d = Vector((cos(a), 0, sin(a))); s = Vector((-sin(a), 0, cos(a)))
            p0 = Vector((0, y0, 0)) + d * 0.05
            p1 = p0 + d * (l / 2 * cos(e1)) + Vector((0, l / 2 * sin(e1), 0))
            p2 = p1 + d * (l / 2 * cos(e2)) + Vector((0, l / 2 * sin(e2), 0))
            q = lambda p, k: tuple(p + s * k)
            poly(group, [q(p0, -w * .35), q(p0, w * .35), q(p1, w), q(p1, -w)], region=(u0, v0, u1, vm), facing=(0, 1, 0))
            poly(group, [q(p1, -w), q(p1, w), q(p2, w * .9), q(p2, -w * .9)], region=(u0, vm, u1, v1), facing=(0, 1, 0))


def crate(pos, yaw=0.0, bottles=True):
    with xform(pos, yaw):
        box('props', (0, 0.17, 0), (0.56, 0.34, 0.40), 'crate', bevel=0.03, grad=(0.2, 1))
        box('props', (0, 0.17, 0), (0.575, 0.07, 0.415), 'crate_dark', grad=(0.5, 0.5))
        for sz in (1, -1):
            poly('props', [(-0.2 * sz, 0.21, 0.209 * sz), (0.2 * sz, 0.21, 0.209 * sz), (0.2 * sz, 0.325, 0.209 * sz), (-0.2 * sz, 0.325, 0.209 * sz)],
                 region='crate_label', facing=(0, 0, sz))
        box('props', (0, 0.335, 0), (0.48, 0.02, 0.32), 'crate_dark', grad=(0.3, 0.3))
        if bottles:
            for i in range(4):
                for j in range(3):
                    x, z = -0.18 + i * 0.12, -0.11 + j * 0.11
                    lathe('props', (x, 0.33, z), [(0.036, 0), (0.036, 0.06), (0.016, 0.11), (0.02, 0.115), (0.02, 0.135)], ['bottle', 'bottle', 'cap', 'cap'], segs=6, grad=(0.4, 1))


def build_stall():
    AX0, AX1 = -5.75, 1.25
    box('props', (-2.25, 0.05, -5.0), (7.2, 0.14, 3.2), 'kerb', bevel=0.03, grad=(0.3, 0.8))            # plinth
    box('props', (-2.2, 0.56, -4.12), (5.8, 0.9, 0.72), 'teal_dark', grad=(0.2, 0.8))                   # counter body
    poly('props', [(-5.1, 0.12, -3.755), (0.7, 0.12, -3.755), (0.7, 1.01, -3.755), (-5.1, 1.01, -3.755)], region='planks_teal', facing=(0, 0, 1))
    box('props', (-2.2, 1.04, -4.08), (6.05, 0.07, 0.92), 'wood_light', bevel=0.02, grad=(0.6, 1))      # counter top
    poly('props', [(-2.85, 0.24, -3.745), (-1.55, 0.24, -3.745), (-1.55, 0.97, -3.745), (-2.85, 0.97, -3.745)], region='kopi_sign', facing=(0, 0, 1))
    # back room: plank wall, shelves, side wall
    box('props', (-2.25, 1.55, -6.25), (6.6, 2.9, 1.5), 'cream_shadow', grad=(0.1, 0.8))
    poly('props', [(-5.55, 0.12, -5.49), (1.05, 0.12, -5.49), (1.05, 2.95, -5.49), (-5.55, 2.95, -5.49)], region='planks_wood', facing=(0, 0, 1))
    box('props', (-5.6, 1.5, -4.75), (0.1, 2.8, 1.6), 'teal', grad=(0.2, 0.9))
    for y in (1.5, 2.0):
        box('props', (-2.25, y, -5.32), (6.3, 0.05, 0.32), 'wood_mid', grad=(0.6, 0.6))
        x = -5.2
        while x < 0.7:
            k = rnd.choice(['jar', 'box', 'can', 'box', 'stack'])
            if k == 'jar':
                jar((x, y + 0.025, -5.32), rnd.choice(['lid_red', 'lid_green', 'lid_yellow', 'lid_blue']), 0.75, rnd.choice(['kerupuk', 'kerupuk_orange']))
            elif k == 'box':
                h = rnd.uniform(0.18, 0.3)
                box('props', (x, y + 0.025 + h / 2, -5.32), (rnd.uniform(0.16, 0.26), h, 0.18), rnd.choice(['coral', 'crate', 'teal_light', 'cream', 'cart_blue']), bevel=0.015, grad=(0.3, 1))
            elif k == 'can':
                cyl('props', (x, y + 0.025, -5.32), 0.07, rnd.uniform(0.14, 0.22), rnd.choice(['steel', 'lid_red', 'gold', 'enamel']), segs=8, grad=(0.3, 1))
            else:
                for q in range(3):
                    cyl('props', (x, y + 0.025 + q * 0.045, -5.32), 0.1, 0.035, 'enamel' if q != 1 else 'cart_blue', segs=8, grad=(0.5, 0.9))
            x += rnd.uniform(0.3, 0.46)
    # counter-top life
    for x, lid, s, fill in ((-4.75, 'lid_red', 1.15, 'kerupuk'), (-4.3, 'lid_green', 1.0, 'kerupuk_orange'), (-3.88, 'lid_yellow', 1.1, 'kerupuk'), (0.32, 'lid_blue', 1.15, 'kerupuk_orange')):
        jar((x, 1.075, -4.12 + rnd.uniform(-0.05, 0.05)), lid, s, fill)
    box('props', (-1.05, 1.09, -3.98), (0.66, 0.03, 0.42), 'steel', bevel=0.012, grad=(0.5, 0.9))          # tray of kopi tubruk
    for i, (dx, dz) in enumerate(((-0.2, -0.08), (0.0, -0.1), (0.2, -0.07), (-0.1, 0.09), (0.11, 0.1))):
        glass((-1.05 + dx, 1.105, -3.98 + dz), 1.25)
    lathe('props', (-3.2, 1.075, -4.15), [(0.1, 0), (0.115, 0.02), (0.115, 0.3), (0.085, 0.36), (0.06, 0.37), (0.06, 0.43), (0, 0.45)],
          ['lid_red', 'lid_red', 'coral_dark', 'enamel', 'enamel', 'enamel'], segs=9, grad=(0.3, 1))        # thermos
    box('props', (-3.06, 1.26, -4.15), (0.04, 0.18, 0.03), 'enamel', grad=(0.5, 0.9))
    box('props', (-2.45, 1.11, -4.2), (0.36, 0.07, 0.3), 'soot', bevel=0.02, grad=(0.4, 0.8))               # stove + kettle
    lathe('props', (-2.45, 1.145, -4.2), [(0.1, 0), (0.15, 0.06), (0.14, 0.15), (0.07, 0.2), (0.03, 0.21), (0.03, 0.24), (0, 0.245)], 'steel', segs=9, grad=(0.2, 1))
    box('props', (-2.27, 1.28, -4.2), (0.16, 0.035, 0.035), 'steel', rot=(0, -35, 0), grad=(0.5, 1))
    lathe('props', (-0.3, 1.075, -4.2), [(0.1, 0), (0.2, 0.025), (0.2, 0.04)], 'enamel', segs=10, top_color='kerupuk_orange', grad=(0.5, 1))  # gorengan plate + dome
    for a in range(5):
        lathe('props', (-0.3 + 0.09 * cos(a * 1.26), 1.115, -4.2 + 0.09 * sin(a * 1.26)), [(0, 0), (0.05, 0.02), (0.045, 0.05), (0, 0.065)], 'kerupuk_orange', segs=6, grad=(0.2, 1))
    for q in range(4):
        cyl('props', (-1.8, 1.075 + q * 0.03, -4.3), 0.11, 0.022, 'enamel' if q % 2 == 0 else 'teal_light', segs=9, grad=(0.5, 1))
    # posts, awning, valance
    for x in (AX0 + 0.12, AX1 - 0.12):
        cyl('props', (x, 0.12, -3.5), 0.055, 2.36, 'bamboo', segs=7, r2=0.048)
    yb, yf, zb, zf, n = 2.98, 2.46, -5.35, -3.35, 14
    w = (AX1 - AX0) / n
    row = lambda s: (zb + (zf - zb) * s, yb + (yf - yb) * s - 0.10 * sin(pi * s))
    for i in range(n):
        c = 'awn_cream' if i % 2 == 0 else 'coral'
        xa, xb = AX0 + i * w, AX0 + (i + 1) * w
        for j in range(4):
            (z0, y0), (z1, y1) = row(j / 4), row((j + 1) / 4)
            poly('props', [(xa, y1, z1), (xb, y1, z1), (xb, y0, z0), (xa, y0, z0)], c, facing=(0, 1, 0.2), grad=(0.35 + 0.15 * j, 0.5 + 0.15 * j))
        arc = [(xa + w * (1 - cos(pi * k / 5)) / 2, yf - 0.13 - 0.13 * sin(pi * k / 5), zf + 0.03) for k in range(6)]
        poly('props', [(xb, yf, zf), (xa, yf, zf)] + arc, 'coral_dark' if c == 'coral' else 'cream_shadow', facing=(0, 0.2, 1), grad=(0.3, 0.9))
    box('props', ((AX0 + AX1) / 2, yf - 0.02, zf - 0.02), (AX1 - AX0, 0.045, 0.045), 'wood_dark', grad=(0.5, 0.5))
    # zinc roof behind/above the awning (corrugation = alternating value steps)
    zx0, zx1, pitch = -5.95, 1.45, 0.185
    k = 0; x = zx0
    while x < zx1 - 1e-6:
        xb = min(x + pitch, zx1); up = (k % 2 == 0)
        c = 'rust' if (k // 6) % 5 == 3 else ('zinc' if up else 'zinc_dark')
        ya, ybb = (0.0, 0.035) if up else (0.035, 0.0)
        poly('props', [(x, 3.02 + ya, -5.15), (xb, 3.02 + ybb, -5.15), (xb, 3.5 + ybb, -7.05), (x, 3.5 + ya, -7.05)], c, facing=(0, 1, 0), grad=(0.25, 0.95))
        x = xb; k += 1
    box('props', ((zx0 + zx1) / 2, 2.99, -5.14), (zx1 - zx0, 0.06, 0.05), 'zinc_dark', grad=(0.4, 0.4))
    # hanging sachet strips (renceng)
    u0, v0, u1, v1 = region_uv('sachets')
    for x in (-5.3, -5.08, -4.86, 0.42, 0.64, 0.86):
        yt = 2.18 - rnd.uniform(0, 0.05); h = rnd.choice([0.62, 0.72, 0.52])
        poly('cutout', [(x - 0.085, yt - h, -3.5), (x + 0.085, yt - h, -3.5), (x + 0.085, yt, -3.5), (x - 0.085, yt, -3.5)],
             region=(u0, v1 - (v1 - v0) * h / 0.72, u1, v1), facing=(0, 0, 1))
    tube('props', [(AX0 + 0.12, 2.2, -3.5), (AX1 - 0.12, 2.2, -3.5)], 0.012, 'wire', grad=(0.5, 0.5))
    # bench in front of the counter
    box('props', (-2.9, 0.43, -3.1), (3.3, 0.06, 0.3), 'wood_light', bevel=0.02, grad=(0.6, 1))
    for x in (-4.35, -2.9, -1.45):
        box('props', (x, 0.2, -3.1), (0.08, 0.4, 0.26), 'wood_mid', grad=(0.2, 0.8))


def build_menu():
    cx, z = 2.42, -4.0
    for x in (cx - 0.95, cx + 0.95):
        cyl('props', (x, 0, z - 0.05), 0.05, 2.3, 'wood_dark', segs=7, r2=0.045)
    box('props', (cx, 1.5, z), (2.1, 1.56, 0.07), 'wood_mid', bevel=0.025, grad=(0.3, 1))
    poly('props', [(cx - 0.94, 0.83, z + 0.04), (cx + 0.94, 0.83, z + 0.04), (cx + 0.94, 2.17, z + 0.04), (cx - 0.94, 2.17, z + 0.04)], region='menu', facing=(0, 0, 1))
    box('props', (cx, 0.74, z + 0.07), (1.5, 0.035, 0.1), 'wood_light', grad=(0.7, 0.7))
    box('props', (cx - 0.3, 0.775, z + 0.07), (0.1, 0.03, 0.03), 'enamel', grad=(0.8, 0.8))
    box('props', (cx - 0.12, 0.775, z + 0.08), (0.08, 0.03, 0.03), 'coral', yaw=20, grad=(0.8, 0.8))
    box('props', (cx, 2.36, z + 0.04), (2.3, 0.07, 0.34), 'coral', bevel=0.02, rot=(18, 0, 0), grad=(0.4, 1))


def build_cart(pos, yaw):
    with xform(pos, yaw):
        box('props', (0, 0.72, 0), (1.5, 0.62, 0.82), 'cream', bevel=0.04, grad=(0.3, 1))
        box('props', (0, 0.5, 0), (1.52, 0.2, 0.84), 'cart_blue', grad=(0.3, 0.8))
        poly('props', [(-0.55, 0.62, 0.413), (0.55, 0.62, 0.413), (0.55, 0.98, 0.413), (-0.55, 0.98, 0.413)], region='bakso_sign', facing=(0, 0, 1))
        box('props', (0.1, 1.34, 0), (1.2, 0.6, 0.74), 'glass', bevel=0.03, grad=(0.3, 1))
        box('props', (0.1, 1.34, 0.375), (1.0, 0.44, 0.01), 'glass_hi', grad=(0.4, 1))
        for x in (-0.5, 0.7):
            for zz in (-0.37, 0.37):
                box('props', (x, 1.36, zz), (0.05, 0.68, 0.05), 'cart_blue_dark', grad=(0.3, 0.9))
        box('props', (0.05, 1.74, 0), (1.72, 0.08, 1.0), 'cart_blue', bevel=0.03, grad=(0.5, 1))
        box('props', (0.05, 1.8, 0), (1.5, 0.05, 0.8), 'zinc', bevel=0.02, grad=(0.6, 1))
        lathe('props', (-0.6, 1.03, 0), [(0.2, 0), (0.24, 0.05), (0.24, 0.3), (0.26, 0.32), (0.1, 0.38), (0.03, 0.42), (0, 0.43)], 'steel', segs=9, grad=(0.3, 1))
        for zz in (-0.45, 0.45):
            cyl('props', (-0.35, 0.36, zz), 0.36, 0.07, 'rubber', segs=14, axis='z', grad=(0.2, 0.9))
            cyl('props', (-0.35, 0.36, zz + 0.02 * (1 if zz > 0 else -1)), 0.2, 0.08, 'steel', segs=8, axis='z', grad=(0.4, 0.9))
        box('props', (0.68, 0.2, 0), (0.07, 0.42, 0.07), 'cart_blue_dark', grad=(0.3, 0.8))
        for zz in (-0.3, 0.3):
            tube('props', [(0.7, 0.95, zz), (1.2, 1.02, zz)], 0.022, 'wood_dark', grad=(0.5, 0.5))
        tube('props', [(1.2, 1.02, -0.3), (1.2, 1.02, 0.3)], 0.025, 'wood_dark', grad=(0.5, 0.5))
        for i, bx in enumerate((-0.2, 0.05, 0.3)):                                # bowls on the shelf
            lathe('props', (bx + 0.1, 1.06, 0.12), [(0.05, 0), (0.09, 0.06)], 'enamel', segs=7, top_color='kerupuk', grad=(0.5, 1))


def build_moto(pos, yaw):
    with xform(pos, yaw):
        for x in (-0.62, 0.62):
            cyl('props', (x, 0.3, 0), 0.3, 0.11, 'rubber', segs=12, axis='z', grad=(0.2, 0.9))
            cyl('props', (x, 0.3, 0), 0.15, 0.13, 'metal', segs=8, axis='z', grad=(0.4, 0.9))
        box('props', (0.08, 0.5, 0), (0.95, 0.26, 0.26), 'moto', bevel=0.08, grad=(0.2, 1))
        box('props', (0.42, 0.66, 0), (0.6, 0.2, 0.3), 'moto', bevel=0.07, rot=(0, 0, 0), grad=(0.3, 1))
        box('props', (0.3, 0.8, 0), (0.7, 0.1, 0.27), 'seat', bevel=0.04, grad=(0.4, 1))
        box('props', (-0.48, 0.72, 0), (0.14, 0.72, 0.34), 'moto_dark', bevel=0.05, rot=(0, 18, 0), grad=(0.2, 1))
        box('props', (-0.62, 0.36, 0), (0.3, 0.07, 0.16), 'moto', bevel=0.03, rot=(0, -10, 0), grad=(0.6, 1))
        tube('props', [(-0.56, 1.02, 0), (-0.48, 1.12, 0)], 0.03, 'metal', grad=(0.5, 0.5))
        tube('props', [(-0.5, 1.12, -0.3), (-0.48, 1.14, 0), (-0.5, 1.12, 0.3)], 0.025, 'rubber', grad=(0.5, 0.5))
        lathe('props', (-0.6, 0.98, 0), [(0, 0), (0.08, 0.02), (0.09, 0.08), (0, 0.12)], 'enamel', segs=7, grad=(0.4, 1))
        box('props', (0.78, 0.74, 0), (0.26, 0.04, 0.24), 'metal', grad=(0.6, 0.6))
        box('props', (0.84, 0.86, 0), (0.3, 0.22, 0.28), 'crate', bevel=0.03, grad=(0.3, 1))     # delivery box
        tube('props', [(0.1, 0.3, 0.12), (0.2, 0.0, 0.24)], 0.02, 'metal', grad=(0.5, 0.5))


def build_cat(pos, yaw):
    with xform(pos, yaw):
        lathe('props', (0, 0, 0), [(0, 0), (0.15, 0.02), (0.19, 0.09), (0.13, 0.17), (0, 0.19)], 'kerupuk_orange', segs=9, squash=(1.25, 0.85), grad=(0.2, 1))
        lathe('props', (0.2, 0.04, 0.08), [(0, 0), (0.075, 0.02), (0.09, 0.07), (0.06, 0.13), (0, 0.15)], 'kerupuk_orange', segs=8, grad=(0.4, 1))
        for zz in (0.03, 0.13):
            box('props', (0.21, 0.19, zz), (0.05, 0.07, 0.045), 'kerupuk_orange', taper=1.0, rot=(0, 0, 0), bevel=0.012, grad=(0.6, 1))
        tube('props', [(-0.2, 0.04, -0.05), (-0.22, 0.04, 0.12), (-0.08, 0.04, 0.2), (0.06, 0.04, 0.2)], 0.03, 'kerupuk', sides=4, grad=(0.6, 0.6))


def build_props():
    build_stall(); build_menu()
    build_cart((6.35, 0, -4.5), 24)
    build_moto((4.9, 0, -7.1), 8)
    # left: water jar (gentong), gas cylinders, banana plant, potted plant
    lathe('props', (-4.95, 0, -0.75), [(0.2, 0), (0.33, 0.12), (0.4, 0.4), (0.36, 0.62), (0.26, 0.72), (0.28, 0.76), (0.3, 0.77), (0.3, 0.8)],
          ['terracotta_dark', 'terracotta', 'terracotta', 'terracotta', 'terracotta_dark', 'wood_mid', 'wood_mid'], segs=11, top_color='wood_light', grad=(0.15, 1))
    box('props', (-4.95, 0.83, -0.75), (0.1, 0.05, 0.1), 'wood_dark', bevel=0.015, grad=(0.6, 0.6))
    lathe('props', (-4.55, 0, -1.35), [(0.1, 0), (0.13, 0.02), (0.14, 0.2), (0.16, 0.22), (0.16, 0.26)], ['steel', 'steel', 'cart_blue', 'cart_blue'], segs=9, top_color='cart_blue_dark', grad=(0.3, 1))
    for x, z in ((-6.35, -3.2), (-6.75, -3.45)):
        lathe('props', (x, 0, z), [(0.13, 0), (0.17, 0.04), (0.17, 0.3), (0.12, 0.4), (0.06, 0.43), (0.06, 0.5)], ['lid_green', 'lid_green', 'lid_green', 'leaf_dark', 'steel'], segs=9, grad=(0.25, 1))
    with xform((-7.2, 0, -4.6)):
        cyl('props', (0, 0, 0), 0.15, 1.7, 'leaf_light', segs=8, r2=0.09, grad=(0.2, 0.9))
    plant((-7.2, 1.25, -4.6), n=8, L=1.9, W=0.62, pot=0, lean=(50, -5))
    plant((-4.65, 0, 1.25), n=10, L=1.05, W=0.36, pot=1.15)
    plant((1.72, 0, -3.25), n=8, L=0.7, W=0.26, pot=0.8)
    plant((-6.05, 0, -1.9), n=7, L=0.6, W=0.24, pot=0.65)
    # right: tea crates, bench with the cat, small plant
    crate((4.55, 0, -1.35), 14, bottles=False); crate((4.52, 0.345, -1.33), 6); crate((5.2, 0, -0.95), -24)
    with xform((4.85, 0, 0.55), 78):
        box('props', (0, 0.4, 0), (1.5, 0.06, 0.34), 'wood_light', bevel=0.02, grad=(0.6, 1))
        for x in (-0.6, 0.6):
            box('props', (x, 0.19, 0), (0.07, 0.38, 0.3), 'wood_mid', grad=(0.2, 0.8))
        build_cat((0.25, 0.43, 0), 200)
        glass((-0.35, 0.43, 0.02), 1.3)
    plant((5.3, 0, 1.75), n=8, L=0.75, W=0.28, pot=0.85)
    # poles and string bulbs
    PL, PR, PRF, PLF = (-6.0, -3.15), (4.45, -3.2), (5.25, 2.6), (-5.45, 2.6)
    for x, z in (PL, PR, PRF, PLF):
        pole(x, z, 3.0)
    cyl('props', (1.13, 2.4, -3.5), 0.045, 0.5, 'bamboo', segs=6)
    top = lambda p, y=2.95: (p[0], y, p[1])
    bulbs(caten(top(PL), (1.13, 2.86, -3.5), 0.42, 16), 0.52)
    bulbs(caten((1.13, 2.86, -3.5), top(PR), 0.4, 12), 0.52)
    bulbs(caten(top(PR), top(PRF), 0.45, 14), 0.56)
    bulbs(caten(top(PL), top(PLF), 0.45, 14), 0.56)


def build_gobo():
    """Bake-only leaf canopy: leaves a calm pool of sun on the table, dapples around it."""
    s = Vector(sun_dir()); up = Vector((0, 1, 0))
    right = up.cross(s).normalized(); upv = s.cross(right)
    C = Vector((0, TABLE_Y, 0)) + s * 9.0
    r = random.Random(11)
    for _ in range(1500):
        a, b = r.uniform(-12, 12), r.uniform(-9, 9)
        P = C + right * a + upv * b
        if P.y < 3.4:
            continue
        hit = P - s * ((P.y - TABLE_Y) / s.y)
        e = math.hypot(hit.x / TABLE_A, hit.z / TABLE_B)
        prob = min(1.0, max(0.0, (e - 0.72) / 1.5)) ** 0.8 * 0.6
        h2 = P - s * ((P.y - 2.8) / s.y)
        if -6.4 < h2.x < 1.9 and -7.4 < h2.z < -3.0:
            prob *= 0.12
        if r.random() > prob:
            continue
        rad_ = r.uniform(0.25, 0.6); a0 = r.uniform(0, pi)
        pts = [tuple(P + right * (cos(a0 + k * pi / 3) * rad_ * 1.5) + upv * (sin(a0 + k * pi / 3) * rad_)) for k in range(6)]
        poly('gobo', pts, 'leaf', facing=tuple(s))


LAMPS = []


def lamp(pos, color="#FFD9A0", watts=40.0, radius=0.12):
    """Bake-only point light (game-space pos). Lamps are rendered in their own pass, 'lamp'."""
    ld = bpy.data.lights.new("lamp", 'POINT'); ld.color = hex_lin(color); ld.energy = watts; ld.shadow_soft_size = radius
    ob = bpy.data.objects.new("lamp", ld); bpy.context.scene.collection.objects.link(ob)
    ob.location = g2b(pos); ob.hide_render = True
    LAMPS.append(ob)
    return ob


# =============================================================================== mesh + uv2
def make_object(name, groups):
    verts, faces, uv, sm, lm, mat = [], [], [], [], [], []
    for g in groups:
        a = G.get(g)
        if not a:
            continue
        o = len(verts)
        verts += [tuple(v) for v in a.v]; faces += [[i + o for i in f] for f in a.f]
        uv += a.uv; sm += a.sm; lm += a.lm; mat += a.mat
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    u0 = me.uv_layers.new(name="UVMap"); u1 = me.uv_layers.new(name="UV2")
    flat = [c for f in uv for p in f for c in p]
    u0.data.foreach_set("uv", flat); u1.data.foreach_set("uv", flat)
    me.polygons.foreach_set("use_smooth", sm)
    me.polygons.foreach_set("material_index", mat)
    att = me.attributes.new("lm", 'INT', 'FACE'); att.data.foreach_set("value", lm)
    col = me.color_attributes.new("Col", 'FLOAT_COLOR', 'CORNER')
    col.data.foreach_set("color", [1.0] * (4 * len(me.loops)))
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ground_lm(x, yb):
    x0, z0, x1, z1 = GROUND_RECT; u0, v0, u1, v1 = LM_GROUND; pad = 6 / LM
    z = -yb
    u = min(1, max(0, (x - x0) / (x1 - x0))); v = min(1, max(0, (z1 - z) / (z1 - z0)))
    return u0 + pad + u * (u1 - u0 - 2 * pad), v0 + pad + v * (v1 - v0 - 2 * pad)


def table_lm(x, yb):
    return (10 + (x + TABLE_A) * 100) / LM, (10 + (yb + TABLE_B) * 100) / LM


WHITE_UV = (LM_PROPS[2] - 5 / LM, LM_PROPS[3] - 5 / LM)     # an 8x8 texel block kept white (unlit backdrop, bulbs)


def make_uv2(ob, rect, pad_px=7, white_corner=False):
    """UV2: smart-project faces tagged 0 into `rect`; planar ground (1), planar table top (2), white texel (3)."""
    me = ob.data
    if not me.polygons:
        return
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    me.uv_layers.active = me.uv_layers["UV2"]
    lm = [0] * len(me.polygons); me.attributes["lm"].data.foreach_get("value", lm)
    if any(t == 0 for t in lm):
        bpy.ops.object.mode_set(mode='EDIT')
        bm = bmesh.from_edit_mesh(me); bm.faces.ensure_lookup_table()
        for f in bm.faces:
            f.select_set(lm[f.index] == 0)
        bm.select_flush_mode(); bmesh.update_edit_mesh(me)
        bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=0.006, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
    uvl = me.uv_layers["UV2"].data
    u0, v0, u1, v1 = rect; pad = pad_px / LM
    cut = 12 / LM if white_corner else 0
    for p in me.polygons:
        t = lm[p.index]
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if t == 0:
                u, v = uvl[li].uv
                uvl[li].uv = (u0 + pad + u * (u1 - u0 - 2 * pad - cut), v0 + pad + v * (v1 - v0 - 2 * pad - cut))
            elif t == 1:
                uvl[li].uv = ground_lm(co.x, co.y)
            elif t == 2:
                uvl[li].uv = table_lm(co.x, co.y)
            else:
                uvl[li].uv = WHITE_UV


# =============================================================================== bake
def setup_cycles():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        if os.environ.get("ENV_DEVICE", "CPU") != "GPU":      # Metal bakes hang headless on this machine
            raise RuntimeError("CPU requested")
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print("GPU not available, CPU bake:", e)
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 4
    sc.cycles.diffuse_bounces = 3


def bake_material(name, img_path, bake_img, alpha=False, tile=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); bsdf = nt.nodes.new("ShaderNodeBsdfDiffuse")
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(str(img_path), check_existing=True)
    tex.extension = 'REPEAT' if tile else 'EXTEND'
    nt.links.new(uv.outputs[0], tex.inputs[0]); nt.links.new(tex.outputs[0], bsdf.inputs[0])
    if alpha:
        tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(tex.outputs[1], mix.inputs[0]); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(bsdf.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
    else:
        nt.links.new(bsdf.outputs[0], out.inputs[0])
    bk = nt.nodes.new("ShaderNodeTexImage"); bk.image = bake_img; bk.select = True; nt.nodes.active = bk
    return m


def set_world(mode):
    w = bpy.context.scene.world or bpy.data.worlds.new("W"); bpy.context.scene.world = w
    w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld"); bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs[0], out.inputs[0])
    if mode == 'sky':                      # hemisphere fill: sky above, ground bounce from below (warung: cream / warm sand)
        tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        mp = nt.nodes.new("ShaderNodeMapRange"); mp.inputs[1].default_value = -0.35; mp.inputs[2].default_value = 0.45
        mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = tuple(SKY_BOTTOM) + (1,); mix.inputs[7].default_value = tuple(SKY_TOP) + (1,)
        nt.links.new(tc.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs[2], mp.inputs[0])
        nt.links.new(mp.outputs[0], mix.inputs[0]); nt.links.new(mix.outputs[2], bg.inputs[0])
        bg.inputs[1].default_value = 1.0
    else:
        bg.inputs[0].default_value = (0, 0, 0, 1); bg.inputs[1].default_value = 0.0


def do_bakes(objs, gobo):
    sc = bpy.context.scene
    setup_cycles()
    # --- vertex AO (gobo hidden)
    gobo.hide_render = True
    set_world('sky')
    sc.world.light_settings.distance = 0.8
    sc.cycles.samples = 96
    sc.render.bake.target = 'VERTEX_COLORS'
    for ob in objs:
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        ob.data.color_attributes.active_color = ob.data.color_attributes["Col"]
        bpy.ops.object.bake(type='AO')
        n = len(ob.data.loops); c = np.zeros(n * 4, np.float32)
        ob.data.color_attributes["Col"].data.foreach_get("color", c)
        c = c.reshape(n, 4); ao = np.clip(c[:, :3].mean(1), 0, 1)
        ao = 0.58 + 0.42 * ao ** 0.85 if ao.max() > 0.05 else np.ones_like(ao)   # alpha cards bake to 0: leave them unshaded
                                # gentle: the lightmap carries the big shadows
        c[:, 0] = c[:, 1] = c[:, 2] = ao; c[:, 3] = 1
        ob.data.color_attributes["Col"].data.foreach_set("color", c.ravel())
        print(f"AO {ob.name}: min {ao.min():.2f} mean {ao.mean():.2f}")
    # --- lightmap passes: sun (direct + bounce) and sky fill, combined later in env_lightmap.py
    gobo.hide_render = False
    sc.cycles.samples = SAMPLES
    b = sc.render.bake
    b.target = 'IMAGE_TEXTURES'; b.use_pass_direct = True; b.use_pass_indirect = True; b.use_pass_color = False
    b.margin = 4; b.use_clear = False; b.use_selected_to_active = False
    img = bpy.data.images["lm_bake"]
    sun_data = bpy.data.lights.new("sun", 'SUN'); sun_data.color = (1.0, 0.913, 0.791)   # #FFF5E6 in linear
    sun_data.color = hex_lin(SUN_COLOR)
    sun_data.angle = rad(SUN_SOFT); sun_data.energy = 3.0
    sun = bpy.data.objects.new("sun", sun_data); sc.collection.objects.link(sun)
    d = Vector(g2b(sun_dir()))
    sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    for mode in ('sun', 'sky') + (('lamp',) if LAMPS else ()):
        set_world(mode); sun.hide_render = (mode != 'sun')
        for l in LAMPS:
            l.hide_render = (mode != 'lamp')
        img.pixels.foreach_set(np.zeros(LM * LM * 4, np.float32))
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objs:
            ob.select_set(True)
            ob.data.uv_layers.active = ob.data.uv_layers["UV2"]
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.bake(type='DIFFUSE')
        px = np.zeros(LM * LM * 4, np.float32); img.pixels.foreach_get(px)
        np.save(SRC / f"lm_{mode}.npy", px.reshape(LM, LM, 4)[::-1].astype(np.float16))   # row 0 = top
        print("baked", mode, float(px.reshape(-1, 4)[:, :3].max()))
    sun.hide_render = True


def export_animated(counts):
    """ANIMATED pieces: one small glb per entry; each node is an empty at its pivot (the game rotates or
    sways it) with the mesh as its child, so mesh quantisation never moves the pivot. Unlit, no lightmap."""
    for spec in ANIMATED:
        mname = f"{PREFIX}_anim_{spec.get('alpha', 'OPAQUE').lower()}"
        mat = bpy.data.materials.get(mname) or bpy.data.materials.new(mname)
        mat.use_nodes = False
        sel = []
        for nd in spec["nodes"]:
            ob = make_object(nd["node"] + "_mesh", [nd["group"]])
            me = ob.data
            if not me.polygons:
                raise SystemExit(f"animated group {nd['group']} is empty")
            counts["ring_violations"] += sum(1 for v in me.vertices if v.co.z > 0.03 and in_clear_ring(v.co.x, -v.co.y))
            piv = g2b(nd["pivot"])
            for v in me.vertices:
                v.co -= piv
            me.uv_layers.remove(me.uv_layers["UV2"]); me.color_attributes.remove(me.color_attributes["Col"])
            me.attributes.remove(me.attributes["lm"]); me.materials.append(mat)
            me.uv_layers["UVMap"].active_render = True
            node = bpy.data.objects.new(nd["node"], None); bpy.context.scene.collection.objects.link(node)
            node.location = piv; ob.parent = node; ob.hide_render = True
            counts[nd["node"]] = tris(ob); sel += [node, ob]
        bpy.ops.object.select_all(action='DESELECT')
        for o in sel:
            o.select_set(True)
        bpy.context.view_layer.objects.active = sel[0]
        bpy.ops.export_scene.gltf(filepath=str(SRC / f"{spec['file']}.glb"), export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=False, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='NONE',
                                  export_normals=True, export_tangents=False, export_animations=False, export_skins=False,
                                  export_morph=False, export_extras=False)


def export(path, objs, mats):
    keep = [(ob, ms) for ob, ms in zip(objs, mats) if ob.data.polygons]      # an arena may have no cutouts or bulbs
    objs, mats = [k[0] for k in keep], [k[1] for k in keep]
    bpy.ops.object.select_all(action='DESELECT')
    for ob, ms in zip(objs, mats):
        idx = [p.material_index for p in ob.data.polygons]
        ob.data.materials.clear()
        for mn in ms:
            m = bpy.data.materials.get(mn) or bpy.data.materials.new(mn)
            m.use_nodes = False
            ob.data.materials.append(m)
        ob.data.polygons.foreach_set("material_index", idx)
        ob.data.uv_layers.active = ob.data.uv_layers["UVMap"]
        ob.data.uv_layers["UVMap"].active_render = True
        ob.data.color_attributes.active_color = ob.data.color_attributes["Col"]
        ob.data.color_attributes.render_color_index = 0
        ob.data.attributes.remove(ob.data.attributes["lm"]) if "lm" in ob.data.attributes else None
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_normals=True, export_tangents=False, export_animations=False, export_skins=False,
                              export_morph=False, export_extras=False)


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SRC.mkdir(parents=True, exist_ok=True)
    if STAGE == 'stool':                                 # stool only: no bake needed
        build_stool(); st = make_object("stool", ["stool"])
        print("TRIS stool", tris(st))
        export(SRC / "stool.glb", [st], [["stool"]])
        return
    if A is None:
        build_ground(); build_props(); build_table(); build_stool(); build_gobo()
    else:
        A.build(sys.modules[__name__]); build_table(); build_stool()
        if hasattr(A, "gobo"):
            A.gobo(sys.modules[__name__])
        if hasattr(A, "lights"):
            A.lights(sys.modules[__name__])
    ground = make_object("ground", ["ground"]); props = make_object("props", ["props"])
    cutout = make_object(f"{PREFIX}_cutout", ["cutout"]); bulb = make_object(f"{PREFIX}_bulbs", ["bulbs"])
    table = make_object("table_base", ["table"]); stool = make_object("stool", ["stool"]); gobo = make_object("gobo", ["gobo"])
    make_uv2(ground, LM_GROUND); make_uv2(props, LM_PROPS, white_corner=True); make_uv2(cutout, LM_CUTOUT)
    tr = (470 / LM, 0.0, 1.0, LM_TABLE[3]); make_uv2(table, tr)
    for li in range(len(bulb.data.loops)):
        bulb.data.uv_layers["UV2"].data[li].uv = WHITE_UV
    # join ground + props -> one opaque mesh
    bpy.ops.object.select_all(action='DESELECT'); ground.select_set(True); props.select_set(True)
    bpy.context.view_layer.objects.active = props; bpy.ops.object.join(); opaque = props; opaque.name = f"{PREFIX}_opaque"; opaque.data.name = f"{PREFIX}_opaque"
    counts = {o.name: tris(o) for o in (opaque, cutout, bulb, table, stool)}
    bad = sum(1 for o in (opaque, cutout, bulb) for v in o.data.vertices if v.co.z > 0.03 and in_clear_ring(v.co.x, -v.co.y))
    counts["ring_violations"] = bad
    export_animated(counts)
    print("TRIS", counts)
    if STAGE != 'geo':
        img = bpy.data.images.new("lm_bake", LM, LM, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        atlas = ATLAS_PNG
        mo = bake_material("bk_opaque", atlas, img); mc = bake_material("bk_cutout", atlas, img, alpha=True)
        mf = bake_material("bk_felt", FELT_PNG, img, tile=True)
        opaque.data.materials.append(mo); cutout.data.materials.append(mc)
        table.data.materials.append(mo); table.data.materials.append(mf)
        mg = bpy.data.materials.new("bk_gobo"); gobo.data.materials.append(mg)
        bulb.hide_render = True; stool.hide_render = True
        do_bakes([o for o in (opaque, cutout, table) if o.data.polygons], gobo)
    gobo.hide_render = True
    export(SRC / f"{GLB}.glb", [opaque, cutout, bulb], [[f"{PREFIX}_opaque"], [f"{PREFIX}_cutout"], [f"{PREFIX}_bulbs"]])
    export(SRC / "table_base.glb", [table], [["table_wood", "felt"]])
    export(SRC / "stool.glb", [stool], [["stool"]])
    import json
    (SRC / "tris.json").write_text(json.dumps(counts, indent=1))
    if os.environ.get("ENV_SAVE_BLEND"):
        bpy.ops.wm.save_as_mainfile(filepath=str(SRC / f"{PREFIX}_build.blend"))


main()
