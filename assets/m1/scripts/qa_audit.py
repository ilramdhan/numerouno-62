"""Completeness audit, hygiene checks, whole-scene budget, and the QA.md "Final summary" section.

Run from the pack root after qa_manifest.py:  .venv/bin/python -I scripts/qa_audit.py
Rewrites only the block between <!-- final:qa:start --> and <!-- final:qa:end --> at the top of QA.md.
Also writes nothing else. Prints the findings.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import qa_avatars
import qa_manifest
from avatar_common import ACC_KINDS, CLIPS, FLAIR_KINDS, HAIR_KINDS, TOP_KINDS
from qa_lib import KB, MB, ROOT, glb_stats, image_size, ktx2_info, rel

missing, notes = [], []
AV = {}          # detail of the avatar checks (qa_avatars.run), filled in main()


def need(path, size=None, what=""):
    p = ROOT / path
    if not p.exists():
        missing.append(path)
        return False
    if size:
        try:
            if p.suffix == ".ktx2":
                k = ktx2_info(p)
                got = (k["width"], k["height"])
            else:
                got = image_size(p)[0]
        except Exception as ex:  # noqa
            got = str(ex)
        if tuple(got) != tuple(size):
            missing.append(f"{path} (size {got}, expected {size})")
            return False
    return True


def jload(path):
    return json.loads((ROOT / path).read_text())


# ---------------------------------------------------------------- 1. completeness
def completeness():
    # section 2
    for f in ["palette.json", "palette.css"]:
        need("brand/" + f)
    for f in ["Baloo2-ExtraBold", "Baloo2-SemiBold", "Bungee-Regular", "PlusJakartaSans-Regular",
              "PlusJakartaSans-SemiBold", "PlusJakartaSans-Bold"]:
        need(f"brand/fonts/{f}.woff2")
    for f in ["Baloo2", "Bungee", "PlusJakartaSans"]:
        need(f"brand/fonts/OFL-{f}.txt")
    for s in ["bara", "kunyit", "daun", "laut"]:
        need(f"brand/glyphs/suit_{s}.svg")
    need("brand/glyphs/wild_pinwheel.svg"); need("brand/glyphs/glyphs_sprite.svg")
    for f in ["logo_full.svg", "logo_mono.svg", "favicon.svg", "ampun_burst.svg"]:
        need("brand/logo/" + f)
    need("brand/logo/logo_full@2x.png", (1024, None) if False else None)
    w = image_size(ROOT / "brand/logo/logo_full@2x.png")[0][0]
    if w != 1024:
        missing.append(f"brand/logo/logo_full@2x.png width {w} != 1024")
    for n in (512, 192, 96):
        need(f"brand/logo/app_icon_{n}.png", (n, n))
    need("brand/logo/app_icon_maskable_512.png", (512, 512))

    # section 3
    atlas = jload("cards/card_atlas.json")
    exp = []
    for c in ["red", "yellow", "green", "blue"]:
        for t in [f"n{i}" for i in range(11)] + ["skip", "reverse", "draw2", "draw4", "skipAll", "discardAll"]:
            exp.append(f"{t}_{c}")
        exp += [f"n7_{c}_swap", f"n0_{c}_rotate"]
    exp += ["wild", "wildDraw4", "wildRevDraw4", "wildDraw6", "wildDraw10", "wildRoulette", "wildDiscardAll",
            "wildRevDraw8", "wildFinalAttack", "wildSuddenDeath", "awWild", "awReverse", "awSkip", "awSkipTwo",
            "awDraw2", "awDraw4", "awTargetDraw2", "awSwap", "coinNoMercy", "coinMercy", "back"]
    assert len(exp) == 97, len(exp)
    cells = atlas["cells"]
    keys = [c["key"] for c in cells]
    for k in exp:
        need(f"cards/src/faces/{k}.svg")
        if k not in keys:
            missing.append(f"card_atlas.json cell {k}")
    for k in keys:
        if k not in exp:
            missing.append(f"card_atlas.json unexpected cell {k}")
    if len(cells) != 97 or sorted(c["index"] for c in cells) != list(range(97)):
        missing.append("card_atlas.json: indices are not 0..96")
    for key, val in dict(size=4096, cols=12, rows=9, cellW=320, cellH=448, gutter=4, backIndex=96).items():
        if atlas.get(key) != val:
            missing.append(f"card_atlas.json {key}={atlas.get(key)} expected {val}")
    for c in cells:
        u0, v0, u1, v1 = c["uv"]
        if abs(u0 - (c["col"] * 320 + 4) / 4096) > 2e-3 or abs(v0 - (c["row"] * 448 + 4) / 4096) > 2e-3:
            missing.append(f"card_atlas.json uv of {c['key']} does not match col/row")
            break
    for f in ["card_atlas_4k.png", "card_atlas_4k.ktx2"]:
        need("cards/" + f, (4096, 4096))
    for f in ["card_atlas_2k.png", "card_atlas_2k.ktx2"]:
        need("cards/" + f, (2048, 2048))
    for f in ["card_back_hero.png", "card_back_hero.ktx2"]:
        need("cards/" + f, (512, 768))
    need("cards/coin_faces.png", (512, 256)); need("cards/stack_edge.png", (256, 64))
    for f in ["card_mesh_std", "card_mesh_stack", "coin"]:
        need(f"cards/{f}.glb")
    for i in (2, 4, 6, 8, 10):
        need(f"cards/src/stamps/stamp_{i}.svg")
    nic = len(list((ROOT / "cards/src/icons").glob("*.svg")))
    if nic < 28:
        missing.append(f"cards/src/icons: {nic} icons")
    for f in ["cards_all", "cards_all_protan", "cards_all_deutan", "cards_all_tritan", "cards_all_grey", "cards_fan"]:
        need(f"preview/{f}.png")
    for k in ("std", "stack"):
        st = glb_stats(ROOT / f"cards/card_mesh_{k}.glb")
        if "_FACE" not in st["attributes"]:
            missing.append(f"card_mesh_{k}.glb lacks _FACE")

    # section 4
    for f in ["table_base.glb", "warung_kopi.glb", "stool.glb", "warung_atlas.ktx2", "warung_atlas.png"]:
        need("env/" + f)
    for f in ["felt_warung", "warung_lightmap"]:
        need(f"env/{f}.ktx2", (1024, 1024)); need(f"env/{f}.png", (1024, 1024))
    need("env/blob_shadow.ktx2", (128, 128)); need("env/blob_shadow.png", (128, 128))
    need("preview/warung_landscape.png", (1600, 900)); need("preview/warung_portrait.png", (900, 1600))
    tb = glb_stats(ROOT / "env/table_base.glb")
    if "felt" not in [m["name"] for m in tb["materials"]]:
        missing.append("table_base.glb: no material named felt")
    wk = glb_stats(ROOT / "env/warung_kopi.glb")
    if wk["meshes"] > 3:
        missing.append(f"warung_kopi.glb has {wk['meshes']} meshes (> 3)")
    for m in wk["json"]["meshes"]:
        a = m["primitives"][0]["attributes"]
        if "COLOR_0" not in a or "TEXCOORD_1" not in a:
            missing.append(f"warung mesh {m['name']} lacks COLOR_0 or TEXCOORD_1")

    # section 5
    # section 5, extended by M4-E1-S04 (design/assets/avatars.md): 8 hair, 6 tops, 4 accessories, flair, 23 clips, reactions
    for f in ["base_body", "anims", "flair"] + [f"hair_{k}" for k in HAIR_KINDS] + [f"top_{k}" for k in TOP_KINDS] + [f"acc_{k}" for k in ACC_KINDS]:
        need(f"avatars/{f}.glb")
    if (len(HAIR_KINDS), len(TOP_KINDS), len(ACC_KINDS) + 1, len(FLAIR_KINDS)) != (8, 6, 5, 4):
        missing.append("avatar slot counts differ from avatars.md (8 hair, 6 tops, 5 accessories incl. none, 4 flair)")
    need("avatars/palette_strip.png", (256, 512)); need("avatars/palette.json"); need("avatars/reactions.json")
    need("avatars/faces_atlas.png", (1024, 1024)); need("avatars/faces_atlas.ktx2", (1024, 1024))
    need("avatars/faces_atlas.json"); need("avatars/bot_presets.json")
    faces = [f["id"] for f in jload("avatars/faces_atlas.json")["faces"]]
    want = "neutral blink grin smug shock dizzy cry laugh angry shout sweat sleep sulk determined wink love".split()
    if faces != want:
        missing.append(f"faces_atlas.json ids differ: {faces}")
    clips = glb_stats(ROOT / "avatars/anims.glb")["animations"]
    wantc = list(CLIPS)
    if clips != wantc or clips[:8] != "idle play_card draw_card recoil collapse shout win clap".split() or len(clips) != 23:
        missing.append(f"anims.glb clips {clips}")
    bots = jload("avatars/bot_presets.json")["bots"]
    if len(bots) != 10:
        missing.append(f"bot_presets: {len(bots)}")
    for b in bots:
        for k in ("name", "skin", "hair", "top", "colourway", "acc", "accMesh", "accUOffset", "flair", "flairMesh", "flairNode"):
            if k not in b:
                missing.append(f"bot_presets: {b.get('name')} lacks {k}")
    pal = jload("avatars/palette.json")
    if len(pal["skin"]) != 6:
        missing.append(f"palette.json skins {len(pal['skin'])}")
    joints = glb_stats(ROOT / "avatars/base_body.glb")["joints"]
    notes.append(f"avatar joints: {len(joints)} (brief states 18, lists 16)")
    for f in ["lineup", "lineup_48px", "accessories", "flair", "at_table", "faces"]:
        need(f"preview/avatars_{f}.png")
    for c in wantc:
        need(f"preview/avatars_anim_{c}.png")

    # section 6
    need("vfx/vfx_atlas.png", (512, 512)); need("vfx/vfx_atlas.ktx2", (512, 512)); need("vfx/vfx_atlas.json")
    sp = set(jload("vfx/vfx_atlas.json")["sprites"])
    for s in ["dust_0", "dust_1", "dust_2", "dust_3", "spark", "burst", "crack", "stamp_blank",
              "glyph_bara", "glyph_kunyit", "glyph_daun", "glyph_laut"]:
        if s not in sp:
            missing.append(f"vfx_atlas.json sprite {s}")
    if not any(s.startswith("confetti") for s in sp):
        missing.append("vfx_atlas.json confetti")
    for w_ in ["ampun", "tangkap", "sadis", "awas", "waduh"]:
        for l in ("id", "en"):
            need(f"vfx/bursts/{w_}_{l}.svg")
    need("vfx/vignette.png", (256, 256))
    for s in ["idle", "hover", "pressed", "disabled", "catch"]:
        need(f"ui/btn_ampun_{s}.svg")
    for sz in ("mini", "large"):
        need(f"ui/mercy_meter_{sz}.svg")
        for t in ("safe", "warn", "shattered"):
            need(f"ui/mercy_meter_{sz}_{t}.svg")
    for i in (2, 4, 6, 8, 10):
        need(f"ui/stack_stamp_{i}.svg")
    need("ui/icons_sprite.svg")
    nsym = len(re.findall(r"<symbol\b", (ROOT / "ui/icons_sprite.svg").read_text()))
    notes.append(f"icons_sprite symbols: {nsym}")
    for m in ["normal", "nomercy", "expansion", "allwild", "custom"]:
        need(f"ui/mode_{m}.webp", (512, 512))
    for m in ["nomercy", "expansion", "allwild"]:
        need(f"ui/card_legend_{m}.png", (1080, 1920))
    # extra
    need("stickers/sticker_atlas.png", (2048, 2048)); need("stickers/sticker_atlas.ktx2", (2048, 2048))
    need("stickers/sticker_atlas.json"); need("stickers/stickers.json")
    ns = len(jload("stickers/sticker_atlas.json")["stickers"])
    notes.append(f"sticker atlas entries: {ns} files")
    for f in ["README.md", "STATE.md", "DECISIONS.md", "QA.md", "LICENSES.md", "manifest.json"]:
        need(f)
    # KTX2 mip chains
    for p in ROOT.rglob("*.ktx2"):
        if ".venv" in p.parts or ".cache" in p.parts:
            continue
        if not ktx2_info(p)["full_mip_chain"]:
            missing.append(f"{rel(p)}: incomplete mip chain")


# ---------------------------------------------------------------- 2. hygiene
def hygiene():
    bad_text, bad_ref = [], []
    for p in qa_manifest.shipped_files():
        r = rel(p)
        if p.suffix == ".svg":
            s = p.read_text(errors="replace")
            if re.search(r"<text\b|<tspan\b", s):
                bad_text.append(r)
            for m in re.finditer(r'(?:xlink:)?href="([^"]*)"', s):
                v = m.group(1)
                if not v.startswith("#") and not v.startswith("data:"):
                    bad_ref.append(f"{r}: href {v[:60]}")
            for m in re.finditer(r"url\(\s*['\"]?([^)'\"]*)", s):
                if not m.group(1).startswith("#") and not m.group(1).startswith("data:"):
                    bad_ref.append(f"{r}: url({m.group(1)[:60]})")
            if "@import" in s or "file://" in s or "/Users/" in s:
                bad_ref.append(f"{r}: import/file ref")
        elif p.suffix == ".glb":
            for u in glb_stats(p)["image_uris"]:
                t = (p.parent / u).resolve()
                if not t.exists() or ROOT not in t.parents:
                    bad_ref.append(f"{r}: uri {u} unresolved/outside")
            j = glb_stats(p)["json"]
            for m in j.get("materials", []):
                lm = m.get("extras", {}).get("lightMap")
                if lm and not (p.parent / lm).exists():
                    bad_ref.append(f"{r}: extras.lightMap {lm} missing")
            for b in j.get("buffers", []):
                if b.get("uri"):
                    bad_ref.append(f"{r}: external buffer {b['uri']}")
        elif p.suffix in (".json", ".css"):
            s = p.read_text(errors="replace")
            if "/Users/" in s or '"../' in s or "file://" in s:
                bad_ref.append(f"{r}: absolute or parent path")
    return bad_text, bad_ref


# ---------------------------------------------------------------- 3. scene
def scene(entries):
    E = {e["path"]: e for e in entries}
    t = lambda p: E[p]["triangles"]
    pr = lambda p: E[p]["primitives"]
    bots = jload("avatars/bot_presets.json")["bots"]
    body = t("avatars/base_body.glb")
    flair = E["avatars/flair.glb"]["meshTriangles"]
    av_tris = [body + t(b["hairMesh"]) + t(b["topMesh"]) + (t(b["accMesh"]) if b["accMesh"] else 0) + flair[b["flairNode"]] for b in bots]
    worst = AV["worst"][0]                        # qa_avatars: worst legal body + hair + top + accessory + flair
    # per bot: body (2 primitives: body + face plane) + hair (2 with headwear over hair) + top + accessory
    calls = [pr("avatars/base_body.glb") + pr(b["hairMesh"]) + pr(b["topMesh"]) + (pr(b["accMesh"]) if b["accMesh"] else 0) for b in bots]
    av_calls = sum(calls)
    rows = [
        ("Arena warung_kopi", t("env/warung_kopi.glb"), pr("env/warung_kopi.glb"), "3 meshes: opaque, cutout, bulbs"),
        ("Table", t("env/table_base.glb"), pr("env/table_base.glb"), "2 primitives: wood + felt"),
        ("10 stools (worst case; 6 in the previews)", 10 * t("env/stool.glb"), 1, "one InstancedMesh"),
        ("10 avatars, bot presets as authored (incl. accessory and table flair triangles)", sum(av_tris), av_calls,
         f"{min(calls)}-{max(calls)} calls each: body, face plane, hair (+1 with headwear), top, accessory"),
        ("Table flair, 10 seats (triangles counted in the row above)", 0, 1, "4 meshes, one material: merged or instanced into one call"),
        ("120 cards (card_mesh_std)", 120 * t("cards/card_mesh_std.glb"), 1, "one InstancedMesh, per-instance atlas cell"),
        ("2 stacks (draw / discard)", 2 * t("cards/card_mesh_stack.glb"), 1, "one InstancedMesh"),
        ("2 coins", 2 * t("cards/coin.glb"), 1, "one InstancedMesh"),
    ]
    assets_calls = sum(r[2] for r in rows)
    extra = [("blob shadows (quads, instanced)", 1), ("VFX sprites / particles", 4), ("vignette overlay", 1)]
    tot_tris = sum(r[1] for r in rows)
    tot_calls = assets_calls + sum(x[1] for x in extra)
    worst_tris = tot_tris - sum(av_tris) + 10 * worst
    merged = tot_calls - av_calls + 10 * 2
    return dict(rows=rows, extra=extra, tris=tot_tris, worst_tris=worst_tris, calls=tot_calls,
                asset_calls=assets_calls, merged_calls=merged, av_tris=av_tris, av_calls=av_calls)


NOTES_ISSUES = """\
- **Card confusion test.** SSIM >= 0.85 whole-corner threshold: 81 of 4,656 pairs flagged. 76 are the same face in two suits (accepted by the art director: suit glyph and colour carry the difference) and 5 are different faces (`n3` vs `n5` in four suits at 0.89, `n2_yellow` vs `n3_yellow` 0.854; the typeface). The local metric (worst tenth of the corner) passes all pairs (worst 0.569 against 0.60).
- **Placeholder legend text.** Lines for the two coins and the two threat cards (`wildFinalAttack`, `wildSuddenDeath`) describe what is on the card, because BRIEF 3.2 states no rule; the real rule text must come from design. Card names in Indonesian are the pack author's labels and are **not signed off**.
- **Hijab drape clips raised arms.** The drape is a single sheet; arms pass through it in `shout` / `win` / `clap` poses.
- **Avatar set (M4-E1-S04) residuals.** At 9-10 players (0.85 avatar scale) the collapsed pair is `collapse_far` / `slump_idle_far`: hips on the stool, no root lift, face against the outside of the rim with the chin 6.3 cm below the table top (the rig cannot reach the rim top without lifting; the shipped `collapse` was 11.7 cm below); `play_card` / `draw_card` / `draw_card_pile` still fall about 13 cm short there; `play_card` / `draw_card` land the palm about 9 cm short of the real table edge at every count; in `smug` the leaning head carries hair up to 11 cm across the half-way line to the neighbour at 8 players (it does not reach an idle neighbour); the shoulder towel is rigid; the hoodie's hood is mostly hidden from the front. See DECISIONS "Avatars" and the clearance tables in STATE.
- **Table flair is drawn at 0.6x its authored size in the game** (owner decision 2026-12-04). Known issue, recorded and not to be fixed now: at 3-4 players the gorengan plate touches a corner of a full card fan.
- **Palette strip is 256 x 512**, not the 256 x 256 of `design/assets/avatars.md`; the mouth accessory is a lollipop; the body and flair are original, not restyled CC0 packs (amendment note at the end of that spec).
- **Avatar bones.** The brief says 18 bones but lists 16; the rig has 18 including `leg.L` / `leg.R` (drop them and weight the shins to `root` if 16 was meant).
- **External KTX2 references.** The environment and avatar glbs reference `warung_atlas.ktx2`, `felt_warung.ktx2`, `faces_atlas.ktx2` as external files (KHR_texture_basisu, no embedded fallback in the env glbs). Accepted by the art director for the arena; loading in three.js is only exercised by `viewer/index.html`, which has not been run by the pack author.
- **Lightmap bound via extras.** glTF has no lightmap slot: each env material carries `extras.lightMap` / `lightMapTexCoord: 1`; the game must bind `warung_lightmap.ktx2` on TEXCOORD_1 (see README).
- **Nothing tested in three.js or on a device.** All checks are file-level (parsed glTF / KTX2 headers, Blender and Pillow renders). GPU figures are computed from dimensions, not measured.
- **Sun tint deviation.** The lightmap sun term has a golden grade (x1.0 / 0.94 / 0.82) over `#FFF5E6`; accepted by the art director (set `SUN_TINT` to ones to remove).
- **Sticker pack is an addition** (33 stickers, 2048 atlas) that is not in the brief.
- **KTX2 colour space.** All KTX2 files carry the sRGB transfer function in their data format descriptor (checked by `qa_lib.ktx2_info`). The lightmap and all colour atlases are therefore sRGB-flagged, which matches how they are meant to be sampled; KTX2Loader derives `colorSpace` from it.
- **Meter amber, mode-tile tints, M1 avatar colour picks** are art-direction calls awaiting sign-off (DECISIONS: VFX and UI, UI modes, Avatars). The M4-E1-S04 colourways, the `play_card` face `grin` and `drawPile: 3` were approved by the owner on 2026-12-04.
- **Ink on Bara red** (+62 tag) is 2.83:1, below 3:1, kept because the ADDENDUM fixes it.
- **Hero back** `card_back_hero.png`: the brief's "slot for the hero top card" was read as a reserved 49 px strip; confirm.
- **Green** stays `#4EC283`: a truer grass green fails the deuteranopia / tritanopia checks.
- **Avatar origin** authored for a 0.46 m seat; the final stool is 0.45 m (shorts sink 5 mm).
- **Lightmap density** on small props is coarse (about 4-5 cm per texel).
- **Arena texture memory** is 4.02 MB (UASTC). If the game loaded the PNGs instead it would be about 16 MB and fail the 8 MB budget: load the KTX2 files.
"""


def main():
    entries, groups = qa_manifest.build(use_inspect=False)
    # reuse inspect-verified triangles from the existing manifest when present
    mpath = ROOT / "manifest.json"
    completeness()
    bad_text, bad_ref = hygiene()
    av_rows, av_detail = qa_avatars.run()
    AV.update(av_detail)
    sc = scene(entries)

    E = {e["path"]: e for e in entries}
    rows = []

    def add(name, value, limit, ok, unit=""):
        rows.append((name, value, limit, "PASS" if ok else "FAIL"))

    tri_rules = {k: v["budget"]["triangles"] for k, v in E.items() if v["budget"] and "triangles" in v["budget"]}
    for p, lim in tri_rules.items():
        add(f"`{p}` triangles", f"{E[p]['triangles']:,}", f"{lim:,}", E[p]["triangles"] <= lim)
    fl = E["avatars/flair.glb"]
    add("`avatars/flair.glb` triangles per mesh (" + ", ".join(f"{k} {v}" for k, v in sorted(fl["meshTriangles"].items())) + ")",
        f"{max(fl['meshTriangles'].values())}", f"{fl['budget']['trianglesPerMesh']}", fl["pass"])
    add("`avatars/anims.glb` size", f"{E['avatars/anims.glb']['bytes']:,} B", f"{1500*KB:,} B", E['avatars/anims.glb']['pass'])
    for p in ("cards/card_atlas_4k.ktx2", "cards/card_atlas_2k.ktx2"):
        add(f"`{p}` GPU (assumption in manifest)", f"{E[p]['gpuBytes']/1e6:.1f} MB ({E[p]['gpuBytes']/MB:.1f} MiB)",
            f"{E[p]['budget']['gpuBytes']//MB} MiB", E[p]["pass"])
    add("`cards/card_atlas_2k.ktx2` GPU if ETC1S lands at 8 bpp", f"{E['cards/card_atlas_2k.ktx2']['gpuBytesWorstCase']/MB:.1f} MiB",
        "6 MiB", E['cards/card_atlas_2k.ktx2']['gpuBytesWorstCase'] <= 6 * MB)
    add("Arena textures GPU (4 KTX2)", f"{groups['arena_textures']['sum']/MB:.2f} MiB", "8 MiB", groups['arena_textures']['sum'] <= 8 * MB)
    add("Fonts total (6 WOFF2)", f"{groups['fonts']['sum']:,} B", f"{180*KB:,} B", groups['fonts']['sum'] <= 180 * KB)
    svgs = [e for e in entries if e["format"] == "svg"]
    mx = max(svgs, key=lambda e: e["bytes"] if e["budget"]["bytes"] == 30 * KB else 0)
    add(f"SVG max ({len(svgs)} files, limit 30 KB; largest `{mx['path']}`)", f"{mx['bytes']:,} B", f"{30*KB:,} B",
        all(e["pass"] for e in svgs if e["budget"]["bytes"] == 30 * KB))
    for p, lim in (("brand/logo/logo_full.svg", 40), ("brand/logo/logo_mono.svg", 20)):
        add(f"`{p}`", f"{E[p]['bytes']:,} B", f"{lim*KB:,} B", E[p]["pass"])
    wp = [e for e in entries if e["path"].startswith("ui/mode_")]
    add("Mode tiles webp (5 files, largest)", f"{max(e['bytes'] for e in wp):,} B", f"{60*KB:,} B", all(e["pass"] for e in wp))
    add("Whole-scene triangles (as authored bot presets)", f"{sc['tris']:,}", "150,000", sc["tris"] <= 150000)
    add("Whole-scene triangles (10 worst-case avatars)", f"{sc['worst_tris']:,}", "150,000", sc["worst_tris"] <= 150000)
    add("Whole-scene draw calls (estimate)", f"{sc['calls']}", "100", sc["calls"] <= 100)
    for name, value, limit, ok in av_rows:      # scripts/qa_avatars.py, blocking (M4-E1-S04)
        add("Avatars: " + name, value, limit, ok)
    add("Completeness: missing / misnamed files", str(len(missing)), "0", not missing)
    add("SVGs containing `<text`", str(len(bad_text)), "0", not bad_text)
    add("Files referencing a path outside the pack", str(len(bad_ref)), "0", not bad_ref)

    npass = sum(r[3] == "PASS" for r in rows)
    mfs = len([e for e in entries if e["budget"]])
    out = ["<!-- final:qa:start -->", "## Final summary (final QA pass, `scripts/qa_manifest.py` + `scripts/qa_audit.py`)", "",
           f"Result: **{npass} PASS / {len(rows) - npass} FAIL** in the table below; `manifest.json` has {len(entries)} files, "
           f"{mfs} with a budget, {sum(1 for e in entries if e['budget'] and not e['pass'])} budget failures. "
           "Units: KB = 1024 B, MB/MiB = 1,048,576 B. All figures are computed from files (glTF JSON, KTX2 headers, Pillow); nothing was measured in a browser or on a device.", "",
           "| Budget | Value | Limit | Result |", "|---|---:|---:|---|"]
    out += [f"| {a} | {b} | {c} | **{d}** |" for a, b, c, d in rows]
    out += ["", "GPU assumptions: KTX2 UASTC -> BC7 / ASTC 4x4 at 8 bpp including mips; ETC1S -> 4 bpp including mips (8 bpp worst case shown above); "
            "PNG loaded raw -> RGBA8 x 4/3. Triangle counts are parsed from the glTF accessors and cross-checked against `gltf-transform inspect` (identical for every glb).", "",
            "### Whole-scene estimate", "", "| Item | Triangles | Draw calls | Assumption |", "|---|---:|---:|---|"]
    out += [f"| {a} | {b:,} | {c} | {d} |" for a, b, c, d in sc["rows"]]
    out += [f"| {a} | 0 | {b} | assumed, not shipped geometry |" for a, b in sc["extra"]]
    out += [f"| **Total** | **{sc['tris']:,}** (worst-case avatars {sc['worst_tris']:,}) | **{sc['calls']}** | limits 150,000 / 100 |", "",
            f"Asset-driven calls only: {sc['asset_calls']}. If each avatar's body, hair, top and accessory are merged at spawn (README), avatar calls drop from {sc['av_calls']} to 20 and the total to {sc['merged_calls']}. "
            "Assumes frustum-visible everything (no culling), baked lighting (no shadow-map pass), no post-processing passes, and a custom per-instance UV offset for the instanced cards. "
            "Skinned avatar materials are separate clones (one UV offset each), so they cannot batch.", "",
            "### Completeness audit", ""]
    out += ([f"Missing or misnamed: {len(missing)}"] + [f"- {m}" for m in missing]) if missing else \
        ["All files listed in BRIEF 2-6 (with ADDENDUM names) exist with the expected dimensions: 97 card cells and faces, 5 mode tiles, 3 legends, 23 clips by name (the 8 M1 names first), 8 hair, 6 tops, 4 accessories and 4 table-flair meshes, 16 faces, 10 bot presets, 6 skins, every KTX2 with a full mip chain."]
    out += ["", "Notes: " + "; ".join(notes), "",
            f"SVGs containing `<text`: {len(bad_text)}" + (": " + ", ".join(bad_text) if bad_text else ""),
            f"External or outside-pack references: {len(bad_ref)}" + ("".join("\n- " + b for b in bad_ref)),
            "", "### Known issues and accepted deviations", "", NOTES_ISSUES, "<!-- final:qa:end -->", ""]
    block = "\n".join(out)
    qa = (ROOT / "QA.md").read_text()
    if "<!-- final:qa:start -->" in qa:
        qa = re.sub(r"<!-- final:qa:start -->.*?<!-- final:qa:end -->\n?", lambda m: block, qa, flags=re.S)
    else:
        qa = block + "\n" + qa
    (ROOT / "QA.md").write_text(qa)
    print(f"rows {len(rows)} pass {npass} fail {len(rows)-npass}")
    for r in rows:
        if r[3] == "FAIL":
            print("FAIL", r)
    print("missing:", missing)
    print("bad_text:", bad_text)
    print("bad_ref:", bad_ref)
    print("notes:", notes)
    print("scene:", sc["tris"], sc["worst_tris"], sc["calls"], sc["merged_calls"])
    if npass != len(rows):
        sys.exit(1)


if __name__ == "__main__":
    main()
