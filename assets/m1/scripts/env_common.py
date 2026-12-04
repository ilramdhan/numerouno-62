"""Shared constants for the Warung Kopi arena (BRIEF 4). Pure Python: imported by the venv
scripts and by Blender's Python. Game space: Y-up, metres, +Z toward the local player,
origin at the table centre on the floor."""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV = ROOT / "env"
SRC = ENV / "src"          # uncompressed glb + bake intermediates (not shipped to the game)
PREVIEW = ROOT / "preview"

# ---- fixed layout (BRIEF 4.1)
TABLE_A, TABLE_B, TABLE_Y = 2.2, 1.5, 0.75
RING_OUT = 1.6             # keep 1.0x..1.6x of the ellipse clear
ATLAS = 1024
LM = 1024

# lightmap regions in UV (u0, v0, u1, v1), v up
LM_TABLE = (0.0, 0.0, 1.0, 0.3125)
LM_GROUND = (0.0, 0.3125, 0.5, 0.75)
LM_CUTOUT = (0.0, 0.75, 0.5, 1.0)
LM_PROPS = (0.5, 0.3125, 1.0, 1.0)
GROUND_RECT = (-9.0, -9.5, 9.0, 6.5)      # x0, z0, x1, z1 covered by LM_GROUND

# sun (BRIEF 4.3): ~25 deg elevation, from the back-left
SUN_ELEV = 25.0
SUN_AZ = 52.0              # degrees from -Z (back) toward -X (left)
SUN_COLOR = "#FFF5E6"


def sun_dir():
    """Unit vector pointing from the scene toward the sun, game space."""
    e, a = math.radians(SUN_ELEV), math.radians(SUN_AZ)
    return (-math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e))


def camera(aspect, elev=33.5):
    """Game camera of BRIEF 4.1 -> (position, target, vertical fov deg)."""
    d = 2.9 / (math.tan(math.radians(20)) * min(1.0, aspect))
    e = math.radians(elev)
    return (0.0, TABLE_Y + d * math.sin(e), d * math.cos(e)), (0.0, TABLE_Y, 0.0), 40.0


def seat_positions(n=6, scale=1.3):
    """Seats on the ellipse from 6 o'clock (+Z, the local player) around the arc."""
    out = []
    for i in range(n):
        t = math.pi / 2 + i * 2 * math.pi / n
        out.append((TABLE_A * scale * math.cos(t), TABLE_B * scale * math.sin(t)))
    return out


def in_clear_ring(x, z, margin=0.0):
    """True when (x, z) lies inside the 1.6x ellipse (table or the seat ring)."""
    a, b = TABLE_A * RING_OUT + margin, TABLE_B * RING_OUT + margin
    return (x / a) ** 2 + (z / b) ** 2 < 1.0


# ---- scene palette (albedo, sRGB). Low saturation, warm, no hard blacks.
PALETTE = {
    "ground": "#AB957B", "ground_far": "#BFA98D", "street": "#998D80", "kerb": "#CFC1AA",
    "tile_a": "#C8AE88", "tile_b": "#BDA17B", "tile_c": "#D0B893",
    "wood_light": "#CFA674", "wood_mid": "#AE7F55", "wood_dark": "#85604A", "bamboo": "#CDB474",
    "teal": "#7FB0A2", "teal_dark": "#5E9086", "teal_light": "#A3CABC",
    "cream": "#F1E5CB", "cream_shadow": "#DCCBA8",
    "coral": "#E36F58", "coral_dark": "#C75A4B", "awn_cream": "#F6EAD0",
    "zinc": "#C2C9C3", "zinc_dark": "#9FA9A5", "rust": "#BE8A62",
    "board": "#55615A", "glass": "#CFE5DB", "glass_hi": "#EEF7F0",
    "lid_red": "#D84436", "lid_green": "#4EC283", "lid_yellow": "#F2C230", "lid_blue": "#2F7FD0",
    "kerupuk": "#F3DDAE", "kerupuk_orange": "#EBA862", "coffee": "#6A5140", "steel": "#C9CCC6",
    "leaf": "#74A86C", "leaf_dark": "#52845B", "leaf_light": "#9CC47F",
    "terracotta": "#CB7A54", "terracotta_dark": "#AC6244",
    "crate": "#E3AE42", "crate_dark": "#C28E2B", "bottle": "#A9683A", "cap": "#F1E5CB",
    "cart_blue": "#6E9FBD", "cart_blue_dark": "#557F9B", "rubber": "#5A4E44", "seat": "#6B5B4E",
    "moto": "#C85D4A", "moto_dark": "#9E4739", "metal": "#A8A9A2",
    "sky": "#FBEBCB", "haze": "#F4D5AC", "wire": "#6B5B4E", "bulb": "#FFE3AE",
    "fallen": "#D3A64C", "table_wood": "#B9875A", "table_wood_dark": "#93664A",
    "table_leg": "#A57650", "white": "#FFFFFF", "soot": "#7A6A5C", "enamel": "#E9EEE6",
    "gold": "#F0D48A", "ink_soft": "#5A4E44",
}
PAL_CELL = (32, 96)        # px; cells row-major from the atlas top-left, 32 per row
PAL_NAMES = list(PALETTE)


def pal_uv(name, t=0.5):
    """Atlas UV (v up) for palette colour `name`; t = 0 bottom (darker) .. 1 top (lighter)."""
    i = PAL_NAMES.index(name)
    cw, ch = PAL_CELL
    col, row = i % 32, i // 32
    u = (col * cw + cw / 2) / ATLAS
    y = row * ch + 10 + (1 - min(1, max(0, t))) * (ch - 20)
    return u, 1 - y / ATLAS


# textured atlas regions (x, y, w, h) px, top-left origin
REGIONS = {
    "menu": (0, 200, 512, 384), "crate_label": (520, 200, 256, 128), "bakso_sign": (520, 336, 256, 96),
    "sachets": (784, 200, 96, 384), "leaf": (888, 200, 128, 256), "leaf_small": (888, 464, 64, 64),
    "kopi_sign": (520, 440, 256, 144),
    "skyline": (0, 592, 1024, 200), "planks_teal": (0, 800, 512, 224), "planks_wood": (512, 800, 512, 224),
}


def region_uv(name, inset=1.0):
    """(u0, v0, u1, v1) with v up for a textured region."""
    x, y, w, h = REGIONS[name]
    return ((x + inset) / ATLAS, 1 - (y + h - inset) / ATLAS, (x + w - inset) / ATLAS, 1 - (y + inset) / ATLAS)
