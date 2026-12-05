# M4-E1-S03 Pos Ronda arena: sign-off

Captured 2026-12-05 from `dist/` via `vite preview` (port 4792), Chrome + SwiftShader, `?arena=posronda&play=bots&seed=1` (+ `players=`, `orient=`, `motion=reduced`).

| File | renderer.info | Budget |
|---|---|---|
| 10-match4p-landscape.png | 36 calls / 29.1k tris | ≤100 / ≤150k |
| 11-match10p-landscape.png | 72 calls / 50.0k tris | ≤100 / ≤150k PASS |
| 12-match4p-portrait.png | 36 calls / 28.9k tris | |
| 13-title-landscape.png | 10 calls / 15.2k tris | ≤25 / 35k PASS |
| 14-reduced-landscape.png | 10 calls / 15.2k tris | kentongan and smoke at rest |

## Config
Data only: `data/config/arenas.json` entry `posronda` (values from assets/m4/README.md "Integration tuning"; fog start 9 / depth 26 as pasarmalam), i18n `arena.posronda` (id, en), unit tests in tests/unit/client/layout.test.ts. Motion via the generic `sway` entries (applied in warung.ts update(); held at rest under reduced motion). Config-only on top of S02's schema (kentongan Z ±14 deg, 1.9 s; coil_smoke Z ±6 deg, 4 s; BLEND parts already drawn last, depthWrite off, by the animated-glb pass).

## Look
Compared against the arena's tuning intent (no Blender preview PNGs on disk: assets/m4/preview is absent). Golden-hour sand yard, pos ronda hut with sign and kentongan, rice-field backdrop, chicken, smoke wisp visible near the tea; warm and readable.
Lead sign-off: pending (art-director). Motion was not verified frame to frame on screen (sway loads and resolves its nodes without error; amplitude is data).
