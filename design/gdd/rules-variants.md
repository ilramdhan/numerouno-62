# Rules & Variants Matrix

Status: Draft v1 (2026-12-03). Source of truth for the pure, data-driven TypeScript rules engine.
Working card names are neutral placeholders; final branding TBD. Never use "UNO"/"Mattel" in product or card names.
Research basis: `docs/research/no-mercy-rules.md`, `docs/research/rules-delta-2026-12-03.md`. `[std]` marks standard classic-rules knowledge; `[OM]` the online reference implementation.

## 1. Overview

One rules engine, five modes selected per room: **Normal** (classic 112-card edition [GDJ85], minus the 3 Wild Customizable cards = 109), **No Mercy** (168-card, mercy elimination), **No Mercy + Expansion** (192 cards + 6 coins), **All Wild** (112 colorless cards), and **Custom** (No Mercy base, every knob host-tunable). A mode is a preset of the `RoomConfig` object defined in Tuning Knobs — the engine implements one state machine parameterized by config, never per-mode code paths. All numeric values live in external data (`data/config/*.json`), never hardcoded.

## 2. Player Fantasy

Target MDA aesthetics: **Challenge** (survive escalating draw stacks), **Fellowship** (table-wide schadenfreude, targeted swaps), **Sensation** (3D table, big dramatic draws), **Submission** (fast, low-friction rounds that invite "one more"). The player should feel the room's cruelty is *fair*: every elimination is traceable to readable rules, every comeback (Discard All, 7-swap) is earned. SDT: Autonomy via mode/knob choice and color/target picks; Competence via stack-math mastery and call timing; Relatedness via rooms, rematch, and rivalry stats.

## 3. Detailed Rules

### 3.1 Decks per mode

**Normal — classic 112 [GDJ85/W2087] minus 3 Wild Customizable = 109 cards** (colors R/Y/G/B). Target 500 [W2087].

| Card | Count | Color | Effect | Draw | Points |
|---|---|---|---|---|---|
| Number 0 | 4 (1/color) | colored | none | 0 | face (0) |
| Numbers 1–9 | 72 (2/color each) | colored | none | 0 | face |
| Skip | 8 (2/color) | colored | next loses turn | 0 | 20 |
| Reverse | 8 | colored | flip direction; 2p: acts as Skip | 0 | 20 |
| Draw 2 | 8 | colored | next draws 2, loses turn | 2 | 20 |
| Wild | 4 | wild | choose color | 0 | 50 |
| Wild Draw 4 | 4 | wild | choose color; next draws 4, loses turn; playable only with no card of current color in hand. Online simplification: an illegal Wild Draw 4 is blocked, so there is no challenge (audit D12) | 4 | 50 |
| Wild Shuffle Hands | 1 | wild | choose color; collect every surviving hand, shuffle (seeded RNG), deal one at a time starting with the player to your left (next seat in the current direction); a received hand past `mercyLimit - 1` is capped like a swap [GDJ85] | 0 | 50 |

Wild Customizable (3 in the printed deck) is omitted: it has no fixed effect. Custom rooms cover house rules.

**No Mercy — 168 cards**

| Card | Count | Color | Effect | Draw | Points |
|---|---|---|---|---|---|
| Numbers 0–9 | 80 (2/color each) | colored | 7 = mandatory hand swap with chosen player; 0 = all hands rotate one seat in current direction; others none | 0 | face |
| Skip | 12 (3/color) | colored | next loses turn | 0 | 20 |
| Reverse | 12 | colored | flip direction; 2p: Skip | 0 | 20 |
| Draw 2 | 12 | colored | next draws 2 unless they stack | 2 | 20 |
| Draw 4 (colored) | 8 (2/color) | colored | next draws 4 unless they stack; matches by color or on another Draw 4 | 4 | 20 |
| Skip Everyone | 8 (2/color) | colored | all others skipped, you play again | 0 | 20 |
| Discard All | 12 (3/color) | colored | discard all cards of its color from your hand with it; the extras go UNDER the Discard All, which stays on top and no other effect fires [HWV18] (`discardAllTop: self`). Custom may pick `choose` [OM]: the chosen discarded card ends on top and its effect fires | 0 | 20 |
| Wild Reverse Draw 4 | 8 | wild | choose color, reverse; next player in NEW direction draws 4, loses turn; stacks as +4. 2p default: you draw 4 yourself unless you stack back (knob) | 4 | 50 |
| Wild Draw 6 | 4 | wild | choose color; next draws 6, loses turn; stackable | 6 | 50 |
| Wild Draw 10 | 4 | wild | choose color; next draws 10, loses turn; stackable | 10 | 50 |
| Wild Color Roulette | 8 | wild | played with no color; **the next player chooses a color** [HWV18] (turn timeout: the color they hold most of), then draws from deck until that color appears (wilds never match), keeps all, loses turn. Not stackable, not stackable onto | 0 | 50 |

No plain Wild and no Wild Draw 4 exist in this deck. No Wild Draw 4 challenge rule.

**No Mercy + Expansion — 192 cards + 6 coins** (adds to the 168 above)

| Card | Count | Color | Effect | Draw | Points |
|---|---|---|---|---|---|
| 10 "Play Again" | 8 (2/color) | colored | immediately take another turn; matches normally by color/number | 0 | face (10) |
| Wild Discard All | 8 | wild | matches anything; name a color, discard all your cards of that color; this card goes on top and you choose the next color | 0 | 50 |
| Wild Reverse Draw 8 | 4 | wild | choose color, reverse; next player in NEW direction draws 8, loses turn; stacks as +8 | 8 | 50 |
| Wild Final Attack | 2 | wild | choose color; reveal your WHOLE hand (keep it); next player loses turn and draws 1 per Action/Wild card revealed (numbers don't count); 7+ Action/Wilds → next player draws 25 AND all others draw 5 | var | 50 |
| Wild Sudden Death | 2 | wild | choose color; all players including you draw until holding 24 | 0 | 50 |
| Coins (JJB29) | 6 | — | one per player; each player declares the Mercy or No Mercy side at game START; usable once per game, on your own turn, any time during it. **No Mercy coin**: doubles the penalty of a Draw card you play (e.g. Reverse Draw 8 → 16); the doubled value counts in stacks, both in the total and as the value the next reply must meet [JJB29 "the new value of the penalty applies even when stacking"]. **Mercy coin**: immediately discard your ENTIRE hand to the BOTTOM of the discard pile and draw 7 fresh — usable even at the moment a mercy knockout would trigger **on your own turn** (e.g. drawing a stack or draw-until-playable). A knockout on someone else's turn (their Draw card without stacking, Final Attack, Sudden Death) is not saved. The save fires automatically (ponytail: no decline prompt) | — | 0 |

**All Wild — 112 cards** (no colors; everything playable on anything; no stacking). Effects, scoring (Wild 20 / others 50, to 500), call penalty 2 and start-card rule verified against official Mattel sheet HHL33 (docs/research/all-wild.pdf). Per-card counts are not printed on the sheet; counts below from [GH].

| Card | Count | Effect | Draw | Points |
|---|---|---|---|---|
| Wild | 54 | none | 0 | 20 |
| Wild Reverse | 14 | flip direction | 0 | 50 |
| Wild Skip | 14 | next loses turn | 0 | 50 |
| Wild Skip Two | 6 | next two players lose turn | 0 | 50 |
| Wild Draw Two | 10 | next draws 2, loses turn | 2 | 50 |
| Wild Draw Four | 6 | next draws 4, loses turn | 4 | 50 |
| Wild Targeted Draw Two | 4 | chosen player draws 2; they do NOT lose their turn | 2 | 50 |
| Wild Forced Swap | 4 | must swap hands with chosen player; if played as last card, the OTHER player wins (they now hold 0) — engine rule: win check runs after the swap resolves | 0 | 50 |

**Custom** — starts from the No Mercy deck and rules; every knob in section 7 is host-tunable, including per-card counts and enabled card types.

### 3.2 Turn flow (all modes)

1. Deal `handSize` (default 7) to each of N players (v1: 2–10). Flip start card (see 3.6).
2. On your turn: play one legal card, or draw per the mode's draw rule. Resolve effect. Win check: hand = 0 → round over (last-card effects still resolve for Forced Swap only; draw effects on a winning card do not execute).
3. Matching rule: **Normal/No Mercy/Expansion** — play matches top card's color, or its number/symbol; wilds on anything. While a draw stack is active, only a legal stacking card may be played (color irrelevant). **All Wild** — anything on anything.
4. Draw rule: **No Mercy/Expansion/Custom** default — draw until you get a playable card, then MUST play it. **Normal [W2087]** — you may draw instead of playing, even holding a playable card; draw one; MAY play it if legal, else keep. **All Wild [HHL33]** — drawing is voluntary even with playable cards; draw one, then MUST play it or pass.

### 3.3 Stacking (No Mercy / Expansion / Custom; room option)

A Draw 2/4/6/8/10 or Wild Reverse Draw 4/8 played onto a pending draw passes the accumulated total onward. The first player who cannot or will not stack draws the **sum of all stacked values** and loses their turn; play resumes with the player after them. Wild stack cards choose color when played. Wild Reverse Draw 4/8 reverses direction every time it is played; the stack passes in the new direction. Color Roulette never participates in stacking. **Normal and All Wild: no stacking.**

| Mode (knob `stackingMode`) | Legal reply onto a pending +X |
|---|---|
| `official` (default) | any draw card with value >= X (last card's value, not the running total): on +2 → 2/4/6/8/10; +4 → 4/6/8/10; +6 → 6/8/10; +8 → 8/10; +10 → 10 |
| `house` | wild draw cards stack on any draw; colored draw cards still need value >= X |
| `casual` | any draw card on any draw card |
| `none` | no stacking; victim always draws |

### 3.4 Mercy rule & elimination (No Mercy / Expansion / Custom)

- A player whose hand reaches **>= `mercyLimit` (default 25)** is eliminated **immediately, checked after each individual drawn card** — mid-penalty, mid-Roulette, mid-draw-until-playable.
- On elimination: remaining penalty cards are cancelled; an active stack total resets to 0; Color Roulette stops without changing the color in play. Their hand goes face-down under the discard top and returns to the deck on the next reshuffle (knob `mercyHandReturns`).
- Eliminated players are skipped by turn order, Skip/Skip Everyone laps, 0-rotation, and may not be 7-swap targets. They spectate.
- **2 players**: first elimination ends the round. **3+**: play continues until one survivor remains; the last survivor wins the round even while holding cards.
- 7-swap and 0-rotate cap any received hand at `mercyLimit - 1` (24): excess cards go under the discard top — a swap/rotation never eliminates. [OM]
- Normal and All Wild: no mercy rule, no elimination (Custom may enable it via `mercyEnabled`).

### 3.5 Last-card call ("MERCY" call)

- A player must call when playing down to 1 card (UI: call button available at <= 2 cards, pressable off-turn [OM]).
- If an opponent catches the failure within the **catch window** (`catchWindowSec`, default 8 s online) and before the next player acts, the offender draws `callPenalty` (default 2; [OM] online uses 10 — host-tunable).
- No call or penalty applies when an effect (e.g. Discard All) takes the hand straight to 0.

### 3.6 Start card

Default (`startCardBehavior: 'redraw'`, printed rule): if the flipped start card is an action or wild, put it at the bottom and flip again until a number appears. Option `'resolve'`: the start card's effect resolves immediately against the first player [OM] (not implemented). **Normal**: the current classic sheet [W2087 2021] also says to ignore an action start card and flip again, so Normal uses `redraw` (audit D11). **All Wild**: first flipped action card's effect is ignored.

## 4. Formulas

### 4.1 Round scoring (user decision, confirmed)

The round winner collects the point value of all surviving opponents' hands:

`roundScore = Σ(cards in surviving opponents' hands) + mercyBonus × E`

| Symbol | Definition |
|---|---|
| number card | face value (0–10) |
| colored action | 20 (`actionPointValue`; Custom option: 10) |
| wild (any) | 50 |
| `mercyBonus` | 250 per mercy-eliminated player `E`; an eliminated player's hand is **not** scored |
| All Wild | plain Wild = 20, all other cards = 50 |

Example (No Mercy, 4 players, 1 eliminated): hands of 2 survivors score 3+9+20 = 32 and 50+50 = 100 → winner scores 32 + 100 + 250 = 382.

### 4.2 Match target

`targetPoints = round(baseTarget × N / 6)` where `baseTarget` = 1000 (No Mercy, Expansion) or 500 (Normal [W2087], All Wild). The N/6 scaling is a house choice; the sheets print a fixed target (audit D6), N = players at match start.

| N | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|
| base 1000 | 333 | 500 | 667 | 833 | 1000 | 1167 | 1333 | 1500 | 1667 |
| base 500 (Normal, All Wild) | 167 | 250 | 333 | 417 | 500 | 583 | 667 | 750 | 833 |

First player to reach `targetPoints` at the end of any round wins the match. If several cross in the same round, the highest cumulative total wins.

### 4.3 Final standing (multi-round match)

Places 1st through Nth are ranked by **cumulative points, descending**. Tiebreak proposal (user to confirm): (1) more round wins; (2) higher single best round score; (3) shared place (dense ranking: 1, 2, 2, 3). A player who left mid-match ranks below all finishers, by points among leavers.

## 5. Edge Cases

Numbered for traceability from unit tests (`tests/unit/rules/`):

1. Official stack +2 → +4 → +10: victim draws 16, loses turn. +4 onto +10 illegal; +10 onto +4 legal; +8 onto +6 legal (Expansion).
2. Penalty draw crosses `mercyLimit` mid-draw: eliminate immediately, remaining cards undrawn, stack total → 0; play continues with the player after the eliminated one.
3. Stack directed at an already-eliminated seat: skip to the next survivor.
4. Wild Reverse Draw 4 onto a +6 stack: illegal in `official`, legal in `house`/`casual`; when legal, direction flips and the stack travels the new way.
5. Wild Reverse Draw 4/8 with 2 players: default `self` — the player draws unless they stack back; knob `opponent` sends it across.
6. Color Roulette: the victim names the color before drawing (`pendingChoice`; only `chooseColor` and off-turn call/catch are legal meanwhile). With empty draw pile: reshuffle discards (keep top); if no card of the chosen color exists anywhere, stop when exhausted. Wilds never satisfy the color. Roulette can never be played in response to a stack.
7. Reshuffle: eliminated players' set-aside hands join the new draw pile (`mercyHandReturns: true`).
8. Last card is Skip/Reverse/Draw/Discard All/Wild Draw 10: winner wins, no effect executes — **except** All Wild Forced Swap, where the swap resolves and the other player wins.
9. Reverse with 2 players = Skip. Skip Everyone with 2 players = Skip. Skip Everyone with eliminations counts only survivors in its lap.
10. Discard All holding only that one card: play it → hand 0 → win, no call needed. Multiple same-color cards: all discarded; chosen top card's effect fires [OM].
11. 7-swap: eliminated players are invalid targets; with all others eliminated the round is already over. 0-rotate skips eliminated seats; received hands capped at 24 (§3.4).
12. Call catch: caught within window AND before next player acts → penalty; later → none. Effect-to-zero → never a penalty.
13. All remaining opponents eliminated while a stack is pending: last survivor wins immediately; stack void.
14. Drawn-until-playable card is itself a Draw/Wild: it must be played (default) and may start/extend a stack if legal.
15. Wild Final Attack with 7+ Action/Wilds revealed: next player draws 25 → mercy-eliminated by design (draws stop at the limit); the "all others draw 5" penalty still applies to survivors, each checked per drawn card. Number cards in the revealed hand never count.
16. Wild Sudden Death: each player draws only up to hand size 24 — it can never eliminate; players already at >= 24 draw nothing.
17. 10 "Play Again" as last card: hand 0 → win; the extra turn is void.
18. Targeted Draw Two (All Wild): target draws 2 but keeps their turn — turn order unchanged.
19. Degenerate strategy watch: `casual` stacking plus `actionPointValue: 10` makes draw-hoarding dominant; mitigation is the mercy cap plus default `official` mode. Hoarding Discard All for instant wins is healthy mastery (Sirlin), not an exploit — no mitigation.
20. Coins (JJB29): side declared at game start; one use per game, on your own turn. No Mercy coin doubles only the Draw card played with it; the doubled amount adds to the accumulated stack total and becomes the value a reply must meet (a coin-doubled Draw 4 needs an 8+ reply) [JJB29]. Only one coin may apply per penalty event. Mercy coin at a knockout on your own turn: discard-and-draw-7 resolves instead of elimination; on another player's turn it does not [JJB29 "on your turn"].

## 6. Dependencies

| System | Direction | Contract |
|---|---|---|
| Shared rules engine (`src/shared/rules/`) | implements this doc | pure functions: `(state, action, config) → state'`; no I/O, no RNG side effects (seeded RNG injected) |
| `RoomConfig` data (`data/config/modes/*.json`) | input | one JSON preset per mode; Custom = user-edited preset validated against the schema in §7 |
| Server (authoritative) | consumes | validates actions, owns timers (turn, catch window, disconnect), broadcasts state deltas |
| Scoring/stats/leaderboard | consumes | receives `roundScore`, eliminations, standings from §4 |
| Bots | consumes | legal-move enumeration exposed by the engine |
| UX/UI | consumes | needs: pending stack total, legal-move hints, call button state, catch-window countdown, coin availability |
| Narrative/branding | coordinates | final card names replace working names in one string table; engine uses stable card type IDs |

## 7. Tuning Knobs (`RoomConfig` — the Custom room exposes all of these)

All values data-driven; defaults shown are the No Mercy preset unless noted. Categories: F = feel, C = curve, G = gate.

| Knob | Type | Range | Default | Cat |
|---|---|---|---|---|
| `mode` | enum | normal / noMercy / expansion / allWild / custom | noMercy | — |
| `players` | int | 2–10 (v1 cap) | room-set | G |
| `handSize` | int | 5–10 | 7 | C |
| `cardCounts` | map<cardTypeId,int> | 0–12 per type (total >= 40) | per-mode deck (§3.1) | C |
| `enabledCardTypes` | set<cardTypeId> | any subset incl. a number card | per-mode deck | C |
| `stackingMode` | enum | official / house / casual / none | official (none: Normal, All Wild) | C |
| `mercyEnabled` | bool | — | true (false: Normal, All Wild) | G |
| `mercyLimit` | int | 15–40 | 25 | G |
| `mercyBonus` | int | 0–500 | 250 | C |
| `mercyHandReturns` | bool | — | true | C |
| `sevenZeroEnabled` | bool | — | true (false: Normal [std]) | C |
| `sevenSwapMandatory` | bool | — | true | F |
| `drawRule` | enum | untilPlayable / drawOne | untilPlayable (drawOne: Normal, All Wild). `drawOne` also allows a voluntary draw while holding a playable card [W2087, HHL33] | C |
| `mustPlayDrawn` | bool | — | true (false: Normal [std]) | F |
| `turnTimerSec` | int | 15–180 | 60 (PRD; [OM] uses 120); 3 consecutive timeouts eliminate | G |
| `catchWindowSec` | int | 3–15 | 8 | G |
| `callPenalty` | int | 0–10 | 2 (printed; [OM] online = 10 — user to confirm) | C |
| `actionPointValue` | enum | 20 / 10 | 20 | C |
| `baseTarget` | int | 200–2000 | 1000 (500: Normal, All Wild); target = round(base×N/6) | C |
| `coinsEnabled` | bool | — | false (true: Expansion) | G |
| `startCardBehavior` | enum | redraw / resolve | redraw | F |
| `revDraw4TwoPlayer` | enum | self / opponent | self | F |
| `discardAllTop` | enum | choose / self | self [HWV18] (choose [OM]: Custom only) | F |
| `disconnectGraceSec` | int | 10–60 | 45 (PRD; [OM] uses 20) | G |

## 8. Acceptance Criteria

Functional (each becomes a deterministic unit test; seeded RNG):

1. Deck builders produce exactly 109 / 168 / 192 / 112 cards for the four fixed modes, with per-type counts matching §3.1.
2. Given a pending +4 in `official` mode, playing a +2 is rejected; +4/+6/+8/+10 accepted; in `casual`, +2 is accepted.
3. Given a pending stack of +2,+4,+10 and no reply, the victim's hand grows by exactly 16 and their turn is skipped.
4. Given a player at 23 cards receiving a +6, they are eliminated after the 2nd drawn card; the remaining 4 are not drawn; stack total is 0 afterward.
5. Given 2 players and one elimination, the round ends; given 5 players, play continues until one survivor.
6. Given a 7-swap targeting a 30-card hand (post-penalty impossible by rule, boundary test at 24+k), the receiver's hand is capped at 24 and the excess goes under the discard top.
7. Given Color Roulette, the player who played it names no color; the next player names it (red), then draws. With no red cards left anywhere, drawing stops when the deck (after one reshuffle) is exhausted; drawn wilds never end it.
8. Given a player dropping to 1 card without calling and an opponent catching at t < catchWindow and before the next action, the offender draws `callPenalty`; at t >= window or after the next action, no penalty.
9. Given Discard All reducing a hand to 0, the round ends with no call penalty.
10. Given All Wild Forced Swap played as last card, the swap target wins the round.
11. Given winner W, survivors' hands {3,9,Skip} and {Wild Draw 10, Wild Draw 6} and 1 elimination, W scores 3+9+20+50+50+250 = 382.
12. Given N=4, `baseTarget` 1000 → target 667; Normal or All Wild N=4 → 333.
13. Given two players tied on cumulative points, the one with more round wins places higher; tied again → higher best round; tied again → shared place.
14. Given any knob set to a value outside its §7 range, config validation rejects the room.
15. Given identical seed + config + action log, the engine reproduces the identical final state (purity/determinism).
16. Given Normal and a playable card in hand, drawing is still legal [W2087]; in No Mercy it is not [HWV18].
17. Given a No Mercy coin on a Draw 4 (pending +8), only an 8+ draw card may stack on it [JJB29].
18. Given a Mercy coin holder knocked out on another player's turn, they are eliminated and keep the coin; knocked out while drawing on their own turn, the coin fires [JJB29].
19. Given Wild Shuffle Hands with hands of 2/1/2 (excluding the played card), the same 5 cards are redealt one at a time starting with the next seat (1, 2, 0, 1, 2), so seat 0 ends with 1 and seats 1 and 2 with 2 each; the chosen color is active [GDJ85].
20. Given the official No Mercy / Expansion presets, Discard All stays on top and no discarded card's effect fires [HWV18].

Experiential (playtest validation): a 4-player No Mercy round averages 3–7 minutes (bot-sim median 4.1, p90 6.5 min, 2026-12-05 — revised from 8–15, which assumed a full match; human stopwatch check pending); players can always see the pending stack total and why a card is unplayable within 0.5 s of attempting it; eliminations read as dramatic, not confusing (post-round survey).

## 9. Open Items

The three former TBDs (Mercy coin, 10 matching, Final Attack wording) are **resolved** from the official Mattel sheet JJB29 (see `docs/research/rules-delta-2026-12-03.md` §RESOLVED) and are now authoritative in §3.1. Two engine-design choices were put to the user; both engine defaults below were **accepted 2026-12-03**:

| Item | Question | Engine default |
|---|---|---|
| Mercy coin reaction timing | JJB29 says usable "even if you would have been knocked out" — strictly on-turn, or as an off-turn reaction at the knockout moment? | **Superseded 2026-12-06 (audit D5, follow the official sheet):** only on your own turn, including a knockout while drawing on your turn; still automatic (no decline prompt) |
| No Mercy coin in stack-legality | the doubled value adds to the accumulated total, but does stack-reply legality compare against the printed value or the doubled one? | **Superseded 2026-12-06 (audit D4):** the doubled value; JJB29 "the new value of the penalty applies even when stacking" |
| Hot-seat (pass-and-play) | one device, hidden hands passed between players? | **Cut from v1 (2026-12-06, audit Q5).** Rooms on separate phones plus bots cover the need; revisit if playtests ask |
