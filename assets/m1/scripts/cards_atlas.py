"""Card atlases (4k / 2k PNG + KTX2), card_atlas.json, hero back, coin faces, stack edge texture.

Run after cards_build.py: .venv/bin/python -I scripts/cards_atlas.py
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import ROOT, hex_to_rgb, render_svg, scale_lightness, svg_wrap  # noqa: E402

SIZE, COLS, ROWS, CW, CH, GUT = 4096, 12, 9, 320, 448, 4
OUT = cl.CARDS
KTX = [  # (png, ktx2, basisu args)
    ("card_atlas_4k.png", "card_atlas_4k.ktx2", ["-uastc", "-uastc_level", "2", "-mip_clamp"]),
    ("card_atlas_2k.png", "card_atlas_2k.ktx2", ["-etc1s", "-q", "200", "-mip_clamp"]),
    ("card_back_hero.png", "card_back_hero.ktx2", ["-uastc", "-uastc_level", "2", "-mip_clamp"]),
]


def rgb8(h):
    return tuple(int(round(v * 255)) for v in hex_to_rgb(h))


def cell_image(key, w=CW, h=CH, gut=GUT):
    """Opaque cell: face art centred, its border colour extended into the gutter and the corner cut-outs."""
    face = cl.face_png(key, w - 2 * gut)
    if face.size != (w - 2 * gut, h - 2 * gut):
        face = face.resize((w - 2 * gut, h - 2 * gut), Image.LANCZOS)
    edge = face.getpixel((face.width // 2, 1))[:3]
    cell = Image.new("RGB", (w, h), edge)
    cell.paste(face, (gut, gut), face)
    return cell


def atlas():
    cards = cl.all_cards()
    assert len(cards) <= COLS * ROWS
    im = Image.new("RGB", (SIZE, SIZE), rgb8(cl.INK))
    cells = []
    for i, c in enumerate(cards):
        col, row = i % COLS, i // COLS
        im.paste(cell_image(c["key"]), (col * CW, row * CH))
        x0, y0 = col * CW + GUT, row * CH + GUT
        uv = [x0 / SIZE, y0 / SIZE, (x0 + CW - 2 * GUT) / SIZE, (y0 + CH - 2 * GUT) / SIZE]
        cells.append({"key": c["key"], "type": c["type"], "color": c["color"], "variant": c["variant"], "index": i,
                      "col": col, "row": row, "uv": [round(v, 6) for v in uv]})
    im.save(OUT / "card_atlas_4k.png", optimize=True)
    im.resize((SIZE // 2, SIZE // 2), Image.BOX).save(OUT / "card_atlas_2k.png", optimize=True)
    return cells


def hero_back():
    """512 x 768: the back at hero resolution (504 x 711 art, 4 px gutter) = slot 0 at the top;
    the 512 x 49 strip below it is the reserved slot, filled with the back edge colour."""
    tmp = cl.CACHE / "back@504.png"
    render_svg(cl.face_path("back"), tmp, width=504)
    face = Image.open(tmp).convert("RGBA")
    edge = face.getpixel((face.width // 2, 1))[:3]
    im = Image.new("RGB", (512, 768), edge)
    im.paste(face, (4, 4), face)
    im.save(OUT / "card_back_hero.png", optimize=True)
    return {"size": [512, 768], "back": {"rect": [4, 4, 504, face.height],
                                         "uv": [4 / 512, 4 / 768, 508 / 512, (4 + face.height) / 768]},
            "reserved": {"rect": [0, 8 + face.height, 512, 768 - 8 - face.height]}}


def coin_faces():
    body = (f'<rect width="512" height="256" fill="{cl.GOLD_DARK}"/>' + cl.coin_face("nomercy", 128, 128, 122, "a")
            + cl.coin_face("mercy", 384, 128, 122, "b"))
    tmp = cl.CACHE / "coin_faces.svg"
    tmp.write_text(svg_wrap(body, 512, 256))
    render_svg(tmp, OUT / "coin_faces.png")
    Image.open(OUT / "coin_faces.png").convert("RGB").save(OUT / "coin_faces.png", optimize=True)


def stack_edge():
    """256 x 64 side-wall texture: 32 card edges (paper core, shaded gap), slightly uneven."""
    rng = np.random.default_rng(62)
    paper, ink = np.array(rgb8(cl.PAPER), float), np.array(rgb8(cl.INK), float)
    a = np.zeros((64, 256, 3))
    for i in range(32):
        tone = rng.uniform(0.0, 0.12)
        row = paper * (1 - tone) + ink * tone
        drift = np.cumsum(rng.normal(0, 0.006, 256))
        drift -= drift.mean()
        a[2 * i] = row[None, :] * (1 + drift[:, None])
        a[2 * i + 1] = (paper * 0.62 + ink * 0.38)[None, :] * (1 + drift[:, None])
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(OUT / "stack_edge.png", optimize=True)


def ktx2():
    exe = shutil.which("basisu") or "/opt/homebrew/bin/basisu"
    done, cmds = [], []
    for png, ktx, args in KTX:
        cmd = [exe, "-ktx2", *args, "-mipmap", "-output_file", str(OUT / ktx), str(OUT / png)]
        cmds.append("basisu " + " ".join(cmd[1:-2] + [f"cards/{ktx}", f"cards/{png}"]))
        if Path(exe).exists():
            r = subprocess.run(cmd, capture_output=True, text=True)
            if r.returncode == 0 and (OUT / ktx).exists():
                done.append(ktx)
            else:
                print("basisu failed:", ktx, r.stdout[-400:], r.stderr[-400:])
    if len(done) < len(KTX):
        todo = ROOT / "TODO-convert.sh"
        old = todo.read_text() if todo.exists() else "#!/bin/sh\n# run from assets/m1\n"
        todo.write_text(old + "\n# cards (KTX2)\n" + "\n".join(cmds) + "\n")
    return done, cmds


def main():
    cells = atlas()
    hero = hero_back()
    coin_faces()
    stack_edge()
    meta = {"size": SIZE, "cols": COLS, "rows": ROWS, "cellW": CW, "cellH": CH, "gutter": GUT,
            "faceW": CW - 2 * GUT, "faceH": CH - 2 * GUT, "backIndex": len(cells) - 1,
            "uvConvention": "glTF (v = 0 at the top); uv = the 312 x 440 face art rect inside the cell; valid for both atlas sizes",
            "atlases": {"4k": "card_atlas_4k", "2k": "card_atlas_2k"}, "hero": hero, "cells": cells}
    (OUT / "card_atlas.json").write_text(json.dumps(meta, indent=1))
    done, cmds = ktx2()
    (cl.CACHE / "ktx_cmds.json").write_text(json.dumps({"done": done, "cmds": cmds}))
    print("cells", len(cells), "ktx2", done)
    for f in ["card_atlas_4k.png", "card_atlas_2k.png", "card_back_hero.png", "coin_faces.png", "stack_edge.png", *done]:
        print(f, (OUT / f).stat().st_size)


if __name__ == "__main__":
    main()
