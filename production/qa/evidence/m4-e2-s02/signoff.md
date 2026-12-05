# M4-E2-S02 sign-off: SFX/VO audio sprites + captions

Date: 2026-12-06 · Spec: design/assets/vfx-audio-cues.md §1, §3

## Delivered
- Sprites (ogg/opus main, m4a/aac fallback chosen by `canPlayType`): sfx 21 sounds (90 KB ogg), voice 7 sounds (58 KB ogg). Total ogg 148 KB, m4a 209 KB.
- `assets/m1/scripts/audio_build.mjs`: reproducible SFX synthesis, crowd mixing, RMS normalisation, packing; rewrites `sprites` in `data/config/audio.json`.
- `src/client/audio/` (`audioConfig.ts` loader/planner, `audio.ts` layer): lazy chunk after first gesture, sfx/voice gain buses, live `muted`, audio unaffected by reduced motion.
- Cues ride the animator's cue path (`sound` Cue type), so no second event path. Captions: aria-live=polite pill, 1.5 s, strings in data/i18n/{id,en}.json.
- Evidence: `cue-table-check.log`, `caption-reduced.png` (reduced motion, caption "Penonton: WADUH!" legible, auto-hid after hold, role=status aria-live=polite).

## Not wired (no event source exists yet)
colorHover (picker hover is a HUD beat), mercyDanger (meter threshold), suddenDeath, timerLow (no client timer). Sounds and mappings exist in config.

## Not verified
Actual audible output was not auditioned (headless); mix levels are RMS-normalised by script only. Needs a listening pass.
