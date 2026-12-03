# Asset Spec — Cards

Updated: 2026-12-03 · Owner: Art Director · Parent: `design/art-bible.md`
Card list source: `design/gdd/rules-variants.md` §3.1. Perf budget: PRD §6.

## 1. Card Face Layout (original — no white center oval)

Portrait card, aspect **5:7**, corner radius 7% of width.

```
┌──────────────────┐
│ 7▲           ← corner index: numeral + suit glyph, top-left
│                  │
│   ╔══╗           │
│   ║◆ ║  ← center medallion: WAJIK DIAMOND panel (rotated square,
│   ╚══╝    paper #FAF3E7) holding the big numeral/action icon
│                  │
│  batik-inspired  │  ← field: suit hex, overlaid with a 6%-opacity
│  geometric fill  │    original parang-diagonal micro-pattern
│            ▲7 │  ← mirrored corner index, bottom-right (rotated 180°)
└──────────────────┘
```

- Field = soft suit colour; medallion = paper `#FAF3E7` wajik diamond (never an oval, never white-on-colour oval silhouette); ink = kopi `#3B332C`. Field carries a very gentle top-to-bottom warmth gradient (soft blend, per user direction) — never a hard edge.
- Corner index always pairs numeral/icon **with the suit shape glyph** (colour-blind rule).
- Wild-family cards: soft-gold `#F0D48A` field, paper medallion, ink 4-shape pinwheel in corners instead of a glyph.
- Draw cards additionally print the penalty as a **stamp**: `+2 … +10` in Bungee inside a small jagged burst at medallion bottom — the stamp grows and warms with value (see §3).

## 2. Icon Set (every card type, all modes)

One icon language: solid silhouette + 2 px ink outline, readable at 48 px. All icons original.

| Card type (mode) | Icon |
|---|---|
| Numbers 0–9, 10 (N/NM/Exp) | Baloo 2 numeral in medallion; 10 "Play Again" adds a small loop-arrow under the numeral |
| Skip (all) | hand-palm "stop" in a slashed ring |
| Reverse | two chasing arrows in a wajik loop |
| Skip Everyone (NM) | three stacked stop-palms fanning outward |
| Draw 2 (N/NM) | 2 card-backs fanned + `+2` stamp |
| Draw 4 colored (NM) | 3 fanned backs + `+4` stamp |
| Wild (N) / Wild (AW plain) | 4-shape pinwheel (▲●◆★) |
| Wild Draw 4 (N) | pinwheel + `+4` stamp |
| Wild Reverse Draw 4 (NM) | pinwheel + chasing arrows + `+4` stamp |
| Wild Draw 6 / 10 (NM) | pinwheel + `+6`/`+10` stamp, amber spark flecks at 10 |
| Wild Color Roulette (NM) | pinwheel inside a spinner-wheel with pointer |
| Discard All (NM) | hand dropping 3 cards into a down-arrow tray, suit-coloured |
| Wild Discard All (Exp) | same tray icon, gold, with pinwheel |
| Wild Reverse Draw 8 (Exp) | pinwheel + arrows + `+8` stamp |
| Wild Final Attack (Exp) | fanned open hand of cards over a burst — "all revealed" rays |
| Wild Sudden Death (Exp) | hourglass with amber-spark top — ALL-draw threat |
| 7 (swap rule active) | numeral 7 + two small swap arrows beneath (only when `sevenZeroEnabled`) |
| 0 (rotate rule active) | numeral 0 + circular rotate arrows beneath |
| Wild Skip / Skip Two (AW) | stop-palm / double stop-palm, gold |
| Wild Draw Two / Four (AW) | fanned backs + stamp, gold |
| Wild Targeted Draw Two (AW) | crosshair reticle over 2 backs + `+2` |
| Wild Forced Swap (AW) | two hands exchanging cards, gold |
| Coin — No Mercy side (Exp) | coin, ▲ flame glyph, "×2" |
| Coin — Mercy side (Exp) | coin, open palm offering, "7" |

## 3. Escalation Visual Language (+2 → +10, Sudden Death)

The stamp burst is the escalation carrier — consistent across card art, stack counter, and VFX:

Escalation = **scale + motion + warmth**, never darkness:

| Value | Stamp scale | Burst points | Treatment |
|---|---|---|---|
| +2 | 1.0 | 8 | flat paper stamp, ink text |
| +4 | 1.15 | 10 | soft-gold stamp |
| +6 | 1.3 | 12 | gold + thin amber rim, tiny wobble on land |
| +8 | 1.45 | 14 | amber-gradient fill, 2 spark flecks, stronger land-shake |
| +10 | 1.6 | 16 | amber gradient + cracked-edge burst + soft warm halo + pile shake |
| Sudden Death / Final Attack 25 | — | — | whole-card treatment: field warms toward coral, crack pattern radiating from medallion, soft danger rim `#D95959` — red appears **only** at this threat tier, and the card does not darken |

Shape + size + texture + motion escalate together, so the ladder reads in greyscale and in reduced-motion (colour-blind safe).

## 4. Card Back

Kopi ink `#3B332C` field, soft-gold **AMPUN! burst** small at center, surrounded by an original kawung-inspired interlocking-circle lattice in a slightly lighter warm brown `#4A4036` (tone-on-tone, 2-step). Thin soft-gold border inset 4%. The back is the one deliberately dark surface in the game — it must read as "face down" at a glance against the light table. Fully symmetric at 180° so piles never look "upside down". One back for all modes; mode identity is carried by the table felt, not the back.

## 5. Texture Atlas Plan

Distinct faces: Normal 54 + No Mercy ~40 + Expansion ~15 + All Wild 8 + back + coin faces ≈ **~118 unique faces**.

- **Atlas**: 4096×4096 KTX2 (Basis UASTC for faces — text needs the quality), 10×12 grid of 384×520 px cells (fits 5:7 + 4 px gutter). ~118 cells used.
- Mobile quality tier serves the same KTX2 transcoded; a 2048² ETC1S fallback atlas ships for low-end (slightly soft, still legible — corner indexes are drawn at ≥40 px in-cell).
- **Mipmaps: yes, full chain** (cards at table distance must not shimmer); gutters + padded cells prevent mip bleed.
- Back + hero top-card get a separate 512×768 texture so the discard close-up stays crisp.
- GPU cost: 4k UASTC ≈ 21 MB — fits the 64 MB budget with arenas (tracked in table-arenas.md).

## 6. Card Mesh

- **Rounded-corner extruded plane** (one shared geometry): front face, back face, thin edge strip. **~120 tris**; thickness **0.6 mm at card scale** (card = 63×88 game-units-mm) — enough to catch an edge highlight and read as an object when piled.
- One `InstancedMesh` for all table cards with per-instance UV offset (atlas cell) — keeps cards at ~2 draw calls (faces + hero card), inside the ≤100 draw-call budget.
- Hand cards on mobile render as screen-space sprites from the same atlas (no perspective distortion, perfect legibility).
- Pile = instanced copies with jittered rotation/offset, capped at 30 visible; beyond that the pile swaps in a baked "thick stack" mesh (~60 tris).

## 7. Production Checklist

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| card_atlas_faces_4k | Face atlas, ~118 faces | KTX2 (UASTC) | ≤24 MB GPU | M1 | make (AI-assisted motif fills, hand-finished) |
| card_atlas_faces_2k | Low-tier fallback atlas | KTX2 (ETC1S) | ≤6 MB GPU | M1 | make (downres) |
| card_back_hero | Back + hero-card texture | KTX2 | ≤1.5 MB | M1 | make |
| card_mesh_std | Rounded extruded card plane | glTF | ≤120 tris | M1 | make |
| card_mesh_stack | Baked thick-pile mesh | glTF | ≤60 tris | M2 | make |
| card_icons_src | Icon master set (~30 icons) | SVG | — | M1 | make |
| card_stamp_ladder | +2…+10 stamp art | SVG → atlas | — | M1 | make |
| coin_mesh_faces | Expansion coin mesh + 2 face textures | glTF + KTX2 | ≤200 tris, ≤256² | M2 | make |

Normal-mode faces are M1 (bots milestone ships all 5 modes — No Mercy/Expansion/All Wild faces are also M1; polish passes M4).
