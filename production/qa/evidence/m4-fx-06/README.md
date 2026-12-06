# M4-FX-06 — the fan never intersects its holder's body

Captured from `pnpm run build` + `vite preview --port 4798`, system Chrome via Playwright,
`?seed=7&arena=warung&quality=high&play=offline&players=N`, close views through `?cam=`, HUD hidden. Bursts are 8
frames across the clip in real time; each frame is labelled with `window.holdDebug()` of the seat: `push` (how far the
fan is moved to clear the body), `clr` (smallest gap between the fan's test ball and the chest / head balls; the
shipped clearance is 0.01) and `gap` (wrist-to-grip shortfall, 0 = hand on the fan base).

**What changed.** The holder's chest and head are two balls read off the bones each mixer step. A fan that would be
inside one is moved out along the ball's outward direction plus a bias to the holder's left (`clearSlide`), inside
per-seat limits (floor, forward cap, max push), speed-limited so it never pops (`clearEase`). The grip moves with it,
so the left hand stays on the fan base; the FX-05 shortfall shift still applies on top. Knobs: `avatars.json`
`hold.clear`. A straight forward push was tried first and rejected: the arms are 0.30 long, the play_card lean needs
~0.39, so the fan came back into the chest.

| File | What it shows |
|---|---|
| `warung-6p-playcard-side-before.png` / `-after.png` | play_card, 3 o'clock seat from its left side, same camera. Before = this build with `hold.clear.maxPush` 0 (the FX-05 behaviour): `clr` down to −0.21, fan inside head and chest. After: `clr` 0.01, `gap` 0. |
| `warung-6p-playcard-front-before.png` / `-after.png` | Same clip from the table side, where the cut shows best: before, the chin and chest cut the fan in f2–f5; after, the fan swings to the holder's left, whole. |
| `clip-<reaction>-side.png` (15 files) | Every other reaction that keeps the hold (`hold.release` false): big_draw_played, draw_card, draw_card_pile, big_draw_received, eliminator, mercy_call, win, lose, timer_low, emote_laugh / cry / shock / angry / taunt_wave / thumbs_up. |
| `warung-10p-playcard-front.png` | play_card on a 0.85-scale seat. |
| `warung-10p-eliminate-side.png` | A real `PlayerEliminated` beat on a 0.85 seat (`window.qaOpp(seat, 0)`): the fan now spills toward the table centre and is gone before the body comes down. |
| `warung-10p-farlean-side.png`, `-front.png` | Left: the frame the elimination starts on. Right: 3.5 s later, the far-lean `slump_idle_far` pose — chin on the rim, no fan (an eliminated player has no cards), arm released. The far-lean clips are untouched. |
| `warung-6p-idle-side-scale1.png`, `warung-10p-idle-side-scale085.png` | Idle, both scales: hand on the fan base, `push` 0, `gap` 0. |
| `warung-6p-hand27-playcard.png` | `?qahand=27`, play_card on the 9 o'clock seat. |
| `warung-6p-draw-arrives.png` | `window.qaOpp(5, 1)`: a real draw (draw_card reaction + draw tween) — the fan stays in the hand while the card comes in. |

## Far-lean seats (9-10 players) — what actually happens

`collapse_far` / `slump_idle_far` only play on an eliminated seat, and an eliminated seat holds no cards: there is no
fan to hold, which is why the FX-05 side shot shows none. The fault was in the 1.2 s before that, at every table size:
the eliminate beat slid the held fan *away from the centre*, straight back through its holder's chest. It now spills
toward the centre and onto the felt (`motion.json` `eliminate.heldSpill`); your own fan still slides off the table.

## Card landing mid-reaction

Done. A pose carries `owner` and `held` (0..1): the renderer adds `held` × the hand's offset. A played card leaves with
all of it and lands with none; a drawn card arrives with all of it. The animator's endpoints are unchanged (pure). This
also fixed a pop found on the way: during a draw step the drawer's own fan lost its `owner` and snapped back to rest.

## Numbers (`window.holdDebug()`, read off the burst frames of the shipped config unless noted)

- Idle, 6 players, every frame for 4.5 s: `push` 0 (measured with `fanRadius` 0.10; the shipped 0.09 leaves more slack). 10 players: `push` 0.
- Largest `push` in the bursts: play_card 0.32, draw_card 0.31, emote_laugh 0.28, draw_card_pile 0.27, others ≤ 0.15.
- Draw calls: 35 at 6 players, 55 peak at 10 players (budget 100); cards are still one `InstancedMesh`.

## Not met / not looked at

- mercy_call: `clr` −0.02 for ~0.5 s (the body stands up, the arm falls 7 cm short and the shortfall shift pulls the
  fan 2 cm inside the chest ball). Not visible in the side burst. The final config was sampled at 8 frames per clip,
  not every frame: with an earlier, slower setting (`speed` 2.5) draw_card_pile and eliminator dipped below 0 for a
  frame while the speed limit caught up; that was not re-measured at `speed` 4.
- The fan is tested as one ball at its centre: a wide fan's edge is not tested. In `warung-6p-hand27-playcard.png` the
  fan is mostly hidden behind the reaching arm, so "27 cards clear the head" is not proven by that capture.
- Thighs and the table rim are limits (`maxDrop`, `maxForward`), not balls; no clip was seen to reach them.
- emote_shock / angry / taunt_wave / thumbs_up bursts were checked at reduced size only.
- In `warung-6p-draw-arrives.png` the arriving card cannot be told apart from the fan frame by frame.
- swap / rotate bundles and the deal still write hands without `owner` (no reaction plays into them today).
- Other arenas, portrait and the reduced-motion profile were not captured. Rim contact of the far-lean pose was
  compared by eye only.
