"""Arena packaging + ledgers (BRIEF 4.3 / 4.4): meshopt glbs, material patch, KTX2, inspect, QA.
Run last: .venv/bin/python -I scripts/env_finish.py   (after env_textures, env_build, env_lightmap, env_preview)
ENV_ARENA=pasarmalam|rooftop|posronda packages that arena into assets/m4/arenas/<arena>/ (arena glb, animated
glbs, three KTX2 textures) and writes src/finish.json + src/inspect_*.txt; the QA ledger for A2-A4 is written by
scripts/env_qa_arenas.py."""
import sys, json, struct, subprocess, shutil, re
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from PIL import Image
from env_common import *
from brandlib import upsert_section

TEX = {"warung_atlas": dict(srgb=True, wrap=False), "warung_lightmap": dict(srgb=True, wrap=False),
       "felt_warung": dict(srgb=True, wrap=True), "blob_shadow": dict(srgb=True, wrap=False)}
BUDGET = {"table_base": 3000, "warung_kopi": 25000, "stool": 300}
GPU_BUDGET = 8 * 1024 * 1024


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    return p.returncode, (p.stdout + p.stderr)


def ktx2(TEX=TEX, ENV=ENV):
    """PNG -> KTX2 (UASTC + full mip chain) with basisu. Returns {name: (ok, command)}."""
    out = {}
    exe = shutil.which("basisu")
    for name, o in TEX.items():
        src, dst = ENV / f"{name}.png", ENV / f"{name}.ktx2"
        cmd = ["basisu", "-ktx2", "-uastc", "-uastc_level", "2", "-mipmap"] + (["-mip_wrap"] if o["wrap"] else ["-mip_clamp"]) + [str(src), "-output_file", str(dst)]
        ok = False
        if exe:
            dst.unlink(missing_ok=True)
            rc, log = run(cmd)
            if rc != 0 or not dst.exists():
                cmd = ["basisu", "-ktx2", "-uastc", "-mipmap", str(src), "-output_file", str(dst)]
                rc, log = run(cmd)
            ok = rc == 0 and dst.exists() and dst.stat().st_size > 64
        out[name] = (ok, " ".join(c.replace(str(ROOT) + "/", "") for c in cmd))
    missing = [c for ok, c in out.values() if not ok]
    if missing:
        todo = ROOT / "TODO-convert.sh"
        old = todo.read_text() if todo.exists() else "#!/bin/sh\n"
        block = "\n# --- arena (env_finish.py): KTX2 conversions that could not be run\n" + "\n".join(missing) + "\n"
        if "# --- arena (env_finish.py)" not in old:
            todo.write_text(old.rstrip("\n") + "\n" + block)
    return out


def patch_glb(path, ext, P="warung", emissive=(1.0, 0.78, 0.45)):
    """Game-ready materials: unlit, cutout mask, emissive bulbs, external shared textures. P = arena prefix."""
    d = path.read_bytes()
    jl = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + jl]); rest = d[20 + jl:]
    used = set(j.get("extensionsUsed", [])); req = set(j.get("extensionsRequired", []))
    j["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071},
                     {"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
    j["images"], j["textures"] = [], []

    def texture(name, sampler):
        j["images"].append({"uri": f"{name}.{ext}", "name": name})
        t = {"sampler": sampler, "name": name}
        if ext == "ktx2":
            t["extensions"] = {"KHR_texture_basisu": {"source": len(j["images"]) - 1}}
            used.add("KHR_texture_basisu"); req.add("KHR_texture_basisu")
        else:
            t["source"] = len(j["images"]) - 1
        j["textures"].append(t)
        return len(j["textures"]) - 1

    cache = {}
    def tex(name, sampler=0):
        if name not in cache:
            cache[name] = texture(name, sampler)
        return cache[name]

    for m in j.get("materials", []):
        n = m["name"]; pbr = m.setdefault("pbrMetallicRoughness", {})
        pbr.update(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1)
        if n == "stool":
            pbr["roughnessFactor"] = 0.55
            m["extras"] = {"note": "COLOR_0 is white: tint with material.color"}
            continue
        if n == f"{P}_bulbs":
            pbr["baseColorTexture"] = {"index": tex(f"{P}_atlas")}
            m["emissiveFactor"] = list(emissive); m["emissiveTexture"] = {"index": tex(f"{P}_atlas")}
            m["extras"] = {"note": "string bulbs; raise emissive for night arenas"}
            continue
        if n.startswith(f"{P}_anim_"):            # animated pieces (A2-A4): unlit atlas, no lightmap, moved by the game
            mode = n.rsplit("_", 1)[1].upper()
            pbr["baseColorTexture"] = {"index": tex(f"{P}_atlas")}
            m["extensions"] = {"KHR_materials_unlit": {}}; used.add("KHR_materials_unlit")
            m["doubleSided"] = True
            if mode == "MASK":
                m.update(alphaMode="MASK", alphaCutoff=0.5)
            elif mode == "BLEND":
                m["alphaMode"] = "BLEND"
            m["extras"] = {"animated": True, "note": "no lightmap: the game moves the named parent node"}
            continue
        if n == "felt":
            pbr["baseColorTexture"] = {"index": tex(f"felt_{P}", 1)}
        else:
            pbr["baseColorTexture"] = {"index": tex(f"{P}_atlas")}
        m["extensions"] = {"KHR_materials_unlit": {}}; used.add("KHR_materials_unlit")
        m["extras"] = {"lightMap": f"{P}_lightmap.{ext}", "lightMapTexCoord": 1, "lightMapColorSpace": "srgb", "vertexAO": "COLOR_0"}
        if n == f"{P}_cutout":
            m.update(alphaMode="MASK", alphaCutoff=0.5, doubleSided=True)
    j["extensionsUsed"] = sorted(used)
    if req:
        j["extensionsRequired"] = sorted(req)
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    body = struct.pack("<II", len(js), 0x4E4F534A) + js + rest
    path.write_bytes(d[:8] + struct.pack("<I", 12 + len(body)) + body)
    return j


def glb_stats(j):
    acc = j["accessors"]; tris = 0; prims = 0
    for m in j["meshes"]:
        for p in m["primitives"]:
            prims += 1; tris += acc[p["indices"]]["count"] // 3
    attrs = sorted({a for m in j["meshes"] for p in m["primitives"] for a in p["attributes"]})
    return tris, len(j["meshes"]), prims, attrs


def gpu_bytes(w, h, bpp, mips=True):
    return int(w * h * bpp / 8 * (4 / 3 if mips else 1))


def main_arena():
    """A2-A4: package one arena; numbers go to src/finish.json for scripts/env_qa_arenas.py."""
    tex = {f"{PREFIX}_atlas": dict(srgb=True, wrap=False), f"{PREFIX}_lightmap": dict(srgb=True, wrap=False), f"felt_{PREFIX}": dict(srgb=True, wrap=True)}
    k = ktx2(tex, OUT)
    if not all(ok for ok, _ in k.values()):
        raise SystemExit(f"KTX2 conversion failed: {[c for ok, c in k.values() if not ok]}")
    rows = []
    for name in [GLB] + [a["file"] for a in ANIMATED]:
        src, dst = SRC / f"{name}.glb", OUT / f"{name}.glb"
        rc, log = run(["npx", "--yes", "@gltf-transform/cli", "meshopt", str(src), str(dst)])
        if rc != 0:
            raise SystemExit(f"meshopt failed for {name}: {log[-600:]}")
        j = patch_glb(dst, "ktx2", PREFIX, BULB_EMISSIVE)
        tris, meshes, prims, attrs = glb_stats(j)
        rc, log = run(["npx", "--yes", "@gltf-transform/cli", "inspect", str(dst)])
        (SRC / f"inspect_{name}.txt").write_text(re.sub(r"\x1b\[[0-9;]*m", "", log).strip()[:6000] + "\n")
        rows.append(dict(file=f"{name}.glb", tris=tris, meshes=meshes, prims=prims, bytes=dst.stat().st_size, attrs=attrs,
                         nodes=[n.get("name") for n in j.get("nodes", [])], materials=[m["name"] for m in j.get("materials", [])]))
    texs, gpu = [], 0
    for name in tex:
        im = Image.open(OUT / f"{name}.png"); w, h = im.size
        c = gpu_bytes(w, h, 8); gpu += c
        texs.append(dict(name=name, size=[w, h], mode=im.mode, png=(OUT / f"{name}.png").stat().st_size, ktx2=(OUT / f"{name}.ktx2").stat().st_size, gpu=c, cmd=k[name][1]))
    counts = json.loads((SRC / "tris.json").read_text())
    note = (SRC / "preview_note.txt").read_text().strip() if (SRC / "preview_note.txt").exists() else "not rendered yet"
    fin = dict(arena=ARENA, title=TITLE, budget=A.BUDGET, rows=rows, textures=texs, gpu_ktx2=gpu, ring_violations=counts.get("ring_violations"),
               animated=ANIMATED, preview_note=note)
    (SRC / "finish.json").write_text(json.dumps(fin, indent=1))
    total = sum(r["tris"] for r in rows)
    print(f"{ARENA}: {total:,} tris of {A.BUDGET['tris']:,} ({', '.join(f'{r['file']} {r['tris']:,}' for r in rows)}); "
          f"GPU {gpu / 2**20:.2f} MB of {A.BUDGET['gpu_mb']} MB; ring violations {counts.get('ring_violations')}")


def main():
    if A is not None:
        return main_arena()
    k = ktx2()
    ext = "ktx2" if all(ok for ok, _ in k.values()) else "png"
    rows, inspect = [], []
    for name in ("warung_kopi", "table_base", "stool"):
        src, dst = SRC / f"{name}.glb", ENV / f"{name}.glb"
        rc, log = run(["npx", "--yes", "@gltf-transform/cli", "meshopt", str(src), str(dst)])
        if rc != 0:
            raise SystemExit(f"meshopt failed for {name}: {log[-600:]}")
        j = patch_glb(dst, ext)
        tris, meshes, prims, attrs = glb_stats(j)
        rc, log = run(["npx", "--yes", "@gltf-transform/cli", "inspect", str(dst)])
        log = re.sub(r"\x1b\[[0-9;]*m", "", log)
        inspect.append(f"### `env/{name}.glb`\n\n```\n{log.strip()[:6000]}\n```" + ("" if rc == 0 else "\n\n(inspect returned an error - see above)"))
        rows.append((name, tris, BUDGET[name], meshes, prims, dst.stat().st_size, attrs))
    trows, gpu_c, gpu_u = [], 0, 0
    for name in TEX:
        im = Image.open(ENV / f"{name}.png"); w, h = im.size
        c, u = gpu_bytes(w, h, 8), gpu_bytes(w, h, 32)
        gpu_c += c; gpu_u += u
        kp = ENV / f"{name}.ktx2"
        trows.append(f"| `env/{name}.png` | {w}x{h} {im.mode} | {(ENV / f'{name}.png').stat().st_size:,} | {kp.stat().st_size if kp.exists() else 0:,} | {c / 2**20:.2f} MB | {u / 2**20:.2f} MB | {'yes' if k[name][0] else 'NO - see TODO-convert.sh'} |")
    ok_t = all(t <= b for _, t, b, *_ in rows)
    wk = [r for r in rows if r[0] == "warung_kopi"][0]
    P = lambda b: "PASS" if b else "FAIL"
    preview_note = (SRC / "preview_note.txt").read_text().strip() if (SRC / "preview_note.txt").exists() else "not rendered yet"
    qa = ["## Arena - Warung Kopi (BRIEF 4)", "",
          "| glb | triangles | budget | meshes | primitives (draw calls) | bytes (meshopt) | attributes | result |", "|---|---|---|---|---|---|---|---|"]
    for name, tris, bud, meshes, prims, size, attrs in rows:
        qa.append(f"| `env/{name}.glb` | {tris:,} | {bud:,} | {meshes} | {prims} | {size:,} | {', '.join(attrs)} | {P(tris <= bud)} |")
    qa += ["", f"- warung_kopi meshes: {wk[3]} (limit 3: opaque / alpha-cutout / emissive bulbs) - {P(wk[3] <= 3)}",
           f"- Arena draw calls: warung {wk[4]} + table {[r for r in rows if r[0] == 'table_base'][0][4]} + stools 1 (instanced) = {wk[4] + [r for r in rows if r[0] == 'table_base'][0][4] + 1}",
           "", "| texture | size | PNG bytes | KTX2 bytes | GPU est. (KTX2 -> ASTC 4x4 / BC7, 8 bpp, mips) | GPU if left as RGBA8 PNG | KTX2 |", "|---|---|---|---|---|---|---|"] + trows
    qa += ["", f"- Arena texture GPU memory (KTX2 path): **{gpu_c / 2**20:.2f} MB** of 8 MB - {P(gpu_c <= GPU_BUDGET)}",
           f"- If the game loads the PNGs instead (RGBA8 + mips): {gpu_u / 2**20:.2f} MB - {P(gpu_u <= GPU_BUDGET)} (so ship the KTX2 files)",
           "- GPU figures are computed from dimensions (8 bpp block formats, 4/3 for the mip chain), not measured on a device.",
           f"- KTX2 commands: " + "; ".join(f"`{c}`" for _, c in k.values()),
           f"- Layout: table ellipse 2.2 x 1.5 m, felt at y = 0.75; vertices above the floor inside the 1.6x ellipse: {json.loads((SRC / 'tris.json').read_text()).get('ring_violations', 'n/a')} (must be 0) - checked in `env_build.py` with `in_clear_ring()`.",
           f"- Previews: `preview/warung_landscape.png` 1600x900, `preview/warung_portrait.png` 900x1600, `preview/env_props.png`; cards in previews: {preview_note}.",
           "- Preview shading = unlit albedo x lightmap x vertex AO, no Blender lights (what the game shows). Stools use a simple normal-based tint ramp plus `blob_shadow.png`.",
           "", "### gltf-transform inspect", ""] + inspect
    upsert_section(ROOT / "QA.md", "Arena", "\n".join(qa))
    print("\n".join(qa[:14 + len(trows)]))
    (SRC / "finish.json").write_text(json.dumps({"rows": [r[:6] for r in rows], "gpu_ktx2": gpu_c, "gpu_png": gpu_u, "ktx2": {n: v[0] for n, v in k.items()}, "ext": ext}, indent=1))


if __name__ == "__main__":
    main()
