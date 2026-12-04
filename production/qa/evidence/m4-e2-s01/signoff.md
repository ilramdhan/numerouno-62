# M4-E2-S01 — Motion language pass + Fable redo of the table look: sign-off

Date: 2026-12-04. Spec: `design/assets/vfx-audio-cues.md` §Motion Language, `design/assets/table-arenas.md` §3.
Redo of: M1-E4-S01 (camera, lighting), M1-E4-S02 (cards), M1-E4-S03 (animator).
Decision rule used wherever a choice was open: legibility first, then comedy/warmth, then performance.

## 1. How the evidence was taken

- Dev server, Chrome (SwiftShader WebGL, the flags `playwright.config.ts` uses), DPR 1.
- URL: `?play=bots&players=<n>&seed=<n>&motion=normal|fast|reduced&manual=1`. The game is stepped with
  `window.game.step(5)` (5 fixed steps = 83 ms of game time) and screenshotted after every call, for
  the whole round. The beat on screen is read from `window.motionBeat.step` (new debug readout of
  `frame().step`) and printed on every frame of a sheet.
- `?seed=` is repeatable: seed 12 (4 players) and seed 3 (10 players) gave the same event order in
  every profile and on every re-run (the three 10-player stills show the same hand and stack).
  Note: a headless scan through `window.game.offline` listed a different, shorter event order for the
  same seeds than the real `?play=bots` flow. Not investigated (the scan was only used to pick seeds);
  the real flow is the one that repeats.
- File names: `l4n_*` = landscape 1600×900, 4 players, normal · `l4f` fast · `l4r` reduced ·
  `l10n` landscape 10 players normal · `p10n` portrait 430×932, 10 players, normal.
  All in No Mercy mode (`data/config/modes/noMercy.json`), bots santai/lihai/kejam.
- Sheets and stills are JPEG (quality 86 / 92) to keep the folder at 24 MB; the stills are frames
  of the films, not separate PNG captures.

| Beat | File | Seed / players | Game time |
|---|---|---|---|
| Deal | `l4n_deal.jpg`, `l10n_deal.jpg`, `p10n_deal.jpg` | 12 / 4, 3 / 10 | 0.1–3.3 s |
| Normal play + stack grows to +4…+10 | `l4n_play_stack.jpg` | 12 / 4 | 3.1–6.2 s |
| Big draw (own seat, 12 cards) + own-card flip | `l4n_bigdraw_own_flip.jpg` | 12 / 4 | 7.6–10.8 s |
| Elimination of the own seat | `l4n_eliminate_own.jpg` | 12 / 4 | 10.6–13.4 s |
| 0-rotate | `l4n_rotate.jpg` | 12 / 4 | 35.9–37.9 s |
| 7-swap (two opponents) | `l4n_swap.jpg` | 12 / 4 | 39.1–40.6 s |
| 7-swap (own seat, crossing bundles) | `l10n_swap.jpg` | 3 / 10 | 3.6–5.2 s |
| Big draw ≥ +10 on an opponent, `cam_reaction` | `l4n_bigdraw_reaction.jpg`, `p10n_bigdraw_reaction.jpg` | 12 / 4, 3 / 10 | 43.4–46.6 s, 21.8–25.0 s |
| Elimination of an opponent | `l4n_eliminate.jpg`, `p10n_eliminate.jpg` | 12 / 4, 3 / 10 | 46.4–49.3 s, 24.8–27.7 s |
| Win | `l4n_win.jpg` | 12 / 4 | 86.3–89.7 s |
| Fast: deal, play/stack, big draw | `l4f_deal.jpg`, `l4f_play_stack.jpg`, `l4f_bigdraw.jpg` | 12 / 4 | |
| Reduced: deal, play/stack, big draw + elimination, win | `l4r_deal.jpg`, `l4r_play_stack.jpg`, `l4r_bigdraw_eliminate.jpg`, `l4r_win.jpg` | 12 / 4 | |
| Stills, 10 players | `still_{normal,fast,reduced}_{landscape,portrait}_10p.jpg` | 3 / 10 | mid-game, same turn |

No beat is missing. Colour pick is a HUD beat and is not on the table (see §7).

## 2. S01 / S02 / S03 redo: before → after, why

Full S01/S02 detail, exact old and new values and the before/after images are in `redo/look-notes.md`
(`redo/before_*` vs `redo/after_*`).

- **S01 redo — lighting: unchanged.** Five arena patches in the before shot match
  `warung_landscape.png` within 2/255, so lightmap intensity, tone mapping `none`, exposure 1.0, sun,
  hemi, FOV 40 and the landscape 32° preset stay.
- **S01 redo — fog:** fixed `Fog(sky, 14, 34)` → camera-relative (`start` 6, `depth` 20). The portrait
  camera is 17–19 units away, so the old fog washed the whole table to cream
  (`redo/before_portrait_10p.jpg` → `redo/after_portrait_10p.jpg`).
- **S01 redo — portrait camera:** elevation 35° → 40°, `targetZ` 1.25 → 1.3, fit radius 2.9 → 3.15
  (own `camera.portrait.fitRadius`). Side avatars were cut at 10 players; flat cards read ~12% taller.
- **S01 redo — `camera.near`:** 0.1 → 0.5 for depth precision on 4 mm card stacks.
- **S02 redo — card material:** lit Lambert → unlit with a fixed facing term. Faces now show the atlas
  colour exactly instead of ~85% with a tilt-dependent warm tint. `ponytail:` cards ignore arena light.
- **S02 redo — edge colour:** gutter brown → paper `#E3D8C4`; the draw pile reads as a paper stack.
- **S02 redo — card scale:** 0.30 → 0.36 wide (thickness kept 0.0036); mip bias −0.5, explicit filters.
- **S03 redo — animator internals rewritten** (contract kept: event queue, snapshot only after its
  tweens, skip + overflow fast-forward, pure math, no three.js). Before: a hard-coded `MOTION` object,
  play/draw/pulse/eliminate only, deal/swap/rotate/win "snapshot just lands". After: every duration
  from `data/config/motion.json` through a clamping loader, three profiles, and steps for deal,
  7-swap, 0-rotate, win, plus cues for avatars and camera. Evidence: all `l4n_*` sheets.
- **S03 redo — resting layout (`tablePoses.ts`):** opponent hands reach 0.8 → 0.56 of the seat ring
  (they floated outside the rim; now on the felt), fan step narrows on crowded tables; own hand
  pitch 0.9 → 0.3 rad, reach 0.62 → 0.5, fan radius 0.9 → 1.6 (it overhung the near rim and stood
  up; now lies on the felt, parallel, legible); piles moved to x = ±0.3.
  `redo/after_landscape_10p.jpg` (old layout) → `still_normal_landscape_10p.jpg`.
- **S03 redo — working-copy layout:** in a multi-turn update a played card used to land and then
  vanish until the snapshot. The animator now draws from a working copy of the shown snapshot with
  the facts of already-played events applied (`frame.layout`). See §5.

## 3. Final values vs spec start values

Every knob that has a row in §Motion Language ships at its spec start value with the spec safe range
(the loader test checks the shipped file loads with zero clamps). Knobs the spec gives no number for
("ours") were chosen by the animator rewrite; the ones changed after looking at frames are:

| Knob | First value | Final | Why (what the frames showed) |
|---|---|---|---|
| `shots.bigDraw.R` | 1.7 | 2.1 | `cam_reaction` close-up cropped the table and both piles; the seat sat at the frame edge |
| `shots.eliminate.R` | 1.5 | 1.9 | same |
| `shots.win.R` | 1.9 | 2.2 | same |
| `shots.*.inset` (new knob, 0…0.8) | — | 0.35 bigDraw / eliminate, 0.3 win, 0 others | a sphere centred on a seat is half empty floor behind the avatar; the centre now leans toward the table so the piles and the stream stay in frame |
| `camera.reactionHold` | 1.5 | 2.2 | the camera left before the recoil had played and then came back 1 s later for the elimination |
| `draw.liftHeight` | 0.5 | 0.35 | a 12-card stream lifted into a tall tower over the deck |

Values that differ from the spec on purpose:

- **`camera.minDistance` 2.2, spec ~6.** Our table fit radius is 2.9; a 6-unit floor would cancel every
  close-up. The spec number comes from a larger reference board.
- **Deal at 10 players:** the stagger is compressed by `deal.cap` (2.2 s total), which takes the
  effective stagger below the 0.05 floor on large tables. A 5 s deal was judged worse.
- **Elimination** follows the Motion Language row (slide off with bounce.out), not the cue table's
  "scatter across table"; a small per-card scatter spin is kept.
- **Fast profile:** several values land on their range floor after the ×0.6 (e.g. `play.arc` 0.25).

**Tween library:** no GSAP, no dependency. In-house easings in `src/client/scene/easing.ts`
(back.out, power1–4 in/out/inOut, elastic.out, bounce.out, smoothstep), re-exported by `animator.ts`.
The spec's GSAP note is superseded: no licence check needed, zero bundle cost.

**Numeric literals left in `animator.ts`:** only `0`, `1`, `2` (lerp ends, identity, halving) and the
`-1` sentinel. No seconds.

## 4. Camera

- Refit `distance = R / (tan(fov/2) · min(1, aspect))`, exponential smoothing `1 − exp(−dt·k)` on
  position and look target, hold then ease back, elevation floor 13°, interruptible; shot table in
  `motion.json`. Stepped in the fixed step, so it is as deterministic as the cards.
- `cam_reaction` on elimination, win and a draw of +10 and up; off in `reduced`.
- **`director.release()`** (added in wiring): when the animator goes idle the camera is handed back,
  so a hold never covers "your turn".
- **Portrait rule (changed in this phase):** a plain action focus stays on the rest view (it only just
  fits ten seats); a `cam_reaction` keeps the rest view's downward look offset scaled to its own
  distance, so its subject sits in the upper half instead of at the screen centre
  (`p10n_bigdraw_reaction.jpg`). Before this the reaction put the seat mid-screen and pushed the
  table almost out of frame.

## 5. Deviations and judgment calls that need an owner's eye

- **`frame.layout` working copy on the main thread.** It applies event *facts* (counts, piles, who is
  out) for drawing only; no rule is evaluated, the HUD reads only `frame.view`, the next snapshot
  replaces it whole. It sits close to "no game logic on the main thread"; `pnpm lint` passes.
- **`?seed=` debug door.** ADR-005 §3 says the offline host draws the seed from the CSPRNG and does
  not mention an override. `?seed=<n>` is now passed to the worker (absent ⇒ CSPRNG as before),
  marked `ponytail:`. **Needs confirmation from the ADR owner.**
- **Unlit card material** (S02 redo) — cards ignore arena light until a per-arena tint exists.
- **Seat desaturation** is a colour multiply toward mist `#A89F94`, not a true saturation drop.
- **`Frame.step` + `window.motionBeat`** were added as a debug readout for captures.

## 6. Bug found by looking, fixed here

- **Own hand vanished after a 7-swap / 0-rotate until the snapshot** (seen in the 10-player film at
  5.0 s: no fan at the near rim). `writeHand` used −1 both as "skip no card" and as the id of a card
  not shown yet. Fixed (`skipId` is now optional); regression test seen red against the old code.
  After: `l10n_swap.jpg` shows seven face-down cards in the own fan.

## 7. Numbers

| | 4 players | 10 players |
|---|---|---|
| Draw calls (peak, `renderInfoMax`) | 24 | 57 (budget ≤ 100) |
| Triangles (peak) | 28,360 | 49,710 (budget ≤ 150k) |

Frame time, 10 players, real-time play, average over 10 s:

| Renderer | 1600×900 | 430×932 |
|---|---|---|
| Apple M5 Pro (ANGLE Metal, headless Chrome) | 16.67 ms avg, 16.7 p95 | 16.67 ms avg, 16.8 p95 |
| SwiftShader (software) | 56.8 ms avg | 25.9 ms avg |

The Metal number is vsync-capped on a fast laptop and says nothing about a mid-range phone; the
SwiftShader number is CPU rasterisation and only shows there is no pathological cost. Target-device
frame time belongs to M4-E3-S01.

JS main bundle: 802 kB raw, **218.9 kB gzip** (budget ≤ 300 kB).
Checks: `pnpm test:unit` 480 passed (27 files; baseline 377) · `pnpm lint` boundaries ok ·
`pnpm build` ok · `pnpm build:single` + `pnpm smoke` 1 passed.

## 8. Left out, and where it goes

| Item | Goes to |
|---|---|
| Colour pick beat (knobs already in `motion.json` → `colorPick`) | HUD, M1-E4-S04 |
| Stack stamp, "+N kartu" ticker, winner label/spotlight (`frame.fx` is produced, not drawn) | HUD, M1-E4-S04 |
| `Pose.opacity` (reduced-motion fades): the card layer has no per-instance alpha, cards appear in place | card layer, with M1-E4-S04 or a later card pass |
| Stack-grow per-card pop stagger, "camera tightens per stack step" (`StackGrew` carries only a total) | needs event data from the rules engine |
| Faces of a hand dealt or received in a swap/rotate when a later event of the same update changes it again (events carry no card ids; shown face-down until the snapshot) | host: one snapshot per action, or ids in the event |
| Seat-0 avatar (the player's own back, as in `avatars_at_table.png`) | avatar story |
| True desaturation shader | VFX pass |
| Card scale 0.40 (piles already 0.6 apart) | next card pass |
| Settings toggle for the profile (`anim.setProfile` exists) | M1-E4-S05 |
| Target-device frame time | M4-E3-S01 |

## 9. What I saw, image by image

- `l4n_deal`: cards arc from the deck to each seat on the stagger, own hand builds face-up left to
  right, camera holds the table. Land squash is too small to read at sheet scale.
- `l10n_deal`, `p10n_deal`: ten hands filled inside 2.2 s; opponent fans on the felt, no overlap.
  **Not right:** with seed 3 the own hand is dealt face-down. The same update later swaps the own
  hand (7-swap at 3.7 s), so the snapshot no longer holds the dealt cards and the animator has no ids
  for them (see §8, "faces of a hand…"). With seed 12 (`l4n_deal`) the dealt hand is face-up.
- `l4n_play_stack`: avatar arm goes up on the frame the card leaves the hand; card lands on the pile;
  camera eases in on the pile and stays in through the chain. The stamp slam itself is HUD (not drawn);
  the card thump is not readable at sheet scale.
- `l4n_bigdraw_own_flip`: stream leaves the deck, own cards turn edge-on mid-glide and land face-up
  (checked on full-resolution crops), opponents' cards stay face-down; fan re-spreads to 19 cards,
  on the felt, inside the rim. Incoming cards bunch on the fan centre for a few frames before it
  spreads.
- `l4n_bigdraw_reaction`: camera punches toward the right seat with table and both piles in frame,
  stream of backs crosses the felt, the avatar recoils on the frame the stream lands, camera holds,
  then eases back.
- `l4n_eliminate`, `l4n_eliminate_own`: hand slides off and drops, avatar collapses on the first frame
  of the beat, stool turns grey, slow yaw drift visible, camera never near the table plane.
- `l4n_rotate`: bundles move seat to seat; camera returns to the full table. At 4 players with one
  seat out the bundles are small — the beat reads, but only just.
- `l4n_swap`, `l10n_swap`: two card-back bundles pass each other on opposite sides; the camera frames
  both seats (for opposite seats that is slightly wider than the rest view).
- `l4n_win`: camera goes to the winner, win clip starts on the first frame, slow orbit, eases back
  before the beat ends. The hand/card pop is not readable at sheet scale; the winner sits left of
  centre.
- `l4f_*`: same beats, shorter; nothing reads rushed.
- `l4r_*`: no arcs, no stream, no camera move; cards appear in place, the eliminated hand disappears
  and the stool greys. The "+N kartu" ticker and the stack counter are HUD and not drawn, so a big
  draw in reduced is currently only "the hand got bigger".
- `still_*_landscape_10p`: own fan parallel and legible, ten opponents' fans on the felt.
- `still_*_portrait_10p`: table in the upper half, near rim ~51% of the height. **Still not right:**
  the table is small and the own cards are tiny in portrait; the lower half is empty floor waiting
  for the HUD hand. Whether the portrait hand is drawn in 3D or by the HUD is M1-E4-S04's call.

Still not right / not judged:

- Land squash, stack thump and win pop are covered by unit tests but cannot be judged from 400 px
  thumbnails; they need a look at full size in motion.
- At 10 players the first update holds nine bot turns (~17 s of tweens) before the first snapshot and
  HUD line appear. Cards move the whole time, so the table is not frozen, and "snapshot only after its
  tweens" holds; turn pacing is S04's.
- Portrait `cam_reaction` crops the far side of the table while it is on the subject.
