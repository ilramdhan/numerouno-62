# M4-FX-03 — Card select + draw animation (own hand)

Captured from `pnpm run build` + `vite preview` with system Chrome (Playwright), `?play=offline&seed=7&arena=warung&quality=high&players=4`,
1280x720 @2x unless noted. Zoom frames are a 640x360 clip of the table. Bursts were shot with the game clock slowed
(`window.GAME_CLOCK` injected by the capture script; the labels are approximate game time and the animator step on screen).

| File | What it shows |
|---|---|
| `01-hover-mouse.png` | Mouse over the red 6 in the 3D fan: lifted and tilted at the hover share, neighbours parted, cursor = pointer. |
| `01b-hover-unplayable.png` | Mouse over an unplayable card (yellow +2): it only peeks out in the plane of the fan, no lift, no tilt. A click on it selects nothing and shows the existing reject hint. |
| `02-keyboard-focus.png` | Tab into the hand strip, Arrow Right along it: the focused card (gold focus ring in the strip) is raised in the 3D fan. |
| `03-selected-stays-raised.png`, `03b-…-zoom.png` | Enter selected the red Reverse; 2.5 s later, with focus moved to another card, it is still fully raised (`aria-pressed` on its strip button). |
| `03c-play-from-raised-burst.png` | Second click on the selected card plays it: the raise eases out as the arc to the discard pile starts. |
| `04-draw-single-burst.png` | One card drawn: lifts off the draw pile, bows over to its slot, flips face-up mid-glide, the fan re-spreads. Triggered with the QA door `window.qaDraw(1)` (seed 7 never offers a plain one-card draw early). |
| `05-draw-multi-burst.png` | A real +8 stack penalty: the cards leave the pile one after another (stagger), each flips, the hand re-spreads. |
| `04-draw-single-reduced-burst.png`, `05-draw-multi-reduced-burst.png` | The same two draws under `?motion=reduced`: no flight, no flip, cards appear in their slots. |
| `05b-hover-reduced.png` | Reduced motion, hover on an unplayable card: the flat peek, applied at once. |
| `06-portrait-selected.png` | 390x844 touch: one tap on the 3D card selected it (a second tap played it; log below). |
| `07-big-hand-selected.png`, `07b-…-zoom.png` | Own hand of 22 (`?qaown=22` pads the shown hand) with the red Reverse selected and the pointer on an unplayable card. |

Capture log (same run): hover playable lift 0.55, hover unplayable 0.15 (flat), click unplayable → nothing selected,
Enter → selected 1.00, Escape → cleared, click off the fan → cleared, 3D click twice → card played, portrait tap twice → card played.
Peak draw calls in every run: 33–34.

Not shown / known gaps:
- Reduced motion has no fade on cards: the card layer has no per-instance alpha (noted in `main.ts` since M4-E2-S01), so cards appear in place.
- In portrait the own fan is small on screen (about 10 px per card edge); the HUD strip is the practical touch target there.
- No reduced-motion frame of a *selected* card (unit-tested: instant, no tilt, no parting).
- The select hint mentions Esc also on touch devices.
