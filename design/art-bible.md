# Art Bible — NumeroUno +62

Updated: 2026-12-03 · Owner: Art Director · Status: Draft for user review
Scope: visual source of truth for all assets. Specs per category live in `design/assets/`.

## 1. Visual Pillars

1. **Readable first, pretty second** (from brief pillar 3). Every card is identifiable at 160 px wide on a 6" phone. Any decoration that costs legibility loses.
2. **Warung warmth, kartu sadis bite.** The world is a gentle, sunlit Indonesian everyday; the *cards* and *penalties* are where cruelty shows — scale, shake, warm glow, stamps. Contrast calm ↔ cruel is the identity.
   **Comfort for long sessions**: soft, low-saturation blends, light backgrounds, no harsh contrast jumps outside penalty moments — the screen must be restful to stare at for 25 minutes.
3. **Weight over fidelity.** Low-poly, flat-shaded-plus-gradient. Physicality comes from motion, shadow blobs, and chunky silhouettes, never from texture detail (60 fps / 150k tris budget, PRD §6).
4. **Original and lawyer-proof.** Zero visual kinship with UNO/Mattel trade dress: no red oval logo, no white center oval on cards, no red/yellow/green/blue suit set, no serif-italic numeral style. Also zero asset copying from mainwarga62.id.
5. **Colour-blind safe by construction.** Colour is never the only channel: every suit has a unique shape glyph printed on every card and used in every UI colour reference.

## 2. Style Direction

### Chosen: "Warung Senja" (golden-hour warung) — v2, replaces "Pasar Malam Neon" per user direction 2026-12-03

Low-poly stylized 3D in soft late-afternoon light: warm paper and pastel tones, gentle two-step shading, low saturation, no hard blacks. Playful but calm — built for 25-minute sessions without eye strain. Decorative language unchanged: **abstract geometric motifs inspired by batik repetition** (parang diagonals, kawung interlocking circles, truntum dots) — always redrawn as original geometry, used as borders/fills only, never traced from real batik, and **no sacred or ceremonial motifs** (no wayang deities, no mosque/temple silhouettes as decoration). Humor and warmth come from props (teh crates, bakso cart, plastic stools) and avatar emotes.

Why it wins: the light, muted base is restful for long sessions (user requirement) and makes penalty moments pop harder by contrast — escalation reads through **scale, motion, and warmth** (growing stamps, shakes, amber glow), not scene darkness; pastel fields with dark ink are the best-case legibility setup; still unmistakably ID without folkloric kitsch.

### Alternatives considered

| Direction | Pros | Cons — why not |
|---|---|---|
| **Pasar Malam Neon** (v1 choice: indigo night + neon) | Hides low-poly cheapness; dramatic | **Rejected by user**: too dark, fatiguing for long sessions, not the comfortable playful tone wanted |
| **Kios Retro 90s** (sticker-sheet pop, airbrush gradients, kaset-era type) | Strong meme/nostalgia energy for ID millennials | 2D-first language fights the 3D table pillar; risks reading as a brand pastiche; harder to keep original |
| **Flat Minimal Deluxe** (solid colors, no theme) | Cheapest, safest perf | Throws away pillar 4 (Indonesia-first) and all brand personality |

Daylight exposing low-poly edges is mitigated by soft gradient ambient (no harsh key), rounded silhouettes, and vertex AO baked into arena meshes.

## 3. Colour System

> **Amended 2026-12-04 (user decision):** suit colours move to the familiar warm-red / yellow / green / blue families (Bara ▲ `#E0483E`, Kunyit ● `#F2C230`, Daun ◆ `#3FA65A`, Laut ★ `#2F7FD0`, starting values) so players read the rules instantly; wilds move to an ink field with a 4-colour shape pinwheel; the back moves to warm brown `#5A4636`. The other trade-dress limits stay (no oval, no border frame, no slanted numerals, wajik medallion, shape glyphs). This overrides the R/Y/G/B bans in §1 pillar 4, §8 and the table below. Source of truth for the new set: `production/asset-briefs/fable-asset-pack-prompt.md` §2.1. Accepted risk: closer to genre trade dress — legal re-check before launch.

Suits are **named**, shaped, and coloured — the hue set deliberately avoids the R/Y/G/B quartet.

Soft pastel fields, one shared dark warm ink. All ratios below verified 2026-12-03 by hand via WCAG 2.x relative luminance (sRGB linearisation, L = 0.2126R′+0.7152G′+0.0722B′, contrast = (L₁+0.05)/(L₂+0.05)).

| Suit | Name (ID) | Shape glyph | Hex (field) | Ink on field | WCAG contrast (verified) |
|---|---|---|---|---|---|
| Suit 1 | **Bara** (ember) | ▲ triangle (flame) | `#F6A48B` soft coral | `#3B332C` | 6.25:1 ✓ |
| Suit 2 | **Laut** (sea) | ● circle (bubble) | `#8FD4CD` soft teal | `#3B332C` | 7.35:1 ✓ |
| Suit 3 | **Senja** (dusk) | ◆ diamond (wajik) | `#F2AEC1` dusty rose | `#3B332C` | 6.84:1 ✓ |
| Suit 4 | **Ungu** (violet) | ★ star | `#C5B8EE` soft lavender | `#3B332C` | 6.76:1 ✓ |
| Wild | **Liar** | 4-shape pinwheel | `#F0D48A` soft gold | `#3B332C` | 8.55:1 ✓ |

Neutrals (light UI): **ink** `#3B332C` (kopi — text, outlines, card backs base), **paper** `#FAF3E7` (UI background, card face base; ink on paper **11.23:1 ✓**), **panel** `#F1E6D4` (ink on panel **10.03:1 ✓**), mist `#A89F94` (disabled), **danger text** `#B23A3A` (on paper **5.35:1 ✓**, body-text safe), **danger fill** `#D95959` (soft; on paper **3.45:1 ✓ large glyphs/icons ≥3:1 only**, never body text). Red stays reserved for threat (elimination, Sudden Death, MERCY moments) — never a suit, and always the softened pair above, never pure red.

Rules: floor is **4.5:1 for numerals/ink on field** (all suits pass above); **3:1 for large glyphs/icons**. Suit colours as text/glyphs **on paper fail** (1.8:1 for the worst) — never set suit-coloured marks on paper; show a suit as an ink glyph inside a suit-coloured chip instead. The shape glyph appears beside the numeral on every card and next to every colour swatch in UI (colour-picker, legal-move hints). Wild cards never use the four suit hues together in a quadrant layout (trade-dress echo); they use an ink pinwheel of the four *shapes* on the soft-gold field.

> CVD check 2026-12-03 (Machado 2009 sim, CIELAB ΔE): closest pair normal Bara–Senja 25; **protan/deutan Laut–Senja ≈ 8.5 (near-collision)**; tritan Bara–Senja 10.7. Shape glyphs ▲●◆★ are therefore mandatory, never optional; legal-move hints and colour-picker must always show the glyph. Optional fix if playtests show confusion: darken Laut toward a deeper teal.

## 4. Typography (Google Fonts only)

| Role | Font | Notes |
|---|---|---|
| Logo / big stamps ("AMPUN!", "+10!", "SADIS!") | **Bungee** | chunky, upright, nothing like UNO's italic serif |
| Headings / buttons | **Baloo 2** 600–800 | rounded warmth, excellent ID/Latin coverage |
| Body / HUD / numbers in tables | **Plus Jakarta Sans** 400–700 | literally Jakarta; superb small-size legibility, tabular numerals |
| Card numerals | Baloo 2 ExtraBold, outlined +2 px ink stroke | baked into the card atlas, not live text |

Minimum sizes: 14 px body mobile, 12 px captions, never lighter than 400.

## 5. Lighting & Materials

- **Soft golden-hour key** (~4500K, low angle, gentle) + high warm hemisphere ambient (cream sky / warm sand ground) — shallow shading, no deep shadows, no hard blacks anywhere in the scene. Blob shadows (soft, low-opacity decals) under cards and avatars; no real-time shadows on the quality floor.
- **Warm accents, not neon**: paper lanterns, fabric awnings, soft string bulbs at dusk arenas — unlit emissive kept low-intensity and warm (amber, never saturated colour).
- Materials: `MeshLambert`/`MeshToon` tier for props with baked vertex AO (keeps low-poly edges soft in daylight); cards use unlit (`MeshBasicMaterial`) with the atlas — cards must look identical on every device tier.
- Baked lightmaps per arena (see table-arenas.md). No bloom dependence; desktop may add a very mild warm bloom, mobile needs none.
- **Escalation lighting**: as the pending stack grows, warmth rises — the table area gains a soft amber glow, the stamp burst scales up and the pile gives a small shake per restamp (spec in vfx-audio-cues.md). The scene never darkens. Reduced-motion mode swaps motion for a static warm tint + the numeric counter.

## 6. Camera Framing

- **Table view** (default): ~35° elevation over the table, player's hand docked at screen bottom in screen-space (not in the 3D scene on mobile). FOV 45° desktop / 55° portrait mobile.
- Portrait mobile: table fills upper 55% of screen, hand fan lower 30%, HUD edges (see ui-hud.md).
- Discard pile is the hero: centred, largest readable element after your own hand; the top card gets a dedicated close-up quad (hi-res) so rules state is never ambiguous.
- Reaction moments (mercy elimination, win) cut to a 1.5 s avatar close-up camera, skippable, disabled in reduced-motion.

## 7. Brand / Logo — "NumeroUno +62"

> **Renamed 2026-12-03:** title is now **NumeroUno +62** ("numero uno" = "number one", ES/IT). The wordmark below still reads AMPUN! and **needs a redesign** (fable, before M1-E4 title/logo work). The AMPUN! speech burst itself stays as the MERCY call button and elimination stamp.

- Wordmark: **AMPUN!** in Bungee, kopi ink `#3B332C` with a soft-gold `#F0D48A` burst fill, set inside an original **jagged speech-burst** (komik "shout" bubble — pointedly not an oval, not red). Slight upward arc, hand-tweaked exclamation. (Concept unchanged from v1; recoloured for the light palette.)
- The **+62** sits as a small rectangular badge (ink on soft coral `#F6A48B`, rounded 4 px) clipped to the burst's lower-right — styled like a phone-code tag / stamp, nodding to ID internet culture.
- Motif: a thin parang-inspired diagonal tick pattern along the burst's lower edge, original geometry.
- Clearspace = height of the “+62” badge on all sides. Mono version: single-colour kopi ink on paper. Favicon/app icon: the burst with just “A!”.
- The logo is also the **MERCY call button** art basis (pressing it literally shouts AMPUN!) — brand and mechanic are one gesture.

## 8. Do / Don't

**Do**
- Shape glyph wherever a suit colour appears.
- Big silhouettes, 2–3 value steps per prop, soft warm accents for charm.
- Soft blends and low saturation by default; save scale + shake + amber glow for penalty moments.
- ID-first copy baked into art ("SADIS!", "AMPUN!", "AWAS!") with EN string-table equivalents.
- Reserve the danger pair (`#B23A3A` text / `#D95959` fill) for threat/elimination states only.
- Keep every decorative motif abstract-geometric and original.

**Don't**
- No oval of any kind as a card or logo frame; card medallion is a **wajik diamond**.
- No red/yellow/green/blue as a four-colour set anywhere (including charts and team colours).
- No UNO-like italic drop-shadow numerals; numerals are upright Baloo 2.
- No neon, no dark-scene drama, no pure black `#000` or pure white `#FFF` surfaces; no suit-coloured text/glyphs on paper (fails contrast — use ink-in-chip).
- No traced/sampled batik, no sacred or religious motifs, no real brand logos on props (teh crates are fictional brands).
- No assets, sprites, or layouts lifted from mainwarga62.id.
- No colour-only state communication, ever.

## 9. Production Checklist (brand-level assets)

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| ui_logo_numerouno_full | Full-colour wordmark + burst | SVG + PNG@2x | ≤40 KB | M1 | make |
| ui_logo_numerouno_mono | Mono wordmark | SVG | ≤20 KB | M1 | make |
| ui_icon_app_512 | App/PWA icon set (512/192/96) | PNG | ≤120 KB total | M1 | make |
| ui_glyph_suits_01 | 4 suit shape glyphs + wild pinwheel | SVG | ≤10 KB | M1 | make |
| ui_palette_tokens | Colour tokens file (design + CSS vars) | JSON | — | M1 | make |
| font_bundle_01 | Bungee, Baloo 2, Plus Jakarta Sans subsets (latin + ID) | WOFF2 | ≤180 KB total | M1 | CC0/OFL (Google Fonts) |
