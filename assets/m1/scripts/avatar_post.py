"""Avatar preview post-step (Pillow): labels on the lineup, GIF per clip from the frames avatar_preview.py rendered.
    .venv/bin/python -I scripts/avatar_post.py"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from PIL import Image, ImageDraw, ImageFont
from brandlib import FONTS
from avatar_common import *

INK_SOFT = "#5A4E44"


def labels():
    spec = AV_SRC / "lineup_labels.json"
    if not spec.exists():
        return
    im = Image.open(PREVIEW / "avatars_lineup.png").convert("RGB"); d = ImageDraw.Draw(im)
    k = im.width / 2400
    f1 = ImageFont.truetype(str(FONTS["baloo800"]), int(31 * k)); f2 = ImageFont.truetype(str(FONTS["jakarta600"]), int(23 * k))
    for L in json.loads(spec.read_text()):
        d.text((L["x"] * k, L["y"] * k), L["text"], font=f1, fill=INK, anchor="mt")
        d.text((L["x"] * k, L["y"] * k + 38 * k), L["sub"], font=f2, fill=INK_SOFT, anchor="mt")
    im.save(PREVIEW / "avatars_lineup.png")
    spec.unlink()        # labels are burnt in; a fresh render writes the spec again


def gifs():
    for clip in CLIPS:
        fr = sorted((AV_SRC / "frames" / clip).glob("*.png"))
        if not fr:
            continue
        ims = [Image.open(p).convert("RGB").resize((240, 264), Image.LANCZOS) for p in fr]
        pal = ims[len(ims) // 2].quantize(64, method=Image.Quantize.MEDIANCUT)
        q = [i.quantize(palette=pal, dither=Image.Dither.NONE) for i in ims]
        dur = [83] * len(q)
        if clip != "idle":
            dur[-1] = 700
        out = PREVIEW / f"avatars_anim_{clip}.gif"
        q[0].save(out, save_all=True, append_images=q[1:], duration=dur, loop=0, optimize=True)
        print("GIF", clip, len(q), "frames", out.stat().st_size, "B")


if __name__ == "__main__":
    labels(); gifs()
