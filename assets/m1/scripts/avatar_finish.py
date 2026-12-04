"""Avatar packaging + ledgers (BRIEF 5, M4-E1-S04): meshopt glbs, texture/material patch, inspect, QA.
    .venv/bin/python -I scripts/avatar_finish.py
Reads avatars/src/*.glb (from avatar_build.py / avatar_anim.py) plus reach.json / clearance.json, writes
avatars/*.glb, runs the blocking checks of qa_avatars.py on the shipped files and writes the "Avatars"
sections of STATE / DECISIONS / QA / LICENSES. Exits non-zero when a check fails."""
import json, struct, subprocess, sys, re, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import upsert_section
from avatar_common import *
import qa_lib
import qa_avatars

GT = ["npx", "--yes", "@gltf-transform/cli"]
SKINNED = ["base_body"] + [f"hair_{k}" for k in HAIR_KINDS] + [f"top_{k}" for k in TOP_KINDS] + [f"acc_{k}" for k in ACC_KINDS]
MESHES = SKINNED + ["flair"]          # flair.glb: 4 unskinned meshes, one material, budget per mesh
LOOPS = ("idle", "idle_b", "slump_idle", "slump_idle_far")      # the only clips allowed past 2 s (authored at 4 s)


def budget_of(name):
    return BUDGET["base_body"] if name == "base_body" else BUDGET[name.split("_")[0]]


# Prose of the ledger sections this script owns (numbers in braces are filled in by main()).
DECISIONS_MD = """## Avatars (BRIEF 5; M4-E1-S04 additions below)

- **Bone count.** The brief says 18 bones but its list adds up to 16. The rig has the 16 listed plus `leg.L` / `leg.R` (one bone per
  dangling shin), which gives the stated 18 and lets idle swing the legs. If 16 was meant, drop the two leg bones and weight the shins to `root`.
- **Legs exist.** "Seated waist-up" was read as "the action is waist-up": the body still has shorts, short dangling legs and sandals,
  because from the game camera the near seats are seen from behind and a torso ending at the seat reads as floating.
- **Scale.** Stool-scale, not card-scale: seat at 0.46 m (final stool 0.45 m), head 0.50 m wide and 0.43 m tall, top of head 1.39 m, whole figure about 2.5 heads.
  Local origin is the floor under the stool centre; front is glTF +Z; +X is the avatar's left.
- **Palette swap = U offset.** `palette_strip.png` has one 12 px row per colour slot and the variants side by side: body, hair and headwear rows hold 8
  cells of 32 px (6 used), top and accessory rows 4 cells of 64 px; four 64 px batik tiles sit in a band of their own. Every mesh is authored in variant 0, so the game
  adds `variant x 1/8` (body, hair) or `variant x 1/4` (tops, accessories) to U, one offset per mesh. Chosen over vertex-colour tint because it keeps
  two- and three-colour garments (trim, inner shirt, batik, jersey stripes) and the gradient, and costs one uniform. `hair_peci`, `hair_bucket`, `hair_helm_ojek` and `hair_cap` are two primitives:
  headwear on `avatar_palette` and the hair under it on `avatar_hair`, same texture, each with its own offset (`palette.json` -> `hair.underHair`), so hair and
  headwear colours are independent; it costs those meshes one extra draw call. Pants and sandals are fixed.
  Cells carry a small vertical gradient; sample without mipmaps (rows are 12 px).
- **Faces = UV offset on a face plane.** A curved 6 x 6 patch sits 6 mm off the head, skinned 100 % to bone `face`, UVs on atlas cell 0; face i is
  UV offset (col / 4, row / 4). The plane is its own primitive with material `avatar_face` (unlit, alpha blend). Features are ink with a 70 % paper halo
  so they read on all six skins; checked at 48 px in `preview/avatars_faces.png`.
- **Textures are external.** Glbs reference `palette_strip.png`, and the face material `faces_atlas.ktx2` (KHR_texture_basisu) with `faces_atlas.png` as the
  fallback source, same convention as the arena, so twenty files do not each embed a copy.
  Palette material is plain lit (like the stool); face material is `KHR_materials_unlit`. All double-sided (hat brims, drape and collars are single sheets).
- **No stretched shoulders by construction.** Arms, hands, legs and ears are separate closed shells that overlap the torso like toy joints; the arm starts fully on
  `arm`, only the elbow and wrist blend. Tops are the same lofts grown 14-24 mm with identical weights, so they cannot poke through in any pose.
- **Hair (M1).** `slick` = side-parted cap with a quiff; `peci` = plain oval cap with a shallow crease, short hair under it; `hijab` = everyday wrap with an inner
  band at the face, a wrap round the neck and a bib over the upper chest that stays inside the shoulder joints (under 0.12 m from the centre line), so raised arms do not cross it; `bucket` = bucket hat pushed back so the
  brim does not hide the eyes from the game camera. Peci and hijab are plain, unpatterned, and appear in ordinary and winning poses like any other option.
- **Batik motif** is original geometry on a 64 px tile: a lattice of wajik diamonds (the card medallion shape) with seed dots, four-dot clusters and short
  diagonal ticks. Mapped mirrored around the torso so it never needs texture repeat inside the strip.
- **Colours** (skins, hair, headwear, 4 colourways per top) are my picks from the brand families and are an art-direction call to confirm. Skin names
  (langsat, kuning, sawo, kopi...) are everyday Indonesian colour words.
- **Clips (M1).** Authored as direction targets per arm bone and sampled at 24 fps; every clip starts on the idle base pose and all but `collapse` return to it.
  `shout` half-stands (root +0.17 m) with hands cupped at the mouth, rather than a pleading gesture; `win` is three hops with arms up. Nothing hits anyone.
- **Bot names** are forms of address plus common given names (Mas Bejo, Mbak Sari, Bang Ucok, Kak Dewi, Pak Jaya, Dek Tole, Teh Rina, Cak Budi, Bu Tini, Bli Wayan).

### M4-E1-S04 "Avatar set + emotes" (2026-12-04)

Order of reasons throughout: legibility at 48 px head height first, then warmth / comedy, then performance.

- **Everything is original and generated in code.** `design/assets/avatars.md` section 5 recommends restyling Quaternius CC0 bodies and Kenney CC0 props. Neither was used:
  the M1 body and rig already existed as script output, and the heads, gear and props that carry the identity have no CC0 equivalent. No third-party mesh or texture is in the set.
- **Four new hair meshes: `helm_ojek`, `curly`, `ponytail`, `cap`** (with the M1 four that makes the 8 of `avatars.md`). `helm_ojek` is named by the spec. The other three were picked for
  silhouette: a round puff (`curly`, kriting), a tail rising off the crown (`ponytail`) and a forward brim (`cap`) are three outlines that neither the M1 four nor each other repeat at 48 px.
  A second hijab or peci shape was not added: variety there comes from the six colour variants, and the M1 shapes stay the plain everyday ones.
  The helmet is an original open-face shape (dome, liner edge, centre stripe, visor flipped up, chin strap), no marks; shell colours are never dark so the ink visor always reads.
- **Three new tops: `jersey`, `koko`, `hoodie`** (6 with the M1 three). `jersey` is named by the spec: vertical stripes, contrast sleeves, V collar, and no crest, number or sponsor; the four
  colour sets are original, not a club or national kit. `koko` (plain baju koko: stand collar, placket and cuffs in one flat trim colour, 3/4 sleeves) and `hoodie` (hood down, pocket, drawstrings,
  long sleeves) were picked because a collar-and-placket and a hood are readable shapes where a second tee would only be a colour.
- **Colourways** (all from the brand families; **approved as they are by the owner on 2026-12-04**, see "Owner decisions" below):
  - helm shell / stripe (6): #E9B93A/#3B332C, #D9584A/#FAF3E7, #3F86C9/#F2C230, #E8DCC4/#D9584A, #2F8C83/#E9B93A, #55B383/#FAF3E7; visor and strap ink.
  - cap / brim (6): #D9584A/#FAF3E7, #3F86C9/#F2C230, #4D4640/#D9584A, #55B383/#3B332C, #E8DCC4/#3F86C9, #E9B93A/#3B332C.
  - ponytail scrunchie per hair colour (6): #D9584A, #F2C230, #55B383, #3F86C9, #FAF3E7, #E0735C. `curly` and `ponytail` use the M1 hair row.
  - jersey main / stripe / trim (4): tim_bara #D9584A/#F4EAD6/#3B332C; tim_laut #3F86C9/#F2C230/#FAF3E7; tim_daun #55B383/#FAF3E7/#2E4A3C; tim_malam #3D3A5C/#E0735C/#EDBE3C.
  - koko main / trim (4): putih #F4EEDF/#C9973F; langit #BFD8E6/#F4EEDF; pandan #B9D2B0/#F4EEDF; abu_ungu #8F8A9C/#E8DCC4.
  - hoodie main / trim (4): abu #A39B93/#FAF3E7; terong #6C5A8E/#F2C230; lumut #5E8C6A/#F1E5CB; bata #C8553D/#3B332C.
  - glasses frame (4): hitam #3B332C, penyu #8A5236, merah #D84436, gading #F1E5CB.
  - headphones band / pads (4): arang #3B332C/#D9584A; gading #F1E5CB/#3F86C9; kunyit #EDBE3C/#3B332C; laut #3F86C9/#F1E5CB.
  - towel cloth / stripe (4): putih_bara #F4EEDF/#D9584A; putih_laut #F4EEDF/#3F86C9; kunyit #F2D87A/#FAF3E7; daun #9CCFB0/#FAF3E7.
  - lollipop candy (4): stroberi #E0483E, jeruk #F39A2C, melon #4EC283, anggur #8E6BBF; stick paper.
  - flair: 16 fixed colours, `FLAIR_COLOURS` in `scripts/avatar_common.py` / `palette.json` -> `flair.colours`.
- **Palette strip grown to 256 x 512** (deviation: `avatars.md` says one 256 x 256 strip). The M1 strip was full; the 21 new 12 px rows go below it (y 256-508). Grown downward instead of adding a
  second texture because one texture and one material family keep the game's `attach` and no-mips path unchanged, and it costs 0.25 MiB. The width stays 256, so every M1 U offset is
  unchanged (checked in QA against the M1 values); only V moved, and V is baked into the meshes, which is why all glbs, old and new, were re-shipped together with the strip.
- **Accessories ride on `avatar_palette`**, one primitive each, variant = U offset with step 1/4 like tops, full 18-joint skin (bound to `head`, the towel to the torso). The game's existing
  attach-by-bone-name path loads them with no new material handling. 4 meshes + `none` = the 5 of `avatars.md`.
- **Lollipop instead of a toothpick.** The spec's list ends in "..."; a toothpick was the first idea for the mouth prop and is under 1 px wide at the 10-player camera distance. A lollipop
  reads at 48 px (a coloured disc on a stick) and is plainly a sweet.
- **`ACC_INCOMPAT`: headphones x `helm_ojek`, headphones x `bucket`.** The helmet covers the ears and the band cuts through the bucket's brim. Kept to those two so the customiser stays simple;
  every other pair was looked at (`preview/avatars_accessories.png`) and accepted, including headphones over peci (grazes its top corners), hijab, cap, curly and ponytail, and glasses with
  everything (temples run under the hijab). Source of truth `avatar_common.ACC_INCOMPAT`, mirrored in `palette.json`; QA fails a bot preset that uses an excluded pair.
- **Table flair: one file, four unskinned meshes, one material `avatar_flair`, never offset.** The two flair rows hold 16 different fixed colours, so an offset would be wrong; a separate
  material name lets the game treat it apart from the offset materials and merge or instance all seats' flair into one draw call. Origin = contact point on the table, front +Z.
  **Built at 1.15x life size** (`FLAIR_SCALE`): at life size a kopi glass is about 6 px tall from the 10-player camera; 1.15x keeps the chibi props-are-chunky look without covering cards.
  `flair.glb` is meshopt-compressed WITHOUT quantisation (`scripts/avatar_pack_static.cjs`, {flair_bytes:,} B instead of about 10,600 B): `gltf-transform meshopt` would put a
  de-quantisation scale and translation on each flair node, and the node's origin is the placement convention.
- **`collapse` re-authored.** The game's table edge is 0.70-0.73 m in front of every seat; the M1 clip was authored against the preview stand-in at 0.50 m. Old: root slides 0.36 m forward and
  0.305 m up, the torso leaves the stool and hangs between stool and table, head 6.1 cm inside the table top (16.4 cm at 9-10 players), cheek-down so the game camera sees mostly hair, widest point 0.57 m.
  New: root 0.23 m forward and 0.00 up at rest (peak 0.06 during the clip), still seated, folded 70 degrees at the chest, chin on the table edge (head -0.5 to +0.6 cm from the top, deepest
  point in the slab 0.9-1.1 cm), face upright and lolled 30 degrees toward the table centre so the dizzy face reads, left hand held up limp ("ampun"), widest point 0.52 m.
  A seated chibi (0.67 m hip to head) cannot lie on a table 0.70 m away without leaving the stool, so the chin is the only contact and nothing depends on the exact table height.
  `slump_idle` loops on that end pose. The other 7 M1 clips are unchanged key for key.
- **13 new clips in the first pass, 21 then; 23 with the two crowded-seat variants below** (`avatars.md` says "~20"): `idle_b`, `fidget`, `draw_card_pile`, `smug`, `slump_idle`, `fist_pump`, `sulk`, and the six emotes `laugh`, `cry`, `shock`, `angry`,
  `taunt_wave`, `thumbs_up`. One-shots are at most 2.0 s and start and end on the idle base pose; the loops (`idle`, `idle_b`, `slump_idle`, and later `slump_idle_far`) are 4.0 s. First key of every new one-shot is at
  frame 3 and already a clear pose change. Comedy rules: nothing touches or points at another seat; `angry` shakes fists at the sky; `taunt_wave` is a wave.
- **`reactions.json` thresholds: `bigDraw: 6`, `drawPile: 3`.** 6 is the value the game already uses. 3: a +2 stays a plain draw, a +4 or a three-card draw-until-playable hauls a pile.
  **Approved by the owner on 2026-12-04.**
- **`play_card` face `smug` -> `grin`** so that the smug face means the big-draw lean-in only (`big_draw_played`, +6 and up). `big_draw_received` keeps the shipped `shock` and adds the spec's
  sweat-drop as the settle face. **Approved by the owner on 2026-12-04.**
- **Ponytail narrowed.** The first version was a side ponytail 0.51 m from the centre line, which touched the neighbour at 8 players. It now rises up-and-back from the crown with a modest lean:
  0.318 m in the bind pose (bucket 0.345, curly 0.335). Re-measured on the final mesh: {pony_idle} cm clear of the half-way line in `idle` at 8 players; worst {pony_worst} cm in `{pony_clip}`, where the
  head lean takes every hair across the line (STATE, per-hair column).

- **`collapse_far` / `slump_idle_far` for the 0.85-scale seats (9-10 players; second pass, 2026-12-04).** At those seats the table is 0.82-0.85 m away and 0.88 m high in avatar units, so
  the shipped `collapse` leaves the chin {far_old_chin} cm below the table top. The game's first fix nudged a collapsed avatar 0.107 m forward and 0.1125 m up, which left it hanging about
  11 cm over its stool. Owner's call: no root lift, hips on the stool, reach the rim by posing. The two clips are that pose (root pitch 10 deg, spine1 27.5, spine2 8, neck -10, head -6,
  spine twisted 36 deg so the left arm goes over the rim; root slides 0.23 m forward like `collapse` and 0.000 m up on every frame; the landing bounce is a 10 deg spine straighten, not a lift).
  **Stated plainly: with the hips seated and no root lift the rig cannot put the chin on the rim top at 0.85 scale.** Hip to chin is about 0.66 avatar units, hip to the nearest rim-top
  point 0.72-0.75; a search of the fold space gives either the chin at rim height but 14-17 cm short of the edge, or the head touching the rim with the chin at best 6 cm below its top.
  The delivered pose is the second: **the face rests against the outside of the rim, brow level with the edge, chin {far_chin} cm below the table top (was {far_old_chin}), at every 9- and 10-player seat;
  the pelvis never rises** (highest point in the clip = idle height; it ends {far_pelvis} cm lower from the root pitch). Measured at the real seats (STATE has every seat): head {far_head} cm from the edge
  (negative = over the table), fingertips of the left hand on the rim ({far_pen} cm into it at rest), chest {far_chest} cm clear of the edge. Each cm of slide given back costs about 1 cm of chin height.
  Cost: the far seats show mostly hair with the eyes at rim level (the head leans 29 deg onto the rim), less face than the 2-8 player chin-on-table pose; and as with the shipped `collapse`,
  only the rear {far_seat} cm of the pelvis stays over the flat seat (idle 25.3 cm), so it reads as perched on the front lip of the stool. Wired through `reactions.json`:
  `thresholds.crowdedScaleBelow: 1.0` (keyed on the seat's scale, not the player count), `mercy_eliminated.crowded.clip = collapse_far`, `slump.crowded.clip = slump_idle_far`.
  **The earlier game-side forward / up nudge is being removed**: these clips are measured, and meant to be played, on the seat anchor. `collapse`, `slump_idle` and the other 19 clips are
  untouched (QA compares them value for value with the previously shipped file).

### Owner decisions, 2026-12-04 (decided; no longer open)

1. **All new colourways are approved as they are** (headwear, tops, accessories, flair; the hexes listed above).
2. **`play_card` shows the `grin` face; `smug` is reserved for the big-draw lean-in (+6 and up).** Approved.
3. **`thresholds.drawPile: 3`** approved.
4. **Table flair is drawn in the game at 0.6x its authored size** (`data/config/avatars.json` -> `flair.scale`; the meshes stay authored at 1.15x life size). Approved.
   Known issue, recorded and **not to be fixed now**: at 3-4 players the gorengan plate touches a corner of a full card fan.
5. **The seat-0 (local player) avatar stays on.** Its position will be tuned together with the HUD story M1-E4-S04, through `data/config/avatars.json` (`seat0`).

Residuals (known, not fixed in this story):
- **9-10 players, other table-contact clips.** `collapse` / `slump_idle` are covered by the far variants above. `play_card`, `draw_card` and `draw_card_pile` still fall about 13 cm short and low
  at the 0.85-scale seats (the table is 0.82-0.85 m away and 0.88 m high in avatar units).
- **`play_card` / `draw_card`** were left as authored: the palm centre lands 0.61-0.62 m out, about 9 cm short of the real table edge (fingertips reach it). A 0.10-0.12 m root slide like
  `draw_card_pile`'s would close it.
- **Hair vs neighbours at 7-8 players.** In `smug` (and `collapse` / `slump_idle` with the cap) the leaning head carries hair up to {hair_worst} cm across the half-way line. It does not reach an idle neighbour.
- **Gorengan plate vs a full fan** at 3-4 players (owner decision 4).
- **The towel is rigid** on the torso: a raised left arm (`win`, `clap`) passes through it.
- **The hood is mostly hidden from the front**; it reads from the side and from behind (the near seats).
- **Glasses** sit about where the brow decals are; expressions still read but brows are partly covered.
- **`collapse` drops the head near that seat's flair**; the game may hide or nudge the flair during that clip.
"""

LICENSES_MD = """## Avatars (BRIEF 5 + M4-E1-S04 "Avatar set + emotes")
No external sources. Meshes (body, 8 hair, 6 tops, 4 accessories, 4 table-flair props), rig, 23 clips, palette strip, batik motif, faces and
`reactions.json` are original work generated by `scripts/avatar_*.py`. No third-party mesh, texture, motion data or scan is included.
The plan (`design/assets/avatars.md` sections 5-6) lists "CC0 (Quaternius) restyled" for the body and "CC0 (Kenney)" for the flair props: **neither pack was used**,
nothing was downloaded. Jersey colour sets are original (no club or national kit); the helmet, cap and props carry no marks or brands.
"""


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
        elif m["name"] == "avatar_flair":       # same strip, same sampler, no mips; fixed colours: never offset
            pbr["baseColorTexture"] = {"index": 0}
            m["extras"] = {"palette": "palette.json", "variantAxis": None, "mipmaps": False}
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
    per_mesh = {}
    for m in j.get("meshes", []):
        for p in m["primitives"]:
            prims += 1
            t = j["accessors"][p["indices"]]["count"] // 3
            tris += t; per_mesh[m.get("name")] = per_mesh.get(m.get("name"), 0) + t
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
    return {"tris": tris, "per_mesh": per_mesh, "verts": verts, "prims": prims, "joints": joints[0] if joints else 0, "joint_names": names,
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
        if name == "flair":
            # unskinned props whose node origin is the convention: meshopt without quantisation (see avatar_pack_static.cjs)
            qa_lib.run_node("avatar_pack_static.cjs", src, dst)
        else:
            rc, log = run(GT + ["meshopt", str(src), str(dst)])
            if rc:
                raise SystemExit(f"meshopt failed for {name}: {log[-600:]}")
        if name != "anims":
            patch_materials(dst, name == "base_body")
        rc, logs[name] = run(GT + ["inspect", str(dst)])
        st[name] = stats(dst); st[name]["inspect_rc"] = rc
        print(name, {k: v for k, v in st[name].items() if k in ("tris", "verts", "prims", "joints", "bytes")})

    def pf(ok):
        return "PASS" if ok else "FAIL"

    # ---- blocking checks on the shipped files (scripts/qa_avatars.py: the same rows go into the QA.md final summary)
    qrows, qd = qa_avatars.run()
    allok = all(r[3] for r in qrows)
    rows = ["| File | Triangles | Budget | Vertices | Primitives | Joints | Bytes | Result |", "|---|---|---|---|---|---|---|---|"]
    for name in SKINNED:
        s = st[name]; bud = budget_of(name)
        ok = s["tris"] <= bud and s["joints"] == 18 and sorted(s["joint_names"]) == sorted(BONES); allok &= ok
        rows.append(f"| `avatars/{name}.glb` | {s['tris']:,} | {bud:,} | {s['verts']:,} | {s['prims']} | {s['joints']} | {s['bytes']:,} | {pf(ok)} |")
    s = st["flair"]
    okf = all(t <= BUDGET["flair"] for t in s["per_mesh"].values()) and s["joints"] == 0 and sorted(s["per_mesh"]) == sorted(f"flair_{k}" for k in FLAIR_KINDS); allok &= okf
    rows.append(f"| `avatars/flair.glb` | {s['tris']:,} ({', '.join(f'{k} {v}' for k, v in sorted(s['per_mesh'].items()))}) | {BUDGET['flair']} per mesh | {s['verts']:,} | {s['prims']} | 0 (unskinned) | {s['bytes']:,} | {pf(okf)} |")
    a = st["anims"]
    names = [c[0] for c in a["clips"]]
    crow = ["| Clip | Seconds | Frames at 24 fps | Limit (s) | Loop | Starts on (max diff) | Ends on (max diff) | Result |", "|---|---|---|---|---|---|---|---|"]
    for c, dur, fr, lim, loop, s_on, ds, e_on, de, ok in qd.get("clips", []):
        d0 = src_clips.get(c)
        ok = ok and d0 is not None and abs(d0 - dur) < 1e-3
        allok &= ok
        crow.append(f"| `{c}` | {dur:.3f} | {fr} | {lim:.1f} | {'yes' if loop else ''} | {s_on} ({ds:.0e}) | {e_on} ({de:.0e}) | {pf(ok)} |")
    farq = ["| Crowded-seat clip | Root translation keys | Root lift, lowest .. highest (m) | Root forward slide (m) | Sideways (m) | Result |", "|---|---|---|---|---|---|"] + \
        [f"| `{c}` | {nk} | {lo:+.5f} .. {hi:+.5f} | {fwd:.4f} | {side:.4f} | {pf(ok)} |" for c, nk, hi, lo, fwd, side, ok in qd.get("far", [])]
    worst = qd["worst"]
    tex = {p: (AV / p).stat().st_size for p in ("palette_strip.png", "faces_atlas.png", "faces_atlas.ktx2")}
    tx = qd["tex"]
    presets = json.loads((AV / "bot_presets.json").read_text())["bots"]
    bot_tris = [st["base_body"]["tris"] + st[Path(b["hairMesh"]).stem]["tris"] + st[Path(b["topMesh"]).stem]["tris"]
                + (st[Path(b["accMesh"]).stem]["tris"] if b["accMesh"] else 0) + st["flair"]["per_mesh"][b["flairNode"]] for b in presets]
    bot_calls = [st["base_body"]["prims"] + st[Path(b["hairMesh"]).stem]["prims"] + st[Path(b["topMesh"]).stem]["prims"] + (1 if b["accMesh"] else 0) for b in presets]
    chk = ["| Check | Value | Limit | Result |", "|---|---|---|---|"] + [f"| {n} | {v} | {l} | {pf(ok)} |" for n, v, l, ok in qrows]
    bind = ["| File | Rest skeleton vs body (max diff) | IBM spread over the 18 joints | De-quantisation scale | Result |", "|---|---|---|---|---|"] + \
        [f"| `{n}.glb` | {r:.1e} | {sp:.1e} | {sc:.4f} | {pf(ok)} |" for n, r, sp, sc, ok in qd.get("bind", [])]
    geo = ["| File | Vertices shipped / source | Position diff (mm) | Position + UV diff | Result |", "|---|---|---|---|---|"] + \
        [f"| `{n}.glb` | {na} / {nb} | {dp * 1000:.3f} | {duv:.1e} | {pf(ok)} |" for n, na, nb, dp, duv, ok in qd.get("geo", [])]
    uvt = ["| File | Mesh | Material | UVs | Slot rows used | Outside |", "|---|---|---|---|---|---|"] + \
        [f"| `{n}.glb` | {mesh} | `{mat}` | {cnt} | {used} | {bad} |" for n, mesh, mat, cnt, used, bad in qd.get("uv", [])]
    insp = []
    for name in MESHES + ["anims"]:
        t = logs[name]
        part = section(t, "MESHES") if name != "anims" else section(t, "ANIMATIONS")
        insp.append(f"`avatars/{name}.glb` - {'MESHES' if name != 'anims' else 'ANIMATIONS'}\n```\n{part}\n```")
    val = "\n".join(f"- `{n}.glb`: {e} errors; warnings: {w}" for n, e, w, _ok in qd.get("validate", []))
    probs = "\n".join(f"- FAIL: {p}" for p in qd.get("problems", []))
    qa = f"""## Avatars (BRIEF 5, extended by M4-E1-S04)

Overall: **{pf(allok)}** ({sum(1 for r in qrows if r[3])} of {len(qrows)} blocking checks pass). Every number below is read from the SHIPPED files in `avatars/`
(the meshopt glbs are decoded with gltf-transform's reader into `avatars/src/qa_decoded/` first; `scripts/qa_avatars.py`). The same check rows
are repeated in the Final summary at the top of this file.
{probs}

{chr(10).join(chk)}

Notes on the checks:
- **Worst-case avatar** counts body + hair + top + accessory + that seat's flair, over every combination the incompatibility list allows ({qd['combos']:,}).
  Limit 5,000 (`avatars.md` section 4). 10 such avatars: {worst[0] * 10:,} tris. The 10 bot presets as authored: {sum(bot_tris):,} tris ({min(bot_tris):,} to {max(bot_tris):,} each).
- **Re-binding.** `gltf-transform meshopt` quantises positions and folds one de-quantisation matrix per file (scale + translation) into that file's inverse bind
  matrices, so they are NOT equal to the body's number for number. The check is: body rest matrix x shipped IBM is the same matrix for all 18 joints of a file
  (the "IBM spread" column, limit {qa_avatars.IBM_EPS:g}) and that matrix is a positive uniform scale + translation. The game must therefore bind each part with the part's OWN
  `boneInverses` on the body's bones (what `avatars.ts` does); binding with the body's inverses would be wrong. `flair.glb` is packed without quantisation, its nodes are identity.
- **Geometry vs source** proves the packed files are the generator's meshes (nearest-vertex distance both ways, positions de-quantised with the matrix above, then
  position + UV as one 5-vector), so the previews, which render the generator code, show what ships.
- **GPU texture total** = `palette_strip.png` as RGBA8 without mips (256 x 512 x 4 = {tx['strip']:,} B) + `faces_atlas.ktx2` transcoded to an 8 bpp block format
  (BC7 / ASTC 4x4, 16 B per 4 x 4 block, all 11 mip levels = {tx['faces']:,} B). `faces_atlas.png` is the fallback source only; if a client loaded it instead of
  the KTX2 the total would be {tx['png_fallback']:,} B ({tx['png_fallback'] / 1048576:.2f} MiB) and over the 4 MiB line: load the KTX2.
- **M1 compatibility** compares against `scripts/qa_avatars_m1.json` (extracted once from the M1 commit).

{chr(10).join(rows)}

Joint names in every skin: `{', '.join(st['base_body']['joint_names'])}`.
Note: the brief's bone list (root, spine x2, neck, head, shoulder/arm/forearm/hand x2, 2 prop, face plane) adds up to 16; the two
extra bones that make its stated 18 are `leg.L` / `leg.R` (see DECISIONS).

{chr(10).join(bind)}

{chr(10).join(geo)}

{chr(10).join(uvt)}

{chr(10).join(crow)}

{chr(10).join(farq)}

Clip rows are read from the packed `anims.glb` (decoded); the durations equal the Blender export's. "max diff" is the largest component difference between the
clip's first / last key and the reference pose over all 54 channels (quaternions up to sign; limit {qa_avatars.POSE_EPS:g}, which covers the 16-bit rotation filter).

Textures: `palette_strip.png` 256 x 512 {tex['palette_strip.png']:,} B (RGBA8, no mips: {tx['strip'] / 1048576:.2f} MiB GPU); `faces_atlas.png` 1024^2 {tex['faces_atlas.png']:,} B;
`faces_atlas.ktx2` {tex['faces_atlas.ktx2']:,} B (UASTC + mips: {tx['faces'] / 1048576:.2f} MiB GPU as ASTC / BC7; the PNG would be 5.3 MiB as RGBA8 with mips).

Draw calls, not a pass/fail in the brief but relevant to its 100-call scene budget: an avatar loaded as shipped is 4 calls (body, face plane, hair, top),
+1 for peci / bucket / helm_ojek / cap (the hair under the headwear is a second primitive), +1 with an accessory. The 10 bot presets: {sum(bot_calls)} calls
({', '.join(str(c) for c in bot_calls)}), plus 1 for all table flair when the game merges or instances the four flair meshes (one material, no offset).
Merging body + hair + top + accessory per avatar at spawn (they share the material; bake each part's U offset into its UVs while merging) brings an avatar to 2 calls = 20;
it trades away per-part swapping without a re-merge.

`gltf-transform validate` (Khronos glTF-Validator; the three warning codes come from the external KTX2 image and the skinned-mesh node layout, both M1 conventions):
{val}

Not verified here: loading in three.js 0.186 (GLTFLoader + MeshoptDecoder + KTX2Loader, external image URIs from a .glb), and anything on a device.
Previews are Blender renders of the same generator code with a stand-in hemisphere shade.

{chr(10).join(insp)}
"""
    upsert_section(ROOT / "QA.md", "Avatars", qa)

    reach = json.loads((AV_SRC / "reach.json").read_text()) if (AV_SRC / "reach.json").exists() else {}
    clr = json.loads((AV_SRC / "clearance.json").read_text()) if (AV_SRC / "clearance.json").exists() else {"clips": {}, "local": {}, "seats": {}}
    cm = lambda v: "-" if v is None else f"{round(v * 100) + 0:d}"                         # noqa: E731  (+ 0: no "-0")
    rrows = ["| Clip | Frames | Seconds | Loop | Hand centre: furthest forward / height (m) | Head centre: furthest forward (m) | Root slide fwd / up (m) | Lateral hand / elbow / head (m) | Mesh lateral, body + tops (m) | Widest hair mesh on its own (m) |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    for c in CLIPS:
        r = reach.get(c); lc = clr["local"].get(c, {})
        if r:
            bh = lc.get("lateral_by_hair", {})
            wide = max(bh, key=bh.get) if bh else None
            rrows.append(f"| `{c}` | {r['frames']} | {r['seconds']:.3f} | {'yes' if r['loop'] else ''} | {r['hand'][0]:.2f} / {r['hand'][1]:.2f} | {r['head'][0]:.2f} | {r['root']:.2f} / {r['root_up']:.2f} | "
                         f"{r['lateral']['hand']:.2f} / {r['lateral']['elbow']:.2f} / {r['lateral']['head']:.2f} | {lc.get('lateral', 0):.2f} ({lc.get('lateral_part')}, f{lc.get('lateral_frame')}) | "
                         + (f"{bh[wide]:.2f} ({wide})" if wide else "-") + " |")
    reach_md = "\n".join(rrows)
    crows = ["| Clip | Table penetration (cm), n = 2 3 4 5 6 7 8 9 10 | Neighbour margin (cm), body + tops, n = 3 4 5 6 7 8 9 10 | 8 players, per hair (cm): " + " / ".join(HAIR_KINDS) + " | ponytail, worst n (cm) |", "|---|---|---|---|---|"]
    pony_worst, any_worst = (9, None, None), (9, None, None, None)
    for c in CLIPS:
        R = clr["clips"].get(c)
        if not R:
            continue
        by8 = R["8"].get("neighbour_margin_by_hair", {})
        pn = min(((R[str(n)]["neighbour_margin_by_hair"].get("ponytail"), n) for n in range(3, 11) if R[str(n)].get("neighbour_margin_by_hair", {}).get("ponytail") is not None), default=(None, None))
        if pn[0] is not None and pn[0] < pony_worst[0]:
            pony_worst = (pn[0], c, pn[1])
        for k, v in by8.items():
            if v is not None and v < any_worst[0]:
                any_worst = (v, c, k, 8)
        crows.append(f"| `{c}` | {' '.join(f'{R[str(n)]['table_pen'] * 100:.1f}' for n in range(2, 11))} | {' '.join(cm(R[str(n)]['neighbour_margin']) for n in range(3, 11))} | "
                     f"{' / '.join(cm(by8.get(k)) for k in HAIR_KINDS)} | {cm(pn[0])} ({pn[1]}p) |")
    clear_md = "\n".join(crows)
    srows = ["| Players | Avatar scale | Table edge from the seat centre, world (m) | the same in avatar units | Table top in avatar units | Nearest neighbour seat (m) |", "|---|---|---|---|---|---|"]
    for n, info in clr["seats"].items():
        opp = info[1:]; nb = [o["neighbour"] for o in opp if o["neighbour"]]
        srows.append(f"| {n} | {opp[0]['scale']:g} | {min(o['edge'] for o in opp):.3f}-{max(o['edge'] for o in opp):.3f} | {min(o['edge_local'] for o in opp):.3f}-{max(o['edge_local'] for o in opp):.3f} | "
                     f"{opp[0]['table_local']:.3f} | {min(nb):.3f} |" if nb else f"| {n} | {opp[0]['scale']:g} | {opp[0]['edge']:.3f} | {opp[0]['edge_local']:.3f} | {opp[0]['table_local']:.3f} | - |")
    seats_md = "\n".join(srows)
    idle8 = clr["clips"].get("idle", {}).get("8", {})
    (AV_SRC / "finish.json").write_text(json.dumps({"files": {k: {kk: vv for kk, vv in v.items() if kk != "validate_log"} for k, v in st.items()},
                                                    "qa": [list(r) for r in qrows], "worst_avatar": worst, "ponytail_worst": pony_worst, "hair_worst_8p": any_worst,
                                                    "gpu": tx, "bot_tris": bot_tris, "bot_calls": bot_calls}, indent=1))
    files = sorted(str(p.relative_to(ROOT)) for p in AV.iterdir() if p.is_file()) + sorted(str(p.relative_to(ROOT)) for p in PREVIEW.glob("avatars_*")) \
        + sorted(str(p.relative_to(ROOT)) for p in (ROOT / "scripts").glob("avatar_*")) + sorted(str(p.relative_to(ROOT)) for p in (ROOT / "scripts").glob("qa_avatars*")) \
        + ["scripts/qa_glb_decode.cjs"]
    c1 = lambda v: "-" if v is None else f"{v * 100 + 0.0:.1f}".replace("-0.0", "0.0")      # noqa: E731
    frows = ["| Players | Clip | Seat | Edge (m) | Chin vs table top | Head to edge (- = over the table) | Hand over table: gap | Penetration at rest (part) | Max penetration in clip (part, frame) | Chest to edge | Pelvis bottom vs stool top | vs idle | Highest in clip vs idle | Pelvis over the seat (idle) |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    far = {}
    for n in ("9", "10"):
        for c in ("collapse", "collapse_far"):
            for r in clr["clips"].get(c, {}).get(n, {}).get("rest_seats", []):
                far.setdefault(c, []).append(r)
                frows.append(f"| {n} | `{c}` | {r['seat']} | {r['edge']:.3f} | {c1(r['chin_vs_table_top'])} | {c1(r['head_to_edge'])} | {c1(r['hand_over_table_gap'])} | {c1(r['pen_end'])} ({r['pen_end_part']}) | "
                             f"{c1(r['pen_clip'])} ({r['pen_clip_part']}, f{r['pen_clip_frame']}) | {c1(r['chest_to_edge'])} | {c1(r['pelvis_bottom_vs_stool_top'])} | {c1(r['pelvis_bottom_vs_idle'])} | "
                             f"{c1(r['pelvis_highest_bottom_vs_idle'])} | {c1(r['pelvis_on_seat'])} ({c1(r['pelvis_on_seat_idle'])}) |")
    far_md = "\n".join(frows)
    rng = lambda c, k: (lambda v: f"{c1(min(v))} to {c1(max(v))}" if v and min(v) != max(v) else (c1(v[0]) if v else "-"))([r[k] for r in far.get(c, []) if r[k] is not None])   # noqa: E731
    sfp = [r["pen_clip"] for n in ("9", "10") for r in clr["clips"].get("slump_idle_far", {}).get(n, {}).get("rest_seats", [])]
    slump_far_pen = f"{c1(min(sfp))} to {c1(max(sfp))}" if sfp else "-"
    tri = lambda kinds, pre: ", ".join(f"{k} {st[pre + k]['tris']}" for k in kinds)        # noqa: E731
    state = f"""## Avatars (BRIEF 5; extended by M4-E1-S04 "Avatar set + emotes") - DONE 2026-12-04
Regenerate, in this order (each re-runnable):
1. `.venv/bin/python -I scripts/avatar_textures.py` - palette strip (256 x 512) + `palette.json`, faces atlas (SVG -> PNG -> KTX2) + json, bot presets, `preview/avatars_faces.png`
2. `blender -b -P scripts/avatar_build.py` - body, 8 hair, 6 tops, 4 accessories on the shared rig, `flair.glb` (4 unskinned meshes) -> `avatars/src/*.glb`, `build.json`
3. `blender -b -P scripts/avatar_anim.py` - 23 clips -> `avatars/src/anims.glb`, `reach.json`; exits non-zero if a clip starts / ends on the wrong pose, a one-shot is over 2 s, or a `_far` clip lifts the root
4. `blender -b -P scripts/avatar_reach.py` - every clip as skinned geometry against the game's table and seats, n = 2-10 -> `avatars/src/clearance.json` (observations, no verdict;
   feeds the tables below). Its seat layout is a port of `src/client/scene/layout.ts`; `avatars/src/seats_game.json` (a node dump of `seatAnchors`) is compared when present.
5. `.venv/bin/python -I scripts/avatar_reactions.py` - `avatars/reactions.json` (fails on an unknown clip / face / then / prop)
6. `.venv/bin/python -I scripts/avatar_finish.py` - `resample` + meshopt (`flair.glb`: meshopt without quantisation, `avatar_pack_static.cjs`), texture / material patch, inspect,
   the blocking checks of `scripts/qa_avatars.py` on the shipped files, these ledgers. Exits non-zero when a check fails.
7. `AV_SHOTS=lineup,acc,flair,table,anims,gif AV_SCALE=50 blender -b -P scripts/avatar_preview.py` - previews (`AV_CLIPS=a,b` limits the clip shots); the table shot
   imports `scripts/env_preview.py` read-only; every shot uses `env/src/stool.glb`. Seat shots on the real table:
   `AV_SHOTS=seats AV_SEATS=8,10 AV_SEAT_SPEC=collapse@-1 AV_SEAT_TAG=collapse AV_SCALE=60 blender -b -P scripts/avatar_preview.py`.
8. `.venv/bin/python -I scripts/avatar_post.py` - burns the labels into the lineup / accessories / flair sheets, writes `avatars_lineup_48px.png`, assembles `preview/avatars_anim_{{clip}}.gif` (12 fps).
9. `.venv/bin/python -I scripts/qa_manifest.py` then `.venv/bin/python -I scripts/qa_audit.py` (manifest, QA final summary; they list the previews, so run them last).
Shared constants: `scripts/avatar_common.py` (palette layout, bone list, kinds, incompatibilities, clip list, budgets). QA only: `.venv/bin/python -I scripts/qa_avatars.py`.

Results (shipped files): body {st['base_body']['tris']:,} tris; hair {tri(HAIR_KINDS, 'hair_')}; tops {tri(TOP_KINDS, 'top_')};
accessories {tri(ACC_KINDS, 'acc_')}; flair {', '.join(f"{k} {st['flair']['per_mesh']['flair_' + k]}" for k in FLAIR_KINDS)} (one file, {st['flair']['tris']} tris).
Worst legal avatar {worst[0]:,} tris ({worst[1]}; limit 5,000). 18 joints in every skin; `flair.glb` unskinned.
Sizes: {len(MESHES)} mesh glbs {sum(st[n]['bytes'] for n in MESHES):,} B together (body {st['base_body']['bytes']:,} B, flair {st['flair']['bytes']:,} B); `anims.glb` {a['bytes']:,} B with {len(names)} clips
(M1: 83,924 B with 8); `palette_strip.png` {tex['palette_strip.png']:,} B; `reactions.json` {(AV / 'reactions.json').stat().st_size:,} B.
Textures on the GPU: {(tx['strip'] + tx['faces']) / 1048576:.2f} MiB (strip {tx['strip']:,} B + faces KTX2 {tx['faces']:,} B). QA "Avatars": {pf(allok)}.

Conventions the game needs: avatar local origin = floor under the stool centre (authored for a 0.46 m seat; the final stool is 0.45 m, the shorts sink 5 mm into it), front = +Z; skin / colourway /
accessory variant = U offset on the palette material (`palette.json`); face = UV offset on the `avatar_face` material (`faces_atlas.json`);
hair, top and accessory glbs carry the same 18-joint skin: bind them to the body's bones by name, each with its OWN inverse bind matrices; clips target bones by name;
flair = unskinned meshes whose origin is the contact point on the table; reactions = `reactions.json`. Details: README "Avatars".

Seats (from `layout.ts` through `avatar_reach.py`; the table edge is 0.70-0.73 m in front of every seat, not the 0.45-0.66 m the M1 ledger assumed from the preview stand-in):

{seats_md}

Reach, measured from the clips (metres at avatar scale 1, forward of the seat centre; table top 0.75 m). Bones from `reach.json`, mesh extents from `clearance.json`:

{reach_md}

Table and neighbours, world metres, worst seat per seat count. Neighbour margin = distance from the avatar's nearest point to the line half-way between its seat's centre line
and the next seat's; negative = across that line. An idle neighbour keeps {cm(idle8.get('neighbour_margin'))} cm on its own side (body + tops) at 8 players, {cm(idle8.get('neighbour_margin_with_hair'))} cm with the widest hair:

{clear_md}

Read-out:
- **8 players is the tightest count**, not 10: at 9-10 the 0.85 avatar scale more than pays for the closer seats.
- **Ponytail after the narrowing** (bind pose 0.318 m from the centre line): it keeps {cm(clr['clips'].get('idle', {}).get('8', {}).get('neighbour_margin_by_hair', {}).get('ponytail'))} cm in `idle` at 8 players and is no longer the widest hair
  (bucket and curly are). Its worst case is {cm(pony_worst[0])} cm in `{pony_worst[1]}` at {pony_worst[2]} players, and that is the clip's head lean, not the tail: every hair crosses the line in `smug`
  (see the per-hair column). Worst hair over all clips at 8 players: {any_worst[2]} {cm(any_worst[0])} cm in `{any_worst[1]}`. None of these reaches an idle neighbour's own hair; two
  neighbours leaning toward each other at the same moment can overlap by a few cm.
- Only `collapse`, `slump_idle` and `draw_card_pile` enter the table slab (at most 2.3 cm at 2-8 players; 3.1 cm at 9-10).
- `play_card` / `draw_card` lean from the spine only: the palm centre lands 0.61-0.62 m out, about 9 cm short of the real edge (fingertips reach it). `draw_card_pile`
  slides the root 0.12 m so both palms land on the rim. `collapse` slides the root 0.23 m forward, 0 up, and rests the chin on the table edge.
- At 9-10 players the avatar is scaled 0.85 about the floor, so the table is 0.82-0.85 m away and 0.88 m high in avatar units. `collapse_far` / `slump_idle_far` are the collapsed pair for
  those seats (`reactions.json` `crowded`, played on the seat anchor with no nudge): hips on the stool, no root lift, face against the outside of the rim. The chin does NOT reach the
  rim top; see the per-seat table. `play_card`, `draw_card` and `draw_card_pile` still fall about 13 cm short and low there.

Collapsed rest pose at the 0.85-scale seats, avatar on its seat anchor (world cm; `clearance.json` -> `clips.<clip>.<n>.rest_seats`). `collapse` is the clip the far variant replaces there:

{far_md}

`slump_idle_far` rests on the same pose; over its loop the deepest point in the slab is {slump_far_pen} cm (the waving hand coming back down on the rim).

Decided by the owner on 2026-12-04 (DECISIONS "Owner decisions"): all new colourways approved; `play_card` face `grin` with `smug` reserved for +6 and up; `drawPile: 3`; flair drawn in-game at 0.6x
authored size (known issue, not to be fixed now: the gorengan plate touches a full fan corner at 3-4 players); the seat-0 avatar stays on, its position to be tuned with HUD story M1-E4-S04
through `data/config/avatars.json`.

Open points: nothing loaded in three.js or on a device by the asset pipeline; `play_card` / `draw_card` / `draw_card_pile` at 9-10 players and the `play_card` / `draw_card` hover at every
count (DECISIONS "Residuals"); the towel is rigid.

Files:
""" + "\n".join(f"- `{f}`" for f in files)
    upsert_section(ROOT / "STATE.md", "Avatars", state)

    p8 = clr["clips"].get("idle", {}).get("8", {}).get("neighbour_margin_by_hair", {}).get("ponytail")
    upsert_section(ROOT / "DECISIONS.md", "Avatars", DECISIONS_MD.format(flair_bytes=st["flair"]["bytes"], pony_idle=cm(p8), pony_worst=cm(pony_worst[0]),
                                                                       pony_clip=pony_worst[1], hair_worst=cm(-any_worst[0]),
                                                                       far_chin=rng("collapse_far", "chin_vs_table_top").lstrip("-"), far_old_chin=rng("collapse", "chin_vs_table_top").lstrip("-"),
                                                                       far_pelvis=rng("collapse_far", "pelvis_bottom_vs_idle").lstrip("-"), far_head=rng("collapse_far", "head_to_edge"),
                                                                       far_pen=rng("collapse_far", "pen_end"), far_chest=rng("collapse_far", "chest_to_edge"),
                                                                       far_seat=rng("collapse_far", "pelvis_on_seat")))
    upsert_section(ROOT / "LICENSES.md", "Avatars", LICENSES_MD)
    print("QA Avatars:", pf(allok), f"({sum(1 for r in qrows if r[3])} of {len(qrows)} checks)")
    for p in qd.get("problems", []):
        print("  FAIL", p)
    if not allok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
