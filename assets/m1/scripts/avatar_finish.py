"""Avatar packaging + ledgers (BRIEF 5): meshopt glbs, texture/material patch, inspect, validate, QA.
    .venv/bin/python -I scripts/avatar_finish.py
Reads avatars/src/*.glb (from avatar_build.py / avatar_anim.py), writes avatars/*.glb and the
"Avatars" sections of STATE / DECISIONS / QA / LICENSES."""
import json, struct, subprocess, sys, re, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import upsert_section
from avatar_common import *

GT = ["npx", "--yes", "@gltf-transform/cli"]
MESHES = ["base_body"] + [f"hair_{k}" for k in HAIR_KINDS] + [f"top_{k}" for k in TOP_KINDS]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)


def read_glb(path):
    b = Path(path).read_bytes()
    jl = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + jl]), b[20 + jl:]


def write_glb(path, j, rest):
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    body = struct.pack("<I", len(js)) + b"JSON" + js + rest
    Path(path).write_bytes(b"glTF" + struct.pack("<II", 2, 12 + len(body)) + body)


def patch_materials(path, with_face):
    j, rest = read_glb(path)
    j["samplers"] = [{"magFilter": 9729, "minFilter": 9729, "wrapS": 33071, "wrapT": 33071},
                     {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
    j["images"] = [{"name": "palette_strip", "uri": "palette_strip.png"}]
    j["textures"] = [{"name": "palette_strip", "sampler": 0, "source": 0}]
    used = set(j.get("extensionsUsed", []))
    if with_face:
        j["images"] += [{"name": "faces_atlas_ktx2", "uri": "faces_atlas.ktx2", "mimeType": "image/ktx2"},
                        {"name": "faces_atlas_png", "uri": "faces_atlas.png"}]
        j["textures"].append({"name": "faces_atlas", "sampler": 1, "source": 2, "extensions": {"KHR_texture_basisu": {"source": 1}}})
        used |= {"KHR_texture_basisu", "KHR_materials_unlit"}
    for m in j["materials"]:
        pbr = m.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.0; pbr["roughnessFactor"] = 1.0; pbr.pop("baseColorFactor", None)
        m["doubleSided"] = True
        if m["name"] in ("avatar_palette", "avatar_hair"):
            pbr["baseColorTexture"] = {"index": 0}
            m["extras"] = {"palette": "palette.json", "variantAxis": "u", "bodyHairStep": BODY_STEP, "topStep": TOP_STEP, "mipmaps": False}
        elif m["name"] == "avatar_face":
            pbr["baseColorTexture"] = {"index": 1}; m["alphaMode"] = "BLEND"
            m["extensions"] = {"KHR_materials_unlit": {}}
            m["extras"] = {"faces": "faces_atlas.json", "grid": [4, 4], "cell": 0.25, "bone": "face"}
    if used:
        j["extensionsUsed"] = sorted(used)
    write_glb(path, j, rest)


def stats(path):
    j, _ = read_glb(path)
    tris = verts = prims = 0
    for m in j.get("meshes", []):
        for p in m["primitives"]:
            prims += 1
            tris += j["accessors"][p["indices"]]["count"] // 3
            verts += j["accessors"][p["attributes"]["POSITION"]]["count"]
    joints = [len(s["joints"]) for s in j.get("skins", [])]
    names = [j["nodes"][i].get("name") for i in j["skins"][0]["joints"]] if j.get("skins") else []
    clips = []
    for a in j.get("animations", []):
        acc = j["accessors"][a["samplers"][0]["input"]]
        dur = acc.get("max", [0])[0]
        if acc.get("normalized") or dur > 100:      # quantised time
            dur = None
        clips.append((a.get("name"), dur, len(a["channels"])))
    return {"tris": tris, "verts": verts, "prims": prims, "joints": joints[0] if joints else 0, "joint_names": names,
            "clips": clips, "bytes": Path(path).stat().st_size, "ext": j.get("extensionsUsed", []), "nodes": [n.get("name") for n in j["nodes"]]}


def section(text, title):
    """One table section of `gltf-transform inspect` output."""
    m = re.search(rf"\n\s*{title}\s*\n[^\n]*\n(.*?)(?:\n\s*\n\s*[A-Z]+\s*\n|\Z)", text, re.S)
    return m.group(1).strip("\n") if m else ""


def main():
    logs, st, src_clips = {}, {}, {}
    for name in MESHES + ["anims"]:
        src, dst = AV_SRC / f"{name}.glb", AV / f"{name}.glb"
        if name == "anims":
            j, _ = read_glb(src)
            for a in j["animations"]:
                src_clips[a["name"]] = j["accessors"][a["samplers"][0]["input"]]["max"][0]
            tmp = AV_SRC / "anims_resampled.glb"
            rc, log = run(GT + ["resample", str(src), str(tmp)])
            if rc:
                raise SystemExit("resample failed: " + log[-500:])
            src = tmp
        rc, log = run(GT + ["meshopt", str(src), str(dst)])
        if rc:
            raise SystemExit(f"meshopt failed for {name}: {log[-600:]}")
        if name != "anims":
            patch_materials(dst, name == "base_body")
        rc, logs[name] = run(GT + ["inspect", str(dst)])
        rcv, vlog = run(GT + ["validate", str(dst)])
        st[name] = stats(dst); st[name]["inspect_rc"] = rc
        m = re.search(r"(\d+) errors?", vlog) or re.search(r"error[^\d]*(\d+)", vlog, re.I)
        st[name]["validate"] = "ok" if rcv == 0 and "error" not in vlog.lower().replace("0 errors", "") else vlog.strip().splitlines()[-1][:160] if vlog.strip() else f"rc {rcv}"
        st[name]["validate_log"] = vlog
        print(name, {k: v for k, v in st[name].items() if k in ("tris", "verts", "prims", "joints", "bytes", "validate")})
    (AV_SRC / "finish.json").write_text(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "validate_log"} for k, v in st.items()}, indent=1))

    def pf(ok):
        return "PASS" if ok else "FAIL"
    rows = ["| File | Triangles | Budget | Vertices | Primitives | Joints | Bytes | Result |", "|---|---|---|---|---|---|---|---|"]
    allok = True
    for name in MESHES:
        s = st[name]; bud = BUDGET["base_body"] if name == "base_body" else BUDGET["hair"] if name.startswith("hair") else BUDGET["top"]
        ok = s["tris"] <= bud and s["joints"] == 18 and s["joint_names"] and sorted(s["joint_names"]) == sorted(BONES); allok &= ok
        rows.append(f"| `avatars/{name}.glb` | {s['tris']:,} | {bud:,} | {s['verts']:,} | {s['prims']} | {s['joints']} | {s['bytes']:,} | {pf(ok)} |")
    a = st["anims"]
    names = [c[0] for c in a["clips"]]
    okb = a["bytes"] <= BUDGET["anims_bytes"]; okn = names == CLIPS
    okbones = all(b in a["nodes"] for b in BONES)
    crow = ["| Clip | Seconds | Frames at 24 fps | Limit (s) | Result |", "|---|---|---|---|---|"]
    okd = True
    for c in CLIPS:
        d = src_clips.get(c); lim = 4.0 if c == "idle" else 2.0; ok = d is not None and d <= lim + 1e-6; okd &= ok
        crow.append(f"| `{c}` | {d:.3f} | {round(d * 24)} | {lim:.1f} | {pf(ok)} |")
    allok &= okb and okn and okd and okbones
    worst = max(st[f"hair_{k}"]["tris"] for k in HAIR_KINDS) + max(st[f"top_{k}"]["tris"] for k in TOP_KINDS) + st["base_body"]["tris"]
    tex = {p: (AV / p).stat().st_size for p in ("palette_strip.png", "faces_atlas.png", "faces_atlas.ktx2")}
    presets = json.loads((AV / "bot_presets.json").read_text())["bots"]
    insp = []
    for name in MESHES + ["anims"]:
        t = logs[name]
        part = section(t, "MESHES") if name != "anims" else section(t, "ANIMATIONS")
        insp.append(f"`avatars/{name}.glb` - {'MESHES' if name != 'anims' else 'ANIMATIONS'}\n```\n{part}\n```")
    val = "\n".join(f"- `{n}.glb`: {st[n]['validate']}" for n in MESHES + ["anims"])
    qa = f"""## Avatars (BRIEF 5)

Overall: **{pf(allok)}** against the brief's budgets. Numbers below are read from the shipped (meshopt) glbs; the tables after
them are `npx @gltf-transform/cli inspect` output.

{chr(10).join(rows)}

Joint names in every skin: `{', '.join(st['base_body']['joint_names'])}`.
Note: the brief's bone list (root, spine x2, neck, head, shoulder/arm/forearm/hand x2, 2 prop, face plane) adds up to 16; the two
extra bones that make its stated 18 are `leg.L` / `leg.R` (see DECISIONS).

| Check | Value | Limit | Result |
|---|---|---|---|
| `avatars/anims.glb` size | {a['bytes']:,} B | {BUDGET['anims_bytes']:,} B | {pf(okb)} |
| clip names and order | {', '.join(names)} | the 8 named clips | {pf(okn)} |
| all 18 bones present as nodes in anims.glb | {okbones} | True | {pf(okbones)} |
| worst-case avatar (body + largest hair + largest top) | {worst:,} tris | 2,500 + gear (500 + 400) | {pf(worst <= 3400)} |
| 10 worst-case avatars | {worst * 10:,} tris | share of the 150,000 scene budget | {pf(worst * 10 <= 150000)} |
| bot presets | {len(presets)} | 10 | {pf(len(presets) == 10)} |
| faces in the atlas | {len(FACES)} | 16 | {pf(len(FACES) == 16)} |

{chr(10).join(crow)}

Durations are read from the Blender export before `resample` + meshopt (meshopt quantises the time accessors).

Textures: `palette_strip.png` 256^2 {tex['palette_strip.png']:,} B (RGBA8, no mips: 0.26 MB GPU); `faces_atlas.png` 1024^2 {tex['faces_atlas.png']:,} B;
`faces_atlas.ktx2` {tex['faces_atlas.ktx2']:,} B (UASTC + mips: about 1.4 MB GPU as ASTC / BC7; the PNG would be 5.6 MB as RGBA8 with mips).

Draw calls, not a pass/fail in the brief but relevant to its 100-call scene budget: an avatar loaded as shipped is 4 calls
(body, face plane, hair, top; 5 with peci or bucket hat, whose hair is a second primitive), so 10 avatars are 40. Merging body + hair + top per avatar at spawn (they share the material; bake
each part's U offset into its UVs while merging) brings that to 2 per avatar = 20; it trades away per-part swapping without a re-merge.

`gltf-transform validate`:
{val}

Not verified here: loading in three.js 0.186 (GLTFLoader + MeshoptDecoder + KTX2Loader, external image URIs from a .glb), skinned
mesh re-binding of hair / top to the body skeleton in the engine, and anything on a device. Previews are Blender renders of the same
generator code with a stand-in hemisphere shade.

{chr(10).join(insp)}
"""
    upsert_section(ROOT / "QA.md", "Avatars", qa)

    reach = json.loads((AV_SRC / "reach.json").read_text()) if (AV_SRC / "reach.json").exists() else {}
    rrows = ["| Clip | Hand centre: furthest forward (m) / height (m) | Head centre: furthest forward (m) | Root slide (m) |", "|---|---|---|---|"]
    for c in CLIPS:
        r = reach.get(c)
        if r:
            rrows.append(f"| `{c}` | {r['hand'][0]:.2f} / {r['hand'][1]:.2f} | {r['head'][0]:.2f} | {r['root']:.2f} |")
    reach_md = "\n".join(rrows)
    files = sorted(str(p.relative_to(ROOT)) for p in AV.iterdir() if p.is_file()) + sorted(str(p.relative_to(ROOT)) for p in PREVIEW.glob("avatars_*")) \
        + sorted(str(p.relative_to(ROOT)) for p in (ROOT / "scripts").glob("avatar_*.py"))
    state = f"""## Avatars (BRIEF 5) - DONE 2026-12-04
Regenerate, in this order (each re-runnable):
1. `.venv/bin/python -I scripts/avatar_textures.py` - palette strip + json, faces atlas (SVG -> PNG -> KTX2) + json, bot presets, `preview/avatars_faces.png`
2. `blender -b -P scripts/avatar_build.py` - body, 4 hair, 3 tops on the shared rig -> `avatars/src/*.glb`
3. `blender -b -P scripts/avatar_anim.py` - 8 clips -> `avatars/src/anims.glb`
4. `.venv/bin/python -I scripts/avatar_finish.py` - resample + meshopt, texture / material patch, inspect, validate, these ledgers
5. `AV_SHOTS=lineup,anims,table,gif blender -b -P scripts/avatar_preview.py` - previews (`AV_CLIPS=...`, `AV_SCALE=50`); the table shot
   imports `scripts/env_preview.py` read-only; every shot uses `env/src/stool.glb` (the uncompressed twin of `env/stool.glb`).
6. `.venv/bin/python -I scripts/avatar_post.py` - burns the labels into the lineup, assembles `preview/avatars_anim_{{clip}}.gif` (12 fps) from `avatars/src/frames/`.
Shared constants: `scripts/avatar_common.py` (palette layout, bone list, budgets).

Results: body {st['base_body']['tris']:,} tris; hair {', '.join(f"{k} {st['hair_' + k]['tris']}" for k in HAIR_KINDS)}; tops {', '.join(f"{k} {st['top_' + k]['tris']}" for k in TOP_KINDS)};
18 joints in every skin; anims.glb {a['bytes']:,} B with {len(names)} clips. QA "Avatars": {pf(allok)}.

Conventions the game needs: avatar local origin = floor under the stool centre (authored for a 0.46 m seat; the final stool is 0.45 m, the shorts sink 5 mm into it), front = +Z; skin / colourway =
U offset on the palette material (`palette.json`); face = UV offset on the `avatar_face` material (`faces_atlas.json`);
hair and top glbs carry the same 18-joint skin, bind them to the body's skeleton by bone name; clips target bones by name.

Reach, measured from the clips (distance forward of the seat centre; table top is 0.75 m; the arena's seat ring puts the table edge 0.45-0.66 m away):

{reach_md}

`play_card` / `draw_card` lean from the spine only (no root slide): the palm lands flat about 0.62 m out with fingertips near 0.70 m, so it is on the
table for every seat in the ring. `collapse` slides the root 0.36 m forward and 0.31 m up and rests the head about 0.9-1.0 m out, on the table for every seat.
Seats closer than about 0.40 m to the edge would put the leaning head into the table.

Open points: nothing loaded in three.js or on a device; `collapse` and `shout` use root-bone translation; the local player's avatar hides part of the local
hand from the game camera (`preview/avatars_at_table.png`); colour choices need art-director sign-off. Not done here: README.md, manifest.json.

Files:
""" + "\n".join(f"- `{f}`" for f in files)
    upsert_section(ROOT / "STATE.md", "Avatars", state)

    dec = """## Avatars (BRIEF 5)

- **Bone count.** The brief says 18 bones but its list adds up to 16. The rig has the 16 listed plus `leg.L` / `leg.R` (one bone per
  dangling shin), which gives the stated 18 and lets idle swing the legs. If 16 was meant, drop the two leg bones and weight the shins to `root`.
- **Legs exist.** "Seated waist-up" was read as "the action is waist-up": the body still has shorts, short dangling legs and sandals,
  because from the game camera the near seats are seen from behind and a torso ending at the seat reads as floating.
- **Scale.** Stool-scale, not card-scale: seat at 0.46 m (final stool 0.45 m), head 0.50 m wide and 0.43 m tall, top of head 1.39 m, whole figure about 2.5 heads.
  Local origin is the floor under the stool centre; front is glTF +Z; +X is the avatar's left.
- **Palette swap = U offset.** `palette_strip.png` has one 12 px row per colour slot and the variants side by side: body and hair rows hold 8
  cells of 32 px (6 used), top rows 4 cells of 64 px; four 64 px batik tiles sit in the bottom band. Every mesh is authored in variant 0, so the game
  adds `variant x 1/8` (body, hair) or `variant x 1/4` (tops) to U, one offset per mesh. Chosen over vertex-colour tint because it keeps
  two- and three-colour garments (trim, inner shirt, batik) and the gradient, and costs one uniform. `hair_peci` and `hair_bucket` are two primitives:
  headwear on `avatar_palette` and the hair under it on `avatar_hair`, same texture, each with its own offset (`palette.json` -> `hair.underHair`), so hair and
  headwear colours are independent; it costs those two meshes one extra draw call. Pants and sandals are fixed.
  Cells carry a small vertical gradient; sample without mipmaps (rows are 12 px).
- **Faces = UV offset on a face plane.** A curved 6 x 6 patch sits 6 mm off the head, skinned 100 % to bone `face`, UVs on atlas cell 0; face i is
  UV offset (col / 4, row / 4). The plane is its own primitive with material `avatar_face` (unlit, alpha blend). Features are ink with a 70 % paper halo
  so they read on all six skins; checked at 48 px in `preview/avatars_faces.png`.
- **Textures are external.** Glbs reference `palette_strip.png`, and the face material `faces_atlas.ktx2` (KHR_texture_basisu) with `faces_atlas.png` as the
  fallback source, same convention as the arena, so eight files do not each embed a copy. Same caveat as the arena: external URIs from a `.glb` are unverified in three.js 0.186.
  Palette material is plain lit (like the stool); face material is `KHR_materials_unlit`. All double-sided (hat brims, drape and collars are single sheets).
- **No stretched shoulders by construction.** Arms, hands, legs and ears are separate closed shells that overlap the torso like toy joints; the arm starts fully on
  `arm`, only the elbow and wrist blend. Tops are the same lofts grown 14-24 mm with identical weights, so they cannot poke through in any pose.
- **Hair.** `slick` = side-parted cap with a quiff; `peci` = plain oval cap with a shallow crease, short hair under it; `hijab` = everyday wrap with an inner
  band at the face, a wrap round the neck and a bib over the upper chest that stays inside the shoulder joints (under 0.12 m from the centre line), so raised arms do not cross it; `bucket` = bucket hat pushed back so the
  brim does not hide the eyes from the game camera. Peci and hijab are plain, unpatterned, and appear in ordinary and winning poses like any other option.
- **Batik motif** is original geometry on a 64 px tile: a lattice of wajik diamonds (the card medallion shape) with seed dots, four-dot clusters and short
  diagonal ticks. Mapped mirrored around the torso so it never needs texture repeat inside the strip.
- **Colours** (skins, hair, headwear, 4 colourways per top) are my picks from the brand families and are an art-direction call to confirm. Skin names
  (langsat, kuning, sawo, kopi...) are everyday Indonesian colour words.
- **Clips.** Authored as direction targets per arm bone and sampled at 24 fps; every clip starts on the idle base pose and all but `collapse` return to it.
  `collapse` is a dizzy sway, then a belly-flop onto the table edge ending cheek-down (root moves 0.36 m forward, 0.31 m up); `shout` half-stands (root +0.15 m) with
  hands cupped at the mouth, rather than a pleading gesture; `win` is three hops with arms up. Nothing hits anyone.
- **Bot names** are forms of address plus common given names (Mas Bejo, Mbak Sari, Bang Ucok, Kak Dewi, Pak Jaya, Dek Tole, Teh Rina, Cak Budi, Bu Tini, Bli Wayan).
"""
    upsert_section(ROOT / "DECISIONS.md", "Avatars", dec)
    upsert_section(ROOT / "LICENSES.md", "Avatars", "## Avatars (BRIEF 5)\nNo external sources. Meshes, rig, clips, palette, batik motif and faces are generated by `scripts/avatar_*.py`.")
    print("QA Avatars:", pf(allok))


if __name__ == "__main__":
    main()
