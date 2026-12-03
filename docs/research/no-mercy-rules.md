# UNO Show 'Em No Mercy (Mattel 2023) - Engine Spec

Caveat: the Mattel sheet (HWV18) is not fetchable as text. This is reconstructed from secondary sites that copy it. Treat as high-confidence where they agree, and see section 5 where they don't.

Sources (S#):
- S1 https://officialgamerules.org/game-rules/uno-show-em-no-mercy/
- S2 https://www.unorules.com/uno-show-em-no-mercy-rules/
- S3 https://unoregler.com/en/uno-no-mercy-rules/
- S4 https://open-mercy.com/rules/ (also /rules/cards/, /rules/stacking/, /rules/regular-deck/)
- S5 https://en.wikibooks.org/wiki/UNO/UNO_Show_Em'_No_Mercy
- S6 https://www.geekyhobbies.com/how-to-play-uno-show-em-no-mercy-rules-and-instructions/
- S7 https://unoreverse.com/rules/no-mercy and /rules/card-meanings
- S8 https://unonomercyrules.com/
- S9 https://kiwipress.nz/tech/uno-no-mercy-rules-guide/ (unreliable, says 112 cards)
- S10 https://en.wikipedia.org/wiki/Uno_(card_game) (only lists the variant, no rules)
- S11 https://cardgameuno.fandom.com/wiki/UNO_Show_'Em_No_Mercy (402 on fetch; only seen via search snippets)

## 1. Deck (168 cards)

Counts from S4 /rules/cards/ and S6 (they agree). S3 and S4 FAQ confirm 80 numbers / 64 colored actions / 24 wilds. There are NO plain Wild and NO Wild Draw 4 cards (S3, S5).

| Card | Per color | x4 colors | Notes |
|---|---|---|---|
| Numbers 0-9 | 2 each (20) | 80 | two of every 0-9 |
| Skip | 3 | 12 | |
| Reverse | 3 | 12 | |
| Draw 2 | 3 | 12 | |
| Draw 4 (colored) | 2 | 8 | colored, not wild |
| Skip Everyone | 2 | 8 | |
| Discard All | 3 | 12 | |
| Wild Reverse Draw 4 | - | 8 | |
| Wild Draw 6 | - | 4 | |
| Wild Draw 10 | - | 4 | |
| Wild Color Roulette | - | 8 | |
| **Total** | 36/color | **168** | 80 + 64 + 24 |

Dissent: S8 says Draw 4, Discard All, RevDraw4, Draw6, Draw10 and Roulette each x4. S7 card-meanings table sums to 128. Both are inconsistent with the 168 total. Use the table above.

## 2. Card effects

| Card | Effect | Source |
|---|---|---|
| Number | Match color or number | all |
| 7 | Mandatory: swap hand with a chosen player; play then continues normally | S1,S2,S3,S5 (S4 online allows keep) |
| 0 | All players pass hands one seat in current direction | S1,S2,S3 |
| Skip | Next player loses turn | all |
| Reverse | Flip direction. 2 players: acts as Skip (you play again) | S1,S3,S4 |
| Draw 2 / Draw 4 | Next player draws N and loses turn, unless they stack | S1,S4 |
| Skip Everyone | All others skipped, you play again | S1-S5 |
| Discard All | Discard all other cards in your hand of the Discard All's color, placed under it. It stays on top, so the next player matches its color | S2,S3,S7 |
| Wild Reverse Draw 4 | Choose color, reverse direction, the next player in the NEW direction draws 4 and loses turn (stackable). 2 players: printed rule makes the player draw 4 themselves (other is skipped), but they may stack it back | S1,S2,S3,S5 |
| Wild Draw 6 / 10 | Choose color; next player draws 6 / 10, loses turn, stackable | S1,S2 |
| Wild Color Roulette | Choose color; next player draws from the deck until a card of that color appears (wilds do not match), keeps all, loses turn. Not stackable | S1,S2,S3,S6 |
| Wild (any) | Playable on any card | S4 |

Start card: if an action card or wild is flipped, ignore its effect and flip again until a number card (S1,S2,S3,S5). S4 instead resolves first-card effects (Skip skips the first player and so on), which is not printed-rule behaviour.

## 3. Stacking

| Question | Ruling | Source |
|---|---|---|
| Which cards stack | Draw 2, Draw 4, Wild Rev Draw 4 (counts as +4), Draw 6, Draw 10 | S1,S4,S6 |
| Value rule | New card's draw value must be >= the LAST card's value (not the running total) | S1,S4,S6,S8 |
| Allowed replies | on +2: 2,4,6,10. on +4: 4,6,10. on +6: 6,10. on +10: 10 | S1 |
| Color | Irrelevant while stacking | S6 |
| Penalty | Accumulates (sum of all). First player who cannot or will not stack draws the total, loses turn | S1,S2,S3 |
| Rev Draw 4 in stack | Treated as a +4. Reverses direction on play; the stack then passes in the new direction | S1,S4 (inferred) |
| Roulette | Not stackable, not stackable onto | S1,S6 |
| End of stack | Victim draws total, skips turn; play resumes with the player after them | S1 |

The ordinary-play Draw card is also "stacking" when played onto a non-draw card, with no accumulated penalty to add to.

## 4. Flow rules

| Topic | Rule | Source |
|---|---|---|
| Players / deal | 2-10 (S4 says up to 20 with extra decks; S2 says 2-6). Deal 7 | S2,S4 |
| Draw | If you cannot play, draw until you get a playable card, then play it (S3 step 5 says "may" keep it) | S1,S2,S3,S4 |
| Mercy | Hand >= 25 cards = eliminated immediately, even mid-draw | S1,S2,S3,S4 |
| Eliminated hand | Set aside; returned to the draw pile on next reshuffle (S4: discarded) | S1,S2,S3 vs S4 |
| Last survivor | Wins the round even holding cards | S1,S2,S4 |
| Draw pile empty | Shuffle discard pile (minus top card) into new draw pile; set-aside hands join it | S1,S2 |
| UNO call | Say UNO at 1 card. If caught before the next player's turn: draw 2 (S2 gives no penalty; S4 online gives 10) | S1,S3 |
| Challenge | Wild Draw 4 challenge removed | S5 |
| Round win | First to empty hand | all |
| Scoring (optional) | Winner scores opponents' hands: number face value, colored action 20, wild 50. Each mercy-eliminated player adds 250 (and their cards do not score) | S1,S2,S5,S6 |
| Match | First to 1000 points (S4: 500 or 1000) | S1,S2,S6 |

Action scoring classes: colored Skip, Reverse, Draw 2, Draw 4, Discard All, Skip Everyone = 20. Wild Rev Draw 4, Draw 6, Draw 10, Roulette = 50 (S1).

## 5. Ambiguities and conflicts

All are toggles in a `HouseRules` object.

| # | Issue | Sources and conflict | Default | Toggle |
|---|---|---|---|---|
| 1 | Stack direction | S1,S4,S6,S7,S8 equal-or-higher. S9 says +2 on +4 ok; S11 snippet says "equal or lower" (probably typo) | equal-or-higher | `stackMode: 'official'\|'wildAny'\|'anyDraw'` (S4 lists these three) |
| 2 | Rev Draw 4 in 2-player | S1,S2,S3 draw 4 yourself unless you stack back. S4 sends to opponent | printed: player draws unless stacks | `revDraw4TwoPlayer: 'self'\|'opponent'` |
| 3 | Rev Draw 4 reversal vs stack | whether direction flips when played onto a stack | flips every time played | `-` |
| 4 | Draw-until-playable | S3 says "may" keep the card; others say must play | must play drawn playable | `mustPlayDrawn` |
| 5 | Drawn card is a Draw/Wild | S4 notes undefined whether it must start/extend stack | may play normally if legal | `-` |
| 6 | 7 swap mandatory | S1-S3 mandatory. S4 optional | mandatory | `sevenOptional` |
| 7 | 0 rotate with elimination | none say | rotate among surviving players | `-` |
| 8 | Mercy hand fate | S1-S3 reshuffled into deck. S4 discarded | reshuffled later | `mercyHandReturns` |
| 9 | Mercy bonus recipient | S5,S6,S7 the winner. S2,S3 per knocked out. S1 "replaces scoring that player's cards" | winner gets 250 per eliminated | `mercyBonus: 250` |
| 10 | Mercy threshold | 25 (all). S7 FAQ says 24 (typo). S4 says 15 for some variant | 25 | `mercyLimit` |
| 11 | UNO penalty | draw 2 (S1,S3). none (S2). 10 (S4 app) | draw 2, catch before next turn | `unoPenalty` |
| 12 | Discard All color when played | S2,S3,S7 own color. S4: top card chosen by the player. S7 says "color in play" | own color; player chooses which discarded card ends on top? Default: Discard All itself stays on top | `discardAllTop: 'self'\|'choose'` |
| 13 | Discard All dropping to 0 / 1 card | no UNO call needed when going to 0 (S4) | winning | `-` |
| 14 | Skip Everyone | with 2 players, equals Skip | same | `-` |
| 15 | Start card | S1,S2,S3,S5 redraw non-number. S4 resolves effects | redraw until number | `startCardEffects` |
| 16 | Players cap | 2-6 / 2-10 / 2-20 | 2-10 | `-` |
| 17 | Wild draw color before stack | picks color when played, including inside stack | yes | `-` |
| 18 | Roulette empty deck | undefined | reshuffle, then continue; if no matching color anywhere, stop when deck exhausted | `-` |
| 19 | Game scoring | optional vs single-round | single round default | `scoring` |

## 6. Unit-test edge cases

1. Stack +2 -> +4 -> +10 -> victim draws 16, loses turn. +4 on +10 illegal. +10 on +4 legal.
2. Stack passes to a player who goes to 25 cards from the penalty -> eliminated; next player in order inherits nothing (stack resolved).
3. Stack victim is reached when the next player was already eliminated: skip eliminated players.
4. Stack ends on a player who then reaches 25 mid-draw: eliminate immediately, remaining cards undrawn.
5. Wild Reverse Draw 4 played onto +6 stack: legal only under non-official stackMode; official -> illegal.
6. Reverse Draw 4 in 2-player: self draws 4 (printed), or opponent draws 4 (toggle); stack back works.
7. 3+ players: Reverse Draw 4 direction flips, draw goes to previous player.
8. Roulette with draw pile empty: reshuffle discards (keep top), continue; no card of color exists -> stop when exhausted.
9. Roulette where only wilds remain of "chosen" color: wilds never count.
10. Reshuffle while eliminated players' hands set aside: they join the new deck.
11. Last card is a Draw/Skip/Reverse/Discard All: winner still wins, effect irrelevant.
12. Last card played is Wild Draw 10: round ends, no draw.
13. Reverse in 2-player = Skip (same player plays again).
14. Skip Everyone: same player again; with elimination lap-through counts survivors.
15. Discard All: one card in hand (itself) -> win. Hand with many of its color -> all go under it.
16. 7: swap with eliminated player not allowed. 0 with eliminated players skipped.
17. UNO catch: caught before next turn -> +2; after next player acts -> no penalty.
18. All others eliminated while holding a stack -> last survivor wins immediately.
19. Mercy scoring: eliminated player's hand does not score, adds 250.
20. Start card an action/wild: discarded to bottom, flip again.
21. Play a draw card as response after being forced to draw on a draw-until-playable draw (drawn Draw card played immediately).
22. Roulette is not stackable onto +N and cannot be played in response to a stack.
