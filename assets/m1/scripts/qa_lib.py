"""Shared helpers for the final QA pass (qa_manifest.py, qa_audit.py).

Only reads files in the pack; never writes art.  Run with `.venv/bin/python -I`
(isolated mode: the scripts directory is added to sys.path by the caller).

Units: KB = 1024 B and MB = 1024 * 1024 B in every budget below (the unit the
earlier phases used for their 180 KB / 8 MB figures).  Where the choice matters
the reports also quote the decimal value.
"""
from __future__ import annotations

import csv
import io
import json
import math
import struct
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KB = 1024
MB = 1024 * 1024

# Directories that are never part of the shipped pack.
SKIP_DIRS = {".venv", "__pycache__", ".cache", "scripts", "viewer"}
# Source / intermediate trees (kept in the repo, not shipped as game assets).
SOURCE_PREFIXES = ("env/src/", "avatars/src/", "brand/fonts/src/")
LEDGER = {"ADDENDUM.md", "BRIEF.md", "DECISIONS.md", "LICENSES.md", "QA.md", "README.md",
          "STATE.md", "TOOLS.md", "manifest.json", ".gitignore"}


def rel(p: Path) -> str:
    return p.relative_to(ROOT).as_posix()


# --------------------------------------------------------------------------- glb
def glb_json(path: Path) -> dict:
    d = path.read_bytes()
    magic, version, _length = struct.unpack("<4sII", d[:12])
    assert magic == b"glTF" and version == 2, f"{path}: not a glb 2"
    clen, ctype = struct.unpack("<II", d[12:20])
    assert ctype == 0x4E4F534A, f"{path}: first chunk is not JSON"
    return json.loads(d[20:20 + clen])


def glb_stats(path: Path) -> dict:
    """Triangles / primitives / attributes from the glTF JSON (accessor counts are valid under meshopt)."""
    j = glb_json(path)
    acc = j.get("accessors", [])
    tris = 0
    prims = 0
    attrs = set()
    per_mesh = []
    for m in j.get("meshes", []):
        t = 0
        for p in m["primitives"]:
            prims += 1
            mode = p.get("mode", 4)
            if mode != 4:
                continue
            n = acc[p["indices"]]["count"] if "indices" in p else acc[p["attributes"]["POSITION"]]["count"]
            t += n // 3
            attrs.update(p["attributes"])
        tris += t
        per_mesh.append({"name": m.get("name"), "triangles": t, "primitives": len(m["primitives"])})
    uris = [i.get("uri") for i in j.get("images", []) if i.get("uri")]
    skins = j.get("skins", [])
    return {
        "triangles": tris,
        "primitives": prims,
        "meshes": len(j.get("meshes", [])),
        "attributes": sorted(attrs),
        "per_mesh": per_mesh,
        "image_uris": uris,
        "materials": j.get("materials", []),
        "joints": [j["nodes"][n].get("name") for n in skins[0]["joints"]] if skins else [],
        "animations": [a["name"] for a in j.get("animations", [])],
        "extensionsRequired": j.get("extensionsRequired", []),
        "json": j,
    }


def inspect_triangles(path: Path):
    """Triangles per `gltf-transform inspect` (glPrimitives column), or None if npx is unavailable."""
    try:
        out = subprocess.run(["npx", "--yes", "@gltf-transform/cli", "inspect", "--format", "csv", str(path)],
                             capture_output=True, text=True, timeout=180).stdout
    except Exception:
        return None
    lines = out.splitlines()
    try:
        i = next(k for k, l in enumerate(lines) if l.strip() == "MESHES")
    except StopIteration:
        return None
    rows = []
    for l in lines[i + 2:]:
        if not l.strip():
            if rows:
                break
            continue
        rows.append(l)
    if not rows:
        return None
    rd = list(csv.DictReader(io.StringIO("\n".join(rows))))
    try:
        return sum(int(r["glPrimitives"].replace(",", "")) for r in rd)
    except (KeyError, ValueError):
        return None


# -------------------------------------------------------------------------- ktx2
KTX2_MAGIC = b"\xabKTX 20\xbb\r\n\x1a\n"
MODEL_NAMES = {163: "ETC1S", 166: "UASTC"}
TRANSFER = {0: "unspecified", 1: "linear", 2: "sRGB"}  # KHR_DF_TRANSFER_*


def ktx2_info(path: Path) -> dict:
    d = path.read_bytes()[:4096]
    assert d[:12] == KTX2_MAGIC, f"{path}: not KTX2"
    vk, tsize, w, h, depth, layers, faces, levels, scheme, dfd_off, dfd_len = struct.unpack("<IIIIIIIIIII", d[12:56])
    model, primaries, transfer, _flags = d[dfd_off + 12:dfd_off + 16]
    return {"vkFormat": vk, "width": w, "height": h, "levels": levels, "supercompression": scheme,
            "model": MODEL_NAMES.get(model, str(model)), "transfer": TRANSFER.get(transfer, str(transfer)),
            "full_mip_chain": levels == int(math.floor(math.log2(max(w, h)))) + 1}


def ktx2_gpu_bytes(info: dict, etc1s_bpp: int = 4) -> int:
    """GPU bytes of the transcoded texture, all mip levels.

    Assumption (stated in the manifest notes): UASTC is transcoded to BC7 / ASTC 4x4 (8 bpp, 16 B per
    4x4 block); ETC1S is transcoded to a 4 bpp format (8 B per block).  `etc1s_bpp=8` gives the
    worst case (ETC1S -> BC7 / ASTC on desktop or Apple GPUs).
    """
    block = 16 if info["model"] == "UASTC" else (8 if etc1s_bpp == 4 else 16)
    total = 0
    w, h = info["width"], info["height"]
    for _ in range(max(info["levels"], 1)):
        total += math.ceil(w / 4) * math.ceil(h / 4) * block
        w, h = max(w // 2, 1), max(h // 2, 1)
    return total


def raw_rgba8_bytes(w: int, h: int, mips: bool = True) -> int:
    base = w * h * 4
    return int(round(base * 4 / 3)) if mips else base


def image_size(path: Path):
    from PIL import Image
    with Image.open(path) as im:
        return im.size, im.mode
