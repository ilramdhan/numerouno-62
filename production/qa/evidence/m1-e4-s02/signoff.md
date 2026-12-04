# M1-E4-S02 — Card atlas + InstancedMesh cards: sign-off note

Evidence (shot 2026-12-04 from `dist-single/index.html`, page-shot.sh `--full --size 1600x1000`):
- `01-gallery.png` — `?cards=gallery`: all 96 atlas faces top-down (arena meshes hidden) + 4 face-down backs.
- `02-table.png` — `?cards=table&orient=landscape`: draw pile, discard pile, 8-card hand fan at seat 0, face-down fans at 5 opponent seats.
- `03-gallery-deutan.png`, `04-gallery-protan.png` — gallery viewed through `?cvd=deutan|protan` (Machado 2009 matrices, SVG feColorMatrix on the canvas).

Renderer (console, first frame): **cards = 1 draw call** (100 cards / 6 000 tris gallery; 48 cards / 2 880 tris table, 60 tris per card).
Table scene total **23 calls, 3 930 tris** (S01 arena was 20–22). Budget ≤100 calls / 150k tris: far inside.
Bundle: dist-single 612.2 kB / 159.6 kB gz (S01: 564.5 / 144.3; +48 kB, mostly face-drawing code).

## Against the AC / art bible
- **All faces per cards.md §2** — PASS: 0–10 × 4 suits, Skip, Reverse, Draw 2, Draw 4, Skip Everyone, Discard All × 4 suits;
  7-swap and 0-rotate variant faces × 4; Wild, Wild Draw 4, Wild Rev Draw 4, Draw 6, Draw 10, Roulette, Wild Discard All,
  Rev Draw 8, Final Attack, Sudden Death; 8 All Wild faces; 2 coin sides; 1 back. Unit test checks every rules `CardType` maps.
- **Draw calls ≈2** — PASS: 1 (one InstancedMesh, one material; front/back/edge picked per vertex in the shader).
- **§3 CVD** — PASS with the known caveat: under protan/deutan, Laut (teal) and Senja (rose) go almost the same grey,
  as the art bible's 2026-12-03 check predicted (ΔE ≈ 8.5). The ●/◆ corner glyph (top-left + mirrored bottom-right) tells them
  apart in both sims; Bara and Ungu stay distinct by tint. Numerals and icons are ink on paper medallion, readable in all three shots.
- **Trademark / §8** — PASS: wajik-diamond medallion, no oval, no R/Y/G/B set, upright numerals, original icons, red (`#D95959`)
  only on the Final Attack / Sudden Death threat rim.
- **Escalation ladder §3** — stamp grows +2→+10 (1.0→1.6 scale, 8→16 points, paper→gold→amber, sparks at +8/+10).

## Deviations (honest list)
1. **No KTX2.** The atlas is a runtime CanvasTexture, 2048² with 160×224 cells (spec: 4096² KTX2/UASTC, 384×520 cells,
   plus a 2048² ETC1S fallback). Adding a Basis encoder is a new toolchain dependency; `ponytail:` in cardAtlas.ts names the upgrade.
   GPU ≈ 21 MB with mips, which matches the spec's estimate.
2. **Fonts**: Baloo 2 / Bungee are not bundled; system rounded/heavy fallbacks (`ponytail:` in cardAtlas.ts). Numerals read fine.
3. Corner icons for actions are small (~20 px in-cell, under the spec's ≥40 px corner index); numerals meet the size.
   Revisit with the 4k atlas.
4. No separate hero-card 512×768 texture, no thick-stack pile mesh, no screen-space mobile hand sprites (cards.md §5/§6):
   later stories (animator / HUD). One shared back for all modes, as the spec says.
5. Rules are type-only on the main thread (offline-host guard test), so the atlas holds its own `CARD_SPEC`
   (colored + draw), typed `Record<CardType, …>` so tsc fails when rules adds a type.
6. Suits mapped from engine colours red→Bara, yellow→Laut, green→Senja, blue→Ungu (art-bible suit 1–4 order).

**Run result: OBSERVED — every face legible in the gallery, cards sit on the table in piles and fans, 1 draw call for all cards.**

Signed: technical-artist on behalf of art-director review queue, 2026-12-04.
