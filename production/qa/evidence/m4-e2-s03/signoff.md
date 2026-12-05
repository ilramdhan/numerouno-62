# M4-E2-S03 VFX particles + reduced motion - sign-off

Spec: design/assets/vfx-audio-cues.md §1 (VFX column), §2 (budget), §3 (reduced motion). Captures: 1280x720, Warung arena, 10 players, seed 3, system Chrome, triggered with `window.vfxPlay(effect, seat, stackTotal)` (debug hook in main.ts).

| Effect | Normal (screenshot) | Reduced (`?motion=reduced`) |
|---|---|---|
| Card-play dust puff (4) | normal-puff.png: cloud on the discard pile | none (stamp carries it): reduced-puff.png shows no particles |
| Stack sparks (amber, tier x 6, <=40 live) | normal-sparks.png: amber flecks over the pile | counter only (+N stamp / "+N kartu" ticker): reduced-sparks.png |
| Win confetti (400 desktop, 3 s) | normal-confetti.png: 404 live, colours + gold strips | static winner spotlight (warm glow) + the existing HUD win label: reduced-confetti.png |
| Elimination scatter | normal-elimination.png: grey-mist scatter at the seat | instant "TERELIMINASI" label (new i18n key `vfx.static.eliminated`): reduced-elimination.png |
| Sudden Death crack + rim | normal-suddendeath.png: crack decal on the felt (rim #D95959 is subtle, 0.4 alpha, 1 s) | static tint kind configured, UNTRIGGERED (see below) |

## Budget (render-info.log, 10 players, desktop)
- Total draw calls 70-72 (<=100), triangles <= 53.4k (<=150k). VFX draw calls 3 (particle pool, crack decal, rim quad) vs <=6.
- Pool: 800 desktop / 300 mobile hard cap (config, clamped, ceiling in code); live peaks seen 404 (confetti), 31 (sparks). In reduced mode the pool is never created or updated (`vfxStats()` is null).
- No per-frame allocations: typed arrays allocated once; emit reuses slots (unit tests).

## Notes
- Effects ride the animator `sound` cue (CUE_EFFECT map: cardPlayed, stackGrew, win, eliminate, suddenDeath); no second event path.
- Untriggered: Sudden Death (no such game event exists; `suddenDeath` sound cue is never emitted by the animator). Effect + config + `vfxPlay('suddenDeath')` are callable.
- Reduced-motion crack/rim static tint: kind `tint` is configured but nothing draws it until Sudden Death exists.
- Atlas UVs are copied into vfx.json (`atlas`), guarded by a unit test against vfx_atlas.json, to keep the 40 KB atlas json out of the bundle.
