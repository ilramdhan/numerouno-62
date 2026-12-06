# M4-FX-05 — opponents' arms hold the fan

Captured from `pnpm run build` + `vite preview --port 4798`, system Chrome via Playwright,
`?seed=7&arena=<id>&quality=high&play=offline&players=N`, close views through the QA camera door `?cam=`. The HUD is
hidden in the close views (CSS in the capture script) and left on in the default-camera shots. `?qahand=N` shows the
opponent on your left holding N cards; `?qahand=0` (new) shows it empty-handed.

**Approach.** Two-bone solve on the left arm after every mixer step (`src/client/scene/armHold.ts`, applied in
`avatars.ts`): the wrist goes to a grip point under the fan, on the fan's own seat-relative rest anchor. The hand
tracks the fan. When a lean or reaction takes the shoulder further away than the arm is long, the resting fan is drawn
shifted by the shortfall, so it stays in the hand; the animator's poses (and every play / draw tween endpoint) stay on
the rest anchor. The fan moved 6 cm closer to the body (`heldFan.forward` 0.40 → 0.34) so the short arms reach it at rest.

| File | What it shows |
|---|---|
| `warung-6p-side-close-before.png` / `-after.png` | 3 o'clock seat from the side, same camera. Before = this build with the hold switched off and `heldFan.forward` 0.40 (the FX-02 state): hands on the knees, fan in mid-air. After: the left hand is on the fan's base. |
| `warung-6p-front-close.png` | Same seat from the table centre: hand under the fan, face clear. |
| `warung-6p-behind.png`, `warung-6p-behind-left.png` | From behind, over each shoulder: the left forearm goes to the fan, the right hand stays on the knee. |
| `warung-2p-default.png`, `warung-6p-default.png`, `warung-10p-default.png` | Default camera with HUD. At 10 players seed 7 has one opponent already eliminated (12 o'clock). |
| `warung-10p-held-close.png` | 0.85-scale seats holding their fans. |
| `warung-10p-farlean-side.png`, `-front.png`, `-behind.png` | The eliminated 10-player seat (far-lean `collapse_far` / `slump_idle_far`): no cards, arm released, chin on the rim as before. |
| `warung-6p-hand27.png` | `?qahand=27`: one hand under a 27-card fan. |
| `warung-6p-hand0.png` | `?qahand=0`: no fan, both arms in the idle pose. |
| `warung-6p-recoil-burst.png` | 8 frames across `big_draw_received` (recoil), side view: the body throws itself back, the fan comes along in the hand and returns. |
| `warung-6p-playcard-burst.png` | 8 frames across `play_card`: the right arm plays, the left keeps the fan. |
| `warung-10p-win-burst.png` | 8 frames across `win` at scale 0.85. |
| `pasarmalam-6p-held.png`, `rooftop-6p-side.png`, `posronda-10p-held.png` | One shot in each other arena. |

## Numbers (`window.holdDebug()`, `window.renderInfoMax`)

- Wrist-to-grip distance at rest: 0 over 150 frames of both idles, 6 and 10 players.
- Largest shortfall per reaction (= how far the fan is drawn off its rest anchor, scene units, 6 players):
  play_card 0.006, draw_card 0.010, lose 0.010, taunt_wave 0.008, thumbs_up 0.013, big_draw_played 0.024, timer_low 0.026,
  cry 0.058, angry 0.100, mercy_call 0.104, win 0.113, shock 0.117, eliminator 0.123, laugh 0.134, draw_card_pile 0.144,
  big_draw_received 0.180.
- Draw calls, 10 players, warung, quality high, `play=bots&qahand=27` through 3 plays + 3 draws: peak 70 (budget 100). No
  new draw call; the card layer is still one `InstancedMesh`.

## Not covered

- `play_card` leans the torso into the fan (the fan does not back away from a body that comes closer); seen in the burst, left as is.
- A card that lands in a fan while its holder is mid-reaction lands on the rest anchor, then joins the shifted fan: up to
  the shortfall above (1 cm for draw_card; up to 14 cm if it coincides with the peak of draw_card_pile). Not photographed.
- The hand bone keeps the clip's rotation; fingers are not posed around the cards.
- Solved for every opponent every mixer step (30 Hz), visible or not. Portrait and the reduced-motion profile were not photographed.
- The 10-player far-lean shots are of a naturally eliminated seat; its rim contact was compared by eye with m4-fx-02, not measured.
