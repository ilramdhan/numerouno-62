# Reference motion study: mainwarga62.id (observe-only)

Method: Playwright (software GL, so real-time frame pacing was NOT measurable) plus reading the public JS bundles as text (never executed, nothing copied into the repo; numbers and behaviour only). Stack seen: React Three Fiber + three.js + GSAP + zustand + OrbitControls. Source files in /tmp/ref62/dl. Names below are our paraphrase of what each constant does.

## Camera
- Lens: perspective, FOV 40 (menu and game), near 0.5, far 600. Card-draw close-up scene uses FOV 35.
- Intro / landing: no cut-in. A slow turntable orbit around target (0,0.6,0): elevation 42 deg, radius fitted so a 8.6-unit board half-extent fills the shorter screen axis, full revolution every 160 s (about 2.25 deg/s), start offset 0.5 rad. On wide screens (w > 1.15h) the view is shifted with setViewOffset by -17% width so the board sits right of the title card. Reduced-motion freezes the orbit. Canvas fades in over 700 ms once assets are ready. Background `#161412`.
- Idle (game): OrbitControls, damping on, target (0,1.5,0), start direction normalize(0,22.5,30) (about 37 deg elevation), minDistance 6, maxDistance = 10 / (tan(fov/2) * min(1,aspect)) (whole board always fits), maxPolarAngle 1.35 rad (about 77 deg, never below the table). Pixel ratio capped at 1.5.
- Focus on action: a "shot" system overrides the orbit. Camera keeps the player's current view direction (elevation floored so y >= 0.6 normalized), only changes target and distance, optional yaw. Distance = radius / (tan(fov/2) * min(1, aspect)), so framing is stated as "fit a sphere of radius R" and works on portrait too. Radii: following a dice 1.6, pawn walking 2.4 (target lifted 0.3), per-event close-ups 1.2 to 1.7, multi-tile events use centroid plus (furthest tile + margin 1.2 to 1.4), crisis wide shot radius 8.5 with slow yaw 0.12 rad/s.
- Transition: exponential smoothing, f = 1 - exp(-dt * k), k = 4.5 (normal) or 7 (fast mode), applied to both position and look target each frame. No fixed duration, no easing curve; always arrives smoothly and can be interrupted. A hold timer keeps the framing 0.7 s (fast 0.3 s) after the last request, then it eases back to the player's saved free-look pose and re-enables orbit only when within 0.001 sq-units.
- Player setting: camera follow "always / only my turn / never".
- Mobile vs desktop: same FOV; portrait just uses larger distance via the aspect term; side-view offset only on wide; "tall" winner/podium framings use half-width 0.86 vs 1.3.

## Card draw / flip / deal
- Card mesh 0.62 x 0.9 units (ratio 0.69), rounded rect, thick dark outline `#161412`, inner second outline, cream circle with big "?" plus name plate. Deck colours: teal `#2BB3A0`, red `#E5383B`, near-black `#161412`, purple `#8E5BD9`.
- Draw path: 0 to 0.22 s lift 0.5 above deck top, ease-out quadratic (1-(1-t)^2). Then smoothstep (3t^2-2t^3) glide while slerping rotation to face the camera and lerping to a point 2.75 units in front of the camera. Total travel ends at a shot-defined time (value not extracted), final 0.08 s opacity fade out. Cards drawn with depthTest off and high renderOrder so they never clip the board.
- No 3D flip observed in the code: the card rises face-down, rotates to face camera during the glide (that rotation is the "flip"), then a 2D UI panel carries the text. Squash and stretch is not on the card.
- Stamp/slam (rent paid, bail, etc.): scale 2.2 to 1 in 0.18 s power3.in with opacity 0 to 1 power1.in, then 0.94 squash on x/z for 0.16 s, hold, fade 0.5 s after 0.9 s.
- Pieces that arrive (buildings): scale 0 to 1, 0.55 s back.out(2) together with a drop from above, 0.6 s bounce.out; stagger 0.06 s per sibling tile, seize/trade stagger 0.08 s capped at 0.5 s total. Props (toll gate) overshoot with back.out(1.4 to 1.6) 0.35 s open, 0.7 s bounce.out close after 0.15 s delay.
- Sound sync: named sfx triggers fire in the same callbacks as steps (`bidak-langkah` per tile, `bidak-lompat` on jump, `uang-masuk` on payday). Exact audio not captured.

## Dice and pawn
- Dice: held-to-charge throw (button "hold to shuffle", Space also works, a power bar with zones cupu / biasa aja / star = "Perfect" at the right end). Release throws. Server/state failsafe lands the die after 6000 ms. Camera follows the die at radius 1.6 until it lands, with the shot hold 0.7 s. Physics constants were not found in the files I read (die physics is in a lazy chunk I did not reach).
- Pawn walk: 0.24 s per tile (fast mode 0.16 s), linear lerp tile to tile with a parabolic hop 4*h*t*(1-t), h = 0.32 * per-pawn hop. Yaw slerps toward travel direction with rate 18/s. Jump moves (go to jail etc.): 0.9 s per segment, height 2.4. Each landing gives a step sfx.
- Landing hop squash: scale (0.9, 1.22, 0.9) in 0.12 s power2.out, then back to 1 in 0.5 s elastic.out(1.1, 0.45). Used when properties are re-staggered on a tile.
- Multiple pawns per tile fan out into small offsets so they never overlap.

## Lighting and palette (observed)
- Renderer: `flat: true` (no tone mapping), antialias on (off in "ringan" low quality), shadows on (off in low), dpr min(devicePixelRatio, 1.5), auto-quality monitor can step dpr down to 1 and flips to fallback after 3 flip-flops. No EffectComposer / bloom / vignette found in the main and game chunks.
- Island map palette: sky/background and fog `#A9DDF5`, overcast `#93A1AB`, hemisphere sky `#E3F4FC`, ground `#7BB661`, hemi intensity 1.1, sun `#FFF5E6` intensity 2.4 at (18,40,24), shadow map 2048, ortho extents +-30, far 120, bias -0.0005, fog 90 to 260 (other maps 48 to 165, 65 to 200, 85 to 250; their skies `#C3D5DE`, `#B6E0D8`, `#AEDCF2`).
- Table: ambient `#FFE7C4` 0.35, hemi `#FFE9C9`/`#2A1A12` 0.4, two fill lights at x = +-1.8, spotlight `#FFF2D6` shadow 512, bias -0.0005 for action spots.
- UI palette (from screenshots, approximate): cream paper `#FFF8E8`, ink `#161412`, yellow CTA about `#FFD23F`, red `#E5383B`, teal `#2BB3A0`. Thick 3 px ink borders with hard offset shadows (neo-brutal), bold display font.

## Proportions
- Board fills about 55 to 65% of screen height in game view at 1280x800; HUD is thin: player chips top-left (about 190 px wide each), three small buttons top-right, one action dock at the bottom (about 890 x 150 px). On the landing page a 385 px text card covers the left 30%, the board sits right and is cropped by the screen edge (that offset is intentional).
- Tiles are readable at default zoom; pawns are about 1.5 tile heights tall (chunky, toy-like). Low-poly with flat colours and thick outlines, palm trees and sea frame the board so the table is never the whole screen.

## Pacing
- Per-event shot: dwell about 2.1 to 3.4 s (shot table: change point at 0.2 to 0.7 s where state flips, end at 1.8 to 3.4 s, e.g. rent 0.45/2.1, tax 0.45/2.1, jail 0.5/2.6, raid 0.5/2.3, province 0.7/3.3, crisis 0.2/3.4). Fast mode halves the "change" time and shortens the tail. Camera hold 0.7 s. The game itself never auto-skips beyond that; the pace is "cinema beat, then input".
- Not measured live: my headless software renderer ran about 1 fps so human-time pacing between a bot's actions could not be observed.

## What makes it feel good
1. The camera is an actor: every event refits to a sphere radius, with the same exponential smoothing (k about 4.5/s), so every cut feels the same and never snaps.
2. It never leaves the player's chosen angle, only target and distance change, so orientation is never lost.
3. Everything that appears overshoots (back.out, bounce.out, elastic), everything that leaves is quick power.in, so arrivals feel weighty.
4. Single clear beat per event: the state flips at a fixed `change` time inside a longer shot, so visual cause and number change line up.
5. Squash and stretch is reserved for living things (pawns), stamps use a hard slam plus 0.94 squash.
6. Hold-to-charge dice give the player a physical action instead of a button press.
7. Flat colour, thick ink outline, saturated palette and a low-poly world keep the scene readable and cheap; no post-processing.
8. Quality scaling (dpr cap 1.5, auto-decline) keeps pacing smooth on phones.

## How we re-create it originally for a card table
Use a small shot table `{change, end}` plus one `frameSphere(center, radius)` and the same smoothing, no copied values required as long as ours are tuned in playtest. Starting proposal (to be tuned, all in a data file):
- Deal: orbit idle turntable ends, camera frames the table radius R_table; cards fly out with 0.08 s stagger, 0.35 s each, power2.out arc 0.3 up, land with a 0.9/1.1 squash and 0.4 s elastic settle.
- Draw: card lifts 0.5 above the pile in 0.2 s (ease-out), then 0.35 s smoothstep glide toward the player hand while rotating 180 deg around its long axis (flip at mid glide); hold 0.7 s camera on the pile.
- Play: card arcs to the discard with back.out(1.4) 0.35 s, small stamp slam (scale 1.4 to 1 in 0.14 s) and a 0.94 squash on land.
- Stack grow (+2 chain): each added card pops onto the stack with 0.06 s stagger, a floating counter slams in (2.2 to 1 in 0.18 s), camera radius tightens by 10% per step up to a cap.
- Big draw (+10 / +25): a shot of 3 s: camera wide to the victim, a pile of cards deals in staggered 0.05 s each (cap 0.6 s), screen-space red vignette pulse, the hand fans open with elastic.out; no tone-map or bloom needed.
- Color pick: camera dips to a close shot (radius about 1.5) of the wild card, four colour chips pop with back.out(2) 0.1 s stagger, the chosen chip slams to the discard colour ring.
- 7-swap: two hands rise, travel along crossing arcs with 0.5 s power2.inOut, brief hold, land with squash; camera frames the midpoint of both players.
- Elimination: shot of 2.6 s on the player, cards drop and slide off table with bounce.out, seat dims, camera yaw 0.12 rad/s slow drift.
- Win: wider winner shot (tall and wide framing variants), confetti, winner's hand pop with back.out(2), camera slowly orbits.
Fast-mode switch: halve `change`, k from 4.5 to 7, hold 0.7 to 0.3 s. Reduced motion: no orbit, no shake.

## Not observed
- Live human-time pacing, dice physics, actual card-draw end time (value `He`), audio files, and any bot turn beyond the setup screen (software GL ran too slowly to roll the dice in the time allowed).

## Artifacts (all in /tmp/ref62)
- Screenshots: d-land-*.png, d-land.png (desktop 1280x800), m-land-*.png, m-land.png (mobile 390x844), p-0.png, p2-*.png, p3-*.png (local game table).
- Video: vid-d/, vid-m/, vid-play/, vid-play2/, vid-play3/ (webm, software-rendered, choppy).
- Bundles (untrusted, not executed): /tmp/ref62/dl/*.js; notes g.txt, logs shot.log, p3.log.
