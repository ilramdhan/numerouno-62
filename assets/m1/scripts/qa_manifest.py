"""Write manifest.json: one entry per shipped file with size, triangles, GPU bytes, budget and pass.

Run from the pack root:  .venv/bin/python -I scripts/qa_manifest.py [--no-inspect]

Shipped = every file in the pack except: .venv, __pycache__, cards/.cache, scripts/, viewer/, the markdown
ledgers, and the source / intermediate trees env/src, avatars/src, brand/fonts/src.

Entry: {id, path, format, bytes, triangles?, gpuBytes?, budget, pass, note?, ...}.
`budget` is null (no limit stated) or an object of named limits, e.g. {"triangles": 120}, {"trianglesPerMesh": 150}
(such an entry also lists `meshTriangles` {mesh name: triangles}), {"bytes": 30720},
{"gpuBytes": 25165824}, or {"group": "fonts", "bytes": 184320} (limit applies to the sum over the group).

GPU assumptions (also repeated per entry in `note`):
  - KTX2 UASTC: transcoded to BC7 / ASTC 4x4, 8 bpp, every mip level counted (block maths, not x1.33).
  - KTX2 ETC1S: transcoded to a 4 bpp format (ETC1 / BC1), every mip level counted. `gpuBytesWorstCase`
    gives the same file at 8 bpp (BC7 / ASTC target).
  - PNG loaded raw: RGBA8 x 4/3 for the mip chain (palette_strip.png: no mips, per its material extras).
    PNGs next to a KTX2 are sources for it and are not loaded at runtime.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_lib import (KB, MB, ROOT, SKIP_DIRS, SOURCE_PREFIXES, LEDGER, glb_stats, image_size, inspect_triangles,
                    ktx2_gpu_bytes, ktx2_info, raw_rgba8_bytes, rel)

# Files that are textures at runtime (everything else raster is UI / brand / preview and has no GPU entry).
TEXTURE_DIRS = ("cards/", "env/", "avatars/", "vfx/", "stickers/")
NO_MIPS = {"avatars/palette_strip.png"}

FONTS_LIMIT = 180 * KB            # brief 2.2
ARENA_TEX_LIMIT = 8 * MB          # brief 4.3
ATLAS4K_LIMIT = 24 * MB
ATLAS2K_LIMIT = 6 * MB


def shipped_files():
    out = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        r = rel(p)
        parts = set(r.split("/"))
        if parts & SKIP_DIRS or r in LEDGER:
            continue
        if r.startswith(SOURCE_PREFIXES):
            continue
        if p.name.endswith((".pyc", ".blend1")) or p.name == ".DS_Store":
            continue
        out.append(p)
    return out


def fmt_of(p: Path, kt=None):
    ext = p.suffix.lstrip(".").lower()
    if ext == "ktx2" and kt:
        return f"ktx2/{kt['model'].lower()}"
    return ext


def budget_for(r: str, ext: str):
    """Return the budget object for a path, or None. Limits are the brief's (section 7) and the task's."""
    if r in ("brand/logo/logo_full.svg",):
        return {"bytes": 40 * KB}
    if r == "brand/logo/logo_mono.svg":
        return {"bytes": 20 * KB}
    if ext == "svg":
        return {"bytes": 30 * KB}
    if r.startswith("brand/fonts/") and ext == "woff2":
        return {"group": "fonts", "bytes": FONTS_LIMIT}
    if r.startswith("ui/mode_") and ext == "webp":
        return {"bytes": 60 * KB}
    tri = {"cards/card_mesh_std.glb": 120, "cards/card_mesh_stack.glb": 60, "cards/coin.glb": 200,
           "env/table_base.glb": 3000, "env/warung_kopi.glb": 25000, "env/stool.glb": 300,
           "avatars/base_body.glb": 2500}
    if r in tri:
        return {"triangles": tri[r]}
    # avatar wardrobe (design/assets/avatars.md section 6): every hair / top / accessory glb, by file name prefix
    for prefix, lim in (("avatars/hair_", 500), ("avatars/top_", 400), ("avatars/acc_", 200)):
        if r.startswith(prefix) and ext == "glb":
            return {"triangles": lim}
    if r == "avatars/flair.glb":
        return {"trianglesPerMesh": 150}       # four props in one file: the limit is per prop
    if r == "avatars/anims.glb":
        return {"bytes": 1500 * KB}
    if r == "cards/card_atlas_4k.ktx2":
        return {"gpuBytes": ATLAS4K_LIMIT}
    if r == "cards/card_atlas_2k.ktx2":
        return {"gpuBytes": ATLAS2K_LIMIT}
    if r.startswith("env/") and ext == "ktx2":
        return {"group": "arena_textures", "gpuBytes": ARENA_TEX_LIMIT}
    return None


def build(use_inspect=True):
    entries = []
    for p in shipped_files():
        r = rel(p)
        ext = p.suffix.lstrip(".").lower()
        e = {"id": r.replace("/", ".").replace("@", "_"), "path": r, "format": ext, "bytes": p.stat().st_size}
        notes = []
        kt = None
        if ext == "ktx2":
            kt = ktx2_info(p)
            e["format"] = f"ktx2/{kt['model'].lower()}"
            e["size"] = [kt["width"], kt["height"]]
            e["mips"] = kt["levels"]
            e["colourSpace"] = kt["transfer"]
            e["gpuBytes"] = ktx2_gpu_bytes(kt)
            if kt["model"] == "ETC1S":
                e["gpuBytesWorstCase"] = ktx2_gpu_bytes(kt, etc1s_bpp=8)
                notes.append("ETC1S assumed transcoded to 4 bpp incl. mips; gpuBytesWorstCase is the 8 bpp target")
            else:
                notes.append("UASTC assumed transcoded to BC7/ASTC 4x4 at 8 bpp incl. mips")
        elif ext in ("png", "webp"):
            (w, h), _mode = image_size(p)
            e["size"] = [w, h]
            if r.startswith(TEXTURE_DIRS) and ext == "png":
                mips = r not in NO_MIPS
                e["gpuBytes"] = raw_rgba8_bytes(w, h, mips)
                notes.append("PNG loaded raw: RGBA8" + (" x4/3 mips" if mips else ", no mips"))
                if p.with_suffix(".ktx2").exists():
                    notes.append("source of the KTX2 next to it; not loaded at runtime")
        elif ext == "glb":
            st = glb_stats(p)
            e["triangles"] = st["triangles"]
            e["primitives"] = st["primitives"]
            if use_inspect and st["meshes"]:
                it = inspect_triangles(p)
                if it is not None:
                    e["trianglesInspect"] = it
                    if it != st["triangles"]:
                        notes.append(f"MISMATCH: parsed {st['triangles']} vs gltf-transform inspect {it}")
        b = budget_for(r, ext)
        if b and "trianglesPerMesh" in b:
            e["meshTriangles"] = {m["name"]: m["triangles"] for m in st["per_mesh"]}
        e["budget"] = b
        e["pass"] = True
        if notes:
            e["note"] = "; ".join(notes)
        entries.append(e)

    # Evaluate budgets (group budgets over the sum).
    groups = {}
    for e in entries:
        b = e["budget"]
        if not b:
            continue
        if "group" in b:
            key = "bytes" if "bytes" in b else "gpuBytes"
            groups.setdefault(b["group"], {"key": key, "limit": b[key], "sum": 0})["sum"] += e[key]
    for e in entries:
        b = e["budget"]
        if not b:
            continue
        ok = True
        if "group" in b:
            g = groups[b["group"]]
            ok = g["sum"] <= g["limit"]
            e["groupTotal"] = g["sum"]
        else:
            for k, lim in b.items():
                if k in ("bytes", "triangles", "gpuBytes"):
                    ok = ok and e.get(k, 0) <= lim
                elif k == "trianglesPerMesh":
                    ok = ok and max(e.get("meshTriangles", {"": e.get("triangles", 0)}).values()) <= lim
        if "trianglesInspect" in e and "triangles" in (b or {}):
            ok = ok and e["trianglesInspect"] <= b["triangles"]
        e["pass"] = bool(ok)
    return entries, groups


def main():
    use_inspect = "--no-inspect" not in sys.argv
    entries, groups = build(use_inspect)
    (ROOT / "manifest.json").write_text(json.dumps(entries, indent=1, ensure_ascii=False) + "\n")
    budgeted = [e for e in entries if e["budget"]]
    fails = [e for e in budgeted if not e["pass"]]
    print(f"manifest.json: {len(entries)} files, {sum(e['bytes'] for e in entries)} B")
    print(f"budgeted: {len(budgeted)}  PASS: {len(budgeted) - len(fails)}  FAIL: {len(fails)}")
    for g, v in groups.items():
        print(f"  group {g}: {v['sum']} / {v['limit']} ({v['key']})")
    for e in fails:
        print("  FAIL", e["path"], e["budget"])
    mism = [e for e in entries if "MISMATCH" in e.get("note", "")]
    for e in mism:
        print("  triangle mismatch", e["path"], e["note"])


if __name__ == "__main__":
    main()
