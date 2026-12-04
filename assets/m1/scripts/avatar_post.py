"""Avatar preview post-step (Pillow): labels on the lineup, GIF per clip from the frames avatar_preview.py rendered.
    .venv/bin/python -I scripts/avatar_post.py"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from PIL import Image, ImageDraw, ImageFont
from brandlib import FONTS
from avatar_common import *

INK_SOFT = "#5A4E44"


def burn(spec_name, image_name, size=31):
    """Burn the labels a render wrote (avatars/src/<spec>.json) into the preview; the spec is removed afterwards."""
    spec = AV_SRC / spec_name
    if not spec.exists():
        return False
    j = json.loads(spec.read_text())
    im = Image.open(PREVIEW / image_name).convert("RGB"); d = ImageDraw.Draw(im)
    k = im.width / j["width"]
    f1 = ImageFont.truetype(str(FONTS["baloo800"]), int(size * k)); f2 = ImageFont.truetype(str(FONTS["jakarta600"]), int(size * 0.74 * k))
    for L in j["labels"]:
        d.text((L["x"] * k, L["y"] * k), L["text"], font=f1, fill="#B23A3A" if L.get("bad") else INK, anchor="mt")
        d.text((L["x"] * k, L["y"] * k + size * 1.23 * k), L["sub"], font=f2, fill="#B23A3A" if L.get("bad") else INK_SOFT, anchor="mt")
    im.save(PREVIEW / image_name)
    spec.unlink()        # labels are burnt in; a fresh render writes the spec again
    return True


def labels():
    if burn("lineup_labels.json", "avatars_lineup.png", 29):
        # the same sheet at the 10-player camera distance: head about 48 px tall (a head is 0.43 m; the sheet is 400 px per 0.95 m)
        im = Image.open(PREVIEW / "avatars_lineup.png"); k = 48 / (0.43 * 400 / 0.95) * (3200 / im.width)
        im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(PREVIEW / "avatars_lineup_48px.png")
    burn("acc_labels.json", "avatars_accessories.png", 26)
    burn("flair_labels.json", "avatars_flair.png", 34)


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
