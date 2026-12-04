"""assets/m4/preview/arenas_compare.png: A1-A4 side by side from the same camera (landscape row, portrait row).
Run after the previews of all four arenas exist:  .venv/bin/python -I scripts/env_compare.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from PIL import Image, ImageDraw, ImageFont
from env_common import ROOT, M4
from brandlib import FONTS

ARENAS = [("warung", "A1 Warung Kopi", ROOT / "preview"), ("pasarmalam", "A2 Pasar Malam", M4 / "preview"),
          ("rooftop", "A3 Rooftop Jakarta", M4 / "preview"), ("posronda", "A4 Pos Ronda", M4 / "preview")]
CW, LH, PH, PAD, BAR = 960, 540, 960, 12, 56


def main():
    W = PAD + len(ARENAS) * (CW + PAD); H = BAR + LH + PAD + PH + PAD
    sheet = Image.new("RGB", (W, H), "#FAF3E7"); d = ImageDraw.Draw(sheet)
    f = ImageFont.truetype(str(FONTS["bungee"]), 30)
    for i, (key, title, folder) in enumerate(ARENAS):
        x = PAD + i * (CW + PAD)
        d.text((x + CW / 2, BAR / 2), title, font=f, fill="#3B332C", anchor="mm")
        land = Image.open(folder / f"{key}_landscape.png").convert("RGB").resize((CW, LH), Image.LANCZOS)
        sheet.paste(land, (x, BAR))
        port = Image.open(folder / f"{key}_portrait.png").convert("RGB").resize((PH * 9 // 16, PH), Image.LANCZOS)
        sheet.paste(port, (x + (CW - port.width) // 2, BAR + LH + PAD))
    out = M4 / "preview" / "arenas_compare.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, optimize=True)
    print("wrote", out, sheet.size)


if __name__ == "__main__":
    main()
