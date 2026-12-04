"""Parametric avatar generator (BRIEF 5): base body, 4 hair pieces, 3 tops, one shared 18-bone rig.
    blender -b -P scripts/avatar_build.py        -> avatars/src/*.glb (uncompressed; avatar_finish.py ships them)
Also imported by avatar_anim.py and avatar_preview.py (build_rig, build_asset, materials).

Authoring space is Blender's: Z up, the avatar faces -Y (glTF +Z after export), +X is its left.
Local origin = the floor under the middle of the stool; the stool seat is at z = 0.46.
Everything is lofted from rings in code; no external model is read."""
import bpy, bmesh, sys, math
from pathlib import Path
from mathutils import Vector, Matrix
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar_common import *

rad, pi = math.radians, math.pi
V = Vector

# ------------------------------------------------------------------ proportions
HC = V((0, 0, 1.17))                    # head centre
HA, HB, HCZ = 0.25, 0.225, 0.215        # head half width / depth / height
HP, HE = 2.4, 2.6                       # superellipsoid exponents (vertical, horizontal)
ARM_D = V((math.cos(rad(42)), 0, -math.sin(rad(42))))       # A-pose arm direction (left)
SH = V((0.165, 0, 0.865)); EL = SH + ARM_D * 0.15; WR = EL + ARM_D * 0.15; HAND_C = WR + ARM_D * 0.062
PALM_N = V((-ARM_D.z, 0, ARM_D.x)) * -1                      # left palm normal (down / inward)
KNEE = V((0.09, -0.27, 0.52))
FACE_HALF, FACE_TOP, FACE_BOT = 0.2, 0.185, -0.215            # face plane extent relative to HC
TORSO = [(0.47, .150, .120, {"root": 1}), (0.56, .168, .138, {"root": .5, "spine1": .5}),
         (0.66, .168, .138, {"spine1": 1}), (0.74, .160, .130, {"spine1": .5, "spine2": .5}),
         (0.83, .152, .124, {"spine2": 1}), (0.89, .125, .105, {"spine2": 1}),
         (0.92, .075, .070, {"spine2": .5, "neck": .5})]


def mir(v):
    return V((-v.x, v.y, v.z))


def bone_table():
    """name -> (head, tail, parent). 18 bones."""
    b = {"root": (V((0, 0, .50)), V((0, 0, .56)), None),
         "spine1": (V((0, 0, .56)), V((0, 0, .72)), "root"),
         "spine2": (V((0, 0, .72)), V((0, 0, .90)), "spine1"),
         "neck": (V((0, 0, .90)), V((0, 0, .96)), "spine2"),
         "head": (V((0, 0, .96)), V((0, 0, 1.38)), "neck"),
         "face": (V((0, -.235, HC.z)), V((0, -.235, HC.z + .08)), "head")}
    palm = HAND_C + PALM_N * 0.04
    left = {"shoulder": (V((0.05, 0, .875)), SH, "spine2"), "arm": (SH, EL, "shoulder.L"), "forearm": (EL, WR, "arm.L"),
            "hand": (WR, WR + ARM_D * 0.11, "forearm.L"), "prop": (palm, palm + ARM_D * 0.05, "hand.L")}
    for side in "LR":
        f = (lambda v: v) if side == "L" else mir
        for n, (h, t, p) in left.items():
            b[f"{n}.{side}"] = (f(h), f(t), p.replace(".L", "." + side))
    for side in "LR":
        f = (lambda v: v) if side == "L" else mir
        b[f"leg.{side}"] = (f(KNEE), f(KNEE + V((0, 0, -0.16))), "root")
    assert list(b) == BONES, list(b)
    return b


# ------------------------------------------------------------------ mesh builder
def sgnpow(x, e):
    return math.copysign(abs(x) ** e, x)


class MB:
    """Vertices with skin weights and a gradient parameter; faces with a palette slot or explicit UVs."""
    def __init__(self):
        self.v, self.w, self.t, self.f, self.parts = [], [], [], [], []
        self._part = None

    def part(self, inside):
        """Start a part; `inside` is a point on the back side of its surface (orients normals)."""
        self._part = [len(self.f), len(self.f), V(inside)]; self.parts.append(self._part)

    def vert(self, p, w, t=0.5):
        self.v.append(V(p)); self.w.append(dict(w)); self.t.append(t); return len(self.v) - 1

    def face(self, idx, slot, uv=None, mat=0):
        """uv: None (palette slot) or a function vertex_index -> (u, v) in glTF convention."""
        if len(set(idx)) < 3:
            return
        self.f.append((list(idx), slot, uv, mat)); self._part[1] = len(self.f)

    def bands(self, rings, slot, uv=None, closed=True):
        """Quads between consecutive rings (equal-length vertex index lists). slot may be f(band, seg)."""
        for j in range(len(rings) - 1):
            a, b = rings[j], rings[j + 1]; n = len(a)
            for k in range(n if closed else n - 1):
                s = slot(j, k) if callable(slot) else slot
                if s is None:
                    continue
                self.face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], s, uv)

    def fan(self, ring, centre, slot, uv=None):
        n = len(ring)
        for k in range(n):
            self.face([centre, ring[k], ring[(k + 1) % n]], slot, uv)

    def ring(self, c, ux, uy, rx, ry, n, w, t=0.5, e=2.0, start=0.0):
        out = []
        for k in range(n):
            a = start + 2 * pi * k / n
            out.append(self.vert(V(c) + ux * (rx * sgnpow(math.cos(a), 2 / e)) + uy * (ry * sgnpow(math.sin(a), 2 / e)), w, t))
        return out

    def zring(self, z, rx, ry, n, w, t=0.5, e=2.2, cy=0.0, cx=0.0, tilt=0.0):
        """Horizontal ring; tilt (radians) lifts the front (-Y) edge. Vertex k = 0 is at +X, k = 3n/4 at the front."""
        out = []
        for k in range(n):
            a = 2 * pi * k / n
            x, y = rx * sgnpow(math.cos(a), 2 / e), ry * sgnpow(math.sin(a), 2 / e)
            out.append(self.vert((cx + x, cy + y, z - y * math.tan(tilt)), w(a) if callable(w) else w, t))
        return out

    def tube(self, pts, radii, weights, n, slot, side=V((0, 1, 0)), ts=None, cap0=True, cap1=True, e=2.0, uv=None):
        """Loft along a polyline. radii: (r_side, r_other) per point. Returns the rings."""
        rings = []
        for i, p in enumerate(pts):
            tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            ux = (side - tan * side.dot(tan)).normalized(); uy = tan.cross(ux)
            rings.append(self.ring(p, ux, uy, radii[i][0], radii[i][1], n, weights[i], ts[i] if ts else 0.5, e))
        self.bands(rings, slot, uv)
        s0 = slot(0, 0) if callable(slot) else slot
        s1 = slot(len(pts) - 2, 0) if callable(slot) else slot
        if cap0:
            self.fan(rings[0], self.vert(pts[0], weights[0], ts[0] if ts else 0.5), s0, uv)
        if cap1:
            self.fan(rings[-1], self.vert(pts[-1], weights[-1], ts[-1] if ts else 0.5), s1, uv)
        return rings

    def ellipsoid(self, c, ax, ay, az, radii, w, slot, n=8, m=5, e=2.0, t0=0.25, t1=0.75):
        """Superellipsoid; az is its pole axis."""
        top = self.vert(V(c) + az * radii[2], w, t1); bot = self.vert(V(c) - az * radii[2], w, t0)
        rings = []
        for j in range(1, m):
            ph = pi * (j / m - 0.5); k, s = sgnpow(math.cos(ph), 2 / e), sgnpow(math.sin(ph), 2 / e)
            rings.append(self.ring(V(c) + az * (radii[2] * s), ax, ay, radii[0] * k, radii[1] * k, n, w, t0 + (t1 - t0) * (s * 0.5 + 0.5), e))
        self.bands(rings, slot); self.fan(rings[0], bot, slot); self.fan(rings[-1], top, slot)

    def add(self, other, mirror=False):
        """Append another builder (optionally mirrored in X with .L <-> .R weights)."""
        off = len(self.v)
        for p, w, t in zip(other.v, other.w, other.t):
            if mirror:
                p = mir(p); w = {k.replace(".L", ".R"): x for k, x in w.items()}
            self.v.append(V(p)); self.w.append(dict(w)); self.t.append(t)
        fo = len(self.f)
        for idx, slot, uv, mat in other.f:
            uv2 = (lambda i, uv=uv, off=off: uv(i - off)) if uv else None
            self.f.append(([i + off for i in idx], slot, uv2, mat))
        for a, b, inside in other.parts:
            self.parts.append([a + fo, b + fo, mir(inside) if mirror else V(inside)])

    def tris(self):
        return sum(len(f[0]) - 2 for f in self.f)


# ------------------------------------------------------------------ shared shape functions
def head_pt(u, g=0.0):
    """Point on the head surface (grown by g) along direction u from the head centre."""
    u = V(u).normalized(); a, b, c = HA + g, HB + g, HCZ + g
    F = (abs(u.x / a) ** HE + abs(u.y / b) ** HE) ** (HP / HE) + abs(u.z / c) ** HP
    return HC + u * F ** (-1 / HP)


def head_dir(az, el):
    """az: 0 = front, +90 deg = the avatar's left; el: elevation. Radians."""
    return V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))


def head_front_y(x, z, g=0.0):
    """y of the head's front surface at (x, z) relative to HC; x is clamped onto the head."""
    a, b, c = HA + g, HB + g, HCZ + g
    k = max(0.0, 1 - abs(z / c) ** HP) ** (HE / HP)
    xm = a * k ** (1 / HE) * 0.94
    x = max(-xm, min(xm, x))
    return x, -b * max(0.0, k - abs(x / a) ** HE) ** (1 / HE)


def torso_at(z):
    for (z0, rx0, ry0, w0), (z1, rx1, ry1, w1) in zip(TORSO, TORSO[1:]):
        if z <= z1 or z1 == TORSO[-1][0]:
            f = min(1.0, max(0.0, (z - z0) / (z1 - z0)))
            w = {k: w0.get(k, 0) * (1 - f) + w1.get(k, 0) * f for k in set(w0) | set(w1)}
            return rx0 + (rx1 - rx0) * f, ry0 + (ry1 - ry0) * f, {k: x for k, x in w.items() if x > 1e-4}
    raise ValueError(z)


def torso_ring(mb, z, g=0.0, n=12, t=0.5, squeeze=None):
    rx, ry, w = torso_at(z)
    ring = mb.zring(z, rx + g, ry + g, n, w, t, e=2.3, cy=-0.008)
    if squeeze:                                # pull the two columns next to the front centre inward
        for k in (n * 3 // 4 - 1, n * 3 // 4 + 1):
            p = mb.v[ring[k]]; c = mb.v[ring[n * 3 // 4]]
            mb.v[ring[k]] = V((c.x + (p.x - c.x) * squeeze, p.y + (c.y - p.y) * (1 - squeeze) * 0.8, p.z))
    return ring


def arm_weights(d):
    """Skin weights along the left arm, d = distance from the shoulder joint."""
    if d < 0.12:
        return {"arm.L": 1}
    if d < 0.18:
        f = (d - 0.12) / 0.06
        return {"arm.L": 1 - f, "forearm.L": f}
    if d < 0.275:
        return {"forearm.L": 1}
    f = min(1.0, (d - 0.275) / 0.04)
    return {"forearm.L": 1 - f * 0.5, "hand.L": f * 0.5}


def arm_tube(mb, ds, radii, slot, g=0.0, n=8, cap0=True, cap1=True, ts=None, uv=None):
    pts = [SH + ARM_D * d for d in ds]
    return mb.tube(pts, [(r + g, r + g) for r in radii], [arm_weights(d) for d in ds], n, slot, ts=ts, cap0=cap0, cap1=cap1, uv=uv)


def arm_r(d):
    return 0.057 - 0.03 * max(0.0, -d) / 0.02 * 0.9 if d < 0 else 0.057 - 0.008 * min(1.0, d / 0.3)


# ------------------------------------------------------------------ body
def build_body():
    mb = MB()
    # head
    mb.part(HC)
    n, m = 16, 10
    rings = []
    for j in range(1, m):
        el = pi * (j / m - 0.5)
        rings.append([mb.vert(head_pt(head_dir(2 * pi * k / n, el)), {"head": 1}, 0.25 + 0.6 * j / m) for k in range(n)])
    mb.bands(rings, "skin")
    mb.fan(rings[0], mb.vert(head_pt((0, 0, -1)), {"head": 1}, 0.2), "skin")
    mb.fan(rings[-1], mb.vert(head_pt((0, 0, 1)), {"head": 1}, 0.9), "skin")
    # neck + torso
    mb.part((0, 0, 0.7))
    tr = [torso_ring(mb, z, t=0.2 + 0.6 * (z - 0.47) / 0.45) for z, *_ in TORSO]
    tr.append(mb.zring(0.99, 0.066, 0.064, 12, {"neck": .5, "head": .5}, 0.35))
    mb.bands(tr, "skin")
    mb.fan(tr[0], mb.vert((0, 0, 0.47), {"root": 1}, 0.2), "skin")
    # pelvis (shorts)
    mb.part((0, 0, 0.52))
    mb.ellipsoid((0, -0.015, 0.522), V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1)), (0.178, 0.155, 0.068), {"root": 1}, "pants", n=12, m=5, e=2.5)
    left = MB()
    # ear
    left.part((0.2, 0, HC.z))
    left.ellipsoid((0.243, 0.01, HC.z - 0.035), V((1, 0, 0)), V((0, 0, 1)), V((0, 1, 0)), (0.03, 0.05, 0.022), {"head": 1}, "skin", n=6, m=4, t0=0.4, t1=0.5)
    # arm
    left.part(SH + ARM_D * 0.15)
    ds = [-0.02, 0.0, 0.07, 0.12, 0.15, 0.18, 0.25, 0.31]
    arm_tube(left, ds, [arm_r(d) for d in ds], "skin", ts=[0.7 - d for d in ds])
    # hand: mitten + thumb
    left.part(HAND_C)
    ay = V((0, 1, 0)); an = PALM_N
    left.ellipsoid(HAND_C, ay, an, ARM_D, (0.080, 0.052, 0.088), {"hand.L": 1}, "skin", n=10, m=6, e=2.5, t0=0.3, t1=0.6)
    tc = HAND_C + V((0, -0.072, 0)) - ARM_D * 0.012 + PALM_N * 0.008
    tdir = (V((0, -0.75, 0)) + ARM_D * 0.66).normalized()
    left.part(tc)
    left.ellipsoid(tc, tdir.cross(an).normalized(), an, tdir, (0.03, 0.03, 0.048), {"hand.L": 1}, "skin", n=6, m=4, t0=0.3, t1=0.5)
    # leg: thigh forward, shin dangling, sandal
    left.part(V((0.09, -0.15, 0.52)))
    hip = V((0.088, -0.02, 0.522))
    pts = [hip, V((0.09, -0.15, 0.525)), V((0.09, -0.245, 0.522)), V((0.09, -0.278, 0.49)), V((0.09, -0.28, 0.42)), V((0.09, -0.28, 0.335))]
    lw = [{"root": 1}, {"root": 1}, {"root": .6, "leg.L": .4}, {"root": .25, "leg.L": .75}, {"leg.L": 1}, {"leg.L": 1}]
    def leg_slot(j, k):
        return "pants" if j < 3 else "skin"
    left.tube(pts, [(0.066, 0.062), (0.066, 0.062), (0.064, 0.06), (0.058, 0.056), (0.052, 0.05), (0.048, 0.046)], lw, 8, leg_slot,
              side=V((1, 0, 0)), ts=[0.5, 0.5, 0.5, 0.45, 0.4, 0.3], cap0=False)
    left.part(V((0.09, -0.3, 0.3)))
    left.ellipsoid((0.09, -0.305, 0.30), V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1)), (0.056, 0.092, 0.042), {"leg.L": 1}, "shoe", n=8, m=4, e=2.4)
    mb.add(left); mb.add(left, mirror=True)
    # face plane: curved patch, 100 % on the face bone, UV = atlas cell 0
    mb.part(HC)
    G = 6; idx = {}
    for i in range(G + 1):
        for j in range(G + 1):
            fx, fz = i / G, j / G
            x0 = -FACE_HALF + 2 * FACE_HALF * fx; z = FACE_BOT + (FACE_TOP - FACE_BOT) * fz
            x, y = head_front_y(x0, z, g=0.006)
            idx[i, j] = mb.vert(HC + V((x, y, z)), {"face": 1})
    # +X is the avatar's left, which is the viewer's right when it faces us: u grows with -x... no:
    # seen from the front (camera at -Y looking +Y) screen-right is -X, so u = 1 - fx.
    fuv = {idx[i, j]: ((1 - i / G) * 0.25, (1 - j / G) * 0.25) for i in range(G + 1) for j in range(G + 1)}
    for i in range(G):
        for j in range(G):
            mb.face([idx[i, j], idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]], None, lambda v: fuv[v], mat=1)
    return mb


# ------------------------------------------------------------------ hair
def hairline(az, front, side, back):
    """Elevation (radians) of the hairline at azimuth az: front -> temple -> nape."""
    a = abs((az + pi) % (2 * pi) - pi)
    if a < pi / 2:
        f = a / (pi / 2); f = f * f * (3 - 2 * f)
        return rad(front + (side - front) * f)
    f = (a - pi / 2) / (pi / 2); f = f * f * (3 - 2 * f)
    return rad(side + (back - side) * f)


def hair_cap(mb, grow, front=42, side=-8, back=-48, n=16, r=5, slot="hair", notch=0.0, top_el=None):
    """Polar shell over the skull whose last ring follows the hairline, closed to the scalp by a skirt."""
    mb.part(HC)
    top = mb.vert(head_pt((0, 0, 1), grow(0, pi / 2)), {"head": 1}, 0.85)
    rings = []
    for j in range(1, r + 1):
        ring = []
        for k in range(n):
            az = 2 * pi * k / n - pi / 2 + pi / 2          # k = 0 at +X ... keep in sync with zring
            az = math.atan2(math.cos(2 * pi * k / n), -math.sin(2 * pi * k / n))
            hl = hairline(az, front, side, back)
            if notch and abs(az) < 0.01:
                hl += rad(notch)
            if top_el is None:
                el = pi / 2 - (pi / 2 - hl) * (j / r) ** 0.85
            else:
                te = max(rad(top_el), hl + rad(4)); el = te - (te - hl) * ((j - 1) / (r - 1))
            ring.append(mb.vert(head_pt(head_dir(az, el), grow(az, el) if j < r else grow(az, el) * 0.85), {"head": 1}, 0.85 - 0.6 * j / r))
        rings.append(ring)
    if top_el is None:
        mb.fan(rings[0], top, slot)
    mb.bands(rings, slot)
    skirt = []
    for k in range(n):
        p = mb.v[rings[-1][k]]
        skirt.append(mb.vert(head_pt(p - HC, -0.004) + V((0, 0, -0.004)), {"head": 1}, 0.2))
    mb.bands([rings[-1], skirt], slot)
    return rings


def build_hair(kind):
    mb = MB(); H = {"head": 1}
    if kind == "slick":
        def grow(az, el):
            fr = max(0.0, math.cos(az)) ** 1.5 * max(0.0, math.sin(el + rad(25)))
            return 0.022 + 0.02 * max(0.0, math.sin(el)) + 0.03 * fr
        hair_cap(mb, grow, front=40, side=-14, back=-52, r=6)
        # swept quiff: a chunky wedge above the forehead, leaning to the avatar's right
        mb.part(HC + V((0, -0.1, 0.17)))
        c = HC + V((-0.025, -0.14, 0.2))
        ax = V((1, 0, 0.12)).normalized(); az_ = V((0, -0.55, 0.83)).normalized(); ay = az_.cross(ax).normalized()
        mb.ellipsoid(c, ax, ay, az_, (0.185, 0.115, 0.105), H, "hair", n=8, m=5, e=2.4, t0=0.45, t1=0.95)
        mb.part(HC + V((0.1, -0.05, 0.2)))
        mb.ellipsoid(HC + V((0.115, -0.03, 0.2)), V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1)), (0.09, 0.14, 0.05), H, "hair", n=6, m=4, t0=0.5, t1=0.85)
    elif kind == "peci":
        hair_cap(mb, lambda az, el: 0.012, front=30, side=-10, back=-46, r=3, top_el=46)
        mb.part(HC + V((0, 0, 0.15)))
        tilt = rad(5); zb = HC.z + 0.1
        r0 = mb.zring(zb, 0.212, 0.222, 16, H, 0.25, e=2.15, cy=0.012, tilt=tilt)
        r1 = mb.zring(zb + 0.03, 0.214, 0.224, 16, H, 0.4, e=2.15, cy=0.013, tilt=tilt)
        r2 = mb.zring(zb + 0.142, 0.196, 0.208, 16, H, 0.8, e=2.15, cy=0.02, tilt=tilt)
        r3 = mb.zring(zb + 0.158, 0.172, 0.184, 16, H, 0.95, e=2.15, cy=0.021, tilt=tilt)
        mb.bands([r0, r1, r2, r3], "peci")
        ct = mb.vert((0, 0.021, zb + 0.15), H, 0.9)                       # shallow centre crease
        mb.fan(r3, ct, "peci")
    elif kind == "hijab":
        n, R = 16, 6
        mb.part(HC)
        def open_alpha(b):          # face opening: angle from the front axis at roll b (0 = avatar's left, pi/2 = up)
            cx, sz = math.cos(b), math.sin(b)
            hw, up, dn = 0.215, 0.185, 0.2
            rz = up if sz > 0 else dn
            rho = (abs(cx / hw) ** 2.15 + abs(sz / rz) ** 2.15) ** (-1 / 2.15)
            return math.atan2(rho, 0.205)
        def pt(alpha, b, g):
            d = V((math.sin(alpha) * math.cos(b), -math.cos(alpha), math.sin(alpha) * math.sin(b)))
            return head_pt(d, g)
        rings = []
        for j in range(R):
            f = j / R
            rings.append([mb.vert(pt(open_alpha(2 * pi * k / n) + (pi - open_alpha(2 * pi * k / n)) * f ** 0.9, 2 * pi * k / n,
                                     0.022 + 0.01 * math.sin(pi * f)), H, 0.75 - 0.3 * f) for k in range(n)])
        back = mb.vert(head_pt((0, 1, 0), 0.024), H, 0.4)
        mb.bands(rings, "hijab"); mb.fan(rings[-1], back, "hijab")
        inner = [mb.vert(pt(open_alpha(2 * pi * k / n) * 0.9, 2 * pi * k / n, 0.014), H, 0.5) for k in range(n)]
        skin = [mb.vert(pt(open_alpha(2 * pi * k / n) * 0.86, 2 * pi * k / n, -0.003), H, 0.3) for k in range(n)]
        mb.bands([rings[0], inner], "hijab"); mb.bands([inner, skin], "hijab_inner")
        # drape over neck and shoulders, longer at the front
        mb.part((0, 0, 0.9))
        # neck wrap + front bib: stays inside the shoulder joints (|x| < 0.12 below the chin) so raised arms never cross it
        def dring(z, rx, ryf, ryb, dip, wf, wb, t):
            out = []
            for k in range(12):
                a = 2 * pi * k / 12; f = max(0.0, -math.sin(a))
                out.append(mb.vert((rx * math.cos(a), (ryf if math.sin(a) < 0 else ryb) * math.sin(a) - 0.004, z - dip * f ** 1.4), wf if f > 0.3 else wb, t))
            return out
        d0 = dring(HC.z - 0.165, 0.19, 0.18, 0.18, 0.0, H, H, 0.6)
        d1 = dring(0.95, 0.128, 0.168, 0.135, 0.02, {"neck": .7, "head": .3}, {"neck": .7, "head": .3}, 0.5)
        d2 = dring(0.918, 0.118, 0.184, 0.128, 0.128, {"spine2": 1}, {"spine2": .6, "neck": .4}, 0.3)
        mb.bands([d0, d1, d2], "hijab")
    elif kind == "bucket":
        hair_cap(mb, lambda az, el: 0.012, front=26, side=-12, back=-50, r=3, top_el=36)
        mb.part(HC + V((0, 0, 0.15)))
        tilt = rad(9); zb = HC.z + 0.1
        brim = mb.zring(zb - 0.04, 0.345, 0.335, 16, H, 0.35, e=2.0, cy=0.03, tilt=rad(20))
        r0 = mb.zring(zb, 0.25, 0.248, 16, H, 0.45, e=2.1, cy=0.012, tilt=tilt)
        r1 = mb.zring(zb + 0.04, 0.244, 0.242, 16, H, 0.55, e=2.1, cy=0.014, tilt=tilt)
        r2 = mb.zring(zb + 0.135, 0.21, 0.21, 16, H, 0.8, e=2.1, cy=0.02, tilt=tilt)
        r3 = mb.zring(zb + 0.165, 0.14, 0.14, 16, H, 0.92, e=2.1, cy=0.022, tilt=tilt)
        ct = mb.vert((0, 0.022, zb + 0.172), H, 0.95)
        mb.bands([brim, r0], "bucket")
        mb.bands([r0, r1, r2, r3], lambda j, k: "bucket_band" if j == 0 else "bucket"); mb.fan(r3, ct, "bucket")
        under = mb.zring(zb - 0.015, 0.225, 0.222, 16, H, 0.2, e=2.1, cy=0.012, tilt=tilt)      # brim underside, closes to the head
        mb.part(HC + V((0, 0, 0.3)))
        mb.bands([brim, under], "bucket")
    if kind in ("peci", "bucket"):          # hair under headwear is its own primitive / material, so it takes its own variant
        mb.f = [(idx, slot, uv, 1 if slot == "hair" else 0) for idx, slot, uv, mat in mb.f]
    return mb


# ------------------------------------------------------------------ tops
def sleeve(mb, ds, slot, g, uv=None):
    left = MB(); left.part(SH + ARM_D * 0.1)
    arm_tube(left, ds, [arm_r(d) + (0.006 if i == len(ds) - 1 and ds[-1] < 0.2 else 0) for i, d in enumerate(ds)], slot, g=g, cap0=True, cap1=False,
             ts=[0.75 - d * 1.5 for d in ds], uv=uv(left) if uv else None)
    mb.add(left); mb.add(left, mirror=True)


def build_top(kind):
    mb = MB(); mb.part((0, 0, 0.7))
    n = 12
    if kind == "tee":
        zs = [0.495, 0.56, 0.66, 0.74, 0.83, 0.89, 0.915]
        rings = [torso_ring(mb, z, g=0.016 + (0.008 if i == 0 else 0), t=0.2 + 0.6 * i / 6) for i, z in enumerate(zs)]
        rings.append(mb.zring(0.94, 0.083, 0.078, n, {"neck": 1}, 0.8, cy=-0.004))
        mb.bands(rings, lambda j, k: "tee_trim" if j == len(rings) - 2 else "tee_main")
        ds = [-0.02, 0.0, 0.06, 0.085, 0.1]
        sleeve(mb, ds, lambda j, k: "tee_trim" if j == len(ds) - 2 else "tee_main", 0.014)
    elif kind == "batik":
        zs = [0.485, 0.56, 0.66, 0.74, 0.83, 0.89, 0.915]
        rings = [torso_ring(mb, z, g=0.017 + (0.012 if i == 0 else 0), t=0.5) for i, z in enumerate(zs)]
        def buv(v):
            p = mb.v[v]
            az = math.atan2(p.x, -(p.y + 0.008))                 # 0 = front
            s = 0.5 + az / pi if abs(az) <= pi / 2 else 0.5 + math.copysign(pi - abs(az), az) / pi
            return batik_uv(s, (p.z - 0.485) / 0.43)
        mb.bands(rings, "x", buv)
        # collar: two folded flaps with a gap at the front, and a placket strip
        c0 = mb.zring(0.918, 0.082, 0.078, n, {"neck": 1}, 0.7, cy=-0.004)
        c1 = mb.zring(0.948, 0.092, 0.086, n, {"neck": 1}, 0.8, cy=-0.004)
        c2 = mb.zring(0.905, 0.142, 0.118, n, {"spine2": .6, "neck": .4}, 0.45, cy=-0.012)
        mb.bands([rings[-1], c0], "batik_trim"); mb.bands([c0, c1], "batik_trim")
        mb.part((0, 0, 1.2))
        fr = n * 3 // 4
        mb.bands([c1, c2], lambda j, k: None if k in (fr - 1, fr) else "batik_trim")
        mb.part((0, 0.1, 0.7))
        pl = []
        for z in (0.49, 0.66, 0.83, 0.9):
            rx, ry, w = torso_at(z); y = -0.008 - ry - 0.023
            pl.append([mb.vert((-0.02, y, z), w, 0.5), mb.vert((0.02, y, z), w, 0.5)])
        mb.bands(pl, "batik_trim", closed=False)
        ds = [-0.02, 0.0, 0.06, 0.105]
        def suv(left):
            def f(v):
                p = left.v[v]; d = (p - SH).dot(ARM_D)
                a = math.atan2(p.y, (p - SH - ARM_D * d).dot(PALM_N))
                return batik_uv(abs(a) / pi * 0.5, 0.5 + d / 0.22)
            return f
        sleeve(mb, ds, "x", 0.015, uv=suv)
    elif kind == "jacket":
        zs = [0.51, 0.555, 0.66, 0.76, 0.85, 0.895, 0.915]
        fr = n * 3 // 4
        rings = [torso_ring(mb, z, g=0.024 + (0.004 if i < 2 else 0), t=0.2 + 0.6 * i / 6, squeeze=0.55 + 0.25 * i / 6) for i, z in enumerate(zs)]
        def jslot(j, k):
            if k in (fr - 1, fr):
                return "jacket_inner"
            return "jacket_trim" if j == 0 else "jacket_main"
        mb.bands(rings, jslot)
        c1 = mb.zring(0.972, 0.112, 0.104, n, {"neck": 1}, 0.8, cy=0.0)
        mb.bands([rings[-1], c1], lambda j, k: None if k in (fr - 1, fr) else "jacket_trim")
        nk = mb.zring(0.94, 0.08, 0.075, n, {"neck": 1}, 0.7, cy=-0.004)
        mb.bands([rings[-1], nk], lambda j, k: "jacket_inner" if k in (fr - 1, fr) else None)
        ds = [-0.02, 0.0, 0.12, 0.15, 0.18, 0.262, 0.3]
        sleeve(mb, ds, lambda j, k: "jacket_trim" if j == len(ds) - 2 else "jacket_main", 0.018)
    return mb


# ------------------------------------------------------------------ Blender objects
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24


def build_rig(name="avatar_rig"):
    ad = bpy.data.armatures.new(name); ob = bpy.data.objects.new(name, ad)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (h, t, p) in bone_table().items():
        eb = ad.edit_bones.new(n); eb.head, eb.tail = h, t; eb.roll = 0
        if p:
            eb.parent = ad.edit_bones[p]; eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


def to_object(name, mb, rig, materials):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in mb.v], [], [f[0] for f in mb.f])
    uvl = me.uv_layers.new(name="UVMap")
    for poly, (idx, slot, uv, mat) in zip(me.polygons, mb.f):
        poly.use_smooth = True; poly.material_index = mat
        for li, vi in zip(poly.loop_indices, [me.loops[l].vertex_index for l in poly.loop_indices]):
            u, v = uv(vi) if uv else pal_uv(slot, mb.t[vi])
            uvl.data[li].uv = (u, 1 - v)
    # orient each part: consistent winding, then outward relative to its inside point
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    for a, b, inside in mb.parts:
        fs = [bm.faces[i] for i in range(a, b)]
        if not fs:
            continue
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        if sum(f.normal.dot(f.calc_center_median() - inside) * f.calc_area() for f in fs) < 0:
            bmesh.ops.reverse_faces(bm, faces=fs)
    bm.to_mesh(me); bm.free()
    for m in materials:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    groups = {n: ob.vertex_groups.new(name=n) for n in BONES}
    for i, w in enumerate(mb.w):
        tot = sum(w.values())
        for k, x in w.items():
            groups[k].add([i], x / tot, 'REPLACE')
    md = ob.modifiers.new("Armature", 'ARMATURE'); md.object = rig
    ob.parent = rig
    return ob


def export_material(name, image_path, alpha=False):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(str(image_path), check_existing=True)
    t.extension = 'EXTEND'
    nt.links.new(t.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 1.0; b.inputs["Metallic"].default_value = 0.0
    if alpha:
        nt.links.new(t.outputs[1], b.inputs["Alpha"])
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    return m


ASSETS = ["base_body"] + [f"hair_{k}" for k in HAIR_KINDS] + [f"top_{k}" for k in TOP_KINDS]


def build_mb(asset):
    if asset == "base_body":
        return build_body()
    kind = asset.split("_", 1)[1]
    return build_hair(kind) if asset.startswith("hair_") else build_top(kind)


def export_glb(path, objs, anim=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
              export_skins=True, export_def_bones=False, export_animations=anim, export_tangents=False,
              export_normals=True, export_texcoords=True, export_materials='EXPORT', export_image_format='NONE', export_cameras=False, export_lights=False,
              export_morph=False, export_extras=False)
    if anim:
        kw.update(export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=1,
                  export_optimize_animation_size=False, export_anim_slide_to_zero=True, export_bake_animation=False,
                  export_reset_pose_bones=True)
    bpy.ops.export_scene.gltf(**kw)


def main():
    AV_SRC.mkdir(parents=True, exist_ok=True)
    counts = {}
    for asset in ASSETS:
        reset()
        rig = build_rig()
        mb = build_mb(asset)
        mats = [export_material("avatar_palette", AV / "palette_strip.png")]
        if asset == "base_body":
            mats.append(export_material("avatar_face", AV / "faces_atlas.png", alpha=True))
        if asset in ("hair_peci", "hair_bucket"):
            mats.append(export_material("avatar_hair", AV / "palette_strip.png"))
        ob = to_object(asset, mb, rig, mats)
        export_glb(AV_SRC / f"{asset}.glb", [rig, ob])
        counts[asset] = mb.tris()
        print("BUILT", asset, mb.tris(), "tris", len(mb.v), "verts")
    import json
    (AV_SRC / "build.json").write_text(json.dumps(counts, indent=1))


if __name__ == "__main__":
    main()
