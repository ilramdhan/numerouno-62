# M4-E1-S02 Rooftop Jakarta arena: sign-off

Captured 2026-12-05 from `dist/` via `vite preview` (port 4792), Chrome + SwiftShader, `?arena=rooftop&play=bots&seed=1` (+ `players=`, `orient=`, `motion=reduced`).

| File | renderer.info | Budget |
|---|---|---|
| 10-match4p-landscape.png | 34 calls / 28.7k tris | ≤100 / ≤150k |
| 11-match10p-landscape.png | 70 calls / 49.5k tris | ≤100 / ≤150k PASS |
| 12-match4p-portrait.png | 34 calls / 28.4k tris | |
| 13-title-landscape.png | 8 calls / 14.7k tris | ≤25 / 35k PASS |
| 14-reduced-landscape.png | 8 calls / 14.7k tris | kites at rest |

## Config
Data only: `data/config/arenas.json` entry `rooftop` (values from assets/m4/README.md "Integration tuning"; fog start 9 / depth 26 as pasarmalam), i18n `arena.rooftop` (id, en), unit tests in tests/unit/client/layout.test.ts. Motion via the generic `sway` entries (applied in warung.ts update(); held at rest under reduced motion). Introduces the generic `sway` schema (kite_0/kite_1: Z ±6 deg, 4 s period, Y bob 0.06 m, kite_1 phase +140 deg).

## Look
Compared against the arena's tuning intent (no Blender preview PNGs on disk: assets/m4/preview is absent). Warm peach sky, backlit low sun, water tank, laundry, kites over the skyline, tiles readable; avatars not crushed by the backlight.
Lead sign-off: pending (art-director). Motion was not verified frame to frame on screen (sway loads and resolves its nodes without error; amplitude is data).
Bundle: boot JS 301.2 KB gz before S02 -> 301.6 KB after (+0.4 KB, pre-existing over 300 budget).
