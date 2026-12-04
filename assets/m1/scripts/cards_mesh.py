"""Card, deck-stack and coin meshes written straight to GLB (no Blender needed).

Run: .venv/bin/python -I scripts/cards_mesh.py
All meshes: glTF 2.0, Y-up, metres-as-units, custom FLOAT vertex attribute _FACE
(0 = front, 1 = back, 2 = edge) so the game can pick the texture per vertex in one draw call.
  card_mesh_std.glb   1.0 x 1.4 x 0.012 in the XY plane, front = +Z, origin at the centre.
                      Double 45 degree bevel (front and back bevels meet on the mid-plane rim).
  card_mesh_stack.glb 1.0 (X) x 0.30 (Y) x 1.4 (Z) lying on the table, origin at the base centre, no bottom.
  coin.glb            diameter 0.25, thickness 0.03, lying flat (axis Y), origin at the centre.
"""
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402


class Mesh:
    def __init__(self):
        self.p, self.n, self.uv, self.f, self.idx = [], [], [], [], []

    def v(self, p, n, uv, face):
        l = math.sqrt(sum(c * c for c in n))
        self.p.append(p)
        self.n.append(tuple(c / l for c in n))
        self.uv.append(uv)
        self.f.append(float(face))
        return len(self.p) - 1

    def tri(self, a, b, c):
        """Add a triangle, wound counter-clockwise as seen from the side its vertex normals point to."""
        pa, pb, pc = (np.array(self.p[i]) for i in (a, b, c))
        g = np.cross(pb - pa, pc - pa)
        nn = np.array(self.n[a]) + np.array(self.n[b]) + np.array(self.n[c])
        self.idx += [a, b, c] if g @ nn > 0 else [a, c, b]

    def quad(self, a, b, c, d):
        self.tri(a, b, c)
        self.tri(a, c, d)

    def fan(self, ids):
        for i in range(1, len(ids) - 1):
            self.tri(ids[0], ids[i], ids[i + 1])

    def write(self, path, name):
        P, N, UV, F = (np.array(a, dtype="<f4") for a in (self.p, self.n, self.uv, self.f))
        I = np.array(self.idx, dtype="<u2")
        blobs, views, off = [], [], 0
        for arr, target in ((P, 34962), (N, 34962), (UV, 34962), (F, 34962), (I, 34963)):
            b = arr.tobytes()
            b += b"\0" * (-len(b) % 4)
            views.append({"buffer": 0, "byteOffset": off, "byteLength": arr.nbytes, "target": target})
            blobs.append(b)
            off += len(b)
        acc = [
            {"bufferView": 0, "componentType": 5126, "count": len(P), "type": "VEC3",
             "min": [float(x) for x in P.min(0)], "max": [float(x) for x in P.max(0)]},
            {"bufferView": 1, "componentType": 5126, "count": len(N), "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": len(UV), "type": "VEC2"},
            {"bufferView": 3, "componentType": 5126, "count": len(F), "type": "SCALAR"},
            {"bufferView": 4, "componentType": 5123, "count": len(I), "type": "SCALAR"},
        ]
        gltf = {"asset": {"version": "2.0", "generator": "NumeroUno +62 scripts/cards_mesh.py"},
                "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": name}],
                "meshes": [{"name": name, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2, "_FACE": 3},
                                                         "indices": 4, "material": 0, "mode": 4}]}],
                "materials": [{"name": name + "_mat", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1],
                                                                              "metallicFactor": 0.0, "roughnessFactor": 0.8}}],
                "buffers": [{"byteLength": off}], "bufferViews": views, "accessors": acc}
        js = json.dumps(gltf, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        binb = b"".join(blobs)
        with open(path, "wb") as fh:
            fh.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(binb)))
            fh.write(struct.pack("<I4s", len(js), b"JSON") + js)
            fh.write(struct.pack("<I4s", len(binb), b"BIN\0") + binb)
        return {"triangles": len(I) // 3, "vertices": len(P), "bytes": Path(path).stat().st_size}


def rounded_rect(w, h, r, seg):
    """Perimeter (counter-clockwise, y up) -> list of ((x, y), (nx, ny))."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            out.append(((cx + r * math.cos(a), cy + r * math.sin(a)), (math.cos(a), math.sin(a))))
    return out


def card():
    m, W, H, T, R, SEG = Mesh(), 1.0, 1.4, 0.012, 0.07, 4
    b = T / 2
    rim, inner = rounded_rect(W, H, R, SEG), rounded_rect(W - 2 * b, H - 2 * b, R - b, SEG)
    n = len(rim)
    front = [m.v((x, y, b), (0, 0, 1), (x / W + 0.5, 0.5 - y / H), 0) for (x, y), _ in inner]
    back = [m.v((x, y, -b), (0, 0, -1), (0.5 - x / W, 0.5 - y / H), 1) for (x, y), _ in inner]
    m.fan(front)
    m.fan(back)
    rings = []
    for pts, z, nz, v in ((inner, b, 1, 0.0), (rim, 0.0, 0, 0.01), (inner, -b, -1, 0.02)):
        rings.append([m.v((pts[i % n][0][0], pts[i % n][0][1], z), (pts[i % n][1][0], pts[i % n][1][1], nz), (i / n, v), 2)
                      for i in range(n + 1)])
    for a, c in ((rings[0], rings[1]), (rings[1], rings[2])):
        for i in range(n):
            m.quad(a[i], a[i + 1], c[i + 1], c[i])
    return m


def stack():
    m, W, D, Hh, R, SEG = Mesh(), 1.0, 1.4, 0.30, 0.07, 4
    per = rounded_rect(W, D, R, SEG)                  # (x, y) -> world (x, -z): keep +Z toward the player
    n = len(per)
    top = [m.v((x, Hh, -y), (0, 1, 0), (x / W + 0.5, 0.5 - y / D), 1) for (x, y), _ in per]
    m.fan(top)
    dist, acc = [0.0], 0.0
    for i in range(n):
        acc += math.dist(per[i][0], per[(i + 1) % n][0])
        dist.append(acc)
    hi = [m.v((per[i % n][0][0], Hh, -per[i % n][0][1]), (per[i % n][1][0], 0, -per[i % n][1][1]), (dist[i] / acc * 4, 0.0), 2) for i in range(n + 1)]
    lo = [m.v((per[i % n][0][0], 0.0, -per[i % n][0][1]), (per[i % n][1][0], 0, -per[i % n][1][1]), (dist[i] / acc * 4, 1.0), 2) for i in range(n + 1)]
    for i in range(n):
        m.quad(hi[i], hi[i + 1], lo[i + 1], lo[i])
    return m


def coin():
    m, R, T, N, B = Mesh(), 0.125, 0.03, 24, 0.004
    k = 122 / 256                                    # coin radius in a 256 px face tile
    ang = [2 * math.pi * i / N for i in range(N + 1)]

    def uv(x, z, rr, side):
        u, v = x / R * rr * k, z / R * rr * k
        return (0.25 + u * 0.5, 0.5 + v) if side == 0 else (0.75 - u * 0.5, 0.5 + v)
    ri = R - B
    top = [m.v((ri * math.cos(a), T / 2, ri * math.sin(a)), (0, 1, 0), uv(ri * math.cos(a), ri * math.sin(a), 1, 0), 0) for a in ang[:-1]]
    bot = [m.v((ri * math.cos(a), -T / 2, ri * math.sin(a)), (0, -1, 0), uv(ri * math.cos(a), ri * math.sin(a), 1, 1), 1) for a in ang[:-1]]
    m.fan(top)
    m.fan(bot)
    rings = []
    for rad, y, ny, rr, side in ((ri, T / 2, 1, 0.90, 0), (R, T / 2 - B, 0.35, 0.97, 0), (R, -T / 2 + B, -0.35, 0.97, 1), (ri, -T / 2, -1, 0.90, 1)):
        rings.append([m.v((rad * math.cos(a), y, rad * math.sin(a)), (math.cos(a), ny, math.sin(a)),
                          uv(R * math.cos(a), R * math.sin(a), rr, side), 2) for a in ang])
    for a, c in zip(rings, rings[1:]):
        for i in range(N):
            m.quad(a[i], a[i + 1], c[i + 1], c[i])
    return m


def main():
    stats = {"card_mesh_std.glb": card().write(cl.CARDS / "card_mesh_std.glb", "card_std"),
             "card_mesh_stack.glb": stack().write(cl.CARDS / "card_mesh_stack.glb", "card_stack"),
             "coin.glb": coin().write(cl.CARDS / "coin.glb", "coin")}
    budget = {"card_mesh_std.glb": 120, "card_mesh_stack.glb": 60, "coin.glb": 200}
    for k, s in stats.items():
        s["budget"] = budget[k]
        s["pass"] = s["triangles"] <= budget[k]
        print(k, s)
    cl.CACHE.mkdir(parents=True, exist_ok=True)
    (cl.CACHE / "mesh_stats.json").write_text(json.dumps(stats))


if __name__ == "__main__":
    main()
