"""QA for the M4 arena pack A2-A4 (M4-E1-S00): checks the SHIPPED files in assets/m4/arenas/<arena>/ and writes
the "Arenas A2-A4" section of QA.md plus assets/m4/manifest.json (same entry schema as manifest.json).

Run last, from the pack root:  .venv/bin/python -I scripts/env_qa_arenas.py        (exit code 1 on any FAIL)

Reads: the shipped glbs (decoded with scripts/qa_glb_decode.cjs: meshopt + quantisation removed), KTX2 headers,
the PNG twins, src/finish.json + src/inspect_*.txt (written by env_finish.py), the previews in assets/m4/preview/.
Nothing is measured in a browser or on a device."""
import sys, os, json, math, subprocess
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ.pop("ENV_ARENA", None)            # constants below are the shared ones (table, ring)
import numpy as np
from PIL import Image
from env_common import TABLE_A, TABLE_B, TABLE_Y, RING_OUT, LM, LM_TABLE, M4, REPO, ROOT, ENV, ARENA_IDS
from brandlib import upsert_section
from qa_lib import MB, glb_json, glb_stats, ktx2_info, ktx2_gpu_bytes, decoded_glbs, glb_chunks, accessor, validate_glb

ARENAS = [a for a in ARENA_IDS if a != "warung"]
SHARED_DRAWS = 4                 # table (wood + felt) 2, stools 1 (instanced), blob shadows 1 (instanced)
FELT_SD_MAX = 0.015
POOL_BAND = (0.85, 0.97)         # linear luminance of the lightmap over the table centre (warung: 0.931)
LUM = np.array([.2126, .7152, .0722])
WORK = M4 / "arenas" / ".qa_work"


def srgb_to_lin(a):
    a = np.asarray(a, np.float64) / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def node_world(j):
    """World matrix per node index (column-vector convention)."""
    def local(n):
        if "matrix" in n:
            return np.array(n["matrix"], np.float64).reshape(4, 4).T
        t, r, s = n.get("translation", [0, 0, 0]), n.get("rotation", [0, 0, 0, 1]), n.get("scale", [1, 1, 1])
        x, y, z, w = r
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R * np.array(s); M[:3, 3] = t
        return M
    nodes = j.get("nodes", []); parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
    out = {}
    def world(i):
        if i not in out:
            out[i] = (world(parent[i]) @ local(nodes[i])) if i in parent else local(nodes[i])
        return out[i]
    return [world(i) for i in range(len(nodes))]


def world_geometry(path):
    """[(node name, material name, positions (n,3) world, uv1 (n,2) or None)] of a decoded glb."""
    j, blob = glb_chunks(path); W = node_world(j); out = []
    for i, n in enumerate(j.get("nodes", [])):
        if "mesh" not in n:
            continue
        for p in j["meshes"][n["mesh"]]["primitives"]:
            pos = accessor(j, blob, p["attributes"]["POSITION"])
            pos = (W[i] @ np.c_[pos, np.ones(len(pos))].T).T[:, :3]
            uv1 = accessor(j, blob, p["attributes"]["TEXCOORD_1"]) if "TEXCOORD_1" in p["attributes"] else None
            mat = j["materials"][p["material"]]["name"] if "material" in p else ""
            out.append((n.get("name", ""), mat, pos, uv1))
    return out


def ring_violations(pos):
    a, b = TABLE_A * RING_OUT, TABLE_B * RING_OUT
    return int(((pos[:, 1] > 0.03) & ((pos[:, 0] / a) ** 2 + (pos[:, 2] / b) ** 2 < 1.0)).sum())


class Report:
    def __init__(s):
        s.rows, s.fails = [], 0

    def add(s, arena, check, value, limit, ok):
        s.rows.append((arena, check, str(value), str(limit), bool(ok))); s.fails += (not ok)


def check_arena(a, R, manifest):
    D = M4 / "arenas" / a; S = D / "src"
    fin = json.loads((S / "finish.json").read_text()); bud = fin["budget"]
    glbs = [D / r["file"] for r in fin["rows"]]
    arena_glb = D / f"{a}.glb"
    anim = [n for spec in fin["animated"] for n in spec["nodes"]]
    # ---- triangles, meshes, draw calls
    stats = {g.name: glb_stats(g) for g in glbs}
    tris = sum(s["triangles"] for s in stats.values())
    R.add(a, "triangles (arena + animated glbs)", f"{tris:,}", f"<= {bud['tris']:,}", tris <= bud["tris"])
    R.add(a, f"`{a}.glb` meshes (opaque / cutout / emissive)", stats[arena_glb.name]["meshes"], "<= 3", stats[arena_glb.name]["meshes"] <= 3)
    prims = sum(s["primitives"] for s in stats.values()); draws = prims + SHARED_DRAWS
    R.add(a, "estimated draw calls (arena prims + animated prims + table 2 + stools 1 + blobs 1)", f"{prims} + {SHARED_DRAWS} = {draws}", f"<= {bud['draws']}", draws <= bud["draws"])
    # ---- textures
    gpu = 0
    for t in (f"{a}_atlas", f"{a}_lightmap", f"felt_{a}"):
        k = ktx2_info(D / f"{t}.ktx2"); g = ktx2_gpu_bytes(k); gpu += g
        w, h = Image.open(D / f"{t}.png").size
        ok = k["model"] == "UASTC" and k["full_mip_chain"] and k["transfer"] == "sRGB" and (k["width"], k["height"]) == (w, h) and max(w, h) <= 2048
        R.add(a, f"`{t}.ktx2` {k['width']}x{k['height']}, {k['model']}, {k['levels']} mips, {k['transfer']}", f"{g / MB:.2f} MB GPU", "UASTC, full mips, sRGB, <= 2048^2, = PNG size", ok)
    R.add(a, "GPU texture bytes (3 KTX2, 8 bpp, all mips)", f"{gpu / MB:.2f} MB", f"<= {bud['gpu_mb']} MB", gpu <= bud["gpu_mb"] * MB)
    # ---- validator + external URIs + material contract
    for g in glbs:
        errs, warns = validate_glb(g)
        R.add(a, f"`{g.name}` glTF-Validator errors", errs, "0", errs == 0)
        j = glb_json(g)
        missing = [im["uri"] for im in j.get("images", []) if "uri" in im and not (D / im["uri"]).exists()]
        missing += [m["extras"]["lightMap"] for m in j["materials"] if "lightMap" in m.get("extras", {}) and not (D / m["extras"]["lightMap"]).exists()]
        R.add(a, f"`{g.name}` external URIs resolve ({', '.join(sorted({im['uri'] for im in j.get('images', [])}))})", "missing: " + (", ".join(missing) or "none"), "none", not missing)
    j = glb_json(arena_glb); bad = []
    for m in j["materials"]:
        n, ex = m["name"], m.get("extras", {})
        if n.endswith("_bulbs"):
            if "emissiveFactor" not in m or "emissiveTexture" not in m:
                bad.append(n + ": not emissive")
        elif not ("KHR_materials_unlit" in m.get("extensions", {}) and ex.get("lightMap") == f"{a}_lightmap.ktx2" and ex.get("lightMapTexCoord") == 1
                  and ex.get("lightMapColorSpace") == "srgb" and ex.get("vertexAO") == "COLOR_0"):
            bad.append(n + ": unlit/lightmap extras")
        if n.endswith("_cutout") and m.get("alphaMode") != "MASK":
            bad.append(n + ": alphaMode")
    R.add(a, f"`{a}.glb` materials follow the A1 contract ({', '.join(m['name'] for m in j['materials'])})", "; ".join(bad) or "ok", "unlit + extras{lightMap, lightMapTexCoord 1, srgb, vertexAO}; bulbs emissive", not bad)
    need = {"POSITION", "TEXCOORD_0", "TEXCOORD_1", "COLOR_0"}
    lit = [p for me in j["meshes"] for p in me["primitives"] if not j["materials"][p["material"]]["name"].endswith("_bulbs")]
    ok = all(need <= set(p["attributes"]) for p in lit)
    R.add(a, "lightmapped primitives carry TEXCOORD_1 (UV2) and COLOR_0 (vertex AO)", "yes" if ok else "missing", "all", ok)
    # ---- decoded geometry: ring, UV2 range, lightmap texels
    dec = decoded_glbs(glbs, WORK / a)
    geo = {g.name: world_geometry(dec[g.stem]) for g in glbs}
    viol = sum(ring_violations(pos) for parts in geo.values() for _, _, pos, _ in parts)
    R.add(a, "vertices above y = 0.03 inside the 1.6x table ellipse (shipped glbs, world space)", viol, "0", viol == 0)
    lm = srgb_to_lin(np.asarray(Image.open(D / f"{a}_lightmap.png").convert("RGB")))
    lum = lm @ LUM
    uv_ok, lo = True, 1.0
    for name, mat, pos, uv1 in geo[arena_glb.name]:
        if uv1 is None or mat.endswith("_bulbs"):
            continue
        uv_ok &= bool(np.isfinite(uv1).all() and uv1.min() >= -1e-4 and uv1.max() <= 1 + 1e-4)
        x = np.clip((uv1[:, 0] * LM).astype(int), 0, LM - 1); y = np.clip((uv1[:, 1] * LM).astype(int), 0, LM - 1)   # glTF v: top-left origin
        lo = min(lo, float(lum[y, x].min()))
    floor = float(json.loads((S / "lightmap.json").read_text())["floor"]) if (S / "lightmap.json").exists() else 0.12
    R.add(a, "UV2 finite and inside 0..1", "yes" if uv_ok else "NO", "yes", uv_ok)
    R.add(a, f"lightmap: darkest texel under any UV2 vertex / in the whole map (linear luminance; floor {floor:.2f})", f"{lo:.3f} / {lum.min():.3f}", f">= {floor - 0.02:.2f}",
          lo >= floor - 0.02 and lum.min() >= floor - 0.02 and np.isfinite(lm).all())
    cx, cy = int(10 + TABLE_A * 100), LM - int(10 + TABLE_B * 100)
    pool = float(lum[cy - 40:cy + 40, cx - 60:cx + 60].mean()); sd = float(lum[cy - 40:cy + 40, cx - 60:cx + 60].std())
    R.add(a, "table pool: lightmap over the table centre (warung 0.931), sd", f"{pool:.3f}, sd {sd:.3f}", f"{POOL_BAND[0]}..{POOL_BAND[1]}, sd <= 0.03", POOL_BAND[0] <= pool <= POOL_BAND[1] and sd <= 0.03)
    # ---- shared table: this arena's bake used the same table UV2 as the shipped table_base.glb
    ja, ba = glb_chunks(S / "table_base.glb"); jw, bw = glb_chunks(ENV / "src" / "table_base.glb") if (ENV / "src" / "table_base.glb").exists() else (None, None)
    if jw is None:
        R.add(a, "table UV2 identical to env/table_base.glb", "env/src/table_base.glb missing (run the warung build)", "identical", False)
    else:
        same = True
        for pa, pw in zip(ja["meshes"][0]["primitives"], jw["meshes"][0]["primitives"]):
            for k in ("POSITION", "TEXCOORD_1"):
                A_, W_ = accessor(ja, ba, pa["attributes"][k]), accessor(jw, bw, pw["attributes"][k])
                same &= A_.shape == W_.shape and bool(np.abs(A_ - W_).max() < 1e-6)
        R.add(a, "table UV2 + positions of this bake identical to the shared `env/table_base.glb`", "identical" if same else "DIFFERENT", "identical", same)
    # ---- felt
    f = np.asarray(Image.open(D / f"felt_{a}.png").convert("RGB"), np.float64)
    fl = (f / 255) @ LUM
    seam = max(float(np.abs(fl[:, 0] - fl[:, -1]).mean()), float(np.abs(fl[0] - fl[-1]).mean()))        # step across the wrap
    inner = max(float(np.abs(np.diff(fl, axis=1)).mean(0).max()), float(np.abs(np.diff(fl, axis=0)).mean(1).max()))   # largest step between interior rows / columns
    R.add(a, f"`felt_{a}.png` {f.shape[1]}x{f.shape[0]}: luminance sd; step across the wrap vs largest interior row/column step", f"sd {fl.std():.4f}; wrap {seam:.4f} vs {inner:.4f}", f"sd <= {FELT_SD_MAX}; wrap <= 1.5x interior",
          f.shape[:2] == (1024, 1024) and fl.std() <= FELT_SD_MAX and seam <= 1.5 * inner + 0.002)
    # ---- animated nodes
    for spec in fin["animated"]:
        g = D / f"{spec['file']}.glb"; j = glb_json(g); nodes = {n.get("name"): n for n in j["nodes"]}
        for nd in spec["nodes"]:
            n = nodes.get(nd["node"])
            if n is None:
                R.add(a, f"`{g.name}` node `{nd['node']}`", "missing", "present", False); continue
            t = n.get("translation", [0, 0, 0]); d = max(abs(t[i] - nd["pivot"][i]) for i in range(3))
            clean = "rotation" not in n and "scale" not in n and "mesh" not in n and len(n.get("children", [])) == 1 and "mesh" in j["nodes"][n["children"][0]]
            R.add(a, f"`{g.name}` node `{nd['node']}`: pivot {tuple(round(v, 3) for v in t)}, mesh on its child, alpha {spec.get('alpha', 'OPAQUE')}",
                  f"pivot error {d:.5f} m", "named empty at the pivot, no rotation/scale", d < 1e-4 and clean)
    # ---- previews
    for name, size in ((f"{a}_landscape.png", (1600, 900)), (f"{a}_portrait.png", (900, 1600))):
        p = M4 / "preview" / name
        got = Image.open(p).size if p.exists() else None
        R.add(a, f"preview `assets/m4/preview/{name}` ({fin.get('preview_note', '')})", got, size, got == size)
    # ---- manifest entries (schema of assets/m1/manifest.json)
    for p in sorted(D.iterdir()):
        if not p.is_file() or p.name.startswith("."):
            continue
        r = p.relative_to(M4).as_posix(); ext = p.suffix.lstrip(".")
        e = {"id": r.replace("/", "."), "path": r, "format": ext, "bytes": p.stat().st_size}
        if ext == "ktx2":
            k = ktx2_info(p)
            e.update(format=f"ktx2/{k['model'].lower()}", size=[k["width"], k["height"]], mips=k["levels"], colourSpace=k["transfer"], gpuBytes=ktx2_gpu_bytes(k),
                     budget={"group": f"{a}_textures", "gpuBytes": bud["gpu_mb"] * MB}, groupTotal=gpu, note="UASTC assumed transcoded to BC7/ASTC 4x4 at 8 bpp incl. mips")
            e["pass"] = gpu <= bud["gpu_mb"] * MB
        elif ext == "png":
            e.update(size=list(Image.open(p).size), budget=None, note="source of the KTX2 next to it; not loaded at runtime"); e["pass"] = True
        elif ext == "glb":
            e.update(triangles=stats[p.name]["triangles"], primitives=stats[p.name]["primitives"],
                     budget={"group": f"{a}_triangles", "triangles": bud["tris"]}, groupTotal=tris)
            e["pass"] = tris <= bud["tris"]
        manifest.append(e)
    return fin, stats, tris, gpu, draws


def main():
    R = Report(); manifest = []; info = {}
    for a in ARENAS:
        info[a] = check_arena(a, R, manifest)
    # ---- whole set
    st = subprocess.run(["git", "-C", str(REPO), "status", "--porcelain", "--", "assets/m1/env"], capture_output=True, text=True).stdout.strip()
    R.add("all", "warung default run unchanged: `git status --porcelain assets/m1/env` after re-running the five warung steps with the parameterised scripts", st or "clean", "clean", st == "")
    p = M4 / "preview" / "arenas_compare.png"
    R.add("all", "compare sheet `assets/m4/preview/arenas_compare.png` (A1-A4, same camera)", Image.open(p).size if p.exists() else "missing", "present", p.exists())
    felts = {a: (np.asarray(Image.open(M4 / "arenas" / a / f"felt_{a}.png").convert("RGB"), np.float64).reshape(-1, 3).mean(0)) for a in ARENAS}
    felts["warung"] = np.asarray(Image.open(ENV / "felt_warung.png").convert("RGB"), np.float64).reshape(-1, 3).mean(0)
    names = list(felts); dmin = min(float(np.abs(felts[x] - felts[y]).max()) for i, x in enumerate(names) for y in names[i + 1:])
    R.add("all", "felt mean colours differ between the four arenas (" + ", ".join(f"{k} #{int(v[0]):02X}{int(v[1]):02X}{int(v[2]):02X}" for k, v in felts.items()) + ")", f"min channel distance {dmin:.0f}/255", ">= 6", dmin >= 6)
    (M4 / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    # ---- ledger
    npass = sum(1 for r in R.rows if r[4]); P = lambda b: "**PASS**" if b else "**FAIL**"
    md = ["## Arenas A2-A4 (M4-E1-S00, `scripts/env_qa_arenas.py`)", "",
          f"Result: **{npass} PASS / {R.fails} FAIL**. Checked on the shipped files in `assets/m4/arenas/<arena>/` (glbs decoded with `scripts/qa_glb_decode.cjs`, KTX2 headers, PNG twins). "
          "GPU figures are block maths (UASTC -> BC7 / ASTC 4x4, 8 bpp, every mip), not device measurements; draw calls are primitive counts plus the shared table, stools and blob shadows. "
          f"`assets/m4/manifest.json`: {len(manifest)} files, {sum(1 for e in manifest if e['budget'])} with a budget, {sum(1 for e in manifest if not e['pass'])} budget failures.", "",
          "| Arena | Triangles | Budget | Draw calls (est.) | Budget | GPU textures | Budget |", "|---|---:|---:|---:|---:|---:|---:|"]
    for a in ARENAS:
        fin, stats, tris, gpu, draws = info[a]; b = fin["budget"]
        md.append(f"| {fin['title']} (`{a}`) | {tris:,} | {b['tris']:,} | {draws} | {b['draws']} | {gpu / MB:.2f} MB | {b['gpu_mb']} MB |")
    md += ["", "| Arena | Check | Value | Limit | Result |", "|---|---|---|---|---|"]
    md += [f"| {a} | {c} | {v} | {l} | {P(ok)} |" for a, c, v, l, ok in R.rows]
    md += ["", "### Files", "", "| file | triangles | meshes | primitives | bytes | nodes |", "|---|---:|---:|---:|---:|---|"]
    for a in ARENAS:
        for r in info[a][0]["rows"]:
            md.append(f"| `arenas/{a}/{r['file']}` | {r['tris']:,} | {r['meshes']} | {r['prims']} | {r['bytes']:,} | {', '.join(n for n in r['nodes'] if n)} |")
    md += ["", "### gltf-transform inspect", ""]
    for a in ARENAS:
        for r in info[a][0]["rows"]:
            f = M4 / "arenas" / a / "src" / f"inspect_{Path(r['file']).stem}.txt"
            md.append(f"#### `arenas/{a}/{r['file']}`\n\n```\n{f.read_text().strip() if f.exists() else 'inspect log missing'}\n```\n")
    upsert_section(ROOT / "QA.md", "ArenasA2A4", "\n".join(md))
    for a, c, v, l, ok in R.rows:
        print(("PASS" if ok else "FAIL"), a, "|", c, "|", v, "|", l)
    print(f"\nArenas A2-A4: {npass} PASS / {R.fails} FAIL; manifest {M4 / 'manifest.json'}")
    import shutil
    shutil.rmtree(WORK, ignore_errors=True)
    sys.exit(1 if R.fails else 0)


if __name__ == "__main__":
    main()
