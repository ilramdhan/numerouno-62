"""Avatar animation clips (BRIEF 5 + M4-E1-S04): 23 clips on the shared 18-bone rig, 24 fps.
    blender -b -P scripts/avatar_anim.py        -> avatars/src/anims.glb (skeleton + clips, no mesh)
                                                   avatars/src/reach.json (per-clip reach, lateral extent, pose check)
Imported by avatar_preview.py and avatar_reach.py (apply_pose, make_actions, CLIPS_DEF).
Every clip starts on the idle base pose (P()) and returns to it, except `collapse` (ends collapsed) and
`slump_idle` (collapsed at both ends, so collapse -> slump_idle chains without a pop). LOOPS lists the loopable clips.

A pose is a dict:
  root / spine1 / spine2 / neck / head / leg.L / leg.R / shoulder.L / shoulder.R : (rx, ry, rz) degrees about
      the rig's rest axes (rx > 0 pitches forward, ry > 0 leans to the avatar's left, rz > 0 turns to its left)
  loc : (x, y, z) root translation in metres (y < 0 is toward the table)
  L / R : (upper_dir, fore_dir, hand_dir, palm_normal) - directions in chest space (x = avatar's left,
      y = back, z = up); hand_dir / palm_normal may be None (hand follows the forearm).
Clips assume a table top at 0.75 m. In the game (src/client/scene/layout.ts) the table edge is 0.70-0.72 m in front
of the seat at 2-8 players and, because avatars are scaled 0.85 at 9-10 players, 0.82-0.85 m / table top 0.88 m in
avatar units there. scripts/avatar_reach.py measures every clip against every seat."""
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


SLUMP_FWD, SLUMP_UP = 0.23, 0.0                         # root slide of the collapsed pose (M1: 0.36 forward, 0.305 up)


def slump_pose(z=0.0, kickl=26, kickr=30, hd=0.0, roll=30.0, br=0.0, flag=0.0, wag=0.0, tw=0.0):
    """The collapsed pose: still on the front of the stool, folded forward, chin on the table edge with the head lolled
    to one side and the face toward the table centre; left hand held up limp (the "ampun" flag), right arm hanging.
    z lifts the root (landing bounce), hd nods the head, br breathes, flag raises / wag swings the left forearm,
    tw swings the hanging arm. The chest stays short of the table edge at every seat (avatar_reach.py)."""
    pitch = 70 + br                                       # chest pitch: root 26 + spine1 24 + spine2 20
    return P(loc=(0, -SLUMP_FWD, SLUMP_UP + z), root=(26, 0, 0), spine1=(24 + br * 0.5, 0, 0), spine2=(20 + br * 0.5, 0, 0),
             neck=(-12, roll * 0.4, 0), head=(-60 + hd - br, roll, 6), leg_L=(kickl, 0, 0), leg_R=(kickr, 0, 0),
             L=wr(pitch, (0.60, -0.60, 0.50), (0.30 + wag, -0.36 + 0.08 * flag, 0.87 + 0.05 * flag), (0.0, -0.95, -0.25), (0, 0.25, -0.95)),
             R=(w2c((-0.16, -0.10, -0.98), pitch), w2c((-0.05 + tw, -0.22, -0.97), pitch), None, None))


def clip_collapse():
    ant = P(spine1=(-9, 0, 0), spine2=(-6, 0, 0), head=(-22, 0, 0), arms=both((0.5, -0.05, -0.86), (0.35, -0.1, -0.93)))
    sway = P(spine1=(-7, 9, 0), spine2=(-4, 6, 0), head=(-16, 10, 0), arms=both((0.45, -0.05, -0.9), (0.3, -0.1, -0.95)))
    tip = P(loc=(0, -0.08, 0.06), root=(14, 0, 0), spine1=(6, -5, 0), spine2=(4, -4, 0), head=(-28, -8, 0), leg_L=(20, 0, 0), leg_R=(35, 0, 0),
            L=((0.34, -0.5, 0.80), (0.2, -0.3, 0.93), (0.1, -0.3, 0.95), (0, -1, 0.2)),
            R=((-0.36, 0.30, -0.88), (-0.30, 0.20, -0.93), None, None))
    s = slump_pose
    return [(0, P()), (5, ant), (10, sway), (15, tip), (19, s(0.0, 30, 30, hd=10, roll=6, flag=1.2)),
            (22, s(0.03, 52, 40, hd=-10, roll=18, flag=1.0, wag=0.25)), (26, s(0, 30, 30, hd=3, flag=1.0, wag=-0.25)),
            (30, s(0, 62, 24, flag=1.0, wag=0.2)), (34, s(0, 30, 50, flag=1.0, wag=-0.15)), (39, s(0, 22, 34, flag=0.4)), (44, s())]


def slump_far_pose(kickl=26, kickr=30, hd=0.0, roll=14.0, br=0.0, lift=0.0, wag=0.0, tw=0.0, rise=0.0):
    """The collapsed pose for the 0.85-scale seats (9-10 players), where in avatar units the table edge is 0.82-0.86 m
    away and its top 0.89 m high. Hips stay on the stool: the root slides the same 0.23 m as slump_pose and never
    lifts. The fold is longer and flatter (less curl in the upper spine, neck stretched, head tipped back) so the face
    leans against the outside of the rim with the brow over it, and the left arm is thrown over the rim with the limp
    hand on the table. The chin itself cannot reach the rim top on this rig with seated hips (notes_anim.md section 11).
    hd nods the head, br breathes, lift raises / wag swings the left forearm, tw swings the hanging arm, rise
    straightens the spine (the landing bounce, done with the spine instead of a root lift)."""
    pitch = FAR_FOLD[0] + FAR_FOLD[1] + FAR_FOLD[2] + br - rise
    return P(loc=(0, -SLUMP_FWD, 0), root=(FAR_FOLD[0], 0, 0), spine1=(FAR_FOLD[1] + br * 0.5 - rise * 0.6, 0, FAR_TWIST * 0.4),
             spine2=(FAR_FOLD[2] + br * 0.5 - rise * 0.4, 0, FAR_TWIST * 0.6), shoulder_L=(0, 0, FAR_SHRUG),
             neck=(FAR_FOLD[3], roll * 0.4, -FAR_TWIST * 0.5), head=(FAR_FOLD[4] + hd - br + rise * 0.5, roll, -FAR_TWIST * 0.5 + 6),
             leg_L=(kickl, 0, 0), leg_R=(kickr, 0, 0),
             L=wr(pitch, (0.05, -0.44, 0.90), (0.0 + wag, -0.86, 0.58 + lift), (0.0, -1.0, -0.06 + lift * 0.5), (0, -0.12, -1.0)),
             R=(w2c((-0.16, -0.10, -0.98), pitch), w2c((-0.05 + tw, -0.22, -0.97), pitch), None, None))


FAR_FOLD = (10, 27.5, 8, -10, -6)                         # root, spine1, spine2, neck, head pitch of the far collapsed pose
FAR_TWIST, FAR_SHRUG = -36, -40                          # spine twist (left shoulder forward) and left shoulder swing, degrees


def clip_collapse_far():
    """`collapse` for the 0.85-scale seats: same beats and timing, no root lift anywhere, ends on slump_far_pose()."""
    ant = P(spine1=(-9, 0, 0), spine2=(-6, 0, 0), head=(-22, 0, 0), arms=both((0.5, -0.05, -0.86), (0.35, -0.1, -0.93)))
    sway = P(spine1=(-7, 9, 0), spine2=(-4, 6, 0), head=(-16, 10, 0), arms=both((0.45, -0.05, -0.9), (0.3, -0.1, -0.95)))
    tip = P(loc=(0, -0.08, 0), root=(10, 0, 0), spine1=(2, -5, 0), spine2=(0, -4, 0), head=(-30, -8, 0), leg_L=(20, 0, 0), leg_R=(35, 0, 0),
            L=((0.34, -0.5, 0.80), (0.2, -0.3, 0.93), (0.1, -0.3, 0.95), (0, -1, 0.2)),
            R=((-0.36, 0.30, -0.88), (-0.30, 0.20, -0.93), None, None))
    s = slump_far_pose
    return [(0, P()), (5, ant), (10, sway), (15, tip), (19, s(30, 30, hd=8, roll=4, lift=0.5)),
            (22, s(52, 40, hd=-8, roll=8, lift=0.9, wag=0.2, rise=10)), (26, s(30, 30, hd=3, lift=0.5, wag=-0.2)),
            (30, s(62, 24, lift=0.35, wag=0.15)), (34, s(30, 50, lift=0.2, wag=-0.1)), (39, s(22, 34, lift=0.08)), (44, s())]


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


def keys(n, step, fn):
    """Keys every `step` frames over n frames from fn(t), t = 0..1."""
    return [(f, fn(f / n)) for f in range(0, n + 1, step)]


def S(t, k=1.0, ph=0.0):
    return math.sin(2 * math.pi * (k * t + ph))


def clip_idle_b():
    """Alternate idle: a slow lean onto the left elbow, a look around, a lean the other way; legs swing together."""
    def k(t):
        sway = 9 * S(t)                                   # > 0 leans to the avatar's left
        look = -20 * S(t, 1, 0.08) + 20 * S(0, 1, 0.08)   # looks away from the lean, a little late
        nod = 5 * max(0.0, S(t, 2) - 0.2)
        br = 1 - math.cos(2 * math.pi * 3 * t)            # three breaths against idle's two
        leg = 12 * S(t, 3)
        return P(spine1=(5, sway * 0.6, 0), spine2=(3 + br, sway * 0.5, sway * 0.4), head=(-7 - br * 0.5 + nod, -sway * 0.9, look),
                 leg_L=(leg, 0, 0), leg_R=(leg * 0.6 + 4 * S(t), 0, 0), loc=(0.004 * sway, 0, 0.003 * br),
                 shoulder_L=(0, 0, 0), shoulder_R=(0, 0, 0),
                 L=((0.30 + 0.02 * sway, -0.36, -0.88), (-0.22, -0.84, -0.50 + 0.012 * sway), (-0.25, -0.9, -0.35), (0.1, -0.35, -0.93)),
                 R=((-0.30 + 0.02 * sway, -0.36, -0.88), (0.22, -0.84, -0.50 - 0.012 * sway), (0.25, -0.9, -0.35), (-0.1, -0.35, -0.93)))
    return keys(96, 8, k)


AKIMBO_L = ((0.80, 0.22, -0.56), (-0.55, -0.50, -0.67), (-0.65, -0.55, -0.52), (-0.6, 0.1, -0.79))


def akimbo(side):
    return {"L": AKIMBO_L} if side == "L" else {"R": tuple(mx(v) for v in AKIMBO_L)}


def clip_fidget():
    """Turn timer low: snaps the left wrist up, stares at it, taps it, looks up and around; a knee jitters throughout."""
    watch_l = ((0.30, -0.85, -0.10), (-0.80, -0.25, 0.55), (-0.95, -0.2, 0.25), (0.1, -0.6, 0.8))
    tap_r = lambda d: ((-0.26, -0.84, -0.30), (0.42, -0.50, 0.76 - d), (0.5, -0.5, 0.7 - d), (0.3, -0.8, -0.5))
    def k(f, pose):
        j = 22 if (f // 3) % 2 else -6
        pose["leg.R"] = (j, 0, 0); pose["leg.L"] = (-j * 0.3, 0, 0)
        return (f, pose)
    look = lambda hx, hz, hy=0: dict(spine1=(7, 3, 0), spine2=(5, 3, 4), head=(hx - 8, hy + 4, hz))
    return [(0, P()),
            k(3, P(spine1=(1, 0, 0), spine2=(-2, 0, 0), head=(-12, 0, 6), L=((0.5, -0.5, -0.7), (-0.5, -0.6, 0.3), None, None))),
            k(7, P(L=watch_l, R=tap_r(0.0), **look(16, 20, 6))),
            k(10, P(L=watch_l, R=tap_r(0.3), **look(14, 18, 6))),
            k(13, P(L=watch_l, R=tap_r(0.0), **look(17, 21, 6))),
            k(16, P(L=watch_l, R=tap_r(0.3), **look(14, 18, 6))),
            k(19, P(L=watch_l, R=tap_r(0.0), **look(16, 20, 6))),
            k(24, P(L=watch_l, spine1=(3, 0, 0), spine2=(0, 0, -4), head=(-16, -5, -24))),
            k(28, P(L=watch_l, spine1=(3, 0, 0), spine2=(0, 0, 4), head=(-14, 5, 22))),
            k(32, P(L=watch_l, spine1=(4, 0, 0), spine2=(1, 0, -3), head=(-15, -4, -20))),
            k(37, P(spine1=(8, 0, 0), spine2=(6, 0, 0), head=(2, 0, 0), L=((0.3, -0.5, -0.8), (-0.4, -0.8, -0.2), None, None))),
            (44, P())]


def clip_draw_card_pile():
    """Pile of pain: both hands slap onto the table, haul a heavy stack in, stagger under it, sag."""
    grab = P(loc=(0, -0.12, 0), root=(10, 0, 0), spine1=(34, 0, 0), spine2=(18, 0, 0), neck=(-12, 0, 0), head=(-36, 0, 0),
             arms=both(*wr(62, (0.06, -0.96, 0.26), (-0.06, -0.97, 0.22), (-0.05, -1, 0.0), (0, 0, -1))))
    reach = P(loc=(0, -0.09, 0), root=(9, 0, 0), spine1=(30, 0, 0), spine2=(15, 0, 0), neck=(-10, 0, 0), head=(-30, 0, 0),
              arms=both(*wr(54, (0.10, -0.90, 0.42), (-0.04, -0.93, 0.36), (-0.05, -1, 0.1), (0, 0, -1))))
    strain = P(loc=(0, -0.05, 0), root=(-2, 0, 0), spine1=(8, 0, 0), spine2=(2, 0, 0), neck=(4, 0, 0), head=(6, 0, 0), leg_L=(-34, 0, 0), leg_R=(-34, 0, 0),
               arms=both(*wr(8, (0.16, -0.88, -0.44), (-0.02, -0.99, -0.12), (-0.05, -1, 0.0), (0, 0, -1))))
    def hug(lean, pitch, hd, legs):
        return P(root=(pitch, lean * 0.5, 0), spine1=(pitch, lean, 0), spine2=(pitch * 0.6, lean * 0.6, 0), head=(hd, -lean * 1.2, 0),
                 leg_L=(legs, 0, 0), leg_R=(-legs * 0.5, 0, 0),
                 arms=both((0.34, -0.50, -0.80), (-0.60, -0.66, 0.46), (-0.8, -0.4, 0.45), (-0.3, 0.9, 0.3)))
    sag = P(spine1=(16, 0, 0), spine2=(12, 0, 0), head=(14, 0, 0), shoulder_L=(0, -8, 0), shoulder_R=(0, 8, 0),
            arms=both((0.30, -0.36, -0.88), (-0.25, -0.80, -0.55)))
    return [(0, P()), (3, reach), (7, grab), (11, grab), (16, strain), (21, hug(0, -11, -18, -40)), (26, hug(9, -8, -10, 30)),
            (31, hug(-8, -7, -8, -20)), (36, hug(3, -3, 4, 0)), (41, sag), (48, P())]


def clip_smug():
    """After a +6 or bigger: leans in with the chin on the right fist and the left elbow cocked out, rocking side to
    side like a slow chuckle."""
    def lean(sw):
        return P(root=(4, 0, 0), spine1=(12, 4 + 4 * sw, 10), spine2=(6, 3 + 3 * sw, 6), head=(-12, 15 + 6 * sw, -12),
                 leg_L=(-14 - 10 * sw, 0, 0), leg_R=(18 + 10 * sw, 0, 0),
                 R=((-0.15, -0.75, -0.64), (0.30, -0.35, 0.89), (0.3, -0.2, 0.93), (0.2, 0.95, 0.2)), **akimbo("L"))
    ant = P(spine1=(-3, 0, -6), spine2=(-4, 0, -4), head=(-14, -4, 6), R=((-0.36, -0.3, -0.88), (0.3, -0.7, 0.3), None, None))
    return [(0, P()), (3, ant), (8, lean(1)), (13, lean(-1)), (18, lean(1)), (23, lean(-1)), (28, lean(0.6)),
            (34, P(spine1=(1, 0, 0), spine2=(0, 0, 0), head=(-10, 0, 0))), (40, P())]


def clip_slump_idle():
    """Loop on the collapsed pose: slow breathing, the head lolls, a leg twitches, the limp hand tries a little wave and drops."""
    def k(t):
        f = round(t * 96)
        br = 2.0 * (1 - math.cos(2 * math.pi * 2 * t)) / 2
        kick = {32: 30, 40: -8, 80: 16}.get(f, 0)
        return slump_pose(0.003 * br, 26 + kick, 30 - kick * 0.5, hd=2 * S(t), roll=30 + 4 * S(t, 1, 0.25) - 4, br=br,
                          flag={48: 0.6, 56: 1.0, 64: 1.0, 72: 0.5}.get(f, 0.0), wag={56: 0.22, 64: -0.22}.get(f, 0.0),
                          tw={16: 0.10, 24: -0.06}.get(f, 0.0))
    return keys(96, 8, k)


def clip_slump_idle_far():
    """Loop on the far collapsed pose (9-10 players): breathing, the head lolls, a leg twitches, the hand on the table
    lifts for a weak wave and drops, the hanging arm swings."""
    def k(t):
        f = round(t * 96)
        br = 1.6 * (1 - math.cos(2 * math.pi * 2 * t)) / 2
        kick = {32: 30, 40: -8, 80: 16}.get(f, 0)
        return slump_far_pose(26 + kick, 30 - kick * 0.5, hd=1.5 * S(t), roll=14 + 3 * S(t, 1, 0.25) - 3, br=br,
                              lift={48: 0.4, 56: 0.8, 64: 0.8, 72: 0.3}.get(f, 0.0), wag={56: 0.2, 64: -0.2}.get(f, 0.0),
                              tw={16: 0.10, 24: -0.06}.get(f, 0.0))
    return keys(96, 8, k)


def clip_fist_pump():
    """Eliminated someone: right fist punches the sky, yanks down, then both fists go up with a hop."""
    crouch = P(spine1=(14, 0, 0), spine2=(8, 0, 0), head=(0, 0, 0), arms=both((0.34, -0.3, -0.89), (-0.2, -0.5, 0.84)))
    def one(z):
        return P(loc=(0, 0, z), spine1=(-6, -6, -8), spine2=(-6, -4, -6), head=(-16, 6, 6), leg_L=(-18, 0, 0), leg_R=(-18, 0, 0),
                 R=((-0.26, -0.16, 0.95), (-0.10, -0.12, 0.99), (0, -0.1, 0.99), (0, -1, 0)),
                 L=((0.42, 0.30, -0.86), (-0.10, -0.62, 0.78), (-0.1, -0.3, 0.95), (-1, 0, 0)))
    yank = P(spine1=(16, 0, 0), spine2=(10, 0, 0), head=(4, 0, 0), leg_L=(14, 0, 0), leg_R=(14, 0, 0),
             arms=both((0.40, -0.10, -0.91), (-0.06, -0.55, 0.83), (0, -0.3, 0.95), (-1, 0, 0)))
    def two(z, a, legs):
        return P(loc=(0, 0, z), spine1=(-8, 0, 0), spine2=(-8, 0, 0), head=(-18, 0, 0), leg_L=(legs, 0, 0), leg_R=(legs, 0, 0),
                 arms=both((0.30 + a, -0.12, 0.94), (0.10 + a, -0.12, 0.99), (0.05, -0.1, 0.99), (0, -1, 0)))
    return [(0, P()), (3, crouch), (7, one(0.05)), (10, one(0.03)), (13, yank), (17, two(0.11, 0, -32)), (20, two(0.0, 0.06, 6)),
            (24, two(0.0, 0.0, 0)), (29, two(0.0, 0.03, 0)), (34, crouch), (40, P())]


def clip_sulk():
    """Loser at round end: a huffy breath in, then arms crossed and turned away with the chin tucked; one glance back at
    the table, and away again with the nose up."""
    huff = P(spine1=(-4, 0, 0), spine2=(-6, 0, 0), head=(-18, 0, 0), shoulder_L=(0, 12, 0), shoulder_R=(0, -12, 0),
             arms=both((0.5, -0.2, -0.84), (-0.2, -0.7, -0.2)))
    def sulk(sigh, turn=24, chin=-2, kick=4):
        return P(root=(0, 0, 18), spine1=(10 + sigh, -5, 6), spine2=(7 + sigh, -4, 4), head=(chin + sigh, -9, turn),
                 leg_L=(4, 0, 0), leg_R=(kick, 0, 0), shoulder_L=(0, -6 + sigh, 0), shoulder_R=(0, 6 - sigh, 0),
                 L=((0.22, -0.62, -0.75), (-0.93, -0.32, 0.16), (-0.95, -0.2, 0.2), (0.1, -0.9, 0.3)),
                 R=((-0.22, -0.66, -0.72), (0.95, -0.30, -0.02), (0.95, -0.2, 0.2), (-0.1, -0.9, 0.3)))
    return [(0, P()), (3, huff), (8, sulk(3)), (11, sulk(0)), (20, sulk(-3)), (25, sulk(0, -22, 2)), (28, sulk(0, -22, 2)),
            (32, sulk(-2, 30, -14, -40)), (36, sulk(0, 28, -10)), (41, sulk(2, 26, -6)), (48, P())]


def clip_laugh():
    """Emote: thrown back, belly bouncing, one hand on the belly and one flapping; then folds forward out of breath."""
    def ha(up, flap):
        return P(root=(-6, 0, 0), spine1=(-12 + up * 5, 4, 0), spine2=(-10 + up * 4, 3, 0), neck=(-6, 0, 0), head=(-22 + up * 9, 5, 0),
                 loc=(0, 0, 0.012 * (1 - up)), leg_L=(-30 + 22 * up, 0, 0), leg_R=(-12 - 22 * up, 0, 0),
                 R=((-0.30, -0.42, -0.86), (0.72, -0.62, 0.30), (0.9, -0.3, 0.3), (0, 1, 0.2)),
                 L=((0.58, -0.45, 0.10 + 0.25 * flap), (0.16, -0.36, 0.90 - 0.5 * flap), (0.1, -0.5 * flap - 0.2, 0.9), (0, -1, 0)))
    fold = P(spine1=(22, 0, 0), spine2=(14, 0, 0), head=(10, 0, 0), leg_L=(16, 0, 0), leg_R=(16, 0, 0),
             arms=both((0.30, -0.42, -0.86), (-0.72, -0.62, 0.30), (-0.9, -0.3, 0.3), (0, 1, 0.2)))
    return [(0, P()), (3, ha(1, 0)), (6, ha(0, 1)), (9, ha(1, 0)), (12, ha(0, 1)), (15, ha(1, 0)), (18, ha(0, 1)), (21, ha(1, 0)),
            (24, ha(0, 1)), (27, ha(1, 0)), (33, fold), (37, fold), (44, P())]


def clip_cry():
    """Emote: fists to the eyes, hunched, shoulders hitching with sobs; one big wail upward in the middle."""
    def sob(up, wail=0.0):
        pitch = 10 - 14 * wail
        return P(spine1=(pitch - up * 3, 0, 0), spine2=(pitch * 0.7 - up * 3, 0, 0), neck=(2 - 8 * wail, 0, 0), head=(5 - 25 * wail - up * 3, 0, 0),
                 shoulder_L=(0, 14 * up, 0), shoulder_R=(0, -14 * up, 0), loc=(0, 0, 0.008 * up), leg_L=(10 - 30 * wail, 0, 0), leg_R=(10 - 30 * wail, 0, 0),
                 arms=both((0.50 + 0.2 * wail, -0.80, -0.20 + 0.3 * wail), (-0.52, -0.30, 0.80), (-0.3, -0.2, 0.93), (0.2, 0.95, 0.2)))
    return [(0, P()), (3, sob(1)), (6, sob(0)), (9, sob(1)), (12, sob(0)), (15, sob(1)), (18, sob(0)), (22, sob(1, 1)), (25, sob(0, 1)),
            (28, sob(1, 1)), (31, sob(0, 0.9)), (35, sob(1)), (38, sob(0)), (41, sob(0.6)), (48, P())]


def clip_shock():
    """Emote: a jolt off the seat, arms and legs shot out stiff, a frozen tremble, then a sag back down."""
    def jolt(z, tr, a=0.0):
        return P(loc=(0, 0, z), root=(-5, tr, 0), spine1=(-8, 0, 0), spine2=(-8, 0, 0), neck=(-4, 0, 0), head=(-10, -tr * 1.5, 0),
                 leg_L=(-62, 0, 0), leg_R=(-62, 0, 0), shoulder_L=(0, 14, 0), shoulder_R=(0, -14, 0),
                 arms=both((0.72, -0.20, -0.66 + a), (0.76, -0.30, -0.57 + a), (0.7, -0.4, -0.5 + a), (0, -1, 0)))
    sag = P(spine1=(12, 0, 0), spine2=(8, 0, 0), head=(6, 0, 0), leg_L=(8, 0, 0), leg_R=(8, 0, 0))
    return [(0, P()), (3, jolt(0.09, 0, 0.25)), (6, jolt(0.02, 0)), (8, jolt(0.02, 2)), (10, jolt(0.02, -2)), (12, jolt(0.02, 2)),
            (14, jolt(0.02, -2)), (16, jolt(0.02, 2)), (18, jolt(0.02, -2)), (20, jolt(0.02, 0)), (26, sag), (30, sag), (36, P())]


def clip_angry():
    """Emote: a huffy tantrum - fists shaken at the sky in turn, feet drumming, then arms thrown down with the chin up.
    Nothing is aimed at anyone and nothing touches the table."""
    hunch = P(spine1=(14, 0, 0), spine2=(10, 0, 0), head=(6, 0, 0), shoulder_L=(0, 10, 0), shoulder_R=(0, -10, 0),
              arms=both((0.20, -0.80, -0.56), (-0.20, -0.45, 0.87)))
    def shake(s):                                         # s = +1: left fist high, -1: right fist high
        lz, rz = 0.14 * s, -0.14 * s
        return P(root=(-3, 0, 5 * s), spine1=(-4, 3 * s, 4 * s), spine2=(-5, 0, 0), head=(-14, 0, -12 * s), loc=(0, 0, 0.012 + 0.008 * s),
                 leg_L=(-44 if s > 0 else 12, 0, 0), leg_R=(12 if s > 0 else -44, 0, 0),
                 L=((0.34, -0.20, 0.80 + lz), (-0.04, -0.26, 0.96), (0, -0.2, 0.98), (-1, 0, 0)),
                 R=((-0.34, -0.20, 0.80 + rz), (0.04, -0.26, 0.96), (0, -0.2, 0.98), (1, 0, 0)))
    down = P(spine1=(8, 0, 0), spine2=(4, 0, 0), head=(-4, 0, 0), arms=both((0.30, -0.80, -0.20), (0.20, -0.70, -0.68)))   # fists come down in front
    hmph = P(spine1=(-5, 0, 0), spine2=(-7, 0, 0), neck=(-4, 0, 0), head=(-20, 0, 14), shoulder_L=(0, 10, 0), shoulder_R=(0, -10, 0),
             leg_L=(6, 0, 0), leg_R=(6, 0, 0), arms=both((0.50, 0.22, -0.84), (0.42, 0.10, -0.90), (0.4, 0, -0.92), (-0.9, 0, -0.4)))
    return [(0, P()), (3, hunch), (7, shake(1)), (10, shake(-1)), (13, shake(1)), (16, shake(-1)), (19, shake(1)), (22, shake(-1)),
            (25, shake(1)), (27, down), (30, hmph), (37, hmph), (44, P())]


def clip_taunt_wave():
    """Emote: a cheeky bye-bye - right hand wagging beside the head, head wagging the other way, left hand on the hip."""
    def wave(s, bob=0.0):                                 # s = -1..1: forearm swings out / in
        return P(spine1=(1, -7, -6), spine2=(0, -5, -4), head=(-11 + bob, -9 * s - 3, 6), loc=(0, 0, 0.006 * bob),
                 leg_L=(14 * s, 0, 0), leg_R=(-14 * s, 0, 0),
                 R=((-0.45, -0.62, 0.30), (0.02 - 0.36 * s, -0.22, 0.93), (0.02 - 0.45 * s, -0.2, 0.9), (0, -1, 0)), **akimbo("L"))
    dip = P(spine1=(8, 0, 0), spine2=(5, 4, 0), head=(-3, 0, 0), R=((-0.6, -0.4, -0.6), (-0.2, -0.6, 0.5), None, None))
    return [(0, P()), (3, dip), (7, wave(1)), (10, wave(-1, 2)), (13, wave(1)), (16, wave(-1, 2)), (19, wave(1)), (22, wave(-1, 2)),
            (25, wave(1)), (28, wave(-1, 2)), (31, wave(1)), (37, dip), (44, P())]


def clip_thumbs_up():
    """Emote: right fist pushed up beside the face with the thumb on top (wrist rolled, palm inward), two little pumps,
    head tilted toward it, left hand on the hip."""
    def thumb(ext, lean, tilt=-10):
        return P(root=(lean * 0.3, 0, 0), spine1=(5 + lean, -4, 8), spine2=(3 + lean * 0.5, -3, 6), head=(-10 - lean * 0.5, tilt, -8),
                 leg_L=(-10, 0, 0), leg_R=(-10 - 20 * ext, 0, 0),
                 R=((-0.55, -0.60 - ext, 0.0 + ext), (-0.20, -0.55 - ext, 0.80), (-0.1, -0.7, 0.7), (0.98, -0.07, 0.07)), **akimbo("L"))
    cock = P(spine1=(1, 0, -8), spine2=(0, 0, -8), head=(-9, 0, 8), R=((-0.5, 0.2, -0.84), (0.1, -0.5, 0.86), (0, -0.3, 0.95), (1, 0, 0)))
    return [(0, P()), (3, cock), (7, thumb(0.3, 8)), (10, thumb(0, 4)), (16, thumb(0, 4)), (19, thumb(0.3, 8, -14)), (22, thumb(0, 4, -12)),
            (28, thumb(0, 4, -12)), (33, P(spine1=(3, 0, 0), spine2=(1, 0, 0), head=(-8, 0, 0))), (40, P())]


CLIPS_DEF = {"idle": clip_idle, "play_card": clip_play_card, "draw_card": clip_draw_card, "recoil": clip_recoil,
             "collapse": clip_collapse, "shout": clip_shout, "win": clip_win, "clap": clip_clap,
             "idle_b": clip_idle_b, "fidget": clip_fidget, "draw_card_pile": clip_draw_card_pile, "smug": clip_smug,
             "slump_idle": clip_slump_idle, "fist_pump": clip_fist_pump, "sulk": clip_sulk,
             "laugh": clip_laugh, "cry": clip_cry, "shock": clip_shock, "angry": clip_angry,
             "taunt_wave": clip_taunt_wave, "thumbs_up": clip_thumbs_up,
             "collapse_far": clip_collapse_far, "slump_idle_far": clip_slump_idle_far}
assert list(CLIPS_DEF) == CLIPS, (list(CLIPS_DEF), CLIPS)
LOOPS = ["idle", "idle_b", "slump_idle", "slump_idle_far"]   # loopable (first key == last key); the only clips allowed over 2 s
# clip -> the clip whose last frame it must start / end on (every other clip: the idle base pose)
COLLAPSED_START = {"slump_idle": "collapse", "slump_idle_far": "collapse_far"}
COLLAPSED_END = {"collapse": "collapse", "slump_idle": "collapse", "collapse_far": "collapse_far", "slump_idle_far": "collapse_far"}
NO_ROOT_LIFT = ["collapse_far", "slump_idle_far"]        # the root may slide forward but never rise (hips stay on the stool)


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


HAND_R, ELBOW_R, HEAD_HALF_W = 0.085, 0.057, 0.25         # body radii used for the lateral extent (avatar_build proportions)


def measure(rig, acts):
    """Per-clip reach from the bones, in avatar units (metres at scale 1) from the seat centre; table top is z = 0.75.
    hand / head: [furthest forward, height there, frame]; root: forward slide; root_up: lift;
    lateral: furthest sideways from the seat centre line, joint centre + body radius (hand, elbow, head, max);
    hand_top: highest hand centre; start_err / end_err: largest bone-quaternion or root-location difference between
    the first / last frame and the pose the clip must start / end on (idle base pose, or the collapsed pose)."""
    def snap():
        bpy.context.view_layer.update()
        return {pb.name: (pb.rotation_quaternion.copy(), pb.location.copy()) for pb in rig.pose.bones}
    def err(a, b):
        return max(min((a[n][0] - b[n][0]).magnitude, (a[n][0] + b[n][0]).magnitude) + (a[n][1] - b[n][1]).length for n in a)
    ref = {}
    for key, clip, f in [("base", "idle", 0)] + [(c, c, clip_length(c)) for c in sorted(set(COLLAPSED_END.values()))]:
        use_action(rig, acts[clip]); bpy.context.scene.frame_set(f); ref[key] = snap()
    reach = {}
    for name, act in acts.items():
        use_action(rig, act); L = clip_length(name)
        best = {"hand": (0, 0, 0), "head": (0, 0, 0), "root": 0.0, "root_up": 0.0, "hand_top": 0.0,
                "lateral": {"hand": 0.0, "elbow": 0.0, "head": 0.0}}
        for f in range(L + 1):
            bpy.context.scene.frame_set(f); bpy.context.view_layer.update()
            lat = best["lateral"]
            for side in "LR":
                pb = rig.pose.bones[f"hand.{side}"]; c = (pb.head + pb.tail) / 2
                if -c.y > best["hand"][0]:
                    best["hand"] = (round(-c.y, 3), round(c.z, 3), f)
                best["hand_top"] = max(best["hand_top"], round(c.z, 3))
                lat["hand"] = max(lat["hand"], round(abs(c.x) + HAND_R, 3))
                lat["elbow"] = max(lat["elbow"], round(abs(rig.pose.bones[f"forearm.{side}"].head.x) + ELBOW_R, 3))
            hb = rig.pose.bones["head"]; c = hb.head + (hb.tail - hb.head) * 0.5
            if -c.y > best["head"][0]:
                best["head"] = (round(-c.y, 3), round(c.z, 3), f)
            lat["head"] = max(lat["head"], round(abs(c.x) + HEAD_HALF_W, 3))
            rb = rig.pose.bones["root"]
            best["root"] = max(best["root"], round(-(rb.head.y), 3)); best["root_up"] = max(best["root_up"], round(rb.head.z - 0.5, 3))
            if f == 0:
                best["start_err"] = round(err(snap(), ref[COLLAPSED_START.get(name, "base")]), 5)
            if f == L:
                best["end_err"] = round(err(snap(), ref[COLLAPSED_END.get(name, "base")]), 5)
        best["lateral"]["max"] = max(best["lateral"].values())
        best["frames"] = L; best["seconds"] = round(L / 24, 3); best["loop"] = name in LOOPS
        reach[name] = best; print("REACH", name, best)
    return reach


def main():
    ab.reset()
    rig = ab.build_rig()
    acts = make_actions(rig)
    ad = rig.animation_data
    import json
    reach = measure(rig, acts)
    (AV_SRC / "reach.json").write_text(json.dumps(reach, indent=1))
    bad = [n for n, r in reach.items() if r["start_err"] > 1e-4 or r["end_err"] > 1e-4 or (r["seconds"] > 2.0 and n not in LOOPS)
           or (n in NO_ROOT_LIFT and (r["root_up"] > 1e-5 or r["root"] > SLUMP_FWD + 1e-5))]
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
    if bad:
        raise SystemExit(f"POSE / LENGTH CHECK FAILED: {bad}")
    print("POSE CHECK ok:", len(reach), "clips")


if __name__ == "__main__":
    main()
