# M1-E4-S09 sign-off: wire the M1 asset pack into the client

Date 2026-12-04. Browser: Chrome (SwiftShader WebGL, the Playwright check flags). Screenshots taken by a
throwaway Playwright script (not committed) against `dist/` served over HTTP and `dist-single/index.html` opened via `file://`.

## AC results

| AC | Result |
|---|---|
| 1 Loader | `src/client/scene/assets.ts`: one module, KTX2Loader (default transcoder path: three resolves `libs/basis/*` via `new URL(…, import.meta.url)`, which Vite emits in `dist/` and inlines as data: URIs in `dist-single/`) + MeshoptDecoder + a LoadingManager URL table for the GLBs' relative texture URIs. Any failure rejects; `main.ts` shows the stack in an on-page box and rethrows. No PNG fallback. Verified loading with zero console errors in both builds (`single-file-4p.png` is the `file://` run). |
| 2 Card keys | `cardKeys.ts` maps faces to `card_atlas.json` keys. `tests/unit/client/cardKeys.test.ts` builds every deck (normal, noMercy, expansion, allWild configs from `data/config/modes/`) with `buildDeck`, adds 7-swap / 0-rotate variants, and checks every face plus back + coins, and that together they cover all 97 atlas keys. Old `cardAtlas.ts` + test deleted. |
| 3 Avatars | `avatars.ts`: bots at every non-local seat from `bot_presets.json` (cycled), palette U offsets (skin / hair / under-hair / top) on cloned no-mip textures, face swap by UV offset, hair + top re-bound by bone name. Clips: CardPlayed→play_card (smug), CardsDrawn→draw_card or recoil when ≥ 6 (shock), PlayerEliminated→collapse (held), MercyCalled→shout, RoundEnded→win (laugh), then fade back to idle. Reactions fire when the animator has shown the update. Local seat has no avatar. Mixers update at 30 Hz. |
| 4 Budgets | See table. Single-file decision below. |
| 5 Tone | See "Tone". |
| 6 Evidence | This folder. |
| 7 Green | vitest 377/377, lint ok, `pnpm build`, `pnpm build:single`, `pnpm test:e2e` 3/3 (includes smoke `@boot`). |

## Red-first evidence (AC2)
- Variant suffix removed from `cardKey`: 2 tests fail (coverage: `n7_*_swap` / `n0_*_rotate` keys unused; `cellOf` returned `n7_red` instead of `n7_red_swap`).
- `back` renamed to `cardBack`: 2 tests fail (back/coins, cellOf). Restored: 8/8 pass.

## Budgets (renderer.info, `?play=bots`, peak since boot)

| Scene | Draw calls | Triangles |
|---|---|---|
| 4p landscape 1600×900 | 24 | 27,316 |
| 4p portrait 430×932 | 24 | 27,316 |
| 10p landscape | 57 | 45,302 |
| 10p portrait | 57 | 45,534 |
| card gallery (one InstancedMesh, 100 cards) | 1 | 11,600 |

Budget ≤ 100 calls / ≤ 150k tris: met at 10p with margin (~4 calls per avatar: body, face, hair, top).

## Bytes
- JS bundle (`dist/assets/index-*.js`): 775 KB, **211 KB gzip**. Basis transcoder: 57 KB js + 527 KB wasm (249 KB gzip).
- Assets loaded at runtime, `dist/` 4p (resource decodedBodySize incl. page + JS + transcoder): **6.36 MB**; pack files alone ≈ 4.9 MB (4k atlas 1.88 MB, lightmap 1.02 MB, felt 0.82 MB, warung atlas 0.55 MB, faces 0.18 MB, GLBs ≈ 0.45 MB).
- `dist-single/index.html`: **6.22 MB** (3.87 MB gzip).

## Single-file decision (AC4)
`build:single` uses the **2k ETC1S atlas (467 KB)**, inlined; the 4k UASTC atlas (1.88 MB, ≈ 2.5 MB as base64) is tree-shaken out
(`import.meta.env.MODE === 'single'` folds at build time; the single file holds 6 KTX2 data URIs: 4 env + faces + 2k atlas).
Everything stays inline so the single file still opens from disk with no network. The folder build uses 4k, or 2k when
`maxTextureSize < 4096`. At the card's on-screen size the 2k faces read fine (`single-file-4p.png`).

## Tone (AC5)
Cause of "darker than Blender": three's `MeshBasicMaterial` multiplies the lightmap by 1/π (`meshbasic.glsl`). WARUNG_TUNING:
`lightMapIntensity: Math.PI`, `toneMapping: 'none'`, `exposure: 1`. Compared with `assets/m1/preview/warung_landscape.png`:
stall, awning, menu board, floor tiles and felt match in brightness and hue; sun dapple on the floor reads the same.
Stools use the plain lit material tinted per seat (the lightmap is not bound to them; their UV2 is their own).

## Comparison notes
- `4p-landscape.png` vs preview: same framing and palette; the preview has 6 stools / no avatars, ours has 3 bots + your green stool.
- Portrait: table in the upper half, hand readable, red-white mat and sandals as in `warung_portrait.png`.
- 10p: crowded scale 0.85, no avatar covers the hand; bots hold face-down fans. Seat 10 o'clock and 2 o'clock bots sit close to the rim.
- `mid-animation.png`: 6p mid round, bots in play/draw poses, a card in flight.

## Fixes made to the unreviewed Fable draft
Avatar/stool placed at the anchor (README: origin = floor under stool centre; draft pushed 1.15× and rotated +π = facing away);
stool glb node scale (0.225, quantized mesh) was dropped, giving huge stools; reactions used absolute player index instead of
seat relative to you; under-hair (`avatar_hair`) offset was ignored; palette textures kept mips; big draw threshold 4 → 6;
one-shot clips never returned to idle; transcoder `?url` + fake path replaced by KTX2Loader's own default; lint now allows
client imports from `assets/`.

## Known gaps
- No name plates / HUD (S04). Elimination and win clips are mapped but not seen in a screenshot (a round rarely ends in the shot window).
- Swiftshader only; real-GPU fps not measured (M4-E3-S01).
- `cards.ts` edge faces sample the cell's gutter colour; fine at table distance, unverified in close-up.
- Main JS chunk > 500 KB warning (three + loaders); code-splitting deferred to the perf pass.
