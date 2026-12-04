# M4-E1-S01 Pasar Malam arena: integrate S00 pack: sign-off

Captured 2026-12-04 from the folder build (`dist/`, served locally) in Chrome with SwiftShader, `?arena=pasarmalam&play=bots&seed=1`.

## Shots
| File | What |
|---|---|
| 00-settings-arena-portrait.png | Settings → Arena = Pasar Malam, after a reload: the setting persisted (`nu62.settings` has `"arena":"pasarmalam"`) and the title backdrop booted into the arena |
| 01-title-portrait.png / 01-title-landscape.png | Title view (430×932 / 1600×900) |
| 02-match4p-portrait.png / 02-match4p-landscape.png | 4p match running |
| 03-match10p-landscape.png | 10p match running |
| 04-warung-match{4p,10p}-landscape.png | Warung baseline for the same budget runs |
| 05-blender-preview-{landscape,portrait}.png | S00 Blender previews (copies of the git-ignored `assets/m4/preview/pasarmalam_game_*.png`) to compare with 02 |

Compared with the preview: same lavender sky, pastel stalls, warm bulbs, hex paving, ferris wheel behind the bunting, and felt colour. Exposure and value match, and the lightmap is clearly bound (AO under the stalls, soft pools). The wheel blends over the cutout fence with no sorting artefacts in any shot. Fog `#D9CDE6` starts 9 units behind the table, so the wheel stays readable while the far tents haze, as in the preview.

## Budgets (renderer.info, landscape, match running)
| | Warung | Pasar Malam | Budget |
|---|---|---|---|
| Arena only (title, no match) | 7 calls / 15.8k tris | 9 calls / 24.2k tris | ≤25 calls, 35k tris (table-arenas A2) |
| 4p match | 32–33 calls / ~30k tris | 35 calls / ~38k tris | ≤100 / ≤150k |
| 10p match | 68–69 calls / ~50k tris | 71 calls / ~59k tris | ≤100 / ≤150k |
Pasar Malam adds 2 calls over warung (cutout + opaque + bulbs as before, plus the ferris wheel) and about 8.4k tris. GPU texture use from the manifest is 4.0 MB for the arena, against a 10 MB budget.

## Bundle
- `dist-single/index.html`: 7,068,018 → 7,071,493 B (+3.5 KB raw, +2.4 KB gzip). No arena file is inlined: the single file carries Warung only, so the Settings Arena field is hidden there and `?arena=` is ignored.
- `dist/`: arena files are emitted as separate hashed files and fetched only when that arena is picked. Warung stays the boot path.

## AC mapping
- Arena selectable: Settings → Arena (persisted, unit-tested parse/default/reduce/startRequest) plus `?arena=pasarmalam` (wins over the setting). PASS.
- Lightmap and tone match the previews: same bindLightmap/UV2/sRGB path, lightMapIntensity π, no tone mapping, exposure 1; see shot 02 next to 05. PASS (lead sign-off pending).
- Budgets hold: see above. PASS.
- Sign-off and screenshots: this folder.

## Gaps
- The single-file build has no Pasar Malam (deliberate, saves ~3 MB of base64). If it must ship in the single file, inline `pasarmalam/*` into the glob (+~2.3 MB of files, ~3.1 MB base64).
- `dist/` also emits the rooftop/posronda files (the glob covers `arenas/*`); they are never fetched until S02/S03 add their tuning and ARENAS entry.
- Ferris wheel spin was not verified frame to frame on screen: it is 0.06 rad/s, set in code and static under the reduced profile. Untested: on device, and table wood still uses `warung_atlas`, which is allowed.
- Switching arena mid-match only applies at the next Start; no in-match switch.
- Lead sign-off: pending (art-director).
