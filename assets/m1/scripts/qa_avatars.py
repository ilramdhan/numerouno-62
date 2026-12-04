"""Avatar set checks (M4-E1-S04) on the SHIPPED files in avatars/. Blocking: every row must PASS.

    .venv/bin/python -I scripts/qa_avatars.py          prints the rows; exit code 1 on any FAIL

Imported by avatar_finish.py (QA.md "Avatars" section) and qa_audit.py (QA.md "Final summary").
Reads only. The shipped glbs are meshopt-compressed, so they are first decoded into the git-ignored work
directory avatars/src/qa_decoded/ (qa_lib.decoded_glbs); vertex and key data are read from those twins,
everything else from the shipped files themselves.

Reference data: scripts/qa_avatars_m1.json (the M1 palette offsets, bot names, face cells, clip names,
extracted once from the M1 commit) and design/assets/avatars.md section 3 (the reaction rows, mirrored
in SPEC_REACTIONS below).

Tolerances: POS_EPS / UV_EPS cover meshopt's quantisation (14-bit positions, 12-bit UVs);
POSE_EPS covers the 16-bit quaternion filter and `resample`'s key removal.
"""
from __future__ import annotations

import hashlib
import itertools
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import avatar_common as ac
from qa_lib import (ROOT, accessor, decoded_glbs, glb_chunks, glb_stats, image_size, ktx2_gpu_bytes, ktx2_info,
                    raw_rgba8_bytes, validate_glb)

AV = ROOT / "avatars"
SRC = AV / "src"
M1 = json.loads((Path(__file__).resolve().parent / "qa_avatars_m1.json").read_text())

POS_EPS = 1.5e-3          # m
UV_EPS = 1.5e-3           # UV units (0.38 px of the 256 px width)
IBM_EPS = 1e-4
POSE_EPS = 2e-3
GPU_LIMIT = 4 * 1024 * 1024
LOOPS = ("idle", "idle_b", "slump_idle", "slump_idle_far")
LIMIT_LOOP, LIMIT_ONESHOT = 4.0, 2.0
# clip -> the clip whose LAST frame it must start / end on (every other clip: the idle base pose). As in avatar_anim.py.
COLLAPSED_START = {"slump_idle": "collapse", "slump_idle_far": "collapse_far"}
COLLAPSED_END = {"collapse": "collapse", "slump_idle": "collapse", "collapse_far": "collapse_far", "slump_idle_far": "collapse_far"}
# crowded-seat variants (0.85-scale seats): played on the seat anchor with the hips on the stool, so the root may slide
# forward as far as `collapse` does but must never rise.
FAR_VARIANTS = {"collapse_far": "collapse", "slump_idle_far": "slump_idle"}
NO_LIFT_EPS, MAX_SLIDE = 1e-4, 0.23
# The 21 clips of the first M4-E1-S04 pass must stay value-identical: reference = anims.glb as shipped in this commit.
CLIPS_REF_COMMIT = "e0a4798"
CLIPS_REF = ["idle", "play_card", "draw_card", "recoil", "collapse", "shout", "win", "clap", "idle_b", "fidget", "draw_card_pile", "smug",
             "slump_idle", "fist_pump", "sulk", "laugh", "cry", "shock", "angry", "taunt_wave", "thumbs_up"]
# rows whose cells are 64 px (4 variants); every other row has 32 px cells
WIDE_PREFIX = ("tee_", "batik_", "jacket_", "jersey_", "koko_", "hoodie_", "glasses", "phones_", "towel", "lolli")
FIXED_ROWS = ("pants", "shoe", "ink", "paper")          # the same colour in every cell: any U is right
FLAIR_ROWS = ("flair_a", "flair_b")
KNOWN_WARNINGS = {"IMAGE_UNRECOGNIZED_FORMAT", "VALUE_NOT_IN_LIST", "NODE_SKINNED_MESH_NON_ROOT"}
# design/assets/avatars.md section 3: event -> reaction keys that must exist (and what they must carry)
SPEC_REACTIONS = {
    "Plays big draw (+6 and up)": ["big_draw_played"],
    "Receives big draw": ["big_draw_received"],
    "Hits 25 (mercy eliminated)": ["mercy_eliminated", "slump"],
    "Eliminates someone": ["eliminator"],
    "MERCY call (last card)": ["mercy_call"],
    "Win": ["win", "lose"],
    "Turn timer low": ["timer_low"],
    "Manual emotes (wheel, 6)": ["emote_laugh", "emote_cry", "emote_shock", "emote_angry", "emote_taunt_wave", "emote_thumbs_up"],
}
EMOTES = ["laugh", "cry", "shock", "angry", "taunt_wave", "thumbs_up"]

SKINNED = ["base_body"] + [f"hair_{k}" for k in ac.HAIR_KINDS] + [f"top_{k}" for k in ac.TOP_KINDS] + [f"acc_{k}" for k in ac.ACC_KINDS]
GLBS = SKINNED + ["flair", "anims"]


def budget_of(name):
    if name == "base_body":
        return ac.BUDGET["base_body"]
    return ac.BUDGET[name.split("_")[0]]


def mat4(a):
    """glTF column-major 16 floats -> 4 x 4 (row-major numpy)."""
    return np.asarray(a, dtype=np.float64).reshape(4, 4).T


def trs(n):
    if "matrix" in n:
        return mat4(n["matrix"])
    t = np.eye(4); t[:3, 3] = n.get("translation", [0, 0, 0])
    x, y, z, w = n.get("rotation", [0, 0, 0, 1])
    r = np.eye(4)
    r[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                 [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                 [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    s = np.diag(list(n.get("scale", [1, 1, 1])) + [1])
    return t @ r @ s


def world_rest(j):
    """{node name: world rest matrix} of every node."""
    nodes = j["nodes"]; parent = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i
    out = {}

    def w(i):
        if i not in out:
            out[i] = (w(parent[i]) if i in parent else np.eye(4)) @ trs(nodes[i])
        return out[i]
    return {nodes[i].get("name"): w(i) for i in range(len(nodes))}


def skin_data(j, blob):
    """(joint names, {name: inverse bind matrix}) of skin 0."""
    s = j["skins"][0]
    names = [j["nodes"][i].get("name") for i in s["joints"]]
    ibm = accessor(j, blob, s["inverseBindMatrices"])
    return names, {n: mat4(m) for n, m in zip(names, ibm)}


def prim_arrays(j, blob):
    """[(mesh name, material name, positions, uvs)] per primitive."""
    out = []
    for m in j.get("meshes", []):
        for p in m["primitives"]:
            a = p["attributes"]
            mat = j["materials"][p["material"]]["name"] if "material" in p else None
            out.append((m.get("name"), mat, accessor(j, blob, a["POSITION"]),
                        accessor(j, blob, a["TEXCOORD_0"]) if "TEXCOORD_0" in a else None))
    return out


def nearest(a, b):
    """Largest distance from a row of `a` to its nearest row of `b` (brute force; the meshes are small)."""
    worst = 0.0
    for i in range(0, len(a), 512):
        d = np.linalg.norm(a[i:i + 512, None, :] - b[None, :, :], axis=2)
        worst = max(worst, float(d.min(axis=1).max()))
    return worst


def row_of(y_px):
    """Slot row holding strip pixel row y (or None), with 1 px kept clear of the row's edges."""
    for r in ac.ROWS:
        y0 = ac.row_y(r)
        if y0 + 1 <= y_px <= y0 + ac.ROW_H - 1:
            return r
    return None


def uv_slots(uv, material):
    """(set of slots used, number of UVs outside every legal cell) for one primitive.

    Legal for avatar_face: cell 0 of the faces atlas. Legal for avatar_palette / avatar_hair: variant 0 cell of a non-flair row (32 px, or 64 px for the 4-variant
    rows; any U on the fixed rows) or batik tile 0. Legal for avatar_flair: any cell of the two flair rows.
    0.5 px is kept clear of every cell edge (bilinear filtering, no mips).
    """
    if material == "avatar_face":                      # the face plane sits on cell 0 of the 4 x 4 faces atlas
        bad = int(((uv < -UV_EPS) | (uv > 0.25 + UV_EPS)).any(axis=1).sum())
        return {"faces cell 0"}, bad
    x, y = uv[:, 0] * ac.STRIP, uv[:, 1] * ac.STRIP_H
    used, bad = set(), 0
    for xi, yi in zip(x, y):
        r = row_of(yi)
        if material == "avatar_flair":
            ok = r in FLAIR_ROWS and 0.5 <= xi % 32 <= 31.5 and 0 <= xi <= ac.STRIP
        elif r is not None and r not in FLAIR_ROWS:
            w = ac.STRIP if r in FIXED_ROWS else 64 if r.startswith(WIDE_PREFIX) else 32
            ok = 0.5 <= xi <= w - 0.5
        elif ac.BATIK_Y0 + 0.5 <= yi <= ac.BATIK_Y0 + 63.5 and 0.5 <= xi <= 63.5:
            ok, r = True, "batik_tile"
        else:
            ok = False
        used.add(r if ok else None); bad += not ok
    return used - {None}, bad


def uoffset_leaves(o, path=()):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == "uOffset":
                yield "/".join(map(str, path)) + "#" + str(o.get("id")), v
            else:
                yield from uoffset_leaves(v, path + (k,))
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from uoffset_leaves(v, path + (i,))


def pose_at(j, blob, anim, end):
    """{(bone, path): value at the first / last key} of one animation."""
    out = {}
    for ch in anim["channels"]:
        s = anim["samplers"][ch["sampler"]]
        v = accessor(j, blob, s["output"])
        out[(j["nodes"][ch["target"]["node"]].get("name"), ch["target"]["path"])] = v[-1 if end else 0]
    return out


def clip_keys(j, blob, anim):
    """{(bone, path): (times, values)} of one animation."""
    out = {}
    for ch in anim["channels"]:
        sm = anim["samplers"][ch["sampler"]]
        out[(j["nodes"][ch["target"]["node"]].get("name"), ch["target"]["path"])] = (accessor(j, blob, sm["input"])[:, 0], accessor(j, blob, sm["output"]))
    return out


def reference_anims():
    """Decoded anims.glb of CLIPS_REF_COMMIT (git show), or None when git / the commit is not available."""
    import subprocess
    ref_dir = SRC / "qa_ref"
    (ref_dir / "in").mkdir(parents=True, exist_ok=True)
    try:
        raw = subprocess.run(["git", "-C", str(ROOT), "show", f"{CLIPS_REF_COMMIT}:assets/m1/avatars/anims.glb"], capture_output=True, timeout=60)
    except Exception:                                                                    # noqa: BLE001
        return None
    if raw.returncode or raw.stdout[:4] != b"glTF":
        return None
    (ref_dir / "in" / "anims.glb").write_bytes(raw.stdout)
    return glb_chunks(decoded_glbs([ref_dir / "in" / "anims.glb"], ref_dir / "out")["anims"])


def pose_diff(a, b):
    """Largest component difference between two poses (quaternions compared up to sign); inf if the channels differ."""
    if set(a) != set(b):
        return float("inf")
    worst = 0.0
    for k in a:
        d = np.abs(a[k] - b[k]).max()
        if k[1] == "rotation":
            d = min(d, np.abs(a[k] + b[k]).max())
        worst = max(worst, float(d))
    return worst


def run(validate=True):
    """Returns (rows, detail). rows = [(check, value, limit, ok)]; detail = dict of tables for the QA.md Avatars section."""
    rows, detail, problems = [], {}, []

    def add(name, value, limit, ok, why=None):
        rows.append((name, str(value), str(limit), bool(ok)))
        if not ok:
            problems.append(f"{name}: {why or value}")

    missing = [f"{n}.glb" for n in GLBS if not (AV / f"{n}.glb").exists()]
    add("avatar glbs shipped", f"{len(GLBS) - len(missing)} of {len(GLBS)}", len(GLBS), not missing, f"missing {missing}")
    if missing:
        detail["problems"] = problems
        return rows, detail
    st = {n: glb_stats(AV / f"{n}.glb") for n in GLBS}
    dec = decoded_glbs([AV / f"{n}.glb" for n in GLBS], SRC / "qa_decoded")
    D = {n: glb_chunks(p) for n, p in dec.items()}

    # ------------------------------------------------------------------ 1. triangles
    tri_rows = []
    for n in SKINNED:
        bud = budget_of(n); t = st[n]["triangles"]
        tri_rows.append((f"avatars/{n}.glb", t, bud, t <= bud))
    for m in st["flair"]["per_mesh"]:
        tri_rows.append((f"avatars/flair.glb `{m['name']}`", m["triangles"], ac.BUDGET["flair"], m["triangles"] <= ac.BUDGET["flair"]))
    detail["tris"] = tri_rows
    over = [r[0] for r in tri_rows if not r[3]]
    add("triangle budgets (body 2,500 / hair 500 / top 400 / acc 200 / flair 150 per mesh)", f"{len(tri_rows) - len(over)} of {len(tri_rows)} within budget",
        "all", not over, f"over budget: {over}")
    flair_names = sorted(m["name"] for m in st["flair"]["per_mesh"])
    add("flair.glb meshes", ", ".join(flair_names), ", ".join(sorted(f"flair_{k}" for k in ac.FLAIR_KINDS)),
        flair_names == sorted(f"flair_{k}" for k in ac.FLAIR_KINDS))
    ftri = {m["name"]: m["triangles"] for m in st["flair"]["per_mesh"]}
    combos, worst = 0, (0, None)
    for h, t, a, f in itertools.product(ac.HAIR_KINDS, ac.TOP_KINDS, ["none"] + ac.ACC_KINDS, ac.FLAIR_KINDS):
        if h in ac.ACC_INCOMPAT.get(a, []):
            continue
        combos += 1
        tot = st["base_body"]["triangles"] + st[f"hair_{h}"]["triangles"] + st[f"top_{t}"]["triangles"] \
            + (st[f"acc_{a}"]["triangles"] if a != "none" else 0) + ftri.get(f"flair_{f}", 10 ** 6)
        if tot > worst[0]:
            worst = (tot, f"{h} + {t} + {a} + {f}")
    detail["worst"] = worst; detail["combos"] = combos
    add(f"worst-case avatar incl. accessory and flair, over the {combos:,} legal combinations ({worst[1]})", f"{worst[0]:,} tris",
        f"{ac.BUDGET['avatar_total']:,}", worst[0] <= ac.BUDGET["avatar_total"])

    # ------------------------------------------------------------------ 2. joints / re-binding
    wb = world_rest(D["base_body"][0])
    bad_names, bad_bind, bind_rows = [], [], []
    for n in SKINNED:
        j, blob = D[n]
        if not j.get("skins"):
            bad_names.append(f"{n}: no skin"); continue
        names, ibm = skin_data(j, blob)
        if sorted(names) != sorted(ac.BONES) or len(names) != 18:
            bad_names.append(f"{n}: {len(names)} joints, differs by {sorted(set(names) ^ set(ac.BONES))}")
            continue
        wn = world_rest(j)
        rest = max(float(np.abs(wn[b] - wb[b]).max()) for b in ac.BONES)          # same rest skeleton as the body
        # meshopt's quantisation folds one de-quantisation matrix Q (scale + translation, the same for every
        # joint) into the inverse bind matrices: IBM_shipped[b] = IBM_true[b] @ Q, and IBM_true[b] = inverse(body rest[b]).
        q = [wb[b] @ ibm[b] for b in ac.BONES]
        spread = max(float(np.abs(x - q[0]).max()) for x in q)
        sc = np.diag(q[0])[:3]
        shape = float(np.abs(q[0][:3, :3] - np.diag(sc)).max()) + float(sc.max() - sc.min()) + float(np.abs(q[0][3] - [0, 0, 0, 1]).max())
        ok = rest <= IBM_EPS and spread <= IBM_EPS and shape <= IBM_EPS and sc.min() > 0
        bind_rows.append((n, rest, spread, float(sc[0]), ok))
        if not ok:
            bad_bind.append(n)
        D[n] = (j, blob, q[0])
    detail["bind"] = bind_rows
    add("joint names: every skinned glb has exactly the 18 `BONES`", f"{len(SKINNED) - len(bad_names)} of {len(SKINNED)}", "all", not bad_names, "; ".join(bad_names))
    add("flair.glb is unskinned, nodes at identity (origin = table contact point)",
        f"skins {len(D['flair'][0].get('skins', []))}, nodes with a transform {sum(1 for x in D['flair'][0]['nodes'] if set(x) & {'translation', 'rotation', 'scale', 'matrix'})}",
        "0, 0", not D["flair"][0].get("skins") and not any(set(x) & {"translation", "rotation", "scale", "matrix"} for x in D["flair"][0]["nodes"]))
    add(f"re-binding by name: rest skeleton and inverse bind matrices agree with the body's (eps {IBM_EPS:g})",
        f"{len(bind_rows) - len(bad_bind)} of {len(SKINNED)}; worst rest diff {max((r[1] for r in bind_rows), default=9):.1e}, IBM spread {max((r[2] for r in bind_rows), default=9):.1e}",
        "all", not bad_bind and not bad_names, f"inconsistent: {bad_bind}")

    # ------------------------------------------------------------------ 3. geometry vs source, palette
    geo_rows, uv_rows, bad_geo, bad_uv, mats_seen = [], [], [], [], set()
    for n in SKINNED + ["flair"]:
        entry = D[n]; j, blob = entry[0], entry[1]
        q = entry[2] if len(entry) > 2 else np.eye(4)
        sj, sblob = glb_chunks(SRC / f"{n}.glb")
        ship = prim_arrays(j, blob); src = prim_arrays(sj, sblob)
        if not all(p[3] is not None for p in ship + src):
            bad_geo.append(f"{n}: a primitive without TEXCOORD_0"); continue
        a = np.concatenate([np.hstack([p[2] @ q[:3, :3].T + q[:3, 3], p[3]]) for p in ship])
        b = np.concatenate([np.hstack([p[2], p[3]]) for p in src])
        dp = max(nearest(a[:, :3], b[:, :3]), nearest(b[:, :3], a[:, :3]))
        duv = max(nearest(a, b), nearest(b, a))          # position + UV as one 5-vector: each vertex keeps ITS uv
        okg = dp <= POS_EPS and duv <= POS_EPS + UV_EPS
        geo_rows.append((n, len(a), len(b), dp, duv, okg))
        if not okg:
            bad_geo.append(n)
        for mesh, mat, _pos, uv in ship:
            mats_seen.add(mat)
            used, bad = uv_slots(uv, mat)
            uv_rows.append((n, mesh, mat, len(uv), ", ".join(sorted(used, key=lambda r: ac.ROWS.index(r) if r in ac.ROWS else 99)), bad))
            if bad or (n == "flair") != (mat == "avatar_flair"):
                bad_uv.append(f"{n}/{mat}: {bad} UVs outside")
    detail["geo"] = geo_rows; detail["uv"] = uv_rows
    add(f"shipped geometry equals the generator output (positions after de-quantisation, eps {POS_EPS * 1000:g} mm; UVs eps {UV_EPS:g})",
        f"{len(geo_rows) - len(bad_geo)} of {len(SKINNED) + 1}; worst {max((r[3] for r in geo_rows), default=9) * 1000:.2f} mm", "all", not bad_geo, f"{bad_geo}")
    add("palette: every UV of every mesh inside a legal cell of its slot row (variant 0, or a flair cell)",
        f"{sum(r[3] for r in uv_rows):,} UVs, {sum(r[5] for r in uv_rows)} outside", "0 outside", not bad_uv, "; ".join(bad_uv))
    add("material names", ", ".join(sorted(mats_seen)), "avatar_face, avatar_flair, avatar_hair, avatar_palette",
        mats_seen == {"avatar_palette", "avatar_hair", "avatar_face", "avatar_flair"} and set(M1["materials"]) <= mats_seen)
    size = image_size(AV / "palette_strip.png")[0]
    add("`avatars/palette_strip.png` size", f"{size[0]} x {size[1]}", f"{ac.STRIP} x {ac.STRIP_H}", tuple(size) == (ac.STRIP, ac.STRIP_H))

    pal = json.loads((AV / "palette.json").read_text())
    bots = json.loads((AV / "bot_presets.json").read_text())["bots"]
    perr = []
    lists = [("skin", pal["skin"], ac.BODY_STEP, 8, None)]
    lists += [(f"hair.{k}", pal["hair"][k], ac.BODY_STEP, 8, f"hair_{k}") for k in ac.HAIR_KINDS] + [("hair.underHair", pal["hair"]["underHair"], ac.BODY_STEP, 8, None)]
    lists += [(f"tops.{k}", pal["tops"][k], ac.TOP_STEP, 4, f"top_{k}") for k in ac.TOP_KINDS]
    lists += [(f"accessories.{k}", pal["accessories"][k]["variants"], ac.TOP_STEP, 4, f"acc_{k}") for k in ac.ACC_KINDS]
    n_off = 0
    for key, lst, step, cells, mesh in lists:
        if mesh and not (AV / f"{mesh}.glb").exists():
            perr.append(f"{key}: no avatars/{mesh}.glb")
        if len(lst) > cells or len(lst) * step > 1 + 1e-9:
            perr.append(f"{key}: {len(lst)} variants x step {step} leaves the strip")
        for i, v in enumerate(lst):
            n_off += 1
            if abs(v["uOffset"] - i * step) > 1e-6 or not 0 <= v["uOffset"] < 1:
                perr.append(f"{key}[{i}]: uOffset {v['uOffset']}")
    for k in ac.ACC_KINDS:
        if pal["accessories"][k]["mesh"] != f"avatars/acc_{k}.glb" or sorted(pal["accessories"][k]["incompatibleHair"]) != sorted(ac.ACC_INCOMPAT.get(k, [])):
            perr.append(f"accessories.{k}: mesh / incompatibleHair")
    if sorted((x["accessory"], x["hair"]) for x in pal["incompatible"]) != sorted((a, h) for a, hs in ac.ACC_INCOMPAT.items() for h in hs):
        perr.append("incompatible list differs from ACC_INCOMPAT")
    if sorted(pal["flair"]["nodes"].values()) != flair_names or pal["flair"]["mesh"] != "avatars/flair.glb" or pal["flair"]["material"] != "avatar_flair":
        perr.append("flair nodes / mesh / material")
    if sorted(pal["hair"]["withUnderHair"]) != sorted(k for k in ac.HAIR_KINDS if st[f"hair_{k}"]["primitives"] == 2):
        perr.append("hair.withUnderHair does not match the two-primitive hair glbs")
    add("palette.json: U offsets = variant x step, inside the strip, every kind resolves to a shipped mesh", f"{n_off} offsets, {len(perr)} problems", "0 problems", not perr, "; ".join(perr))

    berr = []
    by = lambda lst, key: {v["id"]: v for v in lst}                                        # noqa: E731
    for b in bots:
        nm = b.get("name")
        try:
            for mk in ("hairMesh", "topMesh", "accMesh", "flairMesh"):
                if b[mk] is not None and not (ROOT / b[mk]).exists():
                    berr.append(f"{nm}: {mk} {b[mk]} not shipped")
            if b["hairMesh"] != f"avatars/hair_{b['hair']}.glb" or b["topMesh"] != f"avatars/top_{b['top']}.glb":
                berr.append(f"{nm}: mesh path does not match hair / top kind")
            if pal["skin"][b["skinIndex"]]["id"] != b["skin"] or pal["skin"][b["skinIndex"]]["uOffset"] != b["skinUOffset"]:
                berr.append(f"{nm}: skin")
            if pal["hair"][b["hair"]][b["hairVariant"]]["uOffset"] != b["hairUOffset"]:
                berr.append(f"{nm}: hair offset")
            under = b["hair"] in pal["hair"]["withUnderHair"]
            if under != (b["underHairVariant"] is not None) or (under and pal["hair"]["underHair"][b["underHairVariant"]]["uOffset"] != b["underHairUOffset"]):
                berr.append(f"{nm}: under-hair")
            cw = pal["tops"][b["top"]][b["colourwayIndex"]]
            if cw["id"] != b["colourway"] or cw["uOffset"] != b["topUOffset"]:
                berr.append(f"{nm}: top colourway")
            if b["acc"] == "none":
                if b["accMesh"] is not None:
                    berr.append(f"{nm}: acc none with a mesh")
            else:
                a = pal["accessories"][b["acc"]]
                if b["accMesh"] != a["mesh"] or a["variants"][b["accVariant"]]["uOffset"] != b["accUOffset"]:
                    berr.append(f"{nm}: accessory")
                if b["hair"] in ac.ACC_INCOMPAT.get(b["acc"], []):
                    berr.append(f"{nm}: incompatible pair {b['acc']} x {b['hair']}")
            if b["flairMesh"] != "avatars/flair.glb" or b["flairNode"] != pal["flair"]["nodes"][b["flair"]] or b["flairNode"] not in flair_names:
                berr.append(f"{nm}: flair")
            for k in [k for k in b if k.endswith("UOffset") and b[k] is not None]:
                if not 0 <= b[k] < 1:
                    berr.append(f"{nm}: {k} {b[k]} out of range")
        except (KeyError, IndexError, TypeError) as ex:
            berr.append(f"{nm}: {type(ex).__name__} {ex}")
    add("bot_presets.json: 10 bots, every mesh / offset / node resolves, no incompatible hair + accessory pair", f"{len(bots)} bots, {len(berr)} problems",
        "10 bots, 0 problems", len(bots) == 10 and not berr, "; ".join(berr))
    now = dict(uoffset_leaves(pal))
    moved = [k for k, v in M1["paletteUOffsets"].items() if now.get(k) != v]
    names_ok = [b["name"] for b in bots] == M1["botNames"] and all(set(M1["botKeys"]) <= set(b) for b in bots)
    add("M1 compatibility: the 48 M1 U offsets (same id at the same place), the 10 bot names and the M1 preset keys", f"{len(moved)} offsets moved; names and keys {'equal' if names_ok else 'DIFFER'}",
        "0 moved; equal", not moved and names_ok, f"moved {moved[:6]}")
    gone = [f for f in M1["files"] if not (AV / f).exists()]
    add("M1 file names still shipped", f"{len(M1['files']) - len(gone)} of {len(M1['files'])}", "all", not gone, f"{gone}")

    # ------------------------------------------------------------------ 4. clips
    j, blob = D["anims"]
    anims = {a["name"]: a for a in j["animations"]}
    names = [a["name"] for a in j["animations"]]
    add("clips in anims.glb", f"{len(names)}: {', '.join(names)}", f"the {len(ac.CLIPS)} names of `CLIPS`, in order (the 8 M1 names first, then the 13 of the first M4-E1-S04 pass)",
        names == ac.CLIPS and names[:8] == M1["clips"] and names[:21] == CLIPS_REF and len(names) == 23)
    ref = reference_anims()
    if ref is None:
        add(f"the 21 earlier clips are value-identical to anims.glb of commit {CLIPS_REF_COMMIT}", "reference not readable (git show failed)", "identical", False)
    else:
        rj_, rblob = ref
        ranims = {a["name"]: a for a in rj_["animations"]}
        worst_ref, differ = 0.0, []
        for c in CLIPS_REF:
            if c not in anims or c not in ranims:
                differ.append(c); continue
            ka, kb = clip_keys(j, blob, anims[c]), clip_keys(rj_, rblob, ranims[c])
            same = set(ka) == set(kb) and all(ka[k][0].shape == kb[k][0].shape and ka[k][1].shape == kb[k][1].shape for k in ka)
            d = max((max(float(np.abs(ka[k][0] - kb[k][0]).max()), float(np.abs(ka[k][1] - kb[k][1]).max())) for k in ka), default=0.0) if same else float("inf")
            worst_ref = max(worst_ref, d)
            if d > 0:
                differ.append(c)
        add(f"the 21 earlier clips are value-identical to anims.glb of commit {CLIPS_REF_COMMIT} (same channels, key times and key values in the packed file)",
            f"{len(CLIPS_REF) - len(differ)} of 21 identical, largest difference {worst_ref:g}", "21 identical, 0", not differ, f"differ: {differ}")
    targets = {j["nodes"][c["target"]["node"]].get("name") for a in j["animations"] for c in a["channels"]}
    add("clip channels target the 18 bones by name", f"{len(targets)} target nodes, {len(targets - set(ac.BONES))} unknown", "18, 0", targets == set(ac.BONES))
    clip_rows, bad_dur, bad_fps, bad_pose = [], [], [], []
    base = pose_at(j, blob, anims["idle"], False) if "idle" in anims else {}
    ends = {c: pose_at(j, blob, anims[c], True) for c in set(COLLAPSED_END.values()) if c in anims}     # the collapsed poses
    coll = ends.get("collapse", {})
    for c in names:
        a = anims[c]
        times = np.concatenate([accessor(j, blob, s["input"])[:, 0] for s in a["samplers"]])
        dur = float(times.max()); lim = LIMIT_LOOP if c in LOOPS else LIMIT_ONESHOT
        offgrid = float(np.abs(times * 24 - np.round(times * 24)).max())
        ds = pose_diff(pose_at(j, blob, a, False), ends.get(COLLAPSED_START[c], {}) if c in COLLAPSED_START else base)
        de = pose_diff(pose_at(j, blob, a, True), ends.get(COLLAPSED_END[c], {}) if c in COLLAPSED_END else base)
        okd = dur <= lim + 1e-6 and float(times.min()) < 1e-6
        okf = offgrid <= 1e-3
        okp = ds <= POSE_EPS and de <= POSE_EPS
        clip_rows.append((c, dur, round(dur * 24), lim, c in LOOPS, f"`{COLLAPSED_START[c]}` end" if c in COLLAPSED_START else "idle", ds,
                          f"`{COLLAPSED_END[c]}` end" if c in COLLAPSED_END else "idle", de, okd and okf and okp))
        bad_dur += [] if okd else [c]; bad_fps += [] if okf else [c]; bad_pose += [] if okp else [c]
    detail["clips"] = clip_rows
    add(f"clip length: one-shots <= {LIMIT_ONESHOT:g} s, loops ({', '.join(LOOPS)}) <= {LIMIT_LOOP:g} s", f"longest one-shot {max((r[1] for r in clip_rows if not r[4]), default=0):.3f} s, longest loop {max((r[1] for r in clip_rows if r[4]), default=0):.3f} s",
        f"{LIMIT_ONESHOT:g} s / {LIMIT_LOOP:g} s", not bad_dur and len(clip_rows) == len(ac.CLIPS), f"{bad_dur}")
    add("clips sampled at 24 fps (every key time on the 1/24 s grid)", f"{len(bad_fps)} clips off the grid", "0", not bad_fps, f"{bad_fps}")
    add(f"clip poses in the packed file: start and end on the idle base pose; `collapse` / `collapse_far` end collapsed; `slump_idle` starts and ends on `collapse`'s last frame, `slump_idle_far` on `collapse_far`'s (eps {POSE_EPS:g})",
        f"worst start {max((r[6] for r in clip_rows), default=9):.1e}, worst end {max((r[8] for r in clip_rows), default=9):.1e}", f"{POSE_EPS:g}", not bad_pose and bool(base), f"{bad_pose}")
    sep = min((pose_diff(e, base) for e in ends.values()), default=0.0) if base and len(ends) == 2 else 0.0
    sep2 = pose_diff(ends["collapse"], ends["collapse_far"]) if len(ends) == 2 else 0.0
    add("`collapse` and `collapse_far` really end away from the idle pose, and on different poses from each other", f"{sep:.2f}, {sep2:.2f}", "> 0.05", sep > 0.05 and sep2 > 0.05)
    # crowded-seat variants: root translation on every key (keys are linearly interpolated, so keys bound every frame)
    root0 = base.get(("root", "translation"))
    far_rows, far_bad = [], []
    for c in FAR_VARIANTS:
        if c not in anims or root0 is None:
            far_bad.append(c); continue
        k = clip_keys(j, blob, anims[c]).get(("root", "translation"))
        if k is None:
            far_bad.append(c); continue
        d = k[1] - root0                                   # glTF: +Y up, +Z = the avatar's front
        lift, drop, fwd, side = float(d[:, 1].max()), float(d[:, 1].min()), float(d[:, 2].max()), float(np.abs(d[:, 0]).max())
        ok = abs(lift) <= NO_LIFT_EPS and abs(drop) <= NO_LIFT_EPS and fwd <= MAX_SLIDE + NO_LIFT_EPS
        far_rows.append((c, len(k[0]), lift, drop, fwd, side, ok))
        if not ok:
            far_bad.append(c)
    detail["far"] = far_rows
    add(f"`collapse_far` / `slump_idle_far`: zero root lift on every key (|dy| <= {NO_LIFT_EPS:g} m) and root forward slide <= {MAX_SLIDE:g} m",
        "; ".join(f"{r[0]} dy {r[3]:+.4f}..{r[2]:+.4f}, forward {r[4]:.3f}" for r in far_rows) or "no data", f"0 lift, <= {MAX_SLIDE:g} m", not far_bad and len(far_rows) == 2, f"{far_bad}")
    nbytes = (AV / "anims.glb").stat().st_size
    add("`avatars/anims.glb` size", f"{nbytes:,} B", f"{ac.BUDGET['anims_bytes']:,} B", nbytes <= ac.BUDGET["anims_bytes"])

    # ------------------------------------------------------------------ 5. reactions.json
    rerr = []
    faces = json.loads((AV / "faces_atlas.json").read_text())["faces"]
    face_ids = [f["id"] for f in faces]
    try:
        rj = json.loads((AV / "reactions.json").read_text())
        R = rj["reactions"]
        n_crowded = 0
        for key, r in R.items():
            for e in (r["choice"] if "choice" in r else [r]):
                if e.get("clip") not in names:
                    rerr.append(f"{key}: clip {e.get('clip')}")
                for f in ("face", "settleFace"):
                    if (f == "face" or f in e) and e.get(f) not in face_ids:
                        rerr.append(f"{key}: {f} {e.get(f)}")
            if "then" in r and r["then"] not in R:
                rerr.append(f"{key}: then {r['then']}")
            if "prop" in r and r["prop"] not in rj["props"]:
                rerr.append(f"{key}: prop {r['prop']}")
            if "crowded" in r:                          # 0.85-scale seats: field overrides; the clip must be the registered variant
                cc = r["crowded"].get("clip")
                n_crowded += 1
                if cc not in names:
                    rerr.append(f"{key}: crowded clip {cc} is not in anims.glb")
                elif rj["clips"].get(cc, {}).get("variantOf") != r.get("clip") or FAR_VARIANTS.get(cc) != r.get("clip"):
                    rerr.append(f"{key}: crowded clip {cc} is not the registered variant of {r.get('clip')}")
                elif rj["clips"][cc]["loop"] != rj["clips"][r["clip"]]["loop"] or bool(r.get("loop")) != rj["clips"][cc]["loop"]:
                    rerr.append(f"{key}: crowded clip {cc} has a different loop flag")
                elif rj["clips"][cc].get("seatScale") != 0.85:
                    rerr.append(f"{key}: crowded clip {cc} seatScale")
                if set(r["crowded"]) - {"clip", "face", "settleFace", "settleAt", "prop"}:
                    rerr.append(f"{key}: crowded overrides {sorted(r['crowded'])}")
                if "then" in r and "crowded" not in R.get(r["then"], {}):
                    rerr.append(f"{key}: crowded, but its `then` row {r['then']} is not")
        if n_crowded != len(FAR_VARIANTS) or sorted(R[k]["crowded"]["clip"] for k in R if "crowded" in R[k]) != sorted(FAR_VARIANTS):
            rerr.append("crowded overrides do not cover exactly collapse_far and slump_idle_far")
        if not 0 < rj["thresholds"].get("crowdedScaleBelow", 0) <= 1:
            rerr.append("thresholds.crowdedScaleBelow must be in (0, 1]")
        for ev, keys in SPEC_REACTIONS.items():
            rerr += [f"avatars.md row '{ev}': no reaction {k}" for k in keys if k not in R]
        if "mercy_eliminated" in R:
            me = R["mercy_eliminated"]
            if me.get("clip") != "collapse" or me.get("then") != "slump" or not me.get("prop") or R.get("slump", {}).get("clip") != "slump_idle" or not R.get("slump", {}).get("loop"):
                rerr.append("mercy_eliminated: must be collapse + speech prop, then the looping slump")
        if "lose" in R and sorted(e["clip"] for e in R["lose"].get("choice", [])) != ["clap", "sulk"]:
            rerr.append("lose: must be a choice of clap / sulk")
        if rj["emotes"] != EMOTES:
            rerr.append(f"emotes {rj['emotes']}")
        if any(c not in names for c in rj["idles"]):
            rerr.append("idles")
        for c in names:
            rc = rj["clips"].get(c)
            row = next(x for x in clip_rows if x[0] == c)
            if not rc or abs(rc["seconds"] - row[1]) > 1e-3 or rc["frames"] != row[2] or rc["loop"] != row[4] or rc["startsOn"] != ("collapsed" if c in COLLAPSED_START else "idle") or rc["endsOn"] != ("collapsed" if c in COLLAPSED_END else "idle") \
                    or rc.get("variantOf") != FAR_VARIANTS.get(c):
                rerr.append(f"clips.{c} disagrees with anims.glb")
        if set(rj["clips"]) != set(names):
            rerr.append("clips keys differ from anims.glb")
        n_r = len(R)
    except Exception as ex:                                                              # noqa: BLE001
        rerr.append(f"{type(ex).__name__}: {ex}"); n_r = 0
    add("reactions.json: every clip / face / then / prop resolves, every avatars.md section 3 row covered, the 6 emotes, clip table equals anims.glb, "
        "`crowded` overrides resolve (clip exists, is the registered variant, same loop flag)",
        f"{n_r} reactions, {len(rerr)} problems", "0 problems", not rerr, "; ".join(rerr))

    # ------------------------------------------------------------------ 6. textures
    kt = ktx2_info(AV / "faces_atlas.ktx2") if (AV / "faces_atlas.ktx2").exists() else None
    strip_gpu = raw_rgba8_bytes(size[0], size[1], mips=False)
    faces_gpu = ktx2_gpu_bytes(kt) if kt else 10 ** 9
    imgs = sorted(p.name for p in AV.iterdir() if p.suffix in (".png", ".ktx2", ".jpg", ".webp"))
    detail["tex"] = {"strip": strip_gpu, "faces": faces_gpu, "files": imgs,
                     "png_fallback": raw_rgba8_bytes(1024, 1024, True) + strip_gpu}
    add("avatar textures on the GPU: palette strip (RGBA8, no mips) + faces atlas (KTX2 UASTC -> 8 bpp, all mips)",
        f"{strip_gpu:,} + {faces_gpu:,} = {strip_gpu + faces_gpu:,} B ({(strip_gpu + faces_gpu) / 1048576:.2f} MiB)", f"{GPU_LIMIT:,} B (4 MiB)",
        strip_gpu + faces_gpu <= GPU_LIMIT and imgs == ["faces_atlas.ktx2", "faces_atlas.png", "palette_strip.png"], f"files {imgs}")
    add("KTX2 where the M1 set had it: `faces_atlas.ktx2` 1024 x 1024, UASTC, sRGB, full mip chain",
        f"{kt['width']} x {kt['height']}, {kt['model']}, {kt['transfer']}, {kt['levels']} levels" if kt else "missing", "1024 x 1024, UASTC, sRGB, 11 levels",
        bool(kt) and (kt["width"], kt["height"], kt["model"], kt["transfer"], kt["full_mip_chain"]) == (1024, 1024, "UASTC", "sRGB", True))
    same_cells = [{k: f[k] for k in ("id", "index", "col", "row")} for f in faces] == M1["faces"]
    same_png = hashlib.sha256((AV / "faces_atlas.png").read_bytes()).hexdigest() == M1["facesAtlasPngSha256"]
    add("faces atlas unchanged from M1: 16 cells, same ids and indices, same PNG bytes", f"{len(faces)} cells, cells {'equal' if same_cells else 'DIFFER'}, PNG {'identical' if same_png else 'DIFFERS'}",
        "16, equal, identical", len(faces) == 16 and same_cells and same_png)
    uri_bad = []
    for n in SKINNED + ["flair"]:
        want = {"palette_strip.png", "faces_atlas.ktx2", "faces_atlas.png"} if n == "base_body" else {"palette_strip.png"}
        if set(st[n]["image_uris"]) != want:
            uri_bad.append(n)
        for m in st[n]["materials"]:
            tex = m.get("pbrMetallicRoughness", {}).get("baseColorTexture", {}).get("index")
            if tex != (1 if m["name"] == "avatar_face" else 0) or (m["name"] != "avatar_face" and m.get("extras", {}).get("mipmaps") is not False):
                uri_bad.append(f"{n}/{m['name']}")
    add("glb texture references: palette materials -> `palette_strip.png` (extras.mipmaps false), face -> `faces_atlas.ktx2` with the PNG fallback", f"{len(uri_bad)} wrong", "0", not uri_bad, f"{uri_bad}")

    # ------------------------------------------------------------------ 7. glTF validation
    if validate:
        vrows, vbad = [], []
        for n in GLBS:
            e, w = validate_glb(AV / f"{n}.glb")
            ok = e == 0 and set(w) <= KNOWN_WARNINGS
            vrows.append((n, e, ", ".join(w) or "none", ok))
            if not ok:
                vbad.append(n)
        detail["validate"] = vrows
        add(f"glTF-Validator (`gltf-transform validate`): 0 errors in every shipped glb; warnings only from the known set ({', '.join(sorted(KNOWN_WARNINGS))})",
            f"{len(GLBS) - len(vbad)} of {len(GLBS)} clean", "all", not vbad, f"{vbad}")
    detail["problems"] = problems
    detail["stats"] = st
    return rows, detail


def main():
    rows, detail = run()
    for name, value, limit, ok in rows:
        print("PASS" if ok else "FAIL", "|", name, "|", value, "|", limit)
    for p in detail["problems"]:
        print("  PROBLEM", p)
    bad = sum(1 for r in rows if not r[3])
    print(f"avatars: {len(rows) - bad} PASS / {bad} FAIL")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
