"""Shared constants for the avatars (BRIEF 5). Pure Python: imported by the venv scripts and by
Blender's Python. No third-party imports here.

Palette strip (256 wide x 512 tall, `avatars/palette_strip.png`):
- y 0..192: the 16 M1 rows x 12 px, one row per colour SLOT; each row holds its VARIANTS left to right.
  Body and hair rows have 8 variants (32 px each); top rows have 4 variants (64 px each).
  Every cell carries a gentle vertical gradient (lighter at its top).
- y 192..256: four 64 x 64 batik tiles (one per batik colourway).
- y 256..508: 21 more rows x 12 px (M4-E1-S04): headwear, tops, accessories (4 variants each), one fixed
  `paper` row, and two `flair_*` rows whose 8 cells are 8 DIFFERENT fixed colours (table flair has no variants).
Meshes are authored with UVs in variant 0; the game picks a variant by adding a U offset
(`variant * step`, step = 1/8 for body + hair, 1/4 for tops + accessories). The width stays 256, so every
M1 U offset is unchanged; only V moved (it is baked into the regenerated glbs)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AV = ROOT / "avatars"
AV_SRC = AV / "src"
PREVIEW = ROOT / "preview"

STRIP = 256                # width, px (the U axis: never change it, U offsets depend on it)
STRIP_H = 512              # height, px
ROW_H = 12
ROWS = ["skin", "pants", "shoe", "hair", "peci", "hijab", "hijab_inner", "bucket", "bucket_band",
        "tee_main", "tee_trim", "batik_trim", "jacket_main", "jacket_trim", "jacket_inner", "ink"]
ROWS_M1 = len(ROWS)        # rows 0..15 sit above the batik band, the rest below it (from y = ROWS2_Y0)
ROWS2_Y0 = 256
ROWS += ["helm", "helm_trim", "hair_tie", "cap", "cap_brim",
         "jersey_main", "jersey_stripe", "jersey_trim", "koko_main", "koko_trim", "hoodie_main", "hoodie_trim",
         "glasses", "phones_band", "phones_cup", "towel", "towel_stripe", "lolli", "paper",
         "flair_a", "flair_b"]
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
# M4-E1-S04 headwear (index = hair-mesh variant, like the rows above)
HELM = ["#E9B93A", "#D9584A", "#3F86C9", "#E8DCC4", "#2F8C83", "#55B383"]      # never dark: the flipped-up visor is ink
HELM_TRIM = ["#3B332C", "#FAF3E7", "#F2C230", "#D9584A", "#E9B93A", "#FAF3E7"]
HAIR_TIE = ["#D9584A", "#F2C230", "#55B383", "#3F86C9", "#FAF3E7", "#E0735C"]     # scrunchie of the ponytail, per hair colour variant
CAP = ["#D9584A", "#3F86C9", "#4D4640", "#55B383", "#E8DCC4", "#E9B93A"]
CAP_BRIM = ["#FAF3E7", "#F2C230", "#D9584A", "#3B332C", "#3F86C9", "#3B332C"]

# tops: 4 colourways each (index = top-mesh variant)
TEE = [("bara", "#D9584A", "#FAF3E7"), ("laut", "#3F86C9", "#FAF3E7"),
       ("daun", "#55B383", "#FAF3E7"), ("kunyit", "#EDBE3C", "#3B332C")]
BATIK = [("sogan", "#7A4E33", "#F1DDB0", "#C9973F"), ("nila", "#2F4F86", "#F4EAD6", "#8FB6DC"),
         ("pesisir", "#2F8C83", "#FBE9B8", "#F0C24A"), ("merah_bata", "#A8432F", "#FBE2A7", "#F1B04A")]
#          name, main, trim (ribs / zip), inner shirt
JACKET = [("denim", "#4F78AE", "#E8DCC4", "#FAF3E7"), ("zaitun", "#7B8552", "#3B332C", "#EDBE3C"),
          ("arang", "#4D4640", "#D9584A", "#F1E5CB"), ("karang", "#E0735C", "#FAF3E7", "#3F86C9")]

#          name, main, stripes + sleeves, collar / cuffs. Original colour sets: no club or national kit is copied.
JERSEY = [("tim_bara", "#D9584A", "#F4EAD6", "#3B332C"), ("tim_laut", "#3F86C9", "#F2C230", "#FAF3E7"),
          ("tim_daun", "#55B383", "#FAF3E7", "#2E4A3C"), ("tim_malam", "#3D3A5C", "#E0735C", "#EDBE3C")]
#          name, main, placket + collar + cuffs
KOKO = [("putih", "#F4EEDF", "#C9973F"), ("langit", "#BFD8E6", "#F4EEDF"),
        ("pandan", "#B9D2B0", "#F4EEDF"), ("abu_ungu", "#8F8A9C", "#E8DCC4")]
#          name, main, pocket + drawstrings + hood lining
HOODIE = [("abu", "#A39B93", "#FAF3E7"), ("terong", "#6C5A8E", "#F2C230"),
          ("lumut", "#5E8C6A", "#F1E5CB"), ("bata", "#C8553D", "#3B332C")]

# accessories: 4 variants each (index = accessory variant, U step = TOP_STEP)
GLASSES = [("hitam", "#3B332C"), ("penyu", "#8A5236"), ("merah", "#D84436"), ("gading", "#F1E5CB")]
PHONES = [("arang", "#3B332C", "#D9584A"), ("gading", "#F1E5CB", "#3F86C9"),
          ("kunyit", "#EDBE3C", "#3B332C"), ("laut", "#3F86C9", "#F1E5CB")]          # name, band + shells, ear pads
TOWEL = [("putih_bara", "#F4EEDF", "#D9584A"), ("putih_laut", "#F4EEDF", "#3F86C9"),
         ("kunyit", "#F2D87A", "#FAF3E7"), ("daun", "#9CCFB0", "#FAF3E7")]             # name, cloth, end stripes
LOLLI = [("stroberi", "#E0483E"), ("jeruk", "#F39A2C"), ("melon", "#4EC283"), ("anggur", "#8E6BBF")]

# table flair: 16 fixed colours, 8 per flair row (cell = 32 px)
FLAIR_COLOURS = [("glass", "#DCEBE8"), ("kopi", "#3A2A22"), ("teh", "#C4682E"), ("jeruk", "#F5A12E"),
                 ("ice", "#F6FAF8"), ("straw", "#D84436"), ("saucer", "#F1E5CB"), ("metal", "#B9B4AC"),
                 ("plate", "#F4EEDF"), ("plate_rim", "#3F86C9"), ("fried", "#E0A23C"), ("fried_dark", "#B9762B"),
                 ("chili", "#4EC283"), ("peel", "#F2C230"), ("paper_liner", "#C9A46A"), ("teh_light", "#E08A3C")]

FACES = ["neutral", "blink", "grin", "smug", "shock", "dizzy", "cry", "laugh",
         "angry", "shout", "sweat", "sleep", "sulk", "determined", "wink", "love"]

BONES = ["root", "spine1", "spine2", "neck", "head", "face",
         "shoulder.L", "arm.L", "forearm.L", "hand.L", "prop.L",
         "shoulder.R", "arm.R", "forearm.R", "hand.R", "prop.R", "leg.L", "leg.R"]
HAIR_KINDS = ["peci", "slick", "hijab", "bucket", "helm_ojek", "curly", "ponytail", "cap"]
TOP_KINDS = ["tee", "batik", "jacket", "jersey", "koko", "hoodie"]
ACC_KINDS = ["glasses", "headphones", "towel_shoulder", "lollipop"]      # + "none": a preset value, no file
FLAIR_KINDS = ["kopi", "teh", "es_jeruk", "gorengan"]
UNDER_HAIR = ["peci", "bucket", "helm_ojek", "cap"]     # hair meshes with a second primitive (material avatar_hair)
# accessory -> hair kinds it must not be combined with (clipping); mirrored into palette.json
ACC_INCOMPAT = {"headphones": ["helm_ojek", "bucket"]}
CLIPS = ["idle", "play_card", "draw_card", "recoil", "collapse", "shout", "win", "clap", "idle_b", "fidget", "draw_card_pile", "smug", "slump_idle", "fist_pump", "sulk", "laugh", "cry", "shock", "angry", "taunt_wave", "thumbs_up", "collapse_far", "slump_idle_far"]
BUDGET = {"base_body": 2500, "hair": 500, "top": 400, "acc": 200, "flair": 150, "avatar_total": 5000, "anims_bytes": 1_500_000}


def pal_uv(slot, t=0.5):
    """UV (glTF convention: v down from the top) of slot `slot`, variant 0; t = 0 dark .. 1 light."""
    t = min(1.0, max(0.0, t))
    y = row_y(slot) + 2.5 + (1 - t) * (ROW_H - 5)
    return 16 / STRIP, y / STRIP_H


def row_y(slot):
    """Top pixel row of slot `slot` in the strip."""
    r = ROWS.index(slot)
    return r * ROW_H if r < ROWS_M1 else ROWS2_Y0 + (r - ROWS_M1) * ROW_H


def flair_uv(colour, t=0.5):
    """UV (v down) of a fixed table-flair colour (FLAIR_COLOURS); no variants, never offset."""
    i = [n for n, _ in FLAIR_COLOURS].index(colour)
    t = min(1.0, max(0.0, t))
    y = row_y("flair_a" if i < 8 else "flair_b") + 2.5 + (1 - t) * (ROW_H - 5)
    return ((i % 8) * 32 + 16) / STRIP, y / STRIP_H


def batik_uv(s, t):
    """UV (v down) inside batik tile 0; s, t in 0..1 across the 64 px tile (1 px inset)."""
    return (1 + s * 62) / STRIP, (BATIK_Y0 + 1 + (1 - t) * 62) / STRIP_H
