"""Arena preview renders from the game camera (BRIEF 4.4). Re-runnable on its own:
    blender -b -P scripts/env_preview.py
Reads env/src/*.glb (uncompressed twins of the shipped glbs), env/*.png, and - when present -
cards/card_atlas_4k.png + cards/card_atlas.json + cards/card_mesh_std.glb (else placeholder cards).
Shading is what the game gets: unlit albedo x lightmap (TEXCOORD_1) x vertex AO (COLOR_0); no
Blender lights. Env: ENV_SHOTS=landscape,portrait,props  ENV_SCALE=50 (percent)  CARD_FLIP=1.
ENV_ARENA=pasarmalam|rooftop|posronda renders that arena to assets/m4/preview/<arena>_landscape.png and
<arena>_portrait.png (shared table and stools, the arena's felt and lightmap, its animated glbs at rest).
ENV_CAM=game uses the game's own presets (src/client/scene/layout.ts: landscape 32 deg; portrait 40 deg,
target z 1.3, fit radius 3.15) and writes <arena>_game_landscape.png / <arena>_game_portrait.png."""
import bpy, bmesh, sys, os, math, json, random
from pathlib import Path
from mathutils import Vector, Matrix
sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_common import *

SHOTS = os.environ.get("ENV_SHOTS", "landscape,portrait,props").split(",")
SCALE = int(os.environ.get("ENV_SCALE", "100"))
GAME_CAM = os.environ.get("ENV_CAM", "") == "game"
CARD_W = 0.36                      # preview card width in metres (the game scales the unit card)
rad = math.radians
SUITS = {"red": "#D84436", "yellow": "#F2C230", "green": "#4EC283", "blue": "#2F7FD0"}
STOOL_TINTS = ["#D9584A", "#3F86C9", "#E9B93A", "#55B383", "#E8DCC4", "#D9584A", "#3F86C9", "#55B383", "#E9B93A", "#E8DCC4"]


def g2b(p):
    return Vector((p[0], -p[2], p[1]))


def lin(h):
    h = h.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)) + (1.0,)


def img(path, non_color=False):
    im = bpy.data.images.load(str(path), check_existing=True)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    return im


def new_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    return m, nt, out


def mul(nt, a, b):
    n = nt.nodes.new("ShaderNodeMix"); n.data_type = 'RGBA'; n.blend_type = 'MULTIPLY'; n.inputs[0].default_value = 1.0
    for sock, v in ((n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, tuple):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return n.outputs[2]


def tex(nt, image, uvname, repeat=False):
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = uvname
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = image; t.extension = 'REPEAT' if repeat else 'EXTEND'
    nt.links.new(uv.outputs[0], t.inputs[0])
    return t


def emit_out(nt, out, color, alpha=None, strength=1.0):
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs[1].default_value = strength
    if isinstance(color, tuple):
        e.inputs[0].default_value = color
    else:
        nt.links.new(color, e.inputs[0])
    if alpha is None:
        nt.links.new(e.outputs[0], out.inputs[0]); return
    tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(alpha, mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])


def game_material(name, ob, albedo, lightmap, cutout=False, repeat=False, lit=True, blend=False):
    """albedo x lightmap x vertex AO, unlit - the game's material. blend: straight alpha (animated cards)."""
    me = ob.data
    uv0, uv1 = me.uv_layers[0].name, me.uv_layers[1].name if len(me.uv_layers) > 1 else me.uv_layers[0].name
    m, nt, out = new_mat(name)
    a = tex(nt, albedo, uv0, repeat)
    c = a.outputs[0]
    if lit:
        c = mul(nt, c, tex(nt, lightmap, uv1).outputs[0])
        if me.color_attributes:
            va = nt.nodes.new("ShaderNodeVertexColor"); va.layer_name = me.color_attributes[0].name
            c = mul(nt, c, va.outputs[0])
    alpha = None
    if cutout:
        gt = nt.nodes.new("ShaderNodeMath"); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5
        nt.links.new(a.outputs[1], gt.inputs[0]); alpha = gt.outputs[0]
    if blend:
        alpha = a.outputs[1]
    emit_out(nt, out, c, alpha)
    return m


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']


def stool_material(tint):
    """Tinted plastic as a simple hemisphere-lit material would show it in the game."""
    m, nt, out = new_mat("stool_" + tint)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = 'DOT_PRODUCT'
    nt.links.new(geo.outputs["Normal"], dot.inputs[0]); dot.inputs[1].default_value = Vector(g2b((-0.35, 0.85, 0.35))).normalized()
    mp = nt.nodes.new("ShaderNodeMapRange"); mp.inputs[1].default_value = -0.6; mp.inputs[2].default_value = 1.0
    mp.inputs[3].default_value = 0.56; mp.inputs[4].default_value = 1.0
    nt.links.new(dot.outputs["Value"], mp.inputs[0])
    rgbn = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(mp.outputs[0], rgbn.inputs[i])
    emit_out(nt, out, mul(nt, lin(tint), rgbn.outputs[0]))
    return m


def blob(pos, size, strength=0.5, blob_img=None):
    me = bpy.data.meshes.new("blob"); s = size / 2
    me.from_pydata([g2b((pos[0] - s, pos[1], pos[2] + s)), g2b((pos[0] + s, pos[1], pos[2] + s)), g2b((pos[0] + s, pos[1], pos[2] - s)), g2b((pos[0] - s, pos[1], pos[2] - s))], [], [[0, 1, 2, 3]])
    me.uv_layers.new(name="UVMap")
    for i, uv in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        me.uv_layers[0].data[i].uv = uv
    ob = bpy.data.objects.new("blob", me); bpy.context.scene.collection.objects.link(ob)
    key = f"blob_{strength}"
    m = bpy.data.materials.get(key)
    if not m:
        m, nt, out = new_mat(key)
        t = tex(nt, blob_img, "UVMap")
        k = nt.nodes.new("ShaderNodeMath"); k.operation = 'MULTIPLY'; k.inputs[1].default_value = strength
        nt.links.new(t.outputs[1], k.inputs[0])
        emit_out(nt, out, t.outputs[0], k.outputs[0])
    me.materials.append(m)
    return ob


# ------------------------------------------------------------------ cards
def rounded_card_mesh():
    w, h, r, n = 1.0, 1.4, 0.07, 4
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += [(cx + r * math.cos(rad(a0 + 90 * k / n)), cy + r * math.sin(rad(a0 + 90 * k / n)), 0) for k in range(n + 1)]
    me = bpy.data.meshes.new("card_ph"); me.from_pydata(pts, [], [list(range(len(pts)))])
    d = 0.33
    dm = bpy.data.meshes.new("card_ph_diamond"); dm.from_pydata([(d, 0, 0.002), (0, d * 1.25, 0.002), (-d, 0, 0.002), (0, -d * 1.25, 0.002)], [], [[0, 1, 2, 3]])
    return me, dm


def flat_mat(name, hexcol, k=1.0):
    m = bpy.data.materials.get(name)
    if not m:
        m, nt, out = new_mat(name)
        c = lin(hexcol)
        emit_out(nt, out, (c[0] * k, c[1] * k, c[2] * k, 1))
    return m


class Cards:
    """Places cards flat on the table. Real meshes + atlas when the cards phase has delivered them."""
    def __init__(self):
        self.real = False; self.note = "placeholder cards (flat suit-coloured rounded quads)"
        atlas, meta, mesh = ROOT / "cards/card_atlas_4k.png", ROOT / "cards/card_atlas.json", ROOT / "cards/card_mesh_std.glb"
        if atlas.exists() and meta.exists() and mesh.exists():
            try:
                self.meta = json.loads(meta.read_text()); self.cells = {c["key"]: c for c in self.meta["cells"]}
                self.atlas = img(atlas)
                obs = import_glb(mesh); self.src = obs[0]
                for o in obs:
                    o.hide_render = True
                dims = self.src.dimensions
                axes = sorted(range(3), key=lambda i: dims[i])          # thin, width, height
                e = [Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))]
                flip = 1 if os.environ.get("CARD_FLIP") else -1   # card front is glTF +Z
                # map: width -> +X, height -> +Y (Blender, away from the player), thin -> +Z (up)
                R = Matrix((e[axes[1]], e[axes[2]], e[axes[0]] * flip))
                if R.determinant() < 0:
                    R = Matrix((-e[axes[1]], e[axes[2]], e[axes[0]] * flip))
                self.R = R.to_4x4(); self.unit = dims[axes[1]]
                self.back_key = self.meta["cells"][-1]["key"] if "back" not in self.cells else "back"
                self.real = True; self.note = "real card meshes + card_atlas_4k.png"
            except Exception as ex:      # keep the preview usable whatever the cards phase shipped
                self.note = f"placeholder cards (real card import failed: {ex})"
        if not self.real:
            self.ph, self.ph_d = rounded_card_mesh()
        self.keys = list(getattr(self, "cells", {}))

    def _real_mat(self, key):
        name = "card_" + key
        m = bpy.data.materials.get(name)
        if m:
            return m
        m, nt, out = new_mat(name)
        def cell_tex(k):
            u0, v0, u1, v1 = self.cells[k]["uv"]
            uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = self.src.data.uv_layers[0].name
            mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (u1 - u0, v1 - v0, 1); mp.inputs["Location"].default_value = (u0, 1 - v1, 0)
            t = nt.nodes.new("ShaderNodeTexImage"); t.image = self.atlas; t.extension = 'EXTEND'
            nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0])
            return t.outputs[0]
        face = nt.nodes.new("ShaderNodeAttribute"); face.attribute_name = "_FACE"
        def pick(a, b, thr):
            gt = nt.nodes.new("ShaderNodeMath"); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = thr
            nt.links.new(face.outputs["Fac"], gt.inputs[0])
            mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'
            nt.links.new(gt.outputs[0], mx.inputs[0])
            for s, v in ((mx.inputs[6], a), (mx.inputs[7], b)):
                (nt.links.new(v, s) if not isinstance(v, tuple) else setattr(s, "default_value", v))
            return mx.outputs[2]
        c = pick(pick(cell_tex(key), cell_tex(self.back_key), 0.5), lin("#F1E6D4"), 1.5)
        emit_out(nt, out, c)
        return m

    def place(self, key, color, pos, yaw=0.0, face_up=True, tilt=0.0):
        """pos: game-space centre; yaw about the vertical; tilt lifts the far edge (degrees)."""
        s = CARD_W
        M = Matrix.Translation(g2b(pos)) @ Matrix.Rotation(rad(yaw), 4, 'Z') @ Matrix.Rotation(rad(tilt), 4, 'X')
        if self.real:
            k = key if key in self.cells else self.keys[hash(key) % max(1, len(self.keys) - 1)]
            ob = bpy.data.objects.new("card", self.src.data.copy()); bpy.context.scene.collection.objects.link(ob)
            ob.data.materials.clear(); ob.data.materials.append(self._real_mat(k))
            F = Matrix.Identity(4) if face_up else Matrix.Rotation(math.pi, 4, 'Y')
            ob.matrix_world = M @ F @ Matrix.Scale(s / self.unit, 4) @ self.R
            return
        ob = bpy.data.objects.new("card", self.ph); bpy.context.scene.collection.objects.link(ob)
        ob.matrix_world = M @ Matrix.Scale(s, 4)
        col = {"wild": "#3B332C", "back": "#5A4636"}.get(color, SUITS.get(color, "#5A4636")) if face_up else "#5A4636"
        ob = ob.copy(); ob.data = self.ph.copy(); bpy.context.scene.collection.objects.link(ob)
        bpy.context.scene.collection.objects.unlink(bpy.data.objects["card"]) if False else None
        ob.data.materials.append(flat_mat("ph_" + col, col))
        d = bpy.data.objects.new("card_d", self.ph_d.copy()); bpy.context.scene.collection.objects.link(d)
        d.matrix_world = M @ Matrix.Scale(s, 4)
        d.data.materials.append(flat_mat("ph_d_" + ("paper" if face_up else "gold"), "#FAF3E7" if face_up else "#CAAD56"))


def lay_cards(blob_img):
    cards = Cards(); r = random.Random(5); y = TABLE_Y
    blob((0.42, y + 0.002, -0.02), 0.95, 0.38, blob_img); blob((-0.5, y + 0.002, 0.0), 0.95, 0.5, blob_img)
    pile = [("n3_blue", "blue"), ("skip_green", "green"), ("n9_yellow", "yellow"), ("draw2_red", "red"), ("n7_red", "red")]
    for i, (k, c) in enumerate(pile):                                    # discard pile, last one on top
        cards.place(k, c, (0.42 + r.uniform(-0.05, 0.05), y + 0.004 + i * 0.004, r.uniform(-0.04, 0.04)), r.uniform(-28, 28) if i < 4 else 6)
    for i in range(10):                                                  # draw stack, face down
        cards.place("back", "back", (-0.5 + i * 0.0015, y + 0.004 + i * 0.006, -i * 0.0015), -8, face_up=False)
    hand = [("n5_yellow", "yellow"), ("reverse_blue", "blue"), ("n2_green", "green"), ("wild", "wild"), ("n8_red", "red"), ("draw2_blue", "blue")]
    n = len(hand)
    for i, (k, c) in enumerate(hand):                                    # local player's fan, lying on the felt
        t = i - (n - 1) / 2
        cards.place(k, c, (t * 0.2, y + 0.006 + i * 0.004, 0.98 + 0.012 * t * t), -t * 7)
    for si, (sx, sz) in enumerate(seat_positions(6)[1:], 1):             # opponents' face-down hands
        ang = math.degrees(math.atan2(sx, sz))
        px, pz = sx * 0.66 / 1.3 * 1.18, sz * 0.66 / 1.3 * 1.18
        for i in range(3 + si % 3):
            cards.place("back", "back", (px + r.uniform(-.04, .04) + i * 0.05 * math.cos(rad(ang)), y + 0.004 + i * 0.004, pz + r.uniform(-.03, .03) - i * 0.05 * math.sin(rad(ang))),
                        ang + 180 + r.uniform(-12, 12), face_up=False)
    return cards.note


# ------------------------------------------------------------------ scene
def setup_render(w, h, samples=24):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        if os.environ.get("ENV_DEVICE", "CPU") != "GPU":      # Metal hangs headless on this machine
            raise RuntimeError("CPU requested")
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        pass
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
    w_.node_tree.nodes["Background"].inputs[0].default_value = lin(BACKGROUND)


def camera_for(aspect):
    pos, tgt, fov = camera(aspect)
    if GAME_CAM:                           # layout.ts cameraPreset()
        port = aspect < 1
        d = (3.15 if port else 2.9) / (math.tan(rad(20)) * min(1.0, aspect)); e = rad(40 if port else 32); tz = 1.3 if port else 0.0
        pos, tgt = (0.0, TABLE_Y + d * math.sin(e), tz + d * math.cos(e)), (0.0, TABLE_Y, tz)
    cd = bpy.data.cameras.new("cam"); cd.sensor_fit = 'VERTICAL'; cd.angle_y = rad(fov); cd.clip_end = 200
    cam = bpy.data.objects.new("cam", cd); bpy.context.scene.collection.objects.link(cam)
    cam.location = g2b(pos)
    cam.rotation_euler = (g2b(tgt) - g2b(pos)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam


def build_scene(with_arena=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lm = img(LIGHTMAP_PNG); atlas = img(ATLAS_PNG); felt = img(FELT_PNG)
    blob_img = img(ENV / "blob_shadow.png")
    out = {}
    if with_arena:
        for spec in ANIMATED:                # animated pieces at rest: unlit atlas, no lightmap
            mode = spec.get("alpha", "OPAQUE")
            for ob in import_glb(SRC / f"{spec['file']}.glb"):
                ob.data.materials.clear()
                ob.data.materials.append(game_material(f"pv_{spec['file']}_{ob.name}", ob, atlas, lm, cutout=mode == "MASK", lit=False, blend=mode == "BLEND"))
        for ob in import_glb(SRC / f"{GLB}.glb"):
            mn = ob.data.materials[0].name if ob.data.materials else ob.name
            ob.data.materials.clear()
            if "bulb" in mn:
                m, nt, o = new_mat("pv_bulbs"); t = tex(nt, atlas, ob.data.uv_layers[0].name); emit_out(nt, o, t.outputs[0], strength=BULB_STRENGTH)
            else:
                m = game_material("pv_" + mn, ob, atlas, lm, cutout="cutout" in mn)
            ob.data.materials.append(m)
    tab = import_glb(SRC / "table_base.glb")[0]
    names = [m.name for m in tab.data.materials]
    for i, mn in enumerate(names):
        tab.data.materials[i] = game_material("pv_" + mn, tab, felt if "felt" in mn else atlas, lm, repeat="felt" in mn)
    out["table"] = tab
    st = import_glb(SRC / "stool.glb")[0]
    st.hide_render = True
    out["stool"], out["blob"] = st, blob_img
    return out


def add_stool(src, x, z, tint, blob_img, yaw=0.0):
    ob = bpy.data.objects.new("stool_i", src.data.copy()); bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.clear(); ob.data.materials.append(stool_material(tint))
    ob.matrix_world = Matrix.Translation(g2b((x, 0, z))) @ Matrix.Rotation(rad(yaw), 4, 'Z')
    blob((x + 0.06, 0.004, z + 0.03), 0.72, 0.5, blob_img)


def shot_game(name, w, h):
    s = build_scene()
    for i, (x, z) in enumerate(seat_positions(6)):
        add_stool(s["stool"], x, z, STOOL_TINTS[i], s["blob"], yaw=17 * i)
    note = lay_cards(s["blob"])
    setup_render(w, h); camera_for(w / h)
    bpy.context.scene.render.filepath = str(PREVIEW / name)
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", name, "-", note)
    (SRC / "preview_note.txt").write_text(note)


def shot_props():
    s = build_scene(with_arena=False)
    s["table"].location = g2b((-1.2, 0, 0))
    for i, yaw in enumerate((0, 30, 60)):
        add_stool(s["stool"], 0.7 + i * 0.62, 3.0 - i * 0.22, STOOL_TINTS[i], s["blob"], yaw=yaw)
    add_stool(s["stool"], 2.75, 2.45, "#FFFFFF", s["blob"], yaw=45)
    gm = bpy.data.meshes.new("floor"); gm.from_pydata([g2b((-9, -0.01, 7)), g2b((9, -0.01, 7)), g2b((9, -0.01, -7)), g2b((-9, -0.01, -7))], [], [[0, 1, 2, 3]])
    go = bpy.data.objects.new("floor", gm); bpy.context.scene.collection.objects.link(go); gm.materials.append(flat_mat("floor", "#C8AE88"))
    setup_render(1600, 900)
    cd = bpy.data.cameras.new("cam"); cd.sensor_fit = 'VERTICAL'; cd.angle_y = rad(30)
    cam = bpy.data.objects.new("cam", cd); bpy.context.scene.collection.objects.link(cam)
    cam.location = g2b((0.6, 4.6, 8.2)); cam.rotation_euler = (g2b((0.35, 0.45, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = str(PREVIEW / "env_props.png")
    bpy.ops.render.render(write_still=True)


PREVIEW.mkdir(parents=True, exist_ok=True)
TAG = PREFIX + ("_game" if GAME_CAM else "")
if "landscape" in SHOTS:
    shot_game(f"{TAG}_landscape.png", 1600, 900)
if "portrait" in SHOTS:
    shot_game(f"{TAG}_portrait.png", 900, 1600)
if "props" in SHOTS and A is None:
    shot_props()
