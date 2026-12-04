"""Avatar reaction table (M4-E1-S04): which clip + face (+ prop, chain) answers which game event.
    .venv/bin/python -I scripts/avatar_reactions.py        -> avatars/reactions.json
Runs after avatar_anim.py (reads avatars/src/reach.json for clip lengths and loop flags). Fails when a reaction names
a clip that is not in CLIPS, a face that is not in FACES, or a `then` that is not a reaction key.
The table is data for src/client/scene/avatars.ts, which today hardcodes a REACT table and a BIG_DRAW constant."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar_common import *

VERSION = 1
EMOTES = ["laugh", "cry", "shock", "angry", "taunt_wave", "thumbs_up"]      # the emote wheel, in wheel order
IDLES = ["idle", "idle_b"]
# Draw-count lines. bigDraw is the value the game already uses (avatars.ts BIG_DRAW, motion `bigDraw.recoilCount`).
# crowdedScaleBelow: a seat whose anchor scale (layout.ts SeatAnchor.scale) is below this uses a row's `crowded` override.
# layout.ts gives the opponents' seats scale 0.85 at 9 and 10 players (seat.crowdedScale) and 1 otherwise; the local
# seat is always 1. The line is on the scale, not the player count, because the reason is geometric: a scaled avatar
# sees the table 13 cm farther and 13 cm higher.
THRESHOLDS = {"drawPile": 3, "bigDraw": 6, "crowdedScaleBelow": 1.0}

# design/assets/avatars.md section 3, one row per event, plus the plain play / draw rows the game already handles.
REACTIONS = {
    # a card leaves the hand
    "play_card": {"clip": "play_card", "face": "grin"},
    # played card adds 6 or more to the stack: the lean-in, queued behind the play_card slam
    "big_draw_played": {"clip": "smug", "face": "smug", "queue": True},
    # draws: 1-2 cards / drawPile..bigDraw-1 cards / bigDraw and up
    "draw_card": {"clip": "draw_card", "face": "neutral"},
    "draw_card_pile": {"clip": "draw_card_pile", "face": "shock", "settleFace": "sweat", "settleAt": 0.65},
    "big_draw_received": {"clip": "recoil", "face": "shock", "settleFace": "sweat", "settleAt": 0.5},
    # hand reaches 25: collapse, held on its last frame, then the slump loop until the round ends
    # `crowded`: the same beat authored for the 0.85-scale seats (hips on the stool, no root lift)
    "mercy_eliminated": {"clip": "collapse", "face": "dizzy", "prop": "speech_ampun", "hold": True, "then": "slump",
                         "crowded": {"clip": "collapse_far"}},
    "slump": {"clip": "slump_idle", "face": "dizzy", "loop": True, "crowded": {"clip": "slump_idle_far"}},
    # the player whose card eliminated someone
    "eliminator": {"clip": "fist_pump", "face": "laugh"},
    # MERCY call on the last card
    "mercy_call": {"clip": "shout", "face": "shout"},
    # round end: winner, and every other player still seated picks one at random
    "win": {"clip": "win", "face": "laugh", "prop": "confetti"},
    "lose": {"choice": [{"clip": "clap", "face": "grin", "weight": 1}, {"clip": "sulk", "face": "sulk", "weight": 1}]},
    # turn timer low (the local seat has no avatar; bots and remote players)
    "timer_low": {"clip": "fidget", "face": "sweat"},
    # emote wheel
    "emote_laugh": {"clip": "laugh", "face": "laugh"},
    "emote_cry": {"clip": "cry", "face": "cry"},
    "emote_shock": {"clip": "shock", "face": "shock"},
    "emote_angry": {"clip": "angry", "face": "angry"},
    "emote_taunt_wave": {"clip": "taunt_wave", "face": "wink"},
    "emote_thumbs_up": {"clip": "thumbs_up", "face": "grin"},
}
# far clip -> (the clip it replaces, the seat scale it is authored for). Poses: avatar_anim.py COLLAPSED_START / COLLAPSED_END.
VARIANT_OF = {"collapse_far": ("collapse", 0.85), "slump_idle_far": ("slump_idle", 0.85)}
COLLAPSED_START = ["slump_idle", "slump_idle_far"]
COLLAPSED_END = ["collapse", "slump_idle", "collapse_far", "slump_idle_far"]
# `at` = seconds into the reaction's clip.
PROPS = {
    "speech_ampun": {"kind": "speech_burst", "text": "AMPUN!", "at": 0.79, "anchor": "head",
                     "note": "white burst; 0.79 s is the frame the chin lands on the table (collapse frame 19)"},
    "confetti": {"kind": "vfx", "at": 0.42, "anchor": "above_head",
                 "note": "optional; 0.42 s is the top of the first hop (win frame 10)"},
}
FIELDS = {
    "clip": "clip name in anims.glb",
    "face": "face id in faces_atlas.json, shown from the start of the clip; back to neutral when the avatar returns to idle",
    "settleFace / settleAt": "optional: switch to this face at settleAt seconds (the recovery part of the clip)",
    "prop": "optional key into `props` (speech burst, VFX)",
    "hold": "optional, true: clamp on the last frame (the clip does not end on the idle pose)",
    "loop": "optional, true: loop until replaced",
    "then": "optional reaction key to start when this clip ends (collapse -> slump shares its end pose: cross-fade 0 is fine)",
    "queue": "optional, true: start when the one-shot now playing on this avatar ends, instead of cutting it",
    "choice": "instead of clip/face: a list of {clip, face, weight}; pick one at random per avatar",
    "crowded": "optional object of field overrides (today only `clip`) used instead of the row's own when the avatar's seat scale is "
               "below thresholds.crowdedScaleBelow; every field it does not name (face, prop, hold, loop, then) is the row's. "
               "A `then` row applies its own `crowded` the same way, so mercy_eliminated -> slump stays a matched pair",
}
NOTES = [
    "Draw rows: count >= thresholds.bigDraw -> big_draw_received; count >= thresholds.drawPile -> draw_card_pile; else draw_card.",
    "big_draw_played: the played card adds thresholds.bigDraw or more to the stack. play_card still plays first.",
    "An eliminated avatar ignores every later reaction (stays in slump) until the next round.",
    "idles: play `idle` by default and cross-fade to another entry now and then; all idles start and end on the same pose.",
    "Every clip but collapse and slump_idle starts and ends on the idle base pose (frame 0 of idle).",
    "Clips with rootMotion move the root bone (seat slide / half-stand); they return to the seat unless endsOn is collapsed.",
    "collapse_far / slump_idle_far are collapse / slump_idle for the 0.85-scale seats (clips.<name>.variantOf, seatScale): same length and "
    "beats, they start / end like their originals but on their own collapsed pose, so pair collapse_far only with slump_idle_far. "
    "They need no seat offset: play them with the avatar on its seat anchor (no forward / up nudge).",
]


def entries(r):
    return r["choice"] if "choice" in r else [r]


def build():
    reach_path = AV_SRC / "reach.json"
    if not reach_path.exists():
        raise SystemExit("avatars/src/reach.json is missing: run `blender -b -P scripts/avatar_anim.py` first")
    reach = json.loads(reach_path.read_text())
    err = []
    used = set(IDLES)
    for key, r in REACTIONS.items():
        for e in entries(r):
            if e.get("clip") not in CLIPS:
                err.append(f"{key}: clip {e.get('clip')!r} is not in CLIPS")
            for f in ("face", "settleFace"):
                if (f in e or f == "face") and e.get(f) not in FACES:
                    err.append(f"{key}: {f} {e.get(f)!r} is not in FACES")
            used.add(e.get("clip"))
        if "crowded" in r:
            c = r["crowded"]
            if "choice" in r or not isinstance(c, dict) or not c or set(c) - {"clip", "face", "settleFace", "then"}:
                err.append(f"{key}: crowded must be an object overriding clip / face / settleFace / then on a plain row")
            else:
                if "clip" in c and c["clip"] not in CLIPS:
                    err.append(f"{key}: crowded clip {c['clip']!r} is not in CLIPS")
                for f in ("face", "settleFace"):
                    if f in c and c[f] not in FACES:
                        err.append(f"{key}: crowded {f} {c[f]!r} is not in FACES")
                if "then" in c and c["then"] not in REACTIONS:
                    err.append(f"{key}: crowded then {c['then']!r} is not a reaction key")
                if "clip" in c:
                    used.add(c["clip"])
                    if VARIANT_OF.get(c["clip"], (None,))[0] != r["clip"]:
                        err.append(f"{key}: crowded clip {c['clip']!r} is not the far variant of {r['clip']!r}")
                    a, b = reach.get(r["clip"]), reach.get(c["clip"])
                    if a and b and (a["frames"] != b["frames"] or a["loop"] != b["loop"]):
                        err.append(f"{key}: crowded clip {c['clip']!r} differs from {r['clip']!r} in length or loop flag")
                    if b and b["root_up"] > 1e-5:
                        err.append(f"{key}: crowded clip {c['clip']!r} lifts the root ({b['root_up']} m); hips must stay on the stool")
        if "then" in r and r["then"] not in REACTIONS:
            err.append(f"{key}: then {r['then']!r} is not a reaction key")
        if "prop" in r and r["prop"] not in PROPS:
            err.append(f"{key}: prop {r['prop']!r} is not in PROPS")
        if r.get("hold") and "then" not in r:
            err.append(f"{key}: hold without then")
    for e in EMOTES:
        if f"emote_{e}" not in REACTIONS:
            err.append(f"emote {e}: no reaction emote_{e}")
    for c in IDLES:
        if c not in CLIPS:
            err.append(f"idle {c!r} is not in CLIPS")
        elif not reach.get(c, {}).get("loop"):
            err.append(f"idle {c!r} is not a loop in reach.json")
    for c in CLIPS:
        if c not in reach:
            err.append(f"clip {c!r} missing from reach.json (stale avatar_anim.py run?)")
        if c not in used:
            err.append(f"clip {c!r} is in CLIPS but no reaction uses it")
    for key, r in REACTIONS.items():                       # a chained pair must stay a pair in its crowded form too
        nxt = REACTIONS.get(r.get("then", ""))
        if nxt is not None and ("crowded" in r) != ("crowded" in nxt):
            err.append(f"{key} -> {r['then']}: only one of the two rows has a crowded override")
    if not 0 < THRESHOLDS["crowdedScaleBelow"] <= 1:
        err.append("thresholds: crowdedScaleBelow must be in (0, 1]")
    if not THRESHOLDS["drawPile"] < THRESHOLDS["bigDraw"]:
        err.append("thresholds: drawPile must be below bigDraw")
    if err:
        raise SystemExit("reactions.json NOT written:\n  " + "\n  ".join(err))
    clips = {}
    for c in CLIPS:
        r = reach[c]
        clips[c] = {"seconds": r["seconds"], "frames": r["frames"], "loop": bool(r["loop"]),
                    "rootMotion": bool(r["root"] > 0.005 or r["root_up"] > 0.02),
                    "startsOn": "collapsed" if c in COLLAPSED_START else "idle", "endsOn": "collapsed" if c in COLLAPSED_END else "idle"}
        if c in VARIANT_OF:
            clips[c]["variantOf"], clips[c]["seatScale"] = VARIANT_OF[c]
    return {"meta": {"version": VERSION, "story": "M4-E1-S04", "generatedBy": "assets/m1/scripts/avatar_reactions.py",
                     "clips": "avatars/anims.glb", "faces": "avatars/faces_atlas.json", "fps": 24, "fields": FIELDS, "notes": NOTES},
            "thresholds": THRESHOLDS, "reactions": REACTIONS, "props": PROPS, "emotes": EMOTES, "idles": IDLES, "clips": clips}


def main():
    out = build()
    (AV / "reactions.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print("reactions.json:", len(out["reactions"]), "reactions,", len(out["clips"]), "clips,", (AV / "reactions.json").stat().st_size, "B")
    print("keys:", ", ".join(out["reactions"]))


if __name__ == "__main__":
    main()
