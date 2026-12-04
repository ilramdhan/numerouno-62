"""Avatar clearance check (M4-E1-S04): every clip, as skinned geometry, against the table and the neighbouring seats
at every seat count 2-10. Runs after avatar_anim.py:
    blender -b -P scripts/avatar_reach.py        -> avatars/src/clearance.json  (+ a printed table)
Seats are the game's: `seat_anchors` is a port of `seatAnchors` in src/client/scene/layout.ts (same constants).
When avatars/src/seats_game.json exists (seatAnchors(2..10) dumped from layout.ts with node) the port is compared to it. Observations only: this script prints numbers, it does not pass or fail anything.

Measures, in world metres (the game's units, avatar scale applied):
  table_pen        deepest point of the avatar inside the table slab (top 0.75 felt / 0.758 rim, underside 0.665)
  neighbour_margin smallest distance from any point of the avatar to the line half-way between its seat's centre line
                   and the next seat's (negative = it is on the neighbour's side). Two neighbours that both stay
                   positive can never touch, whatever each is playing. Measured on the body + tops (what a clip
                   controls); neighbour_margin_with_hair adds every hair mesh, neighbour_margin_by_hair lists each hair
                   mesh on its own (hair vertices only), as does local.lateral_by_hair.
  rest (collapse end, slump_idle): gap between the table top and the lowest head / hand point over the table
                   (positive = floating, negative = sunk), and how far past the table edge the head centre is.
  rest_seats       the same clips, every seat: chin (front-bottom patch of the head) height vs the table top, distance
                   from the table edge to the nearest head point (negative = the head overhangs the table), penetration
                   at rest and over the whole clip, chest clearance to the edge (min over the clip), pelvis bottom vs
                   the stool top and vs the idle pose (does the seat lift?), and how much of the pelvis is over the
                   flat stool seat front-to-back, next to the same number for the idle pose.
AV_CROWD_LIFT / AV_CROWD_PUSH (metres) try a seat fix for the scaled seats (9-10 players): lift the avatar / move it
toward the table."""
import bpy, sys, os, math, json
import numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar_common import *
import avatar_build as ab
import avatar_anim as aa

# ---- src/client/scene/layout.ts (WARUNG_TUNING), ported
SEAT_OVAL = (2.9, 2.2); CROWDED_SCALE = 0.85
TABLE_A, TABLE_B, TABLE_Y = 2.2, 1.5, 0.75
HOURS = {2: [12], 3: [10, 2], 4: [10, 12, 2], 5: [9, 10, 2, 3], 6: [9, 10, 12, 2, 3]}
# ---- scripts/env_build.py build_table: rim lip and slab
RIM_Y, RIM_W, SLAB_BOTTOM = TABLE_Y + 0.008, 0.08, 0.665
STOOL_TOP, STOOL_HALF = 0.45, 0.156                        # env/src/stool.glb: seat top height, half size of the flat seat (not scaled by the game)
LIFT = float(os.environ.get("AV_CROWD_LIFT", "0")); PUSH = float(os.environ.get("AV_CROWD_PUSH", "0"))


def anchor_at(phi_deg, scale):
    phi = math.radians(phi_deg)
    x, z = math.sin(phi) * SEAT_OVAL[0], math.cos(phi) * SEAT_OVAL[1]
    return {"x": x, "z": z, "yaw": math.atan2(-x, -z), "scale": scale}


def seat_anchors(players):
    scale = CROWDED_SCALE if players >= 9 else 1
    if players in HOURS:
        opp = [anchor_at((6 - h) * 30, scale) for h in HOURS[players]]
    else:
        c = players - 1
        opp = [anchor_at(180 - (i - (c - 1) / 2) * 26, scale) for i in range(c)]
    return [anchor_at(0, 1)] + opp


def edge_distance(a):
    """Seat centre -> table edge along the seat's facing direction (world metres)."""
    r = math.hypot(a["x"], a["z"])
    return r * (1 - 1 / math.sqrt((a["x"] / TABLE_A) ** 2 + (a["z"] / TABLE_B) ** 2))


def to_world(P, a):
    """Avatar-local Blender points (x left, y back, z up) -> game world (x, y up, z) for seat `a`."""
    s = a["scale"]; c, sn = math.cos(a["yaw"]), math.sin(a["yaw"])
    lx, ly, lz = P[..., 0] * s, P[..., 2] * s, -P[..., 1] * s
    push = PUSH if s != 1 else 0.0
    return np.stack([a["x"] + lx * c + (lz + push) * sn, ly + (LIFT if s != 1 else 0.0), a["z"] - lx * sn + (lz + push) * c], axis=-1)


def table_depth(W):
    """Per point: depth inside the table slab (0 outside), and the inward distance from the edge (< 0 outside)."""
    x, y, z = W[..., 0], W[..., 1], W[..., 2]
    F = (x / TABLE_A) ** 2 + (z / TABLE_B) ** 2 - 1
    g = np.sqrt((2 * x / TABLE_A ** 2) ** 2 + (2 * z / TABLE_B ** 2) ** 2) + 1e-9
    d = -F / g                                              # first-order distance inside the ellipse
    top = np.where(d < RIM_W, RIM_Y, TABLE_Y)
    pen = np.minimum(np.minimum(top - y, y - SLAB_BOTTOM), d)
    return np.where((d > 0) & (y < top) & (y > SLAB_BOTTOM), pen, 0.0), d, top


def main():
    ab.reset()
    rig = ab.build_rig()
    parts, obs, src, restp = [], [], [], []
    for asset in ["base_body"] + [f"hair_{k}" for k in HAIR_KINDS] + [f"top_{k}" for k in TOP_KINDS]:
        try:
            mb = ab.build_mb(asset)
        except Exception as e:                              # a mesh that is being reworked does not stop the check
            print("SKIP", asset, e); continue
        obs.append(ab.to_object(asset, mb, rig, []))
        parts += [max(w, key=w.get) for w in mb.w]; src += [asset] * len(mb.w); restp += [tuple(v) for v in mb.v]
    parts = np.array(parts); src = np.array(src)
    body = ~np.char.startswith(src, "hair_")                 # body + tops: what the clips control; hair is reported apart
    head = np.isin(parts, ["head", "face"]); hand = np.isin(parts, ["hand.L", "hand.R"])
    restp = np.array(restp); isbody = src == "base_body"
    chin = isbody & head & (restp[:, 1] < -0.10) & (restp[:, 2] < 1.02)          # front-bottom patch of the head
    torso = body & np.isin(parts, ["spine1", "spine2", "neck", "shoulder.L", "shoulder.R"])
    pelvis = isbody & (parts == "root") & (restp[:, 1] > -0.17)                  # shorts + lowest torso ring, without the thighs
    hair_mask = {k: src == f"hair_{k}" for k in HAIR_KINDS if (src == f"hair_{k}").any()}      # per hair mesh (finish / QA step: which hair is the wide one)
    acts = aa.make_actions(rig)
    cloud, headc = {}, {}
    for clip, act in acts.items():
        aa.use_action(rig, act); fr = []; hc = []
        for f in range(aa.clip_length(clip) + 1):
            bpy.context.scene.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
            co = []
            for ob in obs:
                me = ob.evaluated_get(dg).data; a = np.empty(len(me.vertices) * 3, dtype=np.float32)
                me.vertices.foreach_get("co", a); co.append(a.reshape(-1, 3))
            fr.append(np.concatenate(co))
            hb = rig.pose.bones["head"]; hc.append(tuple(hb.head + (hb.tail - hb.head) * 0.5))
        cloud[clip] = np.stack(fr); headc[clip] = np.array(hc, dtype=np.float32)
    out = {"meta": {"units": "world metres", "crowd_lift": LIFT, "crowd_push": PUSH, "verts": int(len(parts)),
                    "meshes": [o.name for o in obs]}, "seats": {}, "local": {}, "clips": {c: {} for c in CLIPS}}
    for clip in CLIPS:                                       # avatar-local mesh extents (scale 1)
        Call = cloud[clip]; C = Call[:, body]; i = np.unravel_index(np.abs(C[..., 0]).argmax(), C.shape[:2])
        out["local"][clip] = {"lateral": round(float(np.abs(C[..., 0]).max()), 3), "lateral_part": str(parts[body][i[1]]), "lateral_frame": int(i[0]),
                              "lateral_with_hair": round(float(np.abs(Call[..., 0]).max()), 3),
                              "lateral_by_hair": {k: round(float(np.abs(Call[:, m, 0]).max()), 3) for k, m in hair_mask.items()},
                              "forward": round(float(-C[..., 1].min()), 3), "back": round(float(C[..., 1].max()), 3), "top": round(float(C[..., 2].max()), 3)}
    for n in range(2, 11):
        A = seat_anchors(n)
        info = []
        for i, a in enumerate(A):
            nb = [math.hypot(a["x"] - A[j]["x"], a["z"] - A[j]["z"]) for j in (i - 1, i + 1) if 1 <= j < n and i >= 1]
            e = edge_distance(a)
            info.append({"x": round(a["x"], 3), "z": round(a["z"], 3), "yaw_deg": round(math.degrees(a["yaw"]), 1), "scale": a["scale"],
                         "edge": round(e, 3), "edge_local": round(e / a["scale"], 3), "table_local": round(TABLE_Y / a["scale"], 3),
                         "neighbour": round(min(nb), 3) if nb else None})
        out["seats"][n] = info
        for clip in CLIPS:
            C = cloud[clip]; pen = (0.0, 0, 0, ""); mar = (9.0, 0, 0, ""); marh = 9.0; rest = None; seated = []
            mark = {k: 9.0 for k in hair_mask}
            for i in range(1, n):                            # seat 0 is the local player: no avatar
                W = to_world(C, A[i])
                d, inside, top = table_depth(W)
                k = np.unravel_index(d.argmax(), d.shape)
                if d[k] > pen[0]:
                    pen = (round(float(d[k]), 3), i, int(k[0]), str(parts[k[1]]))
                u = np.array([A[i]["x"], A[i]["z"]]); u /= np.linalg.norm(u)
                for j in (i - 1, i + 1):
                    if not 1 <= j < n:
                        continue
                    v = np.array([A[j]["x"], A[j]["z"]]); v /= np.linalg.norm(v)
                    b = (u + v) / np.linalg.norm(u + v)
                    sd = b[0] * W[..., 2] - b[1] * W[..., 0]             # signed distance to the bisector through the table centre
                    if b[0] * A[i]["z"] - b[1] * A[i]["x"] < 0:
                        sd = -sd
                    marh = min(marh, round(float(sd.min()), 3))
                    for k, m in hair_mask.items():
                        mark[k] = min(mark[k], round(float(sd[:, m].min()), 3))
                    sd = sd[:, body]
                    k = np.unravel_index(sd.argmin(), sd.shape)
                    if sd[k] < mar[0]:
                        mar = (round(float(sd[k]), 3), i, int(k[0]), str(parts[body][k[1]]))
                if clip in aa.COLLAPSED_END:
                    last = W[-1]; dl, ins, tp = d[-1], inside[-1], top[-1]
                    a = A[i]; face_dir = np.array([math.sin(a["yaw"]), math.cos(a["yaw"])])
                    def fwd(Wp):                             # distance toward the table from the seat centre
                        return (Wp[..., 0] - a["x"]) * face_dir[0] + (Wp[..., 2] - a["z"]) * face_dir[1]
                    idle0 = to_world(cloud["idle"][0], a)
                    pf = fwd(last[pelvis]); kf = np.unravel_index(d.argmax(), d.shape)
                    on = max(0.0, min(float(pf.max()), STOOL_HALF) - max(float(pf.min()), -STOOL_HALF))
                    seated.append({
                        "seat": i, "scale": a["scale"], "edge": round(edge_distance(a), 3),
                        "chin_vs_table_top": round(float(last[chin, 1].min() - RIM_Y), 3),
                        "head_to_edge": round(float(-ins[head & body].max()), 3),
                        "head_over_table_gap": (lambda m: round(float((last[m, 1] - tp[m]).min()), 3) if m.any() else None)(head & body & (ins > 0)),
                        "hand_over_table_gap": (lambda m: round(float((last[m, 1] - tp[m]).min()), 3) if m.any() else None)(hand & (ins > 0)),
                        "pen_end": round(float(dl.max()), 3), "pen_end_part": str(parts[dl.argmax()]),
                        "pen_clip": round(float(d[kf]), 3), "pen_clip_part": str(parts[kf[1]]), "pen_clip_frame": int(kf[0]),
                        "chest_to_edge": round(float(-inside[:, torso].max()), 3),
                        "pelvis_bottom_vs_stool_top": round(float(last[pelvis, 1].min() - STOOL_TOP), 3),
                        "pelvis_bottom_vs_idle": round(float(last[pelvis, 1].min() - idle0[pelvis, 1].min()), 3),
                        "pelvis_highest_bottom_vs_idle": round(float(W[:, pelvis, 1].min(axis=1).max() - idle0[pelvis, 1].min()), 3),
                        "pelvis_span_fwd": [round(float(pf.min()), 3), round(float(pf.max()), 3)],
                        "pelvis_on_seat": round(on, 3), "pelvis_on_seat_idle": round(max(0.0, min(float(fwd(idle0[pelvis]).max()), STOOL_HALF) - max(float(fwd(idle0[pelvis]).min()), -STOOL_HALF)), 3)})
                    def gap(mask):
                        m = mask & (ins > 0)
                        return round(float((last[m, 1] - tp[m]).min()), 3) if m.any() else None
                    hw = to_world(headc[clip][-1][None], A[i])[0]
                    _, hin, _ = table_depth(hw[None])
                    r = {"seat": i, "head_gap": gap(head), "hand_gap": gap(hand), "head_centre_past_edge": round(float(hin[0]), 3),
                         "end_pen": round(float(dl.max()), 3), "end_pen_part": str(parts[dl.argmax()])}
                    if rest is None or r["end_pen"] > rest["end_pen"]:
                        rest = r
            row = {"table_pen": pen[0], "table_pen_at": {"seat": pen[1], "frame": pen[2], "part": pen[3]},
                   "neighbour_margin": mar[0] if mar[0] < 9 else None, "neighbour_margin_with_hair": marh if marh < 9 else None,
                   "neighbour_margin_by_hair": {k: (v if v < 9 else None) for k, v in mark.items()}, "neighbour_at": {"seat": mar[1], "frame": mar[2], "part": mar[3]}}
            if rest:
                row["rest_worst_seat"] = rest; row["rest_seats"] = seated
            out["clips"][clip][n] = row
    suffix = "" if not (LIFT or PUSH) else f"_lift{LIFT:g}_push{PUSH:g}"
    (AV_SRC / f"clearance{suffix}.json").write_text(json.dumps(out, indent=1))
    ref = AV_SRC / "seats_game.json"
    if ref.exists():
        G = json.loads(ref.read_text()); worst = 0.0
        for n in range(2, 11):
            for a, g in zip(seat_anchors(n), G[str(n)]):
                worst = max(worst, *(abs(a[k] - g[k]) for k in ("x", "z", "yaw", "scale")))
        print(f"SEATS port vs layout.ts (node dump): max difference {worst:.2e}")
    print("SEATS  n: scale | edge distance world (local) min..max | nearest neighbour")
    for n, info in out["seats"].items():
        opp = info[1:]
        print(f"  {n:2d}: {opp[0]['scale']:.2f} | {min(o['edge'] for o in opp):.3f}..{max(o['edge'] for o in opp):.3f} "
              f"({min(o['edge_local'] for o in opp):.3f}..{max(o['edge_local'] for o in opp):.3f}) | "
              f"{min([o['neighbour'] for o in opp if o['neighbour']] or [0]):.3f}")
    print("CLIP                table_pen max by n=2..10 (cm) | neighbour margin min by n=2..10 (cm)")
    for clip in CLIPS:
        R = out["clips"][clip]
        print(f"  {clip:15s} " + " ".join(f"{R[n]['table_pen'] * 100:4.1f}" for n in range(2, 11)) + " | "
              + " ".join("   -" if R[n]["neighbour_margin"] is None else f"{R[n]['neighbour_margin'] * 100:4.0f}" for n in range(2, 11))
              + f" | lat {out['local'][clip]['lateral']:.2f} {out['local'][clip]['lateral_part']}")
    for clip in aa.COLLAPSED_END:
        for n in range(2, 11):
            print("REST", clip, n, out["clips"][clip][n]["rest_worst_seat"], out["clips"][clip][n]["table_pen_at"])
    keys = ["chin_vs_table_top", "head_to_edge", "head_over_table_gap", "hand_over_table_gap", "pen_end", "pen_clip", "chest_to_edge",
            "pelvis_bottom_vs_stool_top", "pelvis_bottom_vs_idle", "pelvis_highest_bottom_vs_idle", "pelvis_on_seat", "pelvis_on_seat_idle"]
    print("SEATED (collapsed clips, every seat; cm; min..max over the seats): " + " | ".join(keys))
    for clip in aa.COLLAPSED_END:
        for n in (8, 9, 10):
            S = out["clips"][clip][n]["rest_seats"]
            def rng(k):
                v = [x[k] for x in S if x[k] is not None]
                return "-" if not v else f"{min(v) * 100:.1f}..{max(v) * 100:.1f}"
            print(f"SEATED {clip:15s} {n:2d}p " + " | ".join(rng(k) for k in keys)
                  + f" | margin {out['clips'][clip][n]['neighbour_margin'] * 100:.0f}")


if __name__ == "__main__":
    main()
