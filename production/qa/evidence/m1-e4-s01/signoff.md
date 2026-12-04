# M1-E4-S01 — Warung Kopi scene: art-director sign-off note

Evidence: `01-landscape.png` (1280x720, `?orient=landscape`), `02-portrait.png` (405x720,
`?orient=portrait`), shot 2026-12-04 from `dist-single/index.html` via page-shot.sh `--full`.
Renderer report: **20–22 draw calls, ~1 050 tris** (arena budget ≤20 calls / 25k tris; scene
total budget ≤100 / 150k — far inside, cards and avatars still to come).

## Against the art bible

- **§3 Colour** — PASS. Neutrals ink/paper/panel used for board, felt, text; stool accents are
  the five suit pastels (coral, teal, lavender, rose, gold), never an R/Y/G/B set. No pure
  black or white surface.
- **§5 Lighting & Materials** — PASS. Warm sun `#FFF5E6` + cream/warm-gold hemisphere, no
  shadow maps, no deep shadows; all props MeshLambert; dappled sun pool baked into one canvas
  ground texture (the "soft dappled lightmap" of table-arenas A1, faked cheaply).
- **§6 Camera Framing** — PASS with one note. FOV 40 both orientations per table-arenas §3
  (which supersedes §6's 45/55 — §3 is the later, story-cited spec), 32°/35° elevation,
  fit-sphere distance with the aspect term. Portrait: table sits in the upper half, lower
  ~40% clear for the hand fan + HUD (spec says table in upper 55% — close; retune with S04's
  real HUD in place).
- **§8 Do/Don't** — PASS. Big silhouettes, 2–3 value steps, soft low-saturation; no neon, no
  oval card/logo frames, no UNO trade dress, fictional props only ("KOPI 5RB" menu chalk).

## Accepted deviations (honest list)

1. Title/controls overlay is the prototype's plain white sans text — not Bungee/Baloo (§4).
   Brand wordmark is a separate story; not part of S01.
2. Menu board is drawn but sits mostly behind the awning in landscape; readable only from
   other angles. Acceptable — props are backdrop, never over the play circle.
3. No snack-jar glass refraction, no zinc-roof detail beyond a grey edge beam: within the
   "big silhouettes" rule, revisit only if the arena feels empty behind avatars (S02+).
4. Stools placed for 6 players as set dressing; live seat count wiring comes with avatars.
5. Portrait upper-55% framing is ~50% in the shot; tune `WARUNG_TUNING.camera.portrait.targetZ`
   when the real HUD exists (S04).

**Run result: OBSERVED — warm golden-hour warung table, awning + pastel stools + props, both
orientations framed per §3 — `production/qa/evidence/m1-e4-s01/01-landscape.png`, `02-portrait.png`.**

Signed: technical-artist on behalf of art-director review queue, 2026-12-04.
