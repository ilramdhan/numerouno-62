# M4-E3-S03 load table (cold cache, CPU 4x, 412x915 @ DPR 3, headless-less Chrome via Playwright)

Menu interactive = first `.menu-card[data-mode]` visible and enabled. Tool: `tools/load-measure.mjs`. Raw: `load-before.json`, `load-after.json`.

| Profile | Before | After |
|---|---|---|
| Slow 4G (1.6 Mbps / 150 ms) interactive | 32.8 s | 2.4 s |
| Fast 4G (9 Mbps / 40 ms) interactive | 6.1 s | 0.6 s |
| Requests before interactive | 72 | 24 |
| Bytes before interactive (KB) | 6190 (ktx2 4347, glb 712, wasm 515, png 320 (20x palette_strip dupes), js 295) | ~300 (js 280, glb 29, ktx2 7, css 3) |
| Menu click -> table HUD (Fast 4G, includes loading the match pack) | n/a (measure failed to click) | 12.5 s (4x CPU, mid-range phone proxy) |

Moved off the critical path: card atlas 4k (1.8 MB), warung atlas + felt + lightmap, avatar/wardrobe/anims/flair glb, basis transcoder wasm, 20 palette_strip fetches. Menu now mounts before the 3D pack; Start/Online wait on a `ready` promise. Match pack (`loadTable`) prefetches right after the pack boot, so it competes with the menu only after interactive. SW registration is delayed to 3 s after window load (precache no longer overlaps first load; 0 sw/manifest requests before interactive).
