# M4-FX-01 avatar clipping: evidence

Captured from `pnpm run build` + `vite preview`, system Chrome via Playwright, `?seed=7&arena=<id>&quality=high&play=offline&players=N`,
contact views through the QA door `?cam=px,py,pz,tx,ty,tz` (added in this story). Stools and avatars are shared by all four arenas.

Root causes: (1) the local avatar was lowered 1 m (`seat0.drop`) while its stool stayed on the floor, so the head came up through the stool;
(2) at 9-10 players the avatars are 0.85 scale on full-size stools, so the hips sank into the seat top.
Fix: stool and avatar share one placement (`seatPlacement`), `seat.stoolFollow` 1 (new knob), `seat0.drop` 1 -> 0.

| File | Shows |
|---|---|
| `<arena>-6p-low-before.png` / `-after.png` | Low front view, 6 players, each arena. Before: local head through the green stool. After: seated on it. |
| `<arena>-10p-side-after.png` | Side close-ups of seats 3, 4, 9 at 10 players: hips on the seat top. |
| `pasarmalam/rooftop/posronda-10p-side-before.png` | Same seats with `seat.stoolFollow` 0 (the old full-size stools; opponents only): belt / shorts sunk in the stool. |
| `warung-10p-allseats-side-before.png` / `-after.png` | All 10 seats, warung, true before (unchanged code) and after. Some cells are blocked by a neighbour. |
| `<arena>-2p-side-after.png`, `<arena>-6p-side-after.png` | Side close-ups of every seat at 2 and 6 players, after. |
| `warung-2p-default-portrait-before.png` / `-after.png` | Game camera, portrait: head in the stool on the floor, then seated. |
| `warung-6p-hud-landscape-after.png`, `warung-6p-hud-portrait-after.png` | Game camera with the DOM HUD: the local avatar stays below the fan and the table rim; in landscape its shoulders sit behind the hand strip. |
