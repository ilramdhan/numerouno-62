# Asset Spec — Avatars

Updated: 2026-12-03 · Owner: Art Director · Parent: `design/art-bible.md`

## 1. Character Approach

**Chibi low-poly** (2.5-head proportion, oversized head + hands): emotion reads at small on-screen size across a 10-seat arc, which is the whole job. Flat-colour vertex/palette texture (one shared 256² palette strip — no per-character textures), chunky silhouettes, no facial bones — faces are **swappable emissive face decals** (texture swap on a face plane), the cheapest expressive tech there is.

Seated-only in v1: characters exist waist-up behind the table (plus stool). Saves half the rig and all locomotion.

## 2. Customization Slots (v1)

| Slot | Options at launch | Notes |
|---|---|---|
| Skin tone | 6 | palette swap |
| Hair / head gear | 8 (incl. peci, slick, hijab option, bucket hat, helm ojek) | hijab and peci styled respectfully, purely as everyday wear |
| Top | 6 (tee, batik-inspired shirt with original motif, jacket, jersey) | palette swap × 4 colourways each |
| Accessory | 5 (glasses, headphones, towel-on-shoulder, none…) | |
| Table flair | 4 (drink: kopi/teh/es jeruk; snack) | sits on table edge, pure charm |

All combinatorial via mesh attach + palette swap; zero unique textures per combo.

## 3. Reactions / Emotes

Face decal + 1 body anim + optional prop, triggered by game events:

| Event | Reaction |
|---|---|
| Plays big draw (+6 and up) | smug lean-in, "sadis" grin decal |
| Receives big draw | recoil, hands to head, sweat-drop decal |
| **Hits 25 (mercy eliminated)** | collapse onto table, white "AMPUN!" speech burst, dizzy-spiral eyes; then slump idle |
| Eliminates someone | double fist-pump + laugh decal |
| MERCY call (last card) | stands half-up, shout pose, open mouth decal |
| Win | stands, arms up, confetti interaction; others clap or sulk (random per loser) |
| Turn timer low | fidget, glance at wrist |
| Manual emotes (wheel, 6) | laugh, cry, shock, angry, taunt-wave, thumbs-up |

## 4. Rig & Animation Budget

- Rig: **18 bones** (root, spine×2, neck, head, shoulder/arm/forearm/hand ×2, 2 props bones, face-plane bone; no fingers, no legs below stool).
- Mesh: **≤2,500 tris per avatar** + ≤800 tris gear total → 10 players ≈ 33k tris worst case but budgeted at **≤5k each incl. gear = 50k** ceiling (table-arenas.md assumes this).
- Animations (shared skeleton, one clip library, ~20 clips): idle A/B, fidget, play-card, draw-card ×2 (one card / pile-of-pain), recoil, smug, collapse, slump-idle, fist-pump, shout-AMPUN, win, clap, sulk, 6 manual emotes. Clips ≤2 s except idles; 24 fps baked, meshopt-compressed; total anim data ≤1.5 MB.
- Face decals: one 1024² atlas, 16 faces (neutral, blink, grin, shock, dizzy, cry, laugh, angry, smug, shout, sleep…).
- Perf: `SkinnedMesh` ×10 is the main CPU cost — update skinned avatars at half-rate (30 Hz) when not reacting; off-turn idle avatars can drop to 15 Hz on the low tier.

## 5. Build vs Source — Recommendation

**Hybrid (recommended):** start from **Quaternius CC0 modular character packs** (Ultimate Modular Humans — rigged, low-poly, CC0) for base body + rig, then restyle to chibi proportions, add original heads/gear (peci, hijab, ojek helm are custom — no CC0 pack has them), and author reactions ourselves. Kenney (CC0) for stool/drink/snack props.

- Why not pure-make: a body+rig from scratch costs ~2 weeks of the schedule for zero brand value — the identity lives in heads, gear, and reactions.
- Why not pure-source: stock characters won't read Indonesian or chibi, and emotes ARE the schadenfreude pillar.
- **License notes**: Kenney and Quaternius are CC0 1.0 — no attribution required, commercial OK, modification OK. Keep a `docs/licenses/assets.md` ledger anyway (source URL, date, files) for the launch legal re-check. Never use "free" packs without an explicit CC0/CC-BY license file; CC-BY requires in-game credits if used. **No AI-generated likenesses of real people.**

## 6. Production Checklist

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| char_base_body_01 | Chibi base body, rigged (18 bones) | glTF | ≤2.5k tris | M1 | CC0 (Quaternius) restyled |
| char_palette_strip | Shared colour palette texture | KTX2 256² | trivial | M1 | make |
| char_face_atlas_01 | 16 face decals | KTX2 1024² | ≤1 MB | M1 | make |
| char_gear_hair_set | 8 hair/headgear meshes | glTF | ≤500 tris ea | M1 (4) / M3 (4) | make |
| char_gear_top_set | 6 tops | glTF | ≤400 tris ea | M1 (3) / M3 (3) | make + CC0 base |
| char_gear_acc_set | 5 accessories | glTF | ≤200 tris ea | M3 | make |
| char_flair_props | Drinks + snacks | glTF | ≤150 tris ea | M3 | CC0 (Kenney) |
| char_anim_library | ~20 shared clips | glTF (meshopt) | ≤1.5 MB | M1 core 8 / M2 rest | make |
| char_bot_presets | 10 pre-built bot looks (combos only) | JSON | — | M1 | make |

M1 needs: base body, 4 hairs, 3 tops, core 8 anims (idle, play, draw, recoil, collapse, shout, win, clap) — enough for offline bots. Customization UI is M3 with accounts.

## 7. Amendments (M4-E1-S04, 2026-12-04)

The spec above is unchanged. What shipped in story M4-E1-S04 "Avatar set + emotes" deviates from it in four places (reasons: `assets/m1/DECISIONS.md`, "Avatars"):

- **Palette strip is 256 × 512**, not 256² (§1, §6 `char_palette_strip`): the 21 new colour rows sit below the M1 rows. Still one shared texture, shipped as a PNG without mips; the width, and so every M1 U offset, is unchanged.
- **The mouth accessory is a lollipop** (§2 Accessory "…"): a toothpick is under 1 px at the 10-seat camera distance. Accessories: glasses, headphones, towel-on-shoulder, lollipop, none.
- **Body, gear and flair are original, script-generated work**, not restyled Quaternius / Kenney CC0 packs (§5, §6 Source column). No third-party mesh or texture is used; ledger: `docs/licenses/assets.md`.
- **23 clips**, against "~20" (§4): the 8 M1 clips (with `collapse` re-authored for the real table distance) plus `idle_b`, `fidget`, `draw_card_pile`, `smug`, `slump_idle`, `fist_pump`, `sulk`, the six emotes, and `collapse_far` / `slump_idle_far`, the collapsed pair for the 0.85-scale seats at 9–10 players (hips on the stool, no root lift; the chin rests 6.3 cm below the table top, against the rim). Loops (`idle`, `idle_b`, `slump_idle`, `slump_idle_far`) are 4 s; every other clip is at most 2 s.
