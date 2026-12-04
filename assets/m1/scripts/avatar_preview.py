"""Avatar previews (BRIEF 5). Re-runnable:
    AV_SHOTS=lineup,acc,flair,anims,table blender -b -P scripts/avatar_preview.py
    AV_SHOTS=seats AV_SEATS=8,10 AV_SEAT_SPEC=collapse@-1 AV_SEAT_TAG=collapse   real table + the game's seats (clearance)
    AV_CLIPS=collapse,shout   limits the anim strips;  AV_SCALE=50 renders at half size.
Avatars are rebuilt in memory by avatar_build / avatar_anim (same code that exports the glbs) and shaded
the way the game is expected to: palette texture x a soft hemisphere term, faces unlit. The table shot
reuses scripts/env_preview.py (read-only) for the arena, stools, cards and the game camera."""
import bpy, sys, os, math
from pathlib import Path
from mathutils import Vector, Matrix
sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ.setdefault("ENV_SCALE", os.environ.get("AV_SCALE", "100"))
_shots = os.environ.get("AV_SHOTS", "lineup,anims,table").split(",")
os.environ["ENV_SHOTS"] = "none"                 # importing env_preview must not render the arena shots
from avatar_common import *
import avatar_build as ab
import avatar_anim as aa

SCALE = int(os.environ.get("AV_SCALE", "100"))
rad = math.radians
FRAMES = AV_SRC / "frames"


def lin(h):
    h = h.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)) + (1.0,)


def pv_material(kind, uoff=0.0, voff=0.0):
    """kind 'pal': palette x hemisphere shade; 'face': unlit decal with alpha."""
    key = f"pv_{kind}_{uoff:.3f}_{voff:.3f}"
    m = bpy.data.materials.get(key)
    if m:
        return m
    m = bpy.data.materials.new(key); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Location"].default_value = (uoff, -voff, 0)
    t = nt.nodes.new("ShaderNodeTexImage"); t.extension = 'EXTEND'
    t.image = bpy.data.images.load(str(AV / ("palette_strip.png" if kind == "pal" else "faces_atlas.png")), check_existing=True)
    nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0])
    e = nt.nodes.new("ShaderNodeEmission")
    if kind == "pal":
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = 'DOT_PRODUCT'
        nt.links.new(geo.outputs["Normal"], dot.inputs[0]); dot.inputs[1].default_value = Vector((-0.35, -0.45, 0.82)).normalized()
        rmp = nt.nodes.new("ShaderNodeMapRange"); rmp.inputs[1].default_value = -0.7; rmp.inputs[2].default_value = 0.9
        rmp.inputs[3].default_value = 0.66; rmp.inputs[4].default_value = 1.04
        nt.links.new(dot.outputs["Value"], rmp.inputs[0])
        mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
        cc = nt.nodes.new("ShaderNodeCombineColor")
        for i in range(3):
            nt.links.new(rmp.outputs[0], cc.inputs[i])
        nt.links.new(t.outputs[0], mul.inputs[6]); nt.links.new(cc.outputs[0], mul.inputs[7])
        nt.links.new(mul.outputs[2], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    else:
        nt.links.new(t.outputs[0], e.inputs[0])
        tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mxs = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(t.outputs[1], mxs.inputs[0]); nt.links.new(tr.outputs[0], mxs.inputs[1]); nt.links.new(e.outputs[0], mxs.inputs[2])
        nt.links.new(mxs.outputs[0], out.inputs[0])
    return m


_MB = {}


def mbuild(asset):
    if asset not in _MB:
        _MB[asset] = ab.build_mb(asset)
    return _MB[asset]


def make_avatar(skin=0, hair="slick", hv=0, top="tee", cw=0, face="neutral", hc=None, acc=None, av=0):
    rig = ab.build_rig("rig")
    fi = FACES.index(face)
    ab.to_object("body", mbuild("base_body"), rig, [pv_material("pal", skin * BODY_STEP), pv_material("face", (fi % 4) * 0.25, (fi // 4) * 0.25)])
    ab.to_object("hair", mbuild(f"hair_{hair}"), rig, [pv_material("pal", hv * BODY_STEP), pv_material("pal", (hv if hc is None else hc) * BODY_STEP)])
    ab.to_object("top", mbuild(f"top_{top}"), rig, [pv_material("pal", cw * TOP_STEP)])
    if acc and acc != "none":
        ab.to_object("acc", mbuild(f"acc_{acc}"), rig, [pv_material("pal", av * TOP_STEP)])
    return rig


def make_flair(kind, loc=(0, 0, 0), yaw=0.0):
    """One table-flair prop (unskinned); loc = its contact point."""
    ob = ab.to_object(f"flair_{kind}", mbuild(f"flair_{kind}"), None, [pv_material("pal", 0.0)])
    ob.location = loc; ob.rotation_euler = (0, 0, yaw)
    return ob


TOPS = {"tee": TEE, "batik": BATIK, "jacket": JACKET, "jersey": JERSEY, "koko": KOKO, "hoodie": HOODIE}


def screen_xy(p, target, elev, S, W, H):
    """Pixel position of world point p for ortho_cam(target, 0, elev, S) on a W x H image."""
    ppu = W / S; d = Vector(p) - Vector(target)
    return W / 2 + d.x * ppu, H / 2 - (d.y * math.sin(rad(elev)) + d.z * math.cos(rad(elev))) * ppu


def set_face(rig, face):
    fi = FACES.index(face)
    body = [c for c in rig.children if c.name.startswith("body")][0]
    body.data.materials[1] = pv_material("face", (fi % 4) * 0.25, (fi // 4) * 0.25)


def render_setup(w, h, bg="#FAF3E7", samples=24):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0
    sc.cycles.transparent_max_bounces = 12; sc.cycles.filter_width = 1.3
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, SCALE
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = 'Standard'
    except Exception as e:
        print("view transform:", e)
    sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    w_ = bpy.data.worlds.new("bg"); sc.world = w_; w_.use_nodes = True
    w_.node_tree.nodes["Background"].inputs[0].default_value = lin(bg)


def ortho_cam(target, yaw, elev, scale, dist=20):
    sc = bpy.context.scene      # `scale` is the world width of the frame (Blender applies ortho_scale to the larger side)
    cd = bpy.data.cameras.new("cam"); cd.type = 'ORTHO'; cd.clip_end = 100
    cd.ortho_scale = scale * max(1.0, sc.render.resolution_y / sc.render.resolution_x)
    cam = bpy.data.objects.new("cam", cd); bpy.context.scene.collection.objects.link(cam)
    d = Vector((math.sin(rad(yaw)) * math.cos(rad(elev)), -math.cos(rad(yaw)) * math.cos(rad(elev)), math.sin(rad(elev))))
    cam.location = Vector(target) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam


def flat(name, hexcol):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission")
        e.inputs[0].default_value = lin(hexcol); nt.links.new(e.outputs[0], out.inputs[0])
    return m


def box(lo, hi, hexcol, parent_loc=(0, 0, 0)):
    lo, hi = Vector(lo), Vector(hi)
    vs = [(x, y, z) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new("box"); me.from_pydata(vs, [], fs); me.materials.append(flat("box_" + hexcol, hexcol))
    ob = bpy.data.objects.new("box", me); bpy.context.scene.collection.objects.link(ob); ob.location = parent_loc
    return ob


def shade_mat(name, hexcol):
    """Flat colour x the same hemisphere term as the avatars."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = 'DOT_PRODUCT'
    nt.links.new(geo.outputs["Normal"], dot.inputs[0]); dot.inputs[1].default_value = Vector((-0.35, -0.45, 0.82)).normalized()
    rmp = nt.nodes.new("ShaderNodeMapRange"); rmp.inputs[1].default_value = -0.7; rmp.inputs[2].default_value = 0.9
    rmp.inputs[3].default_value = 0.62; rmp.inputs[4].default_value = 1.04
    nt.links.new(dot.outputs["Value"], rmp.inputs[0])
    mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
    cc = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(rmp.outputs[0], cc.inputs[i])
    mul.inputs[6].default_value = lin(hexcol); nt.links.new(cc.outputs[0], mul.inputs[7])
    nt.links.new(mul.outputs[2], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    return m


def simple_stool(loc, tint="#D9584A"):
    """The arena's stool (env/src/stool.glb = uncompressed twin of env/stool.glb), tinted."""
    src = bpy.data.objects.get("stool_src")
    if src is None:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / "env" / "src" / "stool.glb"))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            o.hide_render = True
        src = [o for o in new if o.type == 'MESH'][0]; src.name = "stool_src"
    me = src.data.copy(); me.materials.clear(); me.materials.append(shade_mat("stool_pv_" + tint, tint))
    ob = bpy.data.objects.new("stool", me); bpy.context.scene.collection.objects.link(ob); ob.location = loc
    return ob


# ------------------------------------------------------------------ shots
def shot_lineup():
    """Every hair (columns) x every top (rows), labelled by avatar_post.py."""
    import json
    ab.reset()
    cols, rows = len(HAIR_KINDS), len(TOP_KINDS)
    combos = [(h, t) for t in TOP_KINDS for h in HAIR_KINDS]
    faces = ["grin", "neutral", "smug", "wink", "determined", "laugh", "love", "sweat", "neutral", "grin", "sulk", "shock"]
    tints = ["#D9584A", "#3F86C9", "#E9B93A", "#55B383"]
    dx, dz = 0.95, 1.86
    S, elev = cols * dx + 0.25, 12
    W = 400 * cols; H = int(W / S * ((rows - 1) * dz + 2.2)); tz = -(rows - 1) * dz / 2 + 0.6
    tgt = ((cols - 1) * dx / 2, 0, tz)
    labels = []
    for i, (h, t) in enumerate(combos):
        c, r = i % cols, i // cols
        skin = (i * 5 + r) % 6; hv = (c + r) % 6; cw = (c + r) % 4
        hc = (i * 2 + 1) % 6 if h in UNDER_HAIR else None
        rig = make_avatar(skin, h, hv, t, cw, faces[(i + r) % len(faces)], hc=hc)
        x, y = screen_xy((c * dx, 0, -r * dz - 0.13), tgt, elev, S, W, H)
        labels.append({"text": f"{h} / {t} {TOPS[t][cw][0]}", "sub": f"skin {SKINS[skin][0]}" + (f", hair {HAIRS[hc][0]}" if hc is not None else f", variant {hv}"), "x": x, "y": y})
        loc = Vector((c * dx, 0, -r * dz))
        rig.location = loc; rig.rotation_euler = (0, 0, rad(-34 if i % 2 else 26))
        aa.apply_pose(rig, aa.P(head=(-7, (i % 3 - 1) * 4, (i % 2 * 2 - 1) * 6)))
        st = simple_stool(loc, tints[(i + r) % 4]); st.rotation_euler = (0, 0, rad(20))
    render_setup(W, H)
    ortho_cam(tgt, 0, elev, S)
    (AV_SRC / "lineup_labels.json").write_text(json.dumps({"width": W, "labels": labels}, indent=1))
    bpy.context.scene.render.filepath = str(PREVIEW / "avatars_lineup.png")
    bpy.ops.render.render(write_still=True)


def shot_acc():
    """Accessories sheet: every accessory (rows; two yaws each) on every hair (columns), bust crop. Combos listed in
    ACC_INCOMPAT are still drawn, labelled as excluded, so the reason is visible."""
    import json
    ab.reset()
    cols = len(HAIR_KINDS); rows = len(ACC_KINDS) * 2
    dx, dz, dy = 0.86, 0.9, 1.3
    S, elev = cols * dx + 0.2, 10
    W = 380 * cols; ppu = W / S
    span = (rows - 1) * (dz * math.cos(rad(elev)) + dy * math.sin(rad(elev)))
    H = int(ppu * (span + 1.25))
    tgt = Vector(((cols - 1) * dx / 2, -(rows - 1) * dy / 2, -(rows - 1) * dz / 2 + 1.02))
    labels = []
    for r in range(rows):
        acc = ACC_KINDS[r // 2]; turned = r % 2
        for c, h in enumerate(HAIR_KINDS):
            i = r * cols + c
            skin = (c * 5 + r * 2) % 6; av = (c + r // 2) % 4
            hc = (c + 1) % 6 if h in UNDER_HAIR else None
            top = TOP_KINDS[(c + r // 2) % len(TOP_KINDS)]
            rig = make_avatar(skin, h, (c + r) % 6, top, c % 4, ["neutral", "grin", "smug", "wink"][(c + r) % 4], hc=hc, acc=acc, av=av)
            loc = Vector((c * dx, -r * dy, -r * dz))
            rig.location = loc; rig.rotation_euler = (0, 0, rad((-52 if c % 2 else 52) if turned else (10 if c % 2 else -10)))
            aa.apply_pose(rig, aa.P(head=(-4, 0, 0)))
            bad = h in ACC_INCOMPAT.get(acc, [])
            x, y = screen_xy(loc + Vector((0, -0.5, 0.72)), tgt, elev, S, W, H)
            labels.append({"text": f"{acc} + {h}", "sub": "EXCLUDED (ACC_INCOMPAT)" if bad else f"variant {av}", "x": x, "y": y, "bad": bad})
        box((-0.6, -0.52, 0.2), ((cols - 1) * dx + 0.6, -0.5, 0.82), "#FAF3E7", (0, -r * dy, -r * dz))       # hides the laps
    render_setup(W, H)
    ortho_cam(tgt, 0, elev, S, dist=40)
    (AV_SRC / "acc_labels.json").write_text(json.dumps({"width": W, "labels": labels}, indent=1))
    bpy.context.scene.render.filepath = str(PREVIEW / "avatars_accessories.png")
    bpy.ops.render.render(write_still=True)


def shot_flair():
    """Table flair: the four props large, then at table scale next to a seated avatar."""
    import json
    ab.reset()
    W, H, S, elev = 2000, 1100, 3.3, 26
    tgt = Vector((0.3, -0.6, 1.0))
    box((-1.2, -1.3, 0.69), (1.6, -0.3, 0.75), "#D9C9A4"); box((-1.2, -1.3, 0.6), (1.6, -0.32, 0.69), "#B9875A")
    labels = []
    for i, k in enumerate(FLAIR_KINDS):
        hx = -0.75 + i * 0.5; big = make_flair(k, (hx, -1.05, 0.75), rad(-20)); big.scale = (2, 2, 2)
        x, y = screen_xy((hx, -1.32, 0.68), tgt, elev, S, W, H)
        labels.append({"text": k, "sub": f"{mbuild('flair_' + k).tris()} tris, shown x2", "x": x, "y": y})
    rig = make_avatar(2, "cap", 0, "jersey", 1, "grin", hc=1, acc="lollipop")
    rig.location = (1.2, 0.2, 0); simple_stool(Vector((1.2, 0.2, 0)), "#3F86C9")
    for i, k in enumerate(FLAIR_KINDS):
        make_flair(k, (0.8 + i * 0.25, -0.5, 0.75))
    x, y = screen_xy((1.3, -1.32, 0.68), tgt, elev, S, W, H)
    labels.append({"text": "true scale", "sub": "table edge 0.5 m ahead of the seat", "x": x, "y": y})
    render_setup(W, H)
    ortho_cam(tgt, 0, elev, S)
    (AV_SRC / "flair_labels.json").write_text(json.dumps({"width": W, "labels": labels}, indent=1))
    bpy.context.scene.render.filepath = str(PREVIEW / "avatars_flair.png")
    bpy.ops.render.render(write_still=True)


CLIP_FACE = {"idle": ["neutral", "neutral", "blink", "neutral", "neutral", "grin", "neutral"],
             "play_card": ["neutral", "determined", "determined", "grin", "grin", "smug", "neutral"],
             "draw_card": ["neutral", "neutral", "neutral", "sweat", "shock", "sweat", "neutral"],
             "recoil": ["neutral", "shock", "shock", "shock", "sweat", "sweat", "neutral"],
             "collapse": ["sweat", "dizzy", "dizzy", "cry", "dizzy", "dizzy", "dizzy"],
             "shout": ["neutral", "angry", "shout", "shout", "shout", "shout", "sweat"],
             "win": ["grin", "grin", "laugh", "laugh", "laugh", "laugh", "grin"],
             "clap": ["grin", "grin", "laugh", "grin", "laugh", "grin", "grin"],
             "idle_b": ["neutral", "neutral", "blink", "neutral", "neutral", "grin", "neutral"],
             "fidget": ["neutral", "sweat", "sweat", "sweat", "sulk", "sulk", "neutral"],
             "draw_card_pile": ["neutral", "shock", "shock", "sweat", "sweat", "cry", "cry"],
             "smug": ["neutral", "grin", "smug", "smug", "smug", "smug", "grin"],
             "slump_idle": ["dizzy", "dizzy", "dizzy", "cry", "dizzy", "sleep", "dizzy"],
             "fist_pump": ["grin", "determined", "laugh", "determined", "laugh", "laugh", "grin"],
             "sulk": ["neutral", "angry", "sulk", "sulk", "sulk", "sulk", "sulk"],
             "laugh": ["grin", "laugh", "laugh", "laugh", "laugh", "laugh", "grin"],
             "cry": ["sweat", "cry", "cry", "cry", "cry", "cry", "cry"],
             "shock": ["neutral", "shock", "shock", "shock", "shock", "sweat", "sweat"],
             "angry": ["neutral", "angry", "angry", "angry", "angry", "angry", "sulk"],
             "taunt_wave": ["grin", "wink", "wink", "laugh", "wink", "laugh", "grin"],
             "thumbs_up": ["neutral", "grin", "wink", "wink", "grin", "grin", "neutral"],
             "collapse_far": ["sweat", "dizzy", "dizzy", "cry", "dizzy", "dizzy", "dizzy"],
             "slump_idle_far": ["dizzy", "dizzy", "dizzy", "cry", "dizzy", "sleep", "dizzy"]}
# contact-sheet frames per clip (7 each); clips not listed are sampled evenly
CLIP_FRAMES = {"collapse": [0, 7, 12, 16, 20, 24, 44], "collapse_far": [0, 7, 12, 16, 20, 24, 44], "slump_idle_far": [0, 16, 40, 48, 56, 72, 96], "shout": [0, 4, 9, 13, 21, 29, 37], "win": [0, 5, 10, 15, 20, 30, 44],
               "fidget": [0, 3, 7, 13, 24, 28, 37], "draw_card_pile": [0, 3, 7, 16, 21, 26, 41], "smug": [0, 3, 8, 14, 20, 26, 35],
               "slump_idle": [0, 16, 40, 48, 56, 72, 96], "fist_pump": [0, 3, 7, 13, 17, 24, 34], "sulk": [0, 3, 8, 19, 29, 33, 44],
               "laugh": [0, 3, 6, 15, 24, 33, 40], "cry": [0, 3, 9, 18, 22, 28, 41], "shock": [0, 3, 6, 12, 18, 26, 32],
               "angry": [0, 3, 7, 10, 19, 29, 37], "taunt_wave": [0, 3, 7, 10, 19, 28, 37], "thumbs_up": [0, 3, 7, 10, 19, 25, 33]}
# table stand-in for the clip shots: the game's table edge is 0.70-0.72 m in front of the seat (layout.ts), slab 0.665-0.758
TABLE_EDGE = float(os.environ.get("AV_TABLE_EDGE", "0.71"))


def strip_frames(clip, n=7):
    L = aa.clip_length(clip)
    return CLIP_FRAMES.get(clip) or [round(L * k / (n - 1)) for k in range(n)]


def face_at(clip, f):
    """Face of the last contact-sheet frame at or before f."""
    fr = strip_frames(clip)
    return CLIP_FACE[clip][max(k for k in range(len(fr)) if fr[k] <= f)]


def table_standin(loc=(0, 0, 0)):
    box((-0.46, -1.45, 0.69), (0.46, -TABLE_EDGE, 0.758), "#D9C9A4", loc)
    box((-0.46, -1.45, 0.665), (0.46, -TABLE_EDGE - 0.005, 0.69), "#B9875A", loc)
CLIP_LOOK = {"idle": (2, "slick", 0, "tee", 1), "play_card": (4, "bucket", 0, "tee", 0), "draw_card": (1, "hijab", 0, "jacket", 3),
             "recoil": (3, "peci", 0, "batik", 0), "collapse": (2, "slick", 1, "jacket", 0), "shout": (0, "hijab", 1, "batik", 2),
             "win": (4, "hijab", 3, "tee", 0), "clap": (1, "hijab", 2, "batik", 1),
             "idle_b": (5, "bucket", 2, "batik", 2), "fidget": (0, "slick", 2, "jacket", 1), "draw_card_pile": (3, "hijab", 5, "tee", 2),
             "smug": (2, "peci", 0, "batik", 3), "slump_idle": (2, "slick", 1, "jacket", 0), "fist_pump": (4, "slick", 0, "tee", 3),
             "sulk": (1, "bucket", 3, "jacket", 2), "laugh": (3, "hijab", 1, "batik", 1), "cry": (0, "slick", 4, "tee", 1),
             "shock": (5, "peci", 0, "tee", 0), "angry": (2, "bucket", 0, "jacket", 3), "taunt_wave": (4, "hijab", 4, "tee", 2),
             "thumbs_up": (1, "peci", 0, "batik", 1),
             "collapse_far": (2, "slick", 1, "jacket", 0), "slump_idle_far": (2, "slick", 1, "jacket", 0)}
# clips authored for the crowded seats (9-10 players) are shown at the game's 0.85 avatar scale: table and stool stay full size
CLIP_SCALE = {"collapse_far": 0.85, "slump_idle_far": 0.85}


def shot_anims(clips):
    n = 7
    for clip in clips:
        ab.reset()
        driver = ab.build_rig("driver"); acts = aa.make_actions(driver); aa.use_action(driver, acts[clip])
        L = aa.clip_length(clip); dx = 1.42; yaw = 34
        right = Vector((math.cos(rad(yaw)), math.sin(rad(yaw)), 0))
        frames = strip_frames(clip, n)
        skin, hair, hv, top, cw = CLIP_LOOK[clip]
        for k, f in enumerate(frames):
            bpy.context.scene.frame_set(f); bpy.context.view_layer.update()
            rig = make_avatar(skin, hair, hv, top, cw, CLIP_FACE[clip][k])
            for pb in driver.pose.bones:
                rig.pose.bones[pb.name].rotation_quaternion = pb.rotation_quaternion.copy()
                rig.pose.bones[pb.name].location = pb.location.copy()
            loc = right * (k * dx); rig.location = loc; rig.scale = (CLIP_SCALE.get(clip, 1.0),) * 3
            simple_stool(loc, "#3F86C9")
            table_standin(loc)
        bpy.context.scene.frame_set(0)
        render_setup(2380, 560)
        c = right * ((n - 1) * dx / 2) + Vector((0, 0, 0.82)) - Vector((-math.sin(rad(yaw)), math.cos(rad(yaw)), 0)) * 0.2
        ortho_cam(c, yaw, 20, n * dx + 0.2)
        bpy.context.scene.render.filepath = str(PREVIEW / f"avatars_anim_{clip}.png")
        bpy.ops.render.render(write_still=True)
        print("STRIP", clip, frames)


def flair_anchor(x, z, right=0.30, inset=0.16):
    """Game-space (x, z) for a seat's flair: just inside the table edge, to the avatar's right of its reach."""
    import env_common as ec
    L = math.hypot(x, z); fx, fz = -x / L, -z / L                      # the avatar faces the table centre
    edge = L - 1 / math.sqrt((fx / ec.TABLE_A) ** 2 + (fz / ec.TABLE_B) ** 2)
    d = edge + inset
    return x + fx * d - fz * right, z + fz * d + fx * right


def shot_table():
    """The 10 bot presets on a 10-seat ring from the game camera, accessories on, flair on the table edge."""
    import json
    import env_preview as ep
    import env_common as ec
    s = ep.build_scene()
    n = 10
    seats = ep.seat_positions(n)
    bots = json.loads((AV / "bot_presets.json").read_text())["bots"]
    acting = {2: ("laugh", ("clap", 8)), 4: ("dizzy", ("collapse", 27)), 6: ("shout", ("shout", 13)), 8: ("laugh", ("win", 10))}
    idle_faces = ["grin", "neutral", "smug", "wink", "determined", "neutral", "sweat", "grin", "sulk", "smug"]
    driver = ab.build_rig("driver"); acts = aa.make_actions(driver)
    for i, (x, z) in enumerate(seats):
        ep.add_stool(s["stool"], x, z, ep.STOOL_TINTS[i], s["blob"], yaw=17 * i)
        b = bots[(i - 1) % len(bots)]                                    # seat 0 = the local player; the game hides that avatar
        face, anim = acting.get(i, (idle_faces[i], None))
        rig = make_avatar(b["skinIndex"], b["hair"], b["hairVariant"], b["top"], b["colourwayIndex"], face,
                          hc=b["underHairVariant"], acc=b["acc"], av=b["accVariant"])
        p = ep.g2b((x, 0, z)); yaw = math.atan2(-p.x, p.y)
        rig.location = p; rig.rotation_euler = (0, 0, yaw)
        if anim:
            aa.use_action(driver, acts[anim[0]]); bpy.context.scene.frame_set(anim[1]); bpy.context.view_layer.update()
            for pb in driver.pose.bones:
                rig.pose.bones[pb.name].rotation_quaternion = pb.rotation_quaternion.copy()
                rig.pose.bones[pb.name].location = pb.location.copy()
        else:
            aa.apply_pose(rig, aa.P(head=(-9, 0, 8 if i else 0)))
        fx, fz = flair_anchor(x, z)
        make_flair(b["flair"], ep.g2b((fx, ec.TABLE_Y, fz)), yaw)
    bpy.context.scene.frame_set(0)
    driver.animation_data.action = None
    ep.seat_positions = lambda k=6: seats                                # opponents' card hands follow the 10-seat ring
    note = ep.lay_cards(s["blob"])
    ep.setup_render(1600, 900); ep.camera_for(1600 / 900)
    bpy.context.scene.render.filepath = str(PREVIEW / "avatars_at_table.png")
    bpy.ops.render.render(write_still=True)
    print("TABLE", note)


def shot_gif(clips):
    """Every second frame (12 fps) of each clip as small PNGs; avatar_post.py assembles the GIFs."""
    import shutil
    for clip in clips:
        ab.reset()
        skin, hair, hv, top, cw = CLIP_LOOK[clip]
        rig = make_avatar(skin, hair, hv, top, cw, "neutral"); rig.scale = (CLIP_SCALE.get(clip, 1.0),) * 3
        acts = aa.make_actions(rig); aa.use_action(rig, acts[clip])
        simple_stool(Vector((0, 0, 0)), "#3F86C9")
        table_standin()
        render_setup(300, 330, samples=10)
        ortho_cam((0.1, -0.42, 0.84), 34, 20, 2.1)
        out = FRAMES / clip
        shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
        L = aa.clip_length(clip)
        for f in range(0, L + (0 if clip in aa.LOOPS else 1), 2):
            bpy.context.scene.frame_set(f)
            set_face(rig, face_at(clip, f))
            bpy.context.scene.render.filepath = str(out / f"{f:03d}.png")
            bpy.ops.render.render(write_still=True)
        print("GIFFRAMES", clip)


def shot_seats(players, spec, tag):
    """Clearance shot with the real table (env/src/table_base.glb) and the game's seats (avatar_reach.seat_anchors, a port
    of layout.ts): every opponent seat holds one frame of a clip. spec = "clip@frame,clip@frame,..." cycled over the seats
    (frame -1 = last). Writes preview/avatars_seats_{tag}.png (game landscape camera) and _{tag}_side.png (side view of the
    12 o'clock-most seat and of the seat nearest 3 o'clock)."""
    import avatar_reach as ar
    ab.reset()
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "env" / "src" / "table_base.glb"))
    for o in [o for o in bpy.data.objects if o not in before and o.type == 'MESH']:
        for i, sl in enumerate(o.material_slots):
            felt = "felt" in (sl.material.name if sl.material else "")
            sl.material = shade_mat("pv_felt" if felt else "pv_wood", "#3F8F6B" if felt else "#B9875A")
    driver = ab.build_rig("driver"); acts = aa.make_actions(driver)
    items = [x.split("@") for x in spec.split(",")]
    A = ar.seat_anchors(players); looks = list(CLIP_LOOK.values()); owned = {}
    for i in range(1, players):
        a = A[i]; clip, f = items[(i - 1) % len(items)]; f = int(f)
        f = aa.clip_length(clip) if f < 0 else f
        aa.use_action(driver, acts[clip]); bpy.context.scene.frame_set(f); bpy.context.view_layer.update()
        skin, hair, hv, top, cw = looks[i % len(looks)]
        rig = make_avatar(skin, hair, hv, top, cw, face_at(clip, f))
        for pb in driver.pose.bones:
            rig.pose.bones[pb.name].rotation_quaternion = pb.rotation_quaternion.copy()
            rig.pose.bones[pb.name].location = pb.location.copy()
        b = Vector((a["x"], -a["z"], 0))
        rig.location = b; rig.rotation_euler = (0, 0, math.atan2(-b.x, b.y)); rig.scale = (a["scale"],) * 3
        st = simple_stool(b, "#3F86C9"); st.rotation_euler = (0, 0, math.atan2(-b.x, b.y))
        owned[i] = [st] + list(rig.children)
    bpy.context.scene.frame_set(0); driver.animation_data.action = None
    render_setup(1600, 900)
    d = 2.9 / math.tan(rad(20)); e = rad(32)                 # layout.ts cameraPreset, landscape
    cd = bpy.data.cameras.new("game"); cd.sensor_fit = 'VERTICAL'; cd.angle_y = rad(40); cd.clip_end = 100
    cam = bpy.data.objects.new("game", cd); bpy.context.scene.collection.objects.link(cam)
    cam.location = (0, -d * math.cos(e), 0.75 + d * math.sin(e))
    cam.rotation_euler = (Vector((0, 0, 0.75)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = str(PREVIEW / f"avatars_seats_{tag}.png")
    bpy.ops.render.render(write_still=True)
    top_i = min(range(1, players), key=lambda i: abs(A[i]["x"])); side_i = max(range(1, players), key=lambda i: A[i]["x"])
    for name, i in (("side", top_i), ("side3", side_i)):
        a = A[i]; b = Vector((a["x"], -a["z"], 0)); fwd = (-b).normalized(); right = Vector((fwd.y, -fwd.x, 0))
        for j, obs in owned.items():                         # the side views show one seat alone
            for o in obs:
                o.hide_render = j != i
        render_setup(900, 700)
        cd = bpy.data.cameras.new("side"); cd.type = 'ORTHO'; cd.ortho_scale = 1.7; cd.clip_end = 100
        cam = bpy.data.objects.new("side", cd); bpy.context.scene.collection.objects.link(cam)
        dirn = (right * 0.97 + fwd * -0.12 + Vector((0, 0, 0.2))).normalized()
        tgt = b + fwd * 0.45 + Vector((0, 0, 0.8))
        cam.location = tgt + dirn * 20; cam.rotation_euler = (-dirn).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.camera = cam
        bpy.context.scene.render.filepath = str(PREVIEW / f"avatars_seats_{tag}_{name}.png")
        bpy.ops.render.render(write_still=True)
    print("SEATS", players, spec)


if "lineup" in _shots:
    shot_lineup()
if "acc" in _shots:
    shot_acc()
if "flair" in _shots:
    shot_flair()
if "anims" in _shots:
    shot_anims([c for c in os.environ.get("AV_CLIPS", ",".join(CLIPS)).split(",") if c in CLIPS])
if "table" in _shots:
    shot_table()
if "gif" in _shots:
    shot_gif([c for c in os.environ.get("AV_CLIPS", ",".join(CLIPS)).split(",") if c in CLIPS])
if "seats" in _shots:
    for _n in os.environ.get("AV_SEATS", "8,10").split(","):
        shot_seats(int(_n), os.environ.get("AV_SEAT_SPEC", "collapse@-1"), os.environ.get("AV_SEAT_TAG", "collapse") + f"_{_n}p")
