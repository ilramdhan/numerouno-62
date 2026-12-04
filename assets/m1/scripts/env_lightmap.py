"""Combines the raw Cycles passes (env/src/lm_sun.npy, lm_sky.npy from env_build.py) into
env/warung_lightmap.png (sRGB, 1024^2, sampled with TEXCOORD_1, multiplied over albedo).
Run: .venv/bin/python -I scripts/env_lightmap.py     (cheap: re-run to retune without rebaking)"""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from env_common import *

POOL = 1.16          # sun + sky at the table centre before the shoulder
SKY_SHARE = 0.38     # share of that coming from the hemisphere fill (higher = softer, flatter shadows)
FLOOR = 0.12         # lift so nothing gets near black
SHADE_TINT = np.array([0.97, 0.95, 0.98])
SUN_TINT = np.array([1.0, 0.94, 0.82])     # golden-hour grade on top of the #FFF5E6 sun    # shade leans warm sand, never grey-blue
KNEE = 0.80
LAMP_SHARE = 0.0     # A2-A4: share of the pool from the bake-only lamps (third pass, lm_lamp.npy)
LAMP_TINT = np.array([1.0, 0.86, 0.62])
SUN_REF = None       # a number: fixed sun reference (arenas whose table centre is not in the sun)
LAMP_REF = None      # None: normalise the lamp pass by its table-centre median; a number: use it as the reference
for _k, _v in LIGHT.items():          # per-arena overrides (env_arena_<id>.LIGHT); empty for the warung
    assert _k in globals(), f"unknown LIGHT knob {_k}"
    globals()[_k] = np.array(_v) if isinstance(_v, (list, tuple)) else _v


def shoulder(x):
    return np.where(x < KNEE, x, KNEE + (1 - KNEE) * (1 - np.exp(-(x - KNEE) / (1 - KNEE))))


def fill_invalid(img, valid, rounds=24):
    img = img.copy(); known = valid.copy()
    for _ in range(rounds):
        if known.all():
            break
        num = ndi.uniform_filter(img * known[..., None], size=(3, 3, 1)); den = ndi.uniform_filter(known.astype(np.float32), size=3)
        new = (~known) & (den > 1e-6)
        img[new] = num[new] / den[new][:, None]; known |= new
    img[~known] = img[known].mean(0)
    return img


def main():
    sun = np.load(SRC / "lm_sun.npy").astype(np.float32); sky = np.load(SRC / "lm_sky.npy").astype(np.float32)
    valid = sky[..., 3] > 0.5
    sun, sky = sun[..., :3], sky[..., :3]
    # exposure reference: the middle of the table top (planar region, 100 px per metre, v up)
    cx, cy = int(10 + TABLE_A * 100), LM - int(10 + TABLE_B * 100)
    ref = (slice(cy - 40, cy + 40), slice(cx - 60, cx + 60))
    s_ref, k_ref = SUN_REF or float(np.median(sun[ref].max(-1))), float(np.median(sky[ref].max(-1)))
    if s_ref < 0.02:                     # table centre not in the sun (A2-A4 only): use the sunlit level elsewhere
        s_ref = float(np.percentile(sun[valid].max(-1), 97))
    L = sun * ((1 - SKY_SHARE - LAMP_SHARE) * POOL / max(s_ref, 1e-4)) * SUN_TINT + sky * (SKY_SHARE * POOL / k_ref) * SHADE_TINT
    if LAMP_SHARE > 0 and (SRC / "lm_lamp.npy").exists():
        lamp = np.load(SRC / "lm_lamp.npy").astype(np.float32)[..., :3]
        l_ref = LAMP_REF or float(np.median(lamp[ref].max(-1)))
        L = L + lamp * (LAMP_SHARE * POOL / max(l_ref, 1e-4)) * LAMP_TINT
    # light denoise that respects island borders
    m = valid.astype(np.float32)
    num = ndi.gaussian_filter(L * m[..., None], sigma=(0.8, 0.8, 0)); den = ndi.gaussian_filter(m, 0.8)
    L = np.where(valid[..., None], num / np.maximum(den, 1e-5)[..., None], 0)
    out = FLOOR + (1 - FLOOR) * shoulder(L)
    out = fill_invalid(out, valid)
    # unlit block for the backdrop / bulbs (see WHITE_UV in env_build.py)
    x1, ytop = int(LM_PROPS[2] * LM), int((1 - LM_PROPS[3]) * LM)
    out[ytop:ytop + 10, x1 - 10:x1] = 1.0
    srgb = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.clip(out, 0, 1) ** (1 / 2.4) - 0.055)
    Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(LIGHTMAP_PNG, optimize=True)
    lum = out[valid] @ np.array([.2126, .7152, .0722])
    tab = out[ref] @ np.array([.2126, .7152, .0722])
    print(f"lightmap: coverage {valid.mean():.2%}, linear min {lum.min():.3f} p1 {np.percentile(lum, 1):.3f} median {np.median(lum):.3f} "
          f"max {lum.max():.3f}; table pool {tab.mean():.3f}; refs sun {s_ref:.3f} sky {k_ref:.3f}")
    if A is not None:                    # numbers for scripts/env_qa_arenas.py
        (SRC / "lightmap.json").write_text(json.dumps({"floor": float(FLOOR), "pool": float(POOL), "table_pool": float(tab.mean()), "sun_ref": s_ref, "sky_ref": k_ref}, indent=1))


if __name__ == "__main__":
    main()
