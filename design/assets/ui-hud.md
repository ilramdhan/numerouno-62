# Asset Spec — UI / HUD

Updated: 2026-12-03 · Owner: Art Director · Parent: `design/art-bible.md`
Visual spec only — interaction flows belong to ux-designer (`design/ux/`). Engine data needs (stack total, legal hints, call state, catch countdown, coin availability) per rules-variants.md §6.

UI style: HTML/CSS overlay (not in-canvas) — crisp text, free accessibility, zero GPU texture cost for panels. **Light theme** (user direction: comfortable for long sessions): paper `#FAF3E7` background, panel `#F1E6D4` at 94% opacity, kopi ink `#3B332C` text (11.2:1 / 10.0:1 verified, art-bible §3), 16 px radius, 1 px soft-gold hairline, soft low-offset shadows only; Baloo 2 headings, Plus Jakarta Sans body; suit colours always with shape glyphs, shown as ink-glyph-in-coloured-chip (suit colours never used as text on paper — fails contrast).

## 1. Screen List

| Screen | Key visual notes | Milestone |
|---|---|---|
| Title | Warung Kopi golden-hour orbit background, logo burst drop-in, PLAY (guest-first, huge) + masuk/login secondary | M1 |
| Login / upgrade | magic-link + Google; panel over blurred table; guest keeps playing — never a wall | M3 |
| Lobby (main menu) | Play vs Bots / Quick Match / Buat Room / Join-by-code; mode cards with icon + 1-line ID tagline | M1 (bots) / M2 |
| Room (pre-game) | seat arc preview with live avatars, room code huge + copy-link button, host's rule-mode pills, knob summary | M2 |
| Custom room settings | grouped knobs (Deck / Mercy / Timing / Scoring) matching §7 knob categories; each knob shows its default; danger `#B23A3A` only on destructive reset | M2 |
| In-game HUD | below | M1 |
| Results | round-score reveal table (face/action/wild/mercy-bonus columns animate in), standings, rematch CTA | M1 |
| Profile / stats | avatar customizer (M3), W/L, mercy-eliminations dealt/received ("sadis meter"), history | M3 |
| Leaderboard | seasonal + all-time tabs, own-rank pinned row, min-10-games note | M3 |
| Friends | list + invite link, online dot (shape: filled/hollow, not colour-only) | M3 |

## 2. In-Game HUD — Mobile Portrait

```
┌─────────────────────────────┐
│ ⚙  [opponent arc: avatars   │ ← top 55%: 3D table
│     + nameplate + card count│   nameplate: name, card-count pip,
│     + mercy mini-bar]       │   mercy mini-bar, turn ring highlight
│        [discard + hero card]│
│   [STACK COUNTER when live] │ ← center overlay, see §4
│─────────────────────────────│
│ [MERCY METER you]  [+draw]  │ ← strip: your meter (§3), draw pile btn
│ ╭─ your hand fan (scroll) ─╮│ ← bottom 30%: screen-space sprites,
│ ╰──────────[AMPUN! btn]────╯│   legal cards lifted + gold-rimmed
└─────────────────────────────┘
```

- Legal-move hint = lift 8 px + gold rim + subtle pulse (shape/motion, not colour-only; static rim in reduced-motion).
- Turn indicator: gold ring around active avatar + direction arrows on the table rim.
- Catch-window countdown: radial wipe on the acting player's nameplate.
- Touch targets ≥48 px. All HUD text ≥14 px.

## 3. Desktop / Landscape

Same components, hand fan bottom-center wider, opponents in a fuller arc, MERCY button bottom-right at thumb/mouse corner, chat-wheel and emote wheel bottom-left. Side panel (collapsible) for scores/log.

## 4. The Three Hero Widgets

### Mercy meter (0–25)
- Horizontal segmented bar under each nameplate (mini) + a large one for you: **25 ticks grouped in 5s**, filled left→right.
- Fill colour walks soft gold `#F0D48A` → amber → soft danger `#D95959` across thirds **and** segment caps change shape (round → notched → cracked) so the state reads without colour.
- At 20+: bar gains a hairline warm amber glow + the avatar sweats. At 25: bar shatters (one-shot), "AMPUN!" burst, seat desaturates to mist. Reduced-motion: no shatter, instant grey-out + label.
- Numeric `18/25` label always printed beside your own bar.

### Stack counter
- Appears only when a draw stack is pending: a **stamp burst** (same ladder art as cards.md §3) center-screen above the discard, showing the running total `+14` in Bungee, growing/heating per the +2→+10 ladder; a small "balas / ambil" (counter / take) hint row under it with the victim's name.
- Each stack reply: burst restamps with a thud (scale pop 1.2→1.0). Reduced-motion: crossfade, no pop.

### MERCY call button ("AMPUN!")
- The logo burst as a button, docked bottom-right of the hand fan; enabled state = soft-gold `#F0D48A` burst with kopi-ink `#3B332C` lettering and a slow 2 s warm breathing glow; disabled = mono mist `#A89F94` outline.
- Press feedback: burst stamps outward + player avatar shouts (shout anim). It is the brand gesture — this button must feel the best of anything in the game.
- Catch window on an opponent's missed call: the same burst appears on THEIR nameplate as a tappable "TANGKAP!" (catch) variant with radial countdown.

## 5. Accessibility Floor (non-negotiable)

- Shape glyph with every suit colour, everywhere (colour picker shows glyph + name + hex-true swatch).
- WCAG AA contrast (4.5:1) on all text; verify tokens from art-bible §3 at build time.
- `prefers-reduced-motion` honored across all widgets (static variants named above, full list in vfx-audio-cues.md).
- Focus-visible rings (gold, 2 px) for keyboard/switch nav on desktop; DOM UI makes this native.

## 6. Production Checklist

| Asset ID | Description | Format | Budget | Priority | Source |
|---|---|---|---|---|---|
| ui_panel_kit_01 | Panel/button/pill CSS kit + hairline textures | CSS + SVG | ≤30 KB | M1 | make |
| ui_btn_ampun_set | MERCY button states (idle/hover/pressed/disabled/catch) | SVG + Lottie or sprite | ≤80 KB | M1 | make |
| ui_meter_mercy_01 | Mercy meter components (mini + large, 3 tiers) | SVG | ≤20 KB | M1 | make |
| ui_stamp_stack_set | Stack counter burst ladder (reuses card stamps) | SVG/WebP | ≤60 KB | M1 | make |
| ui_icons_system_01 | ~40 system icons (settings, copy, friends, emote wheel…) | SVG sprite | ≤40 KB | M1–M3 | make + CC0 (Lucide, ISC) |
| ui_modecard_art_05 | 5 rule-mode illustration tiles | WebP 512² | ≤300 KB | M1 | make (AI-assisted, hand-finished) |
| ui_bg_blur_set | Blurred table backdrops for panels | WebP | ≤200 KB | M2 | make (capture) |
| ui_results_kit | Results table + standings components | CSS + SVG | ≤20 KB | M1 | make |
