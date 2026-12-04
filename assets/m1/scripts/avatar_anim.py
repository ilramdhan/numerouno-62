"""Avatar animation clips (BRIEF 5): 8 clips on the shared 18-bone rig, 24 fps.
    blender -b -P scripts/avatar_anim.py        -> avatars/src/anims.glb (skeleton + clips, no mesh)
Imported by avatar_preview.py (apply_pose, make_actions, CLIPS_DEF).

A pose is a dict:
  root / spine1 / spine2 / neck / head / leg.L / leg.R / shoulder.L / shoulder.R : (rx, ry, rz) degrees about
      the rig's rest axes (rx > 0 pitches forward, ry > 0 leans to the avatar's left, rz > 0 turns to its left)
  loc : (x, y, z) root translation in metres (y < 0 is toward the table)
  L / R : (upper_dir, fore_dir, hand_dir, palm_normal) - directions in chest space (x = avatar's left,
      y = back, z = up); hand_dir / palm_normal may be None (hand follows the forearm).
Clips assume a table top at 0.75 m whose edge is 0.45-0.66 m in front of the seat (the arena's seat ring)."""
import bpy, sys, math
from pathlib import Path
from mathutils import Vector, Matrix, Euler, Quaternion
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar_common import *
import avatar_build as ab

V = Vector
EULER_BONES = ["root", "spine1", "spine2", "neck", "head", "leg.L", "leg.R", "shoulder.L", "shoulder.R", "face"]


def mx(v):
    return None if v is None else (-v[0], v[1], v[2])


def both(upper, fore, hand=None, palm=None):
    """Symmetric arms from the left arm's directions."""
    return {"L": (upper, fore, hand, palm), "R": (mx(upper), mx(fore), mx(hand), mx(palm))}


def frame_rot(d0, n0, d1, n1):
    """Rotation taking the orthonormal frame (d0, n0) onto (d1, n1)."""
    def fr(d, n):
        d = V(d).normalized(); n = V(n); n = (n - d * n.dot(d)).normalized()
        return Matrix((d, n, d.cross(n))).transposed()
    return fr(d1, n1) @ fr(d0, n0).transposed()


def pose_quats(rig, pose):
    """-> ({bone: local quaternion}, root location in bone space)."""
    out = {}
    bones = rig.data.bones
    def local(name, D):
        R = bones[name].matrix_local.to_3x3()
        return (R.inverted() @ D @ R).to_quaternion()
    for n in EULER_BONES:
        e = pose.get(n, (0, 0, 0))
        out[n] = local(n, Euler([math.radians(a) for a in e], 'XYZ').to_matrix())
    for side in "LR":
        f = (lambda v: v) if side == "L" else ab.mir
        d0, n0 = f(ab.ARM_D), f(ab.PALM_N)
        upper, fore, hand, palm = pose[side]
        acc = Matrix.Identity(3)
        for bone, tgt in (("arm", upper), ("forearm", fore)):
            t = acc.inverted() @ V(tgt).normalized()
            D = d0.rotation_difference(t).to_matrix()
            out[f"{bone}.{side}"] = local(f"{bone}.{side}", D); acc = acc @ D
        if hand is not None:
            h = acc.inverted() @ V(hand).normalized()
            pn = acc.inverted() @ V(palm).normalized() if palm is not None else n0
            D = frame_rot(d0, n0, h, pn)
        else:
            D = Matrix.Identity(3)
        out[f"hand.{side}"] = local(f"hand.{side}", D)
        out[f"prop.{side}"] = Quaternion()
    R = bones["root"].matrix_local.to_3x3()
    return out, R.inverted() @ V(pose.get("loc", (0, 0, 0)))


def apply_pose(rig, pose, frame=None, prev=None):
    q, loc = pose_quats(rig, pose)
    for n, quat in q.items():
        pb = rig.pose.bones[n]
        if prev is not None and n in prev and prev[n].dot(quat) < 0:
            quat = -quat
        q[n] = quat
        pb.rotation_quaternion = quat
        if frame is not None:
            pb.keyframe_insert("rotation_quaternion", frame=frame)
    rb = rig.pose.bones["root"]; rb.location = loc
    if frame is not None:
        rb.keyframe_insert("location", frame=frame)
    return q


# ------------------------------------------------------------------ poses
BASE = {
    "spine1": (5, 0, 0), "spine2": (3, 0, 0), "neck": (0, 0, 0), "head": (-7, 0, 0), "leg.L": (0, 0, 0), "leg.R": (0, 0, 0),
    "L": ((0.30, -0.36, -0.88), (-0.22, -0.84, -0.50), (-0.25, -0.9, -0.35), (0.1, -0.35, -0.93)),
    "R": ((-0.30, -0.36, -0.88), (0.22, -0.84, -0.50), (0.25, -0.9, -0.35), (-0.1, -0.35, -0.93)),
}
UP, FWD = (0, 0, 1), (0, -1, 0)


def P(**kw):
    p = dict(BASE)
    for k, v in kw.items():
        if k == "arms":
            p.update(v)
        else:
            p[k.replace("_", ".")] = v
    return p


def w2c(v, pitch):
    """World-space direction -> chest space when the chest is pitched forward by `pitch` degrees."""
    c, s = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
    return (v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c)


def wr(pitch, upper, fore, hand, palm):
    return tuple(w2c(v, pitch) for v in (upper, fore, hand, palm))


def clip_idle():
    def k(br, tilt, look, leg, hy):
        return P(spine2=(3 + br, 0, 0), head=(-7 - br * 0.6, tilt, look), leg_L=(leg, 0, 0), leg_R=(-leg, 0, 0), loc=(0, 0, 0.004 * br),
                 L=((0.30, -0.36, -0.88), (-0.22, -0.84, -0.50 + hy), (-0.25, -0.9, -0.35), (0.1, -0.35, -0.93)),
                 R=((-0.30, -0.36, -0.88), (0.22, -0.84, -0.50 + hy), (0.25, -0.9, -0.35), (-0.1, -0.35, -0.93)))
    return [(0, k(0, 0, 0, 0, 0)), (24, k(2, 3, 7, 16, 0.05)), (48, k(0, 0, 3, 0, 0)), (72, k(2, -3, -7, -16, 0.05)), (96, k(0, 0, 0, 0, 0))]


def clip_play_card():
    wind = P(spine1=(-3, 0, -8), spine2=(-4, 0, -10), head=(-10, 0, 10),
             R=((-0.62, -0.1, 0.5), (-0.1, -0.25, 0.96), (0, -0.5, 0.85), (0, -0.85, -0.5)))
    slam = P(root=(10, 0, 0), spine1=(34, 0, 6), spine2=(18, 0, 6), neck=(-12, 0, 0), head=(-38, 0, -6),
             R=wr(62, (-0.08, -0.96, 0.26), (0.1, -0.97, 0.22), (0.08, -1, 0.0), (0, 0, -1)), leg_L=(-22, 0, 0), leg_R=(-22, 0, 0))
    hold = P(root=(9, 0, 0), spine1=(31, 0, 5), spine2=(16, 0, 5), neck=(-10, 0, 0), head=(-34, 0, -4),
             R=wr(56, (-0.08, -0.96, 0.24), (0.1, -0.97, 0.22), (0.08, -1, 0.0), (0, 0, -1)))
    return [(0, P()), (6, wind), (11, slam), (14, hold), (20, hold), (30, P())]


def clip_draw_card():
    reach = P(root=(9, 0, 0), spine1=(31, 0, 4), spine2=(16, 0, 4), neck=(-10, 0, 0), head=(-34, 0, 0),
              R=wr(56, (-0.06, -0.94, 0.34), (0.06, -0.95, 0.32), (0.05, -1, 0.0), (0, 0, -1)))
    grab = P(root=(10, 0, 0), spine1=(34, 0, 4), spine2=(18, 0, 4), neck=(-12, 0, 0), head=(-36, 0, 0),
             R=wr(62, (-0.06, -0.96, 0.26), (0.06, -0.97, 0.22), (0.05, -1, 0.0), (0, 0, -1)))
    peek = P(spine1=(2, 0, 0), spine2=(0, 0, -4), head=(8, 4, -10),
             R=((-0.42, -0.3, -0.86), (0.5, -0.62, 0.6), (0.35, -0.2, 0.9), (0.3, 0.95, 0)))
    return [(0, P()), (8, reach), (12, grab), (20, peek), (25, peek), (30, P())]


def clip_recoil():
    ant = P(spine1=(10, 0, 0), head=(-2, 0, 0))
    back = P(root=(-13, 0, 0), spine1=(-15, 0, 0), spine2=(-12, 0, 0), head=(-12, 0, 0), leg_L=(-58, 0, 0), leg_R=(-46, 0, 0),
             arms=both((0.78, -0.3, 0.55), (0.25, -0.35, 0.9), (0.1, -0.2, 0.97), (0, -1, 0)))
    wob = P(root=(-9, 0, 0), spine1=(-12, 4, 0), spine2=(-9, 0, 0), head=(-8, -5, 0), leg_L=(-30, 0, 0), leg_R=(-50, 0, 0),
            arms=both((0.84, -0.3, 0.42), (0.3, -0.4, 0.86), (0.1, -0.2, 0.97), (0, -1, 0)))
    reb = P(spine1=(10, 0, 0), spine2=(5, 0, 0), head=(-4, 0, 0), leg_L=(10, 0, 0), leg_R=(10, 0, 0))
    return [(0, P()), (3, ant), (7, back), (12, wob), (18, reb), (24, P())]


def clip_collapse():
    ant = P(spine1=(-9, 0, 0), spine2=(-6, 0, 0), head=(-22, 0, 0), arms=both((0.5, -0.05, -0.86), (0.35, -0.1, -0.93)))
    sway = P(spine1=(-7, 9, 0), spine2=(-4, 6, 0), head=(-16, 10, 0), arms=both((0.45, -0.05, -0.9), (0.3, -0.1, -0.95)))
    air = P(loc=(0, -0.2, 0.27), root=(38, 0, 0), spine1=(8, 0, 0), spine2=(4, 0, 0), head=(-30, 0, 0), leg_L=(20, 0, 0), leg_R=(35, 0, 0),
            arms=both((0.5, -0.5, 0.7), (0.3, -0.3, 0.9), (0.2, -0.3, 0.93), (0, -1, 0.2)))
    def land(z, kickl=30, kickr=30, hd=-34):
        return P(loc=(0, -0.36, z), root=(64, 0, 0), spine1=(12, 0, 0), spine2=(8, 0, 0), neck=(-8, 0, 14), head=(hd, 0, 42),
                 leg_L=(kickl, 0, 0), leg_R=(kickr, 0, 0),
                 arms=both((0.5, -0.12, 0.86), (0.28, -0.22, 0.93), (0.15, -0.15, 0.97), (0, -1, 0.1)))
    return [(0, P()), (5, ant), (10, sway), (16, air), (20, land(0.30)), (23, land(0.335, 50, 40, -28)), (27, land(0.305)),
            (34, land(0.305, 62, 24)), (39, land(0.305, 26, 56)), (44, land(0.305))]


def clip_shout():
    ant = P(spine1=(14, 0, 0), spine2=(8, 0, 0), head=(4, 0, 0), arms=both((0.3, -0.3, -0.9), (-0.25, -0.6, 0.75)))
    def up(z, wob, a):
        return P(loc=(0, -0.03, z), root=(8, wob, 0), spine1=(-6, wob, 0), spine2=(-8, 0, 0), head=(-20, -wob, 0), leg_L=(8, 0, 0), leg_R=(8, 0, 0),
                 arms=both((0.6 + a * 0.5, -0.62, -0.12), (-0.56 + a, -0.42, 0.72), (-0.15, -0.35, 0.92), (-0.85, -0.5, 0)))
    sit = P(spine1=(10, 0, 0), spine2=(6, 0, 0), head=(-4, 0, 0))
    return [(0, P()), (4, ant), (9, up(0.17, 0, 0)), (13, up(0.14, 5, 0.1)), (17, up(0.15, -5, -0.05)), (21, up(0.14, 5, 0.1)),
            (25, up(0.15, -4, -0.05)), (29, up(0.14, 0, 0)), (35, sit), (40, P())]


def clip_win():
    ant = P(spine1=(15, 0, 0), spine2=(8, 0, 0), head=(2, 0, 0), arms=both((0.3, -0.3, -0.9), (-0.2, -0.55, 0.8)))
    def up(z, lean, a, legs):
        return P(loc=(0, 0, z), spine1=(-7, lean, 0), spine2=(-7, lean * 0.6, 0), head=(-15, lean * 0.8, 0), leg_L=(legs, 0, 0), leg_R=(legs, 0, 0),
                 L=((0.52 + a, -0.05, 0.85), (0.34 + a, -0.08, 0.94), (0.2 + a, -0.1, 0.97), (0, -1, 0)),
                 R=((-0.52 + a, -0.05, 0.85), (-0.34 + a, -0.08, 0.94), (-0.2 + a, -0.1, 0.97), (0, -1, 0)))
    def dn(lean, a):
        p = up(0, lean, a, 0); p["spine1"] = (6, lean, 0); return p
    return [(0, P()), (5, ant), (10, up(0.10, 0, 0, -30)), (15, dn(0, 0)), (20, up(0.07, 9, 0.2, -30)), (25, dn(9, 0.2)),
            (30, up(0.07, -9, -0.2, -30)), (35, dn(-9, -0.2)), (41, dn(0, 0)), (48, P())]


def clip_clap():
    def c(closed, lean, bob):
        f = (-0.74, -0.55, 0.42) if closed else (-0.2, -0.78, 0.55)
        return P(spine1=(4, lean, 0), spine2=(2 + bob, lean, 0), head=(-9 + bob, lean * 1.5, 0),
                 arms=both((0.2, -0.6, -0.76), f, (-0.3, -0.5, 0.8), (-1, 0, 0)))
    return [(0, P()), (5, c(False, 3, 0)), (8, c(True, 3, 3)), (12, c(False, -3, 0)), (15, c(True, -3, 3)), (19, c(False, 3, 0)),
            (22, c(True, 3, 3)), (26, c(False, -3, 0)), (29, c(True, -3, 3)), (36, P())]


CLIPS_DEF = {"idle": clip_idle, "play_card": clip_play_card, "draw_card": clip_draw_card, "recoil": clip_recoil,
             "collapse": clip_collapse, "shout": clip_shout, "win": clip_win, "clap": clip_clap}
assert list(CLIPS_DEF) == CLIPS


def clip_length(name):
    return CLIPS_DEF[name]()[-1][0]


def make_actions(rig):
    """One action per clip, keyed on the rig. Returns {clip: action}."""
    rig.animation_data_create()
    acts = {}
    for name, fn in CLIPS_DEF.items():
        act = bpy.data.actions.new(name); act.use_fake_user = True
        rig.animation_data.action = act
        prev = None
        for frame, pose in fn():
            prev = apply_pose(rig, pose, frame=frame, prev=prev)
        acts[name] = act
    rig.animation_data.action = None
    reset_pose(rig)
    return acts


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion(); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)


def use_action(rig, act):
    rig.animation_data.action = act
    try:
        if act is not None and rig.animation_data.action_slot is None and len(act.slots):
            rig.animation_data.action_slot = act.slots[0]
    except Exception as e:
        print("slot:", e)


def main():
    ab.reset()
    rig = ab.build_rig()
    acts = make_actions(rig)
    ad = rig.animation_data
    import json
    reach = {}
    for name, act in acts.items():           # measured forward reach (metres from the seat centre, table top is z = 0.75)
        use_action(rig, act); best = {"hand": (0, 0, 0), "head": (0, 0, 0), "root": 0.0}
        for f in range(clip_length(name) + 1):
            bpy.context.scene.frame_set(f); bpy.context.view_layer.update()
            for side in "LR":
                pb = rig.pose.bones[f"hand.{side}"]; c = (pb.head + pb.tail) / 2
                if -c.y > best["hand"][0]:
                    best["hand"] = (round(-c.y, 3), round(c.z, 3), f)
            hb = rig.pose.bones["head"]; c = (hb.head + hb.tail) / 2
            if -c.y > best["head"][0]:
                best["head"] = (round(-c.y, 3), round(c.z, 3), f)
            rb = rig.pose.bones["root"]; best["root"] = max(best["root"], round(-(rb.head.y), 3))
        reach[name] = best; print("REACH", name, best)
    (AV_SRC / "reach.json").write_text(json.dumps(reach, indent=1))
    bpy.context.scene.frame_set(0); ad.action = None; reset_pose(rig)
    for name, act in acts.items():
        tr = ad.nla_tracks.new(); tr.name = name
        st = tr.strips.new(name, 0, act); st.name = name
        try:
            if st.action_slot is None and len(act.slots):
                st.action_slot = act.slots[0]
        except Exception as e:
            print("strip slot:", e)
        print("CLIP", name, clip_length(name), "frames", round(clip_length(name) / 24, 3), "s")
    sc = bpy.context.scene; sc.frame_start = 0; sc.frame_end = 96
    ab.export_glb(AV_SRC / "anims.glb", [rig], anim=True)


if __name__ == "__main__":
    main()
