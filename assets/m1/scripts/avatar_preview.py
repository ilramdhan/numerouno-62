"""Avatar previews (BRIEF 5). Re-runnable:
    AV_SHOTS=lineup,anims,table blender -b -P scripts/avatar_preview.py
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


def make_avatar(skin=0, hair="slick", hv=0, top="tee", cw=0, face="neutral", hc=None):
    rig = ab.build_rig("rig")
    fi = FACES.index(face)
    ab.to_object("body", mbuild("base_body"), rig, [pv_material("pal", skin * BODY_STEP), pv_material("face", (fi % 4) * 0.25, (fi // 4) * 0.25)])
    ab.to_object("hair", mbuild(f"hair_{hair}"), rig, [pv_material("pal", hv * BODY_STEP), pv_material("pal", (hv if hc is None else hc) * BODY_STEP)])
    ab.to_object("top", mbuild(f"top_{top}"), rig, [pv_material("pal", cw * TOP_STEP)])
    return rig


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
    cd = bpy.data.cameras.new("cam"); cd.type = 'ORTHO'; cd.ortho_scale = scale; cd.clip_end = 100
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
    ab.reset()
    combos = [(h, t) for t in TOP_KINDS for h in HAIR_KINDS]
    skins = [2, 0, 4, 1, 5, 3, 1, 3, 0, 4, 2, 5]
    faces = ["grin", "neutral", "smug", "wink", "determined", "laugh", "love", "sweat", "neutral", "grin", "sulk", "shock"]
    tints = ["#D9584A", "#3F86C9", "#E9B93A", "#55B383"]
    cols, dx, dz = 6, 0.95, 1.86
    W, H, S, elev, tz = 2400, 1640, cols * dx + 0.25, 12, -0.33
    labels = []
    for i, (h, t) in enumerate(combos):
        hc = (i * 2 + 1) % 6 if h in ("peci", "bucket") else None
        rig = make_avatar(skins[i], h, i % 6, t, i % 4, faces[i], hc=hc)
        cwn = {"tee": TEE, "batik": BATIK, "jacket": JACKET}[t][i % 4][0]
        ppu = W / S; up = (math.sin(rad(elev)), math.cos(rad(elev)))
        lz = -(i // cols) * dz - 0.13
        labels.append({"text": f"{h} / {t} {cwn}", "sub": f"skin {SKINS[skins[i]][0]}" + (f", hair {HAIRS[hc][0]}" if hc is not None else f", variant {i % 6}"),
                       "x": W / 2 + ((i % cols) * dx - (cols - 1) * dx / 2) * ppu, "y": H / 2 - (lz - tz) * up[1] * ppu})
        c, r = i % cols, i // cols
        loc = Vector((c * dx, 0, -r * dz))
        rig.location = loc; rig.rotation_euler = (0, 0, rad(-34 if i % 2 else 26))
        aa.apply_pose(rig, aa.P(head=(-7, (i % 3 - 1) * 4, (i % 2 * 2 - 1) * 6)))
        st = simple_stool(loc, tints[(i + i // 6) % 4]); st.rotation_euler = (0, 0, rad(20))
    render_setup(W, H)
    ortho_cam(((cols - 1) * dx / 2, 0, tz), 0, elev, S)
    import json
    (AV_SRC / "lineup_labels.json").write_text(json.dumps(labels, indent=1))
    bpy.context.scene.render.filepath = str(PREVIEW / "avatars_lineup.png")
    bpy.ops.render.render(write_still=True)


CLIP_FACE = {"idle": ["neutral", "neutral", "blink", "neutral", "neutral", "grin", "neutral"],
             "play_card": ["neutral", "determined", "determined", "grin", "grin", "smug", "neutral"],
             "draw_card": ["neutral", "neutral", "neutral", "sweat", "shock", "sweat", "neutral"],
             "recoil": ["neutral", "shock", "shock", "shock", "sweat", "sweat", "neutral"],
             "collapse": ["sweat", "dizzy", "dizzy", "cry", "dizzy", "dizzy", "dizzy"],
             "shout": ["neutral", "angry", "shout", "shout", "shout", "shout", "sweat"],
             "win": ["grin", "grin", "laugh", "laugh", "laugh", "laugh", "grin"],
             "clap": ["grin", "grin", "laugh", "grin", "laugh", "grin", "grin"]}
CLIP_LOOK = {"idle": (2, "slick", 0, "tee", 1), "play_card": (4, "bucket", 0, "tee", 0), "draw_card": (1, "hijab", 0, "jacket", 3),
             "recoil": (3, "peci", 0, "batik", 0), "collapse": (2, "slick", 1, "jacket", 0), "shout": (0, "hijab", 1, "batik", 2),
             "win": (4, "hijab", 3, "tee", 0), "clap": (1, "hijab", 2, "batik", 1)}


def shot_anims(clips):
    n = 7
    for clip in clips:
        ab.reset()
        driver = ab.build_rig("driver"); acts = aa.make_actions(driver); aa.use_action(driver, acts[clip])
        L = aa.clip_length(clip); dx = 1.42; yaw = 34
        right = Vector((math.cos(rad(yaw)), math.sin(rad(yaw)), 0))
        frames = [round(L * k / (n - 1)) for k in range(n)]
        if clip == "collapse":
            frames = [0, 7, 12, 16, 20, 24, 44]
        if clip == "shout":
            frames = [0, 4, 9, 13, 21, 29, 37]
        if clip == "win":
            frames = [0, 5, 10, 15, 20, 30, 44]
        skin, hair, hv, top, cw = CLIP_LOOK[clip]
        for k, f in enumerate(frames):
            bpy.context.scene.frame_set(f); bpy.context.view_layer.update()
            rig = make_avatar(skin, hair, hv, top, cw, CLIP_FACE[clip][k])
            for pb in driver.pose.bones:
                rig.pose.bones[pb.name].rotation_quaternion = pb.rotation_quaternion.copy()
                rig.pose.bones[pb.name].location = pb.location.copy()
            loc = right * (k * dx); rig.location = loc
            simple_stool(loc, "#3F86C9")
            box((-0.42, -1.2, 0.69), (0.42, -0.5, 0.75), "#D9C9A4", loc)        # table stand-in: edge 0.5 m ahead
            box((-0.42, -1.2, 0.62), (0.42, -0.52, 0.69), "#B9875A", loc)
        bpy.context.scene.frame_set(0)
        render_setup(2380, 560)
        c = right * ((n - 1) * dx / 2) + Vector((0, 0, 0.82)) - Vector((-math.sin(rad(yaw)), math.cos(rad(yaw)), 0)) * 0.2
        ortho_cam(c, yaw, 20, n * dx + 0.2)
        bpy.context.scene.render.filepath = str(PREVIEW / f"avatars_anim_{clip}.png")
        bpy.ops.render.render(write_still=True)
        print("STRIP", clip, frames)


def shot_table():
    import env_preview as ep
    s = ep.build_scene()
    seats = ep.seat_positions(6)
    looks = [(2, "slick", 2, "tee", 0, "grin", None, 0), (1, "hijab", 0, "jacket", 3, "laugh", ("clap", 8), 0),
             (4, "slick", 0, "jacket", 2, "dizzy", ("collapse", 27), 0), (3, "peci", 0, "batik", 0, "smug", None, 0),
             (0, "hijab", 4, "batik", 1, "shout", ("shout", 13), 0), (5, "bucket", 2, "tee", 3, "laugh", ("win", 10), 0)]
    driver = ab.build_rig("driver"); acts = aa.make_actions(driver)
    for i, (x, z) in enumerate(seats):
        ep.add_stool(s["stool"], x, z, ep.STOOL_TINTS[i], s["blob"], yaw=17 * i)
        skin, hair, hv, top, cw, face, anim, _ = looks[i]
        rig = make_avatar(skin, hair, hv, top, cw, face)
        b = ep.g2b((x, 0, z))
        rig.location = b; rig.rotation_euler = (0, 0, math.atan2(-b.x, b.y))
        if anim:
            aa.use_action(driver, acts[anim[0]]); bpy.context.scene.frame_set(anim[1]); bpy.context.view_layer.update()
            for pb in driver.pose.bones:
                rig.pose.bones[pb.name].rotation_quaternion = pb.rotation_quaternion.copy()
                rig.pose.bones[pb.name].location = pb.location.copy()
        else:
            aa.apply_pose(rig, aa.P(head=(-9, 0, 8 if i else 0)))
    bpy.context.scene.frame_set(0)
    driver.animation_data.action = None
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
        rig = make_avatar(skin, hair, hv, top, cw, "neutral")
        acts = aa.make_actions(rig); aa.use_action(rig, acts[clip])
        simple_stool(Vector((0, 0, 0)), "#3F86C9")
        box((-0.42, -1.2, 0.69), (0.42, -0.5, 0.75), "#D9C9A4"); box((-0.42, -1.2, 0.62), (0.42, -0.52, 0.69), "#B9875A")
        render_setup(300, 330, samples=10)
        ortho_cam((0.1, -0.42, 0.84), 34, 20, 2.1)
        out = FRAMES / clip
        shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
        L = aa.clip_length(clip)
        for f in range(0, L + (0 if clip == "idle" else 1), 2):
            bpy.context.scene.frame_set(f)
            set_face(rig, CLIP_FACE[clip][min(6, int(7 * f / (L + 1)))])
            bpy.context.scene.render.filepath = str(out / f"{f:03d}.png")
            bpy.ops.render.render(write_still=True)
        print("GIFFRAMES", clip)


if "lineup" in _shots:
    shot_lineup()
if "anims" in _shots:
    shot_anims([c for c in os.environ.get("AV_CLIPS", ",".join(CLIPS)).split(",") if c in CLIPS])
if "table" in _shots:
    shot_table()
if "gif" in _shots:
    shot_gif([c for c in os.environ.get("AV_CLIPS", ",".join(CLIPS)).split(",") if c in CLIPS])
