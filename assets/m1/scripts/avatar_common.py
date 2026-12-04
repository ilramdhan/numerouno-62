"""Shared constants for the avatars (BRIEF 5). Pure Python: imported by the venv scripts and by
Blender's Python. No third-party imports here.

Palette strip (256 x 256, `avatars/palette_strip.png`):
- top 192 px: 16 rows x 12 px, one row per colour SLOT; each row holds its VARIANTS left to right.
  Body and hair rows have 8 variants (32 px each); top rows have 4 variants (64 px each).
  Every cell carries a gentle vertical gradient (lighter at its top).
- bottom 64 px: four 64 x 64 batik tiles (one per batik colourway).
Meshes are authored with UVs in variant 0; the game picks a variant by adding a U offset
(`variant * step`, step = 1/8 for body + hair, 1/4 for tops)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AV = ROOT / "avatars"
AV_SRC = AV / "src"
PREVIEW = ROOT / "preview"

STRIP = 256
ROW_H = 12
ROWS = ["skin", "pants", "shoe", "hair", "peci", "hijab", "hijab_inner", "bucket", "bucket_band",
        "tee_main", "tee_trim", "batik_trim", "jacket_main", "jacket_trim", "jacket_inner", "ink"]
BODY_STEP = 1 / 8          # U offset per variant: body, hair
TOP_STEP = 1 / 4           # U offset per variant: tops
BATIK_Y0 = 192             # px, top of the batik tile band

INK, PAPER = "#3B332C", "#FAF3E7"

SKINS = [("langsat", "#F6D7B4"), ("kuning", "#EDBE92"), ("sawo_muda", "#DCA272"),
         ("sawo", "#C58854"), ("sawo_matang", "#A66C44"), ("kopi", "#85533A")]
HAIRS = [("hitam", "#3F3631"), ("kopi_tua", "#4A382E"), ("cokelat", "#6B4A36"),
         ("abu", "#9A9189"), ("tembaga", "#8A5236"), ("hitam_biru", "#34343F")]
# variants of the rows that ride on the hair meshes (index = hair-mesh variant)
PECI = ["#26232A", "#26232A", "#2B3550", "#2E4A3C", "#5A2B2E", "#26232A"]
HIJAB = ["#E9C9B8", "#7FB0A2", "#D9A9B8", "#F1E5CB", "#6E8FC0", "#C9B37A"]
HIJAB_INNER = ["#C99A86", "#4E8377", "#B07589", "#C9B58E", "#46639A", "#9C8548"]
BUCKET = ["#E9B93A", "#55B383", "#E8DCC4", "#D9584A", "#3F86C9", "#8E9A62"]
BUCKET_BAND = ["#3B332C", "#F1E5CB", "#D9584A", "#F1E5CB", "#F2C230", "#3B332C"]
PANTS, SHOE = "#5C5148", "#E8DCC4"

# tops: 4 colourways each (index = top-mesh variant)
TEE = [("bara", "#D9584A", "#FAF3E7"), ("laut", "#3F86C9", "#FAF3E7"),
       ("daun", "#55B383", "#FAF3E7"), ("kunyit", "#EDBE3C", "#3B332C")]
BATIK = [("sogan", "#7A4E33", "#F1DDB0", "#C9973F"), ("nila", "#2F4F86", "#F4EAD6", "#8FB6DC"),
         ("pesisir", "#2F8C83", "#FBE9B8", "#F0C24A"), ("merah_bata", "#A8432F", "#FBE2A7", "#F1B04A")]
#          name, main, trim (ribs / zip), inner shirt
JACKET = [("denim", "#4F78AE", "#E8DCC4", "#FAF3E7"), ("zaitun", "#7B8552", "#3B332C", "#EDBE3C"),
          ("arang", "#4D4640", "#D9584A", "#F1E5CB"), ("karang", "#E0735C", "#FAF3E7", "#3F86C9")]

FACES = ["neutral", "blink", "grin", "smug", "shock", "dizzy", "cry", "laugh",
         "angry", "shout", "sweat", "sleep", "sulk", "determined", "wink", "love"]

BONES = ["root", "spine1", "spine2", "neck", "head", "face",
         "shoulder.L", "arm.L", "forearm.L", "hand.L", "prop.L",
         "shoulder.R", "arm.R", "forearm.R", "hand.R", "prop.R", "leg.L", "leg.R"]
HAIR_KINDS = ["peci", "slick", "hijab", "bucket"]
TOP_KINDS = ["tee", "batik", "jacket"]
CLIPS = ["idle", "play_card", "draw_card", "recoil", "collapse", "shout", "win", "clap"]
BUDGET = {"base_body": 2500, "hair": 500, "top": 400, "anims_bytes": 1_500_000}


def pal_uv(slot, t=0.5):
    """UV (glTF convention: v down from the top) of slot `slot`, variant 0; t = 0 dark .. 1 light."""
    r = ROWS.index(slot)
    t = min(1.0, max(0.0, t))
    y = r * ROW_H + 2.5 + (1 - t) * (ROW_H - 5)
    return 16 / STRIP, y / STRIP


def batik_uv(s, t):
    """UV (v down) inside batik tile 0; s, t in 0..1 across the 64 px tile (1 px inset)."""
    return (1 + s * 62) / STRIP, (BATIK_Y0 + 1 + (1 - t) * 62) / STRIP
