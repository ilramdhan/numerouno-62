# Asset Spec — VFX & Audio Cues

Updated: 2026-12-03 · Owner: Art Director · Parent: `design/art-bible.md`
Scope: this doc specifies the *visual* side and names the mood each sound cue must match. Audio implementation (layers, mixing, ducking, triggers) belongs to the audio-director; shader/particle implementation to the technical-artist.

## 1. Cue Table (per game event)

| Event | VFX | Sound mood (audio-director to spec) |
|---|---|---|
| Card played (normal) | card arcs + snaps to pile, dust puff 4 particles, blob shadow lands | dry card snap, warung-table thock |
| Stack grows (+2…+10 reply) | stamp burst restamps bigger (scale ladder), pile gives a small shake, amber spark flecks rise (count = ladder tier), table area gains one step of soft warm glow — scene never darkens | rising "uh-oh" sting, pitch up per step |
| Big draw lands (victim takes stack) | cards machine-gun from deck to victim in a fanned stream (instanced, max 12 visible in flight), victim recoil anim, brief soft warm screen-edge tint 0.4 s | rapid card riffle + comic slide-whistle-down; crowd "WADUH!" murmur |
| Color pick (wild) | 4 shape glyphs (▲●◆★) orbit the hero card, chosen one flares gold and stamps onto the table rim lighting | gamelan-adjacent pentatonic pluck per glyph hover, confirm chime — *mood only, instrument is audio-director's call* |
| Color Roulette | deck pulses; each flipped card hops to victim with a tick | ratchet ticks accelerating, release sigh |
| 7 / 0 swap & rotate | hands fly as card-back bundles along seat arc, swap arrows flash over table | whoosh + shuffle |
| Mercy meter 20+ (danger) | avatar sweat decal, meter amber glow, gentle meter pulse — no screen vignette | heartbeat layer in, low |
| **Elimination (hits 25)** | meter shatters, "AMPUN!!" burst over seat, cards scatter from their hand across table, seat desaturates to mist `#A89F94` (greyed, not darkened); kentongan hit flash in Pos Ronda | kentongan KNOCK + crowd "AMPUUUN!", comic, never gory |
| MERCY call (last card) | gold burst from button + avatar shout anim | the player's shout "AMPUN!" VO, triumphant |
| Catch (missed call) | "TANGKAP!" stamp slams on offender's nameplate | slap + crowd laugh |
| Sudden Death / Final Attack | whole-table warm crack ripple (decal, not geometry), soft danger `#D95959` rim 1 s, all avatars recoil — table warms, never darkens | deep gong, air goes quiet before impact |
| Swap (Forced Swap / coin) | two card bundles cross mid-table with trails | double whoosh, coin ring for coin plays |
| **Win** | confetti burst (budget §2), winner spotlight, arena string lights chase pattern 3 s, losers' seats dim gently | fanfare with ID flavour, crowd cheer |
| Turn timer low | nameplate radial wipe turns amber, small tick flash | soft clock tick, no alarm panic |

Comedy over menace in all of it — penalties are funny-brutal (comic recoils, speech bursts), never dark. Red appears only at Sudden Death/elimination tiers (art-bible §3).

## Motion Language

Starting points to tune in playtest, not final. Source: `docs/research/reference-mainwarga62-motion.md` (observe-only reference; feel re-created with our own tuning, no copied code or assets). Every duration below is a **data-driven knob** (external config, never hardcoded); "Safe range" is the clamp the config loader enforces. Arrivals overshoot (back.out / elastic), departures are quick power.in. Squash is for cards landing and avatars, stamps get a hard slam.

| Event | Sequence (start value, easing) | Safe range | Reduced-motion equivalent |
|---|---|---|---|
| Deal | per card 0.35 s power2.out arc (0.3 up), stagger 0.08 s; land squash 0.9/1.1 then 0.4 s elastic settle | stagger 0.05-0.10 s; card 0.25-0.5 s | cards fade in at seat, 0.12 s, stagger 0.03 s |
| Draw to hand | lift 0.5 above pile 0.22 s ease-out quad; glide 0.35 s smoothstep, rotating to face camera; **own cards also get a real 3D flip** (180 deg about long axis, mid-glide, 0.25 s) since the reference only rotates to camera; opponents' cards stay face-down | lift 0.15-0.30 s; glide 0.25-0.5 s; flip 0.2-0.35 s | 0.12 s fade into hand, face revealed instantly |
| Play to pile | arc 0.35 s back.out(1.4); land squash 0.94 for 0.12 s | 0.25-0.5 s | 0.12 s fade/teleport to pile |
| Stack grow | stamp slam: scale 2.2 to 1 in 0.18 s power3.in, opacity 0 to 1 power1.in; 0.94 squash 0.16 s; each added card pops with 0.06 s stagger | slam 0.12-0.25 s; stagger 0.04-0.10 s | counter crossfade 0.12 s, no scale |
| Big draw +10 / +25 | cards stream deck to victim, stagger 0.05 s (total capped 0.6 s, max 12 in flight); camera nudge to victim via refit (table-arenas §3); hand fans with elastic.out; beat ~3 s | stagger 0.03-0.08 s; cap 0.4-0.9 s; beat 2-3.4 s | count ticker "+N kartu", no stream, no camera nudge |
| Color pick | 4 glyph chips pop back.out(2), stagger 0.10 s; chosen chip slams to colour ring 0.18 s power3.in | stagger 0.06-0.14 s | chips appear instantly; chosen chip crossfades |
| 7-swap / 0-rotate | hands lift, travel crossing arcs 0.5 s power2.inOut as card-back bundles, short hold, land with squash; camera frames midpoint | 0.35-0.8 s | bundles crossfade between seats 0.15 s |
| Elimination | beat ~2.6 s: cards drop and slide off table with bounce.out, seat desaturates to mist, slow yaw drift 0.12 rad/s | beat 1.8-3.4 s | instant dim + "TERELIMINASI" label, no yaw |
| Win | beat ~3 s: winner hand pops back.out(2), confetti per budget §2, slow orbit | beat 2-3.4 s | static winner spotlight + label, no confetti or orbit |

- **Fast mode** (player setting): roughly halve holds and change points (camera hold 0.7 to 0.3 s, beat tails shortened); stagger and flight times scale by ~0.6, clamped to the safe ranges above.
- **Reduced motion** keys off the existing §3 toggle; each row's equivalent above is the static fallback required by the §3 rule of thumb.
- **Tween library**: GSAP is the candidate. Verify its current license terms at setup (before adding the dependency) and record the result in the tech-stack ADR; fallback is a small in-house tween over the same easing names.

## 2. Particle & VFX Budget

- One shared quad-sprite particle system (instanced, additive): **≤300 live particles mobile / ≤800 desktop**, hard cap enforced by the pool.
- Confetti (win): 150 quads mobile / 400 desktop, 3 s lifetime, then pool reclaim.
- Amber spark flecks: ≤40 live during max stack.
- All VFX textures in one **512² KTX2 atlas** (puff, spark, confetti ×4, glyphs, speech bursts, crack decal): ≤0.5 MB GPU.
- Trails: 2 ribbon meshes max, ≤200 tris each.
- No full-screen post on mobile; vignettes/tints are one screen-space quad with a radial texture.
- VFX draw calls: ≤6 total (particle system, trails, decals, vignette).
- No GC during play: all particles, trails, and in-flight cards pre-pooled at load.

## 3. Reduced-Motion Mode

Honors `prefers-reduced-motion` + an in-game toggle (independent, settings > aksesibilitas). When ON:

- Card movement: short 120 ms fades/teleports instead of arcs; no machine-gun stream (count ticker instead: "+14 kartu").
- No particles at all (stamps and labels carry every event), no screen shake (none exists anyway — we never shake), no vignette pulses (static tint only), no camera cuts (cam_reaction disabled), no light chases; string lights hold steady; ferris wheel static.
- Meter shatter → instant dim + "TERELIMINASI" label. Stamp pops → crossfades.
- Audio cues are unaffected — sound carries the drama when motion is off (flag the pairing to audio-director).
- Rule of thumb: every VFX row in §1 must name (or inherit) a static equivalent; any new effect without one fails art review.

## 4. Production Checklist

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| vfx_atlas_core_01 | Shared VFX sprite atlas (puff, spark, confetti, bursts, crack) | KTX2 512² | ≤0.5 MB | M1 | make |
| vfx_burst_ampun_loop | AMPUN!/TANGKAP! speech-burst sprites, ID + EN | WebP/atlas cells | in atlas | M1 | make |
| vfx_trail_swap_01 | Swap/ribbon trail mesh + gradient | glTF + atlas | ≤200 tris ×2 | M2 | make |
| vfx_vignette_quad | Radial vignette/tint texture | KTX2 256² | trivial | M1 | make |
| vfx_crack_decal_01 | Sudden-death table crack decal | KTX2 512² | in atlas | M2 | make |
| vfx_confetti_cfg | Confetti/spark/puff emitter configs | JSON | — | M1 | make |
| sfx_cue_sheet_01 | Cue sheet: event → mood/length/priority (this §1 table as data) | JSON | — | M1 | make (hand to audio-director) |

Audio assets themselves (ogg/opus sprites per PRD §5) are the audio-director's checklist, not this one.
