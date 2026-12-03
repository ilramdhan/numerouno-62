# Asset Spec — Tables & Arenas

Updated: 2026-12-03 · Owner: Art Director · Parent: `design/art-bible.md`
Perf envelope (PRD §6): ≤150k tris in view, ≤100 draw calls, ≤64 MB GPU textures total (shared with cards ≈ 26 MB → arenas get ≈ 30 MB, UI/VFX the rest).

Arena = backdrop. The table surface + cards + avatars are the stars; arena props live outside the play circle and never overlap card readability. All arenas share one circular/oval table mesh (retextured felt per theme).

## 1. The Four Arenas (v1) + 1 stretch

### A1 — Warung Kopi (default, M1)
- **Mood**: lazy golden-hour warung; players as regulars killing a warm afternoon. Calm ↔ cruel baseline, the style-defining map.
- **Props**: glass jar snacks, kopi tubruk glasses, fictional-brand crate, wall menu board (chalk ID copy: "KOPI 5RB"), fabric awning filtering soft sun, zinc-roof edge, plastic stools (avatar seats).
- **Lighting**: low warm sun through the awning (soft dappled lightmap), cream-sky ambient; baked lightmap + blob shadows, no deep shadow anywhere.
- **Budget**: 25k tris, 8 MB textures (1× 2048 KTX2 lightmapped atlas + 1024 props), ≤20 draw calls (merged static mesh).

### A2 — Pasar Malam (M2)
- **Mood**: gentle early-evening fair at blue-hour — festive but soft; distant ferris-wheel silhouette. (Stays an evening map per user OK, but **lantern-lit, not neon**: sky is a soft dusty lavender, never black.)
- **Props**: paper-lantern strings (low-intensity warm emissive), stall awnings, balloon bunch, cotton-candy cart.
- **Lighting**: warm lantern pools over the table + bright dusk ambient — overall scene value stays mid-light; no saturated coloured light. Ferris wheel = flat soft-lit billboard, slow rotation (static in reduced-motion).
- **Budget**: 35k tris, 10 MB textures, ≤25 draw calls.

### A3 — Rooftop Jakarta (M3)
- **Mood**: airy late-afternoon rooftop for ranked play; hazy warm skyline, kites in the distance.
- **Props**: skyline = 2 parallax billboard planes (pre-blurred, warm haze), water-tank, potted plants, laundry line (humor), monas-silhouette far plane (generic, not detailed), 2 kite billboards.
- **Lighting**: bright soft sky ambient + low golden key — the lightest, most open map of the set.
- **Budget**: 20k tris (billboards are cheap), 9 MB textures, ≤18 draw calls.

### A4 — Pos Ronda (M3)
- **Mood**: neighborhood watch hut at golden hour; the classic ID card-game venue, maximum cultural recognition.
- **Props**: wooden hut frame, kentongan (slit drum) hanging — it is also the elimination sound cue source, thermos + glasses, mosquito coil wisp, green rice-field planes beyond catching low sun.
- **Lighting**: warm sun through the hut opening, soft green bounce from the fields.
- **Budget**: 22k tris, 8 MB textures, ≤18 draw calls.

### A5 (stretch, M4) — Kereta Ekonomi (daytime train car): sunlit windows with passing scenery billboards, luggage racks. Only if M4 schedule allows.

Worst case in view: arena 35k + cards/piles ~8k + 10 avatars ~50k + table 3k ≈ **96k tris** — inside 150k with headroom for VFX quads.

## 2. Seating Layout (2–10 players)

- Oval table; **you always sit at the 6 o'clock seat** (camera owner). Opponents distribute across the far arc from 8 o'clock → 4 o'clock, evenly spaced for the actual player count (standard "poker arc").
- 2p: opponent at 12. 3–4p: 10/12/2. 5–7p: add 9 and 3. 8–10p: full arc at ~26° spacing; avatars scale to 0.85 at 9–10p so nameplates never overlap.
- Turn order direction shown by a lit arrow ring inset in the table rim (reverses with Reverse — also a shape cue, not colour-only).
- Eliminated players: avatar slumps, seat desaturates to mist `#A89F94` (greyed, not darkened), seat stays (schadenfreude pillar — they remain visible, begging).

## 3. Camera Positions

| Camera | Position | Use |
|---|---|---|
| `cam_table_portrait` | 35° elevation, distance framing full arc in 9:16 upper 55% | mobile default |
| `cam_table_land` | 32° elevation, FOV ~40° (tune) | desktop/landscape default |
| `cam_hero_card` | fixed close-up quad of discard top (screen-space) | always-on rules clarity |
| `cam_reaction` | 1.5 s dolly to acting/eliminated avatar | elimination, win, +10 plays; skippable; off in reduced-motion |
| `cam_orbit_idle` | slow ~2.25°/s orbit (160 s turn) | lobby/room background only |

No camera control for players in v1 (readability + perf); pinch-zoom on hand only.

### Camera tuning numbers (starting points to tune; source `docs/research/reference-mainwarga62-motion.md`, values re-tuned, not copied)

| Parameter | Start value | Note |
|---|---|---|
| FOV | ~40 deg, one value for portrait and landscape | applied to `cam_table_land`; retune in playtest |
| Action focus | "fit sphere of radius R" refit: distance = R / (tan(fov/2) x min(1, aspect)), so portrait works via the aspect term | R per event from a data shot table |
| Smoothing | exponential, f = 1 - exp(-dt x k), k = 4.5 (fast mode 7), applied to position and look target; interruptible, no fixed duration | |
| Hold | 0.7 s after last request (fast 0.3 s), then ease back to the saved view | |
| View angle | preserved: refit changes only target and distance, elevation floored so camera never goes under the table | |
| Limits (if orbit/zoom is ever exposed) | minDistance ~6 units; maxDistance = whole table always fits; max polar ~77 deg | v1 has no player orbit, these bound `cam_reaction` and the menu orbit |
| Idle turntable (menus/lobby) | very slow, ~2.25 deg/s, damped; frozen in reduced-motion | replaces the 4 deg/s above if it feels busy |
| Pixel ratio | cap 1.5; auto-step down to 1 on sustained frame misses | |
| Mobile (portrait) | same FOV, larger distance via aspect term, table in upper 55% | |
| Desktop (landscape) | same FOV; optional horizontal view offset on menus so the table sits beside the title card | wide screens only |

### Lighting note (starting point; art-director owns final values)

Warm sun near `#FFF5E6` plus a hemisphere light (pale-sky over warm-ground fill) gives the soft golden-hour look of Warung Senja; no hard key, ties to the vertex AO in art-bible §2. Background and fog: optional soft pale sky tint, hue chosen by art-director from the art-bible §3 palette. The reference renders with no tone mapping; whether we do is decided at implementation (check suit hex fidelity against art-bible §3 first). All intensities and colours are config, tuned in playtest.

## 4. Production Checklist

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| env_table_base_std | Shared oval table + rim arrow ring | glTF | ≤3k tris | M1 | make |
| env_felt_set_01 | 5 felt/table-top textures (1 per arena + neutral) | KTX2 1024² ea | ≤4 MB | M1–M3 | make |
| env_warung_set_large | Warung Kopi merged arena + props | glTF + KTX2 | 25k tris / 8 MB | M1 | make + CC0 kitbash (Kenney/Quaternius, retextured) |
| env_pasarmalam_set_large | Pasar Malam arena | glTF + KTX2 | 35k tris / 10 MB | M2 | make + CC0 kitbash |
| env_rooftop_set_large | Rooftop Jakarta arena + skyline billboards | glTF + KTX2 | 20k tris / 9 MB | M3 | make (billboards AI-assisted, hand-finished) |
| env_posronda_set_large | Pos Ronda arena | glTF + KTX2 | 22k tris / 8 MB | M3 | make + CC0 kitbash |
| env_lightmap_set_01 | Baked lightmaps, 1 per arena | KTX2 1024² ea | ≤5 MB | with each arena | make |
| env_blobshadow_01 | Shared blob-shadow decal | KTX2 128² | trivial | M1 | make |

All glTF: Draco/meshopt-compressed, Y-up, 1 unit = 1 m, merged static geometry per arena (1–3 draw calls of props + emissives).
