# M1-E4-S06 Offline match end-to-end vs bots: sign-off

Story type: Integration. Gate: BLOCKING. Test: `tests/integration/offline-e2e.spec.ts` (tag `@e2e`, run by `pnpm test:e2e`).

## What runs
`dist-single/index.html?seed=7&motion=fast` opened from file:// in Chrome + SwiftShader at 1280x720. Every action is a real Playwright click on the DOM; `window.game` is never used.
1. Boot: waits for the No Mercy mode card, then reads `performance.now()` (time since navigation start) and asserts it is ≤ 5000 ms. The value is logged and added as the `boot-to-menu-ms` annotation.
2. Clicks No Mercy (asserts `aria-checked=true`), then Main (`.menu-modes .menu-primary`). The menu hides and the HUD status appears. 4 players (the default setting), mixed bots.
3. Loop, by priority: colour/target picker (first option), AMPUN (call or catch), the first `.hud-card.playable`, Ambil, then Lewati. A click is retried with a 5 s timeout because the HUD may lock between the check and the click.
4. After the first card: asserts the card's `data-card` left the hand and the opponent nameplates changed (bots acted), then takes a screenshot.
5. Stops when `.hud-win` shows. Asserts the status reads "Ronde selesai" and there are no `pageerror`s. Guards: 600 clicks max, 60 s with no action offered, 240 s test timeout. Each failure message prints the HUD status, picker, Ambil, AMPUN state and the hand.
`E2E_SEED=<n>` overrides the seed for exploration.

## Measured (3 consecutive runs, seed 7, one worker)
| Run | Boot -> menu | Clicks | Cards played | Start -> round over | Wall time |
|---|---|---|---|---|---|
| 1 | 1170 ms | 2 | 1 | 37.9 s | 54.0 s |
| 2 | 1128 ms | 2 | 1 | 38.2 s | 53.3 s |
| 3 | 1145 ms | 2 | 1 | 38.0 s | 53.2 s |
Fully deterministic. In seed 7 you play a 6, then face a +14 stack you cannot answer and take Ambil. Mercy eliminates you, and the bots finish ("Pemain 2 menang!").
Other seeds, run serially, all passed: seed 1 took 7 clicks / 6 cards / 20 s, seed 2 took 12 / 3 / 85 s, seed 3 took 22 / 5 / 60 s ("Kamu menang!"), seed 4 took 13 / 4 / 75 s, and seed 5 took 55 / 20 / 123 s.
The full `pnpm test:e2e` run passed 4 of 4 with 3 workers (boot -> menu 1372 ms).

## Screenshots (retained, overwritten each run)
- `01-menu.png`: mode select, No Mercy preselected, Main and Pengaturan.
- `02-first-card-played.png`: after the first play. The bots answered with a +14 stack aimed at "Kamu", and the hand dock and Ambil are shown.
- `03-round-end.png`: "PEMAIN 2 MENANG!" banner, status "Ronde selesai", seats 1 and 3 marked Keluar.

## AC mapping
- Boot -> menu ≤ 5 s budget check: asserted, about 1.15 s measured.
- Start game: menu click path (mode card -> Main).
- Play a card: a DOM click on a playable hand card. The card leaving the hand and the nameplates changing are asserted.
- Finish a round: played until the win banner shows and the status reads "Ronde selesai".
- Screenshots retained: the 3 PNGs above.

## Gaps
- The round in the gate seed is short for the human (eliminated after 1 play). Picker and AMPUN clicks are covered by the code path but not exercised in seed 7. Seed 1 is the richer flow, if wanted as the gate seed.
- The page sets `reducedMotion: 'reduce'` media emulation. The AMPUN button's infinite CSS breathe kept Playwright's click "stable" check from settling under SwiftShader. Pacing still comes from `?motion=fast`, because the URL param wins.
- Under parallel SwiftShader load (5 browsers at once) clicks timed out. Run it with one worker (the default config gives one per test file; this spec is a single test).
- The boot time is measured inside SwiftShader on a dev Mac. It is not a target-device measurement.
- There is no "it's your turn" hook beyond the status text. Bots run inside one host reply, so a bot's turn may never show in the status text, and the test reads the nameplates instead.

## Review (main session, 2026-12-04)
- Gate seed changed 7 → 1 (richer flow: 6 cards played by the human, 7 clicks, ~20 s round). Retained PNGs regenerated with seed 1; boot → menu 1221 ms. Seed-7 numbers above are kept as the flakiness record.
- Viewed 02-first-card-played and 03-round-end: HUD, stack stamp, win banner "PEMAIN 2 MENANG!", status "Ronde selesai" correct.
