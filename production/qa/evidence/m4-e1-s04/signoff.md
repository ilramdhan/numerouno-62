# M4-E1-S04 — Avatar set + emotes (game wiring): sign-off

Date: 2026-12-04. Scope of this file: the game side (`src/client/`, `tests/`, `data/config/`). The asset
side (meshes, palette, clips, `reactions.json`) is signed off by the asset agent in `assets/m1/`.
Spec: `design/assets/avatars.md` (reaction table), `assets/m1/avatars/reactions.json`,
hand-off notes `assets/m1/avatars/src/notes_mesh.md` / `notes_anim.md` (git-ignored).

## 1. How the evidence was taken

- Dev server (`pnpm dev`), Chrome with SwiftShader WebGL (the flags `playwright.config.ts` uses), DPR 1.
  Throwaway Playwright scripts (not committed), same approach as M4-E2-S01.
- URL: `?play=bots&players=<n>&seed=<n>&motion=normal&manual=1`. The game is stepped with
  `window.game.step(5)` (83 ms of game time) and an injected `window.GAME_CLOCK` advanced by the same
  83 ms, so avatar clips run in step with the cards. Seeds: **12** for 4 players, **3** for 10 players.
- Reactions that have no host event yet are started through the new debug door
  `window.avatarReact(seat, key)` (§2). For the emote strip the match is frozen (`game.step(0)` only
  redraws and advances the avatars), so a bot's own play cannot cut the emote.
- Landscape = 1600×900, portrait = 430×932. Close-ups are a 3200×1800 window, cropped.
- Stills and sheets are JPEG quality 88–90 (folder 5.9 MB). Sheet tiles carry `<step>_<beat>` labels
  (`window.motionBeat.step`).

## 2. What changed

| File | Change |
|---|---|
| `src/client/scene/avatarReactions.ts` (new, pure) | `loadReactions` validates the parsed `reactions.json` (throws on a missing clip / `then` / prop / inverted thresholds); `reactionsFor(table, event, ctx)` / `reactionFor` map a host event to reaction rows; `resolveReaction(table, key, player, rng, scale)` for any key (weighted `choice`, `crowded` overrides by seat scale); `usedClips`; `seededRng(seed, stream)`. Owns the `AvatarEvent` type (re-exported from `avatars.ts`). |
| `src/client/scene/avatarConfig.ts` (new, pure) | `loadAvatarConfig` validates `data/config/avatars.json` like `motionConfig.ts` does motion.json ({value,min,max} knobs clamped, booleans, defaults reported); `flairSpot`, `avatarRoot` seat math. |
| `data/config/avatars.json` (new) | Every number the layer adds: blend times, alternate-idle chance, flair inset / side / gap share / scale / lift, local-seat show / back / drop / scale. |
| `src/client/scene/avatars.ts` | `REACT` table and `BIG_DRAW` removed. Reactions come from `reactions.json`: thresholds, `hold`, `loop`, `then` (collapse → `slump_idle`, cross-faded 0.1 s), `queue`, `settleFace`/`settleAt`, `choice`. All clips the file names are registered (checked at build, with the faces). Alternate idle (`idle_b`) at idle loop ends; per-avatar idle phase. Accessories attached through the existing `attach` path. Table flair as ONE merged mesh. Local-seat avatar. Crowded seats (seat scale < `thresholds.crowdedScaleBelow`) take a row's `crowded` clip (`collapse_far` → `slump_idle_far`); no root nudge. New API: `playReaction(player, me, key)`, options `{config, reactions, seed, ambient, onProp}`. `AvatarLayer` is backwards compatible (`createAvatarLayer(assets)` still works). |
| `src/client/scene/assets.ts` | Wardrobe glob now `{hair,top,acc}_*.glb`; `flair.glb` loaded by explicit import (a missing file fails the build / the load, no fallback). `M1Assets.flair`. |
| `src/client/scene/warung.ts` | `setSeats(players, localBack = 0)`: the local stool (and its blob shadow) follows the local avatar back. |
| `src/client/main.ts` | Loads `avatars.json`, builds the layer with the config, the `?seed=` cosmetic seed and `ambient = profile !== 'reduced'`; `window.avatarReact(seat, key)` next to `window.motionBeat`. |
| `tests/unit/client/avatarReactions.test.ts`, `avatarConfig.test.ts` (new) | 36 tests. |

`animator.ts`, `motionConfig.ts`, the HUD text and `tablePoses.ts` are untouched. The beat sync is
unchanged: a reaction starts inside `onEvent`, which `main.ts` still calls from the animator's cue.

Event → reaction (all keys read from the file):

| Host event | Reaction key | Notes |
|---|---|---|
| `CardPlayed` | `play_card` | face is now `grin` (file), was `smug` |
| `CardsDrawn` | `draw_card` / `draw_card_pile` (count ≥ `thresholds.drawPile` 3) / `big_draw_received` (count ≥ `thresholds.bigDraw` 6) | settle face `sweat` |
| `PlayerEliminated` | `mercy_eliminated` → hold → `slump` (loop); at 9–10 players the `crowded` pair `collapse_far` → `slump_idle_far` | prop `speech_ampun` surfaced through `onProp`, not drawn |
| `MercyCalled` | `mercy_call` | |
| `RoundEnded` | `win` for the winner, `lose` (clap or sulk, seeded pick) for every other avatar that is not eliminated | prop `confetti` surfaced, not drawn |

Reduced motion: clips still play (they are the reaction itself); the ambient part — alternate idles and
the per-avatar idle phase offset — is off. motion.json has no "ambient" flag (its flags are all card /
camera features), so `main.ts` derives it from the profile name.

Determinism: `?seed=` seeds the cosmetic RNG. Each avatar has its own stream (alternate idles), the
table has one (lose picks), so one avatar's picks never depend on another's. Clip *timing* follows the
frame clock, as before.

## 3. Budgets, measured in-game (`window.renderInfoMax`, peak over the run)

| | Before (M4-E2-S01) | After | Budget |
|---|---|---|---|
| 10 players, draw calls | 57 | **69** | ≤ 100 |
| 10 players, triangles | 49.7k | **53.7k** | ≤ 150k |
| 4 players, draw calls | not recorded in S01 (this build with the local avatar off: 27) | **33** | ≤ 100 |
| 4 players, triangles | not recorded (local avatar off: 27.4k) | **31.3k** | ≤ 150k |
| Flair, whole table | — | **1 draw call** (merged in `setSeats`) | no call per seat |
| JS main bundle, gzip | 218.9 kB | **224.7 kB** (819 kB raw) | ≤ 300 kB |
| Single-file build | — | 3.97 MB gzip (assets inlined) | — |

Where the +12 calls at 10 players come from: five bot accessories (5) and the flair (1) — measured
63 calls with the local avatar off — plus the local avatar with its headphones (6).

Per-avatar draw calls: body 2 (skin + face) + hair 1–2 (peci / bucket / cap / helm carry a second
primitive for the hair under the headwear) + top 1 + accessory 0–1 = **4–6**. Typical 4–5; 6 for
Pak Jaya (peci + glasses) and Dek Tole (cap + lollipop). This is above the "≤ 3–4 + accessory"
target by the body's face primitive and the two-primitive headwear, both in the pack since M1.

Checks: `pnpm test:unit` **516 passed** (29 files; before 480 / 27) · `pnpm lint` boundaries ok ·
`pnpm build` ok · `pnpm build:single` ok · `pnpm smoke` 1 passed.
`avatarReactions.test.ts` was run before the module existed and failed (import error, 0 tests), then
passed after the implementation. The crowded-seat tests (second pass) were also red first: 5 failed
(far clip not returned, `usedClips` without the crowded clips, bad crowded clip not rejected), then green. `avatarConfig.test.ts` was written after its module (not red first).

## 4. Screenshot index

| File | Shows |
|---|---|
| `01_landscape_4p.jpg` | 4 players, landscape: new looks, accessories (glasses on the hijab, towel), flair per seat, local avatar from behind below the fan. |
| `02_landscape_10p.jpg` | 10 players, landscape: nine different looks, flair in the gaps between the fans. |
| `03_portrait_4p.jpg` | 4 players, portrait. |
| `04_portrait_10p.jpg` | 10 players, portrait. |
| `05_landscape_4p_collapse_slump.jpg` | Real elimination at 4 players (seat 3): collapse on the beat, chin on the rim, slump loop, stool and avatar greyed. |
| `06_landscape_10p_collapse_slump.jpg` | Real elimination at 10 players (seat 8) with `collapse_far` → `slump_idle_far`, avatar on its seat anchor. |
| `07_portrait_10p_collapse_slump.jpg` | The same beat in portrait. |
| `08_landscape_4p_win_lose.jpg` | Round end at 4 players: the winner's `win` clip. Every other bot is already out in this seed, so no `lose` shows here — see row 4 of `09`. |
| `09_emotes_in_game_4p.jpg` | In-game, via `window.avatarReact`: the six emotes; `timer_low` / `eliminator` / `big_draw_played`; `lose` / `win` / `mercy_call`; `draw_card_pile` / `big_draw_received` (settle face `sweat`) / `play_card`. |
| `10_seat0_back0_covers_hand_landscape_4p.jpg` | **Overlap proof**: local avatar on its seat anchor (back 0): the head covers the middle of a 19-card fan. |
| `11_seat0_back07_big_hand_landscape_4p.jpg` | Local avatar 0.7 m back, same moment (camera on the big-draw focus shot, the tightest framing): no card covered. |
| `12_seat0_back07_big_hand_portrait_4p.jpg` | The same in portrait. |
| `13_seat0_landscape_10p.jpg`, `14_seat0_portrait_10p.jpg` | 10 players: no card covered; also one eliminated bot at rest. |
| `15_seat0_own_elimination_sweep_landscape_4p.jpg` | Residual (§6): when the local player is eliminated, the swept-off cards pass the local avatar's head. |
| `16_10p_collapse_plain_vs_rejected_nudge_vs_far_clip.jpg` | 10 players, all bots collapsed, same camera. Top: shipped `collapse`, no nudge. Middle: the rejected root nudge (first pass). Bottom: `collapse_far`, no nudge — shipped. |
| `17_closeup_flair_accessories_4p.jpg`, `18_closeup_flair_accessories_10p.jpg` | Close-ups: glasses, headphones, lollipop, towel attached; flair standing on the felt, inside the rim, beside the fans. |
| `19_all_collapsed_10p_landscape.jpg` | 10 players, every bot in `slump_idle_far` after the chained `collapse_far`. |
| `20_all_collapsed_4p_landscape.jpg` | 4 players, every bot in `slump_idle` (the normal pair). |
| `23_closeup_collapse_far_10p.jpg` | Close-up of `19`: hips on the stools, heads against the outside of the rim. |
| `21_single_file_build_10p.jpg` | `dist-single/index.html` opened from disk: same picture (accessories + flair inlined). |
| `22_reduced_motion_10p.jpg` | `?motion=reduced`: avatars and flair unchanged, reactions still play. |

Every image was opened and looked at. Nothing found wrong in colours (palette rows), attachment,
flair height or z-fighting.

## 5. Decisions and deviations

- **Local-seat avatar: shown**, 0.7 m back from its seat anchor, stool and blob shadow moved with it
  (`avatars.json` `seat0.show` / `seat0.back`). On the anchor it covers the hand (`10_…`); at 0.7 m it
  covers no card of the fan in landscape or portrait, 4 or 10 players, at rest, in the big-draw focus
  shot with a 19-card fan; its own `shout` / `win` / `shock` clips were checked in landscape at 4 players. The camera, the fan and
  the HUD are untouched. `seat0.show: false` is the one-line switch back to M1 behaviour.
  It wears the preset before the bots' (`Bli Wayan` at any count), so no look repeats up to 10 players.
- **9–10-player collapse: posed clips, no root nudge (owner decision 2026-12-04).** The first pass
  slid a collapsed avatar 0.107 m forward and 0.1125 m up; that left it hanging ~11 cm over its stool
  and was **rejected**. The code path, the `crowdedCollapse` knobs in `avatars.json` and their
  defaults in `avatarConfig.ts` are removed: an eliminated avatar stays on its seat anchor. Instead
  the anim agent authored `collapse_far` / `slump_idle_far` (longer spine / neck lean, hips on the
  stool, root never lifted), and `reactions.json` names them as the `crowded` override of
  `mercy_eliminated` and `slump`, used when the seat scale from `seatAnchors` is below
  `thresholds.crowdedScaleBelow` (1.0). Both rows are resolved with the same scale, so the pair never
  mixes; the local seat (scale 1) keeps the normal pair.
  Honest result: the rig cannot reach the rim top at 0.85 scale with the hips seated. The face rests
  against the outside of the rim with the **chin 6.3 cm below the table top** (asset measurement,
  `notes_anim.md` §11; the shipped `collapse` un-nudged is 11.7 cm below). In-game (`06`, `07`, `16`
  bottom, `19`, `23`): pelvis on the stool, nothing floating, no face sunk into the rim. See §6 for
  what the game camera shows of the face.
- **Flair is drawn at 0.6 × its authored size** (`flair.scale`). The pack models are chibi-sized (the
  gorengan plate is 0.37 m wide); the gap between two full fans at 5–10 players is roughly 0.1–0.2 m.
  Placement: on the felt (`lift` 0.025), 0.2 m inside the rim, to the avatar's right by 0.9 m, capped
  at half the distance to the nearest neighbour's rim point (so it lands in the gap). The local seat's
  flair uses a wider offset (1.9 m) because the own fan is much wider.
- **`play_card` face** follows the file (`grin`), not the old hardcoded `smug` (approved, see below).
- A finished one-shot now restarts the idle at full weight from its first frame instead of fading it
  in over 0.2 s: every one-shot ends on the idle base pose (file `meta.notes`), so this has no pop, and
  the old fade let the bind pose bleed in while both weights were below 1.
- `window.avatarReact` is unguarded, like `window.motionBeat` / `window.renderInfo` (same pattern,
  "players never see it"). The project has no `?emote=`-style URL door, so none was added.

### Owner decisions, 2026-12-04 (decided)

- Colourways: approved.
- `play_card` face `grin`; `smug` for a played +6 and up (`big_draw_played`): approved.
- `thresholds.drawPile: 3`: approved.
- Flair at 0.6 × size: approved. Known issue, not fixed now: the gorengan plate can touch a corner of
  a full 12-card fan at 3–4 players.
- The seat-0 avatar stays on; it will be tuned with the HUD story M1-E4-S04 through
  `data/config/avatars.json` (`seat0.back` / `scale` / `show`).
- 9–10-player collapse: no root lift; posed clips (above).

## 6. Residuals

- **`collapse_far` hides most of the dizzy face from the landscape game camera.** The longer lean
  pitches the head forward, so for the seats on the far arc (10 to 2 o'clock) the camera sees the top
  of the head or the headwear (cap, peci, bucket hat cover the face completely); only a sliver of the
  eyes shows at the rim on bare-headed avatars. With the shipped `collapse` un-nudged the eyes were
  visible above the rim (`16_…` top vs bottom). The pose reads clearly as "slumped against the table",
  but the face swap no longer carries it at 9–10 players. Not worked around in code (no nudge).

- **Own elimination sweep** (`15_…`): the elimination beat sweeps the local hand off the table toward
  the player; for about 0.5 s those leaving cards pass behind the local avatar's head. The readable
  fan is never covered; this is the discard animation of a player who is already out.
- **Local collapse has no table under it**: 0.7 m back, the local avatar's collapse folds forward in
  the air (seen from behind it reads as a slump). Not nudged to the table: it would leave its stool
  by 0.7 m.
- **Flair vs very large hands**: with 12 shown cards per opponent the clearance between a flair's
  centre and the nearest card edge is roughly 0.03–0.19 m by player count (computed from `tablePoses.slot`
  with a throwaway probe; 3–4 players are the tightest because of the fan's spin); the gorengan plate (radius 0.11 m at 0.6 scale) can touch a corner of a full fan
  there. With 7-card hands every count has about 0.06 m or more.
- **Flair vs the collapse flail**: the left hand's widest sweep (0.52 m) can pass over the flair of the
  neighbouring gap at 9–10 players; it does not touch the avatar's own flair (which is on its right).
- **Per-avatar draw calls 4–6** (§3), above the 3–4 target.
- Eliminated avatars stay collapsed until the next `setSeats`, as before; there is no next-round reset
  yet because the offline debug flow has no second round.
- Desaturation is still the colour multiply from M4-E2-S01; the flair is not greyed with its seat.

## 7. Open questions

1. **Bottom-centre screen space**: in landscape the local avatar's head sits in the bottom centre,
   where the M1-E4-S04 HUD may want its hand controls. If the HUD needs that area, raise `seat0.back`,
   lower `seat0.scale`, or set `seat0.show: false`.
2. (closed 2026-12-04: `drawPile: 3` and the `grin` play face are approved.)
3. **Duplicated big-draw line**: `motion.json` `bigDraw.recoilCount` (6) decides *when* the animator
   fires the draw cue (at the stream's landing instead of at its start) and `reactions.json`
   `thresholds.bigDraw` (6) decides *which* clip plays. They must stay equal or a recoil would start on
   the wrong beat. Not refactored (animator untouched); a unit test tying the two together, or one
   source for both, belongs to the next animator change. `AvatarClip` in `animator.ts` still lists the
   six M1 clip names; it is only the cue's tag, mapped back to an event by `avatarEventFor`.
4. Should the flair of an eliminated seat grey out or tip over?

## 8. Left for M3-E5-S02 and later

- New host events: `big_draw_played` (queued after the play slam — `queue` is implemented and
  reachable through `playReaction`), `eliminator`, `timer_low`.
- Manual emote wheel (UI + protocol); the layer side is `playReaction(player, me, 'emote_<name>')`.
- Props: `speech_ampun` (burst at 0.79 s, anchor head) and `confetti` (0.42 s, above head) arrive in
  `AvatarLayerOptions.onProp` as `{player, seat, key, data}`; nothing draws them. `main.ts` passes no
  handler yet.
- Avatar customiser (must honour `palette.json` `incompatible`), nameplates, a true saturation drop.
