"""ui/stack_stamp_{2,4,6,8,10}.svg - HUD badge for the pending draw-stack total.

Reuses cardlib.stamp() (the card escalation ladder: scale, burst points, warmth) in a common 256 box so the
ladder reads in the HUD too. Text is already outlined. Also writes preview/ui_stack_stamps.png.
Run: .venv/bin/python -I scripts/ui_stack_stamps.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import PREVIEW, ROOT, render_svg, svg_wrap  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

OUT = ROOT / "ui"
BOX, K = 256, 0.72      # +10 halo (r 106 x 1.6 x K) just fits


def build():
    OUT.mkdir(exist_ok=True)
    sizes = {}
    for v in cl.STAMP:
        defs, body = cl.stamp(v, BOX / 2, BOX / 2, K, uid=f"ss{v}")
        svg = svg_wrap(f"<title>+{v}</title><defs>{defs}</defs>{body}", BOX, BOX)
        p = OUT / f"stack_stamp_{v}.svg"
        p.write_text(svg)
        sizes[v] = p.stat().st_size
    return sizes


def preview():
    """192 px on paper and on warung brown, then 96 + 48 px strips on each."""
    import tempfile
    tmp = Path(tempfile.mkdtemp())
    paper = tuple(int(cl.PAPER[i:i + 2], 16) for i in (1, 3, 5))
    brown = (90, 70, 54)
    n, colw = len(cl.STAMP), 210
    im = Image.new("RGB", (n * colw + 20, 2 * 210 + 2 * 110), paper)
    dr = ImageDraw.Draw(im)
    dr.rectangle((0, 210, im.width, 420), fill=brown)
    dr.rectangle((0, 530, im.width, im.height), fill=brown)

    def get(v, s):
        f = tmp / f"s{v}_{s}.png"
        render_svg(OUT / f"stack_stamp_{v}.svg", f, width=s)
        return Image.open(f).convert("RGBA")
    for i, v in enumerate(cl.STAMP):
        x = 10 + i * colw
        for y0 in (0, 210):
            a = get(v, 192)
            im.paste(a, (x + 9, y0 + 9), a)
        for y0 in (420, 530):
            a, b = get(v, 96), get(v, 48)
            im.paste(a, (x + 10, y0 + 7), a)
            im.paste(b, (x + 120, y0 + 31), b)
    im.save(PREVIEW / "ui_stack_stamps.png")


if __name__ == "__main__":
    print(build())
    preview()
