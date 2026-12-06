# AUDIO-CUES-01: timerLow, suddenDeath, mercyDanger, colorHover

## Changed
- `data/config/cues.json` (new): warnFraction 0.25, tickLastSec 10, mercyDanger.fromRatio 0.8 (clamped knobs).
- `src/client/audio/cueSchedule.ts` (new): pure `timerCues` (warn / urgent / tick / sting, keyed by server deadline) and `mercyDangerEdge`; `loadCueConfig`.
- `src/client/net/online.ts`: the 250 ms tick polls `timerCues` from the snapshot deadline (offset-corrected). Ticks and sting go to the acting player's device only. Sets `data-timer` on the timer element and `<body>`. New optional `deps.cue`.
- `src/client/hud/hud.css`: warning colour on the timer and outline on the draw/pass buttons. The pulse in the last 10 s is off under reduced motion.
- `src/client/hud/colourPicker.ts`, `hud.ts`: `onHover` fires on pointerenter or focus of a colour (not on the auto-focus when the picker opens) → `colorHover`.
- `src/client/main.ts`: Sudden Death (a played `wildSuddenDeath`) → one `suddenDeath` sting + caption banner + existing rim VFX, with its static fallback in reduced motion. `mercyDanger` fires once on entering the zone. Routes online cues to `playCue`, which respects mute.
- `data/config/audio.json`, `data/i18n/{id,en}.json`: `cap.suddenDeath` caption.
- `tests/unit/client/cueSchedule.test.ts` (new, 9 tests).

## Checks
- lint: boundaries ok (97 files)
- test:unit: 69 files passed, 918 tests passed, 20 skipped
- tsc client and server: clean
- build + check:bundle: boot 278.0 KB gz, OK (limit 300)
- build:single + playwright boot/offline: 3 passed

## Not met / notes
- Offline games have no turn timer, so timerLow cues are online-only.
- The zero sting reuses the `catch` sound, because no separate timeout sound is in the audio sprite. A dedicated one needs the audio build script (a follow-up).
- Sudden Death fires when the update arrives, not on the card-play beat, because `src/client/scene/animator.ts` is owned by another session. Moving it to the animator's cue beat is a follow-up.
- Knockouts keep the existing single `eliminate` cue.
- The mercyDanger threshold uses cues.json, so it duplicates the meter's 0.8 glow constant in `mercyMeter.ts`. Unifying them is a follow-up.
- No screenshot evidence captured (headless run).
