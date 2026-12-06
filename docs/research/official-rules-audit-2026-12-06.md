# Official rules audit (2026-12-06)

Scope: check our decks and rules against Mattel's printed instruction sheets for No Mercy, the Expansion Pack, All Wild and classic UNO. Where sources conflict, the official sheet wins. Each claim carries a source tag.

## Sources

| Tag | Source | Kind |
|---|---|---|
| [HWV18] | https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf (product HWV18; the filename misspells it "HVW18"), ©2023 | **Official**, read in full |
| [JJB29] | https://service.mattel.com/instruction_sheets/JJB29_English.pdf, Expansion Pack, ©2024 | **Official**, read in full |
| [HHL33] | `docs/research/all-wild.pdf` (Mattel HHL33 sheet), ©2021 | **Official**, read in full |
| [W2087] | https://service.mattel.com/instruction-sheets/files/W2087%20UNO%5BEnglish-French-German-Italian-Dutch-Spanish-Portuguese-Swedish-Finish-Danish-Norwegian-Polish-Czech-Slovak-Hungarian-Russian-Greek-Turkish-Arabic%5D%5B19A%5D.PDF.pdf, classic UNO, ©2021 | **Official** |
| [GDJ85] | https://service.mattel.com/instruction_sheets/GDJ85-Eng.pdf, classic UNO 112-card edition | **Official** |
| [JNK69] | https://service.mattel.com/instruction_sheets/JNK69_0970G1_DOM_IS_(-9994).pdf, No Mercy **Attack** (card launcher) | **Official** |
| [MP] | https://m.service.mattel.com/us/Technical/productDetail?prodno=HWV18&siteid=27 | Official product page |
| [GH] | https://www.geekyhobbies.com/uno-all-wild-card-game-rules/ and https://www.geekyhobbies.com/how-to-play-uno-show-em-no-mercy-rules-and-instructions/ | Secondary |
| [FW] | https://cardgameuno.fandom.com/wiki/UNO_All_Wild! and https://matteluno.fandom.com/wiki/Uno_Show_%27Em_No_Mercy_Expansion_Pack | Secondary; the fetch returned 402, so only search snippets were seen |
| [OM] | https://open-mercy.com/rules | Fan implementation; earlier docs used it |
| [BGA] | https://en.boardgamearena.com/premium and https://forum.boardgamearena.com/viewtopic.php?t=19692 | Hot-seat reference |
| [T1] | https://github.com/BernadetteAx/CITS3200-Project/issues/181 and https://github.com/daniel-escoto/cards/pull/34 and https://apps.apple.com/us/app/-/id6743134842 | Timer-cue references |

Product codes: the No Mercy base game is **HWV18**. The previously assumed "HGV71" returns 404 on Mattel's server and is not the product code [MP]. The Expansion Pack is **JJB29** and All Wild is **HHL33**. Classic UNO is W2087, and its current printing is 112 cards (GDJ85). The HWV18 sheet prints no per-card counts. The counts below come from [GH]/[OM] and add up to the printed 168.

## 1. Card tables

### No Mercy base, 168 cards [HWV18 for effects; counts from GH/OM]
| Card | Official count | Ours (`cards.ts:55-60`) | Official effect | Our effect | Status |
|---|---|---|---|---|---|
| Numbers 0-9 | 80 (2 per color each) | 80 | match color or number | same | match |
| Skip | 12 | 12 | next player loses turn | same | match |
| Reverse | 12 | 12 | reverses direction; with 2 players it acts as Skip | same | match |
| Draw 2 | 12 | 12 | next player draws 2, loses turn, stackable | same | match |
| Draw 4 (colored) | 8 | 8 | next player draws 4, loses turn, stackable | same | match |
| Skip Everyone | 8 | 8 | skips all others, you take another turn | same | match |
| Discard All | 12 | 12 | discard every card of its color; "place the extra cards **under** the Discard All Card" | default `choose`: player picks which card ends on top and that card's effect fires | **wrong default** (D2) |
| Wild Reverse Draw 4 | 8 | 8 | reverse, then next player draws 4; with 2 players **you** draw 4 unless you stack back | same (`revDraw4TwoPlayer: self`) | match |
| Wild Draw 6 / Wild Draw 10 | 4 / 4 | 4 / 4 | next player draws 6 / 10, loses turn | same | match |
| Wild Color Roulette | 8 | 8 | "**The next player chooses a color**", then reveals cards until that color appears (wilds don't count), keeps all of them, loses turn | the **player who plays it** chooses the color | **wrong** (D1) |

### Expansion Pack, +24 cards and 6 coins = 192 [JJB29]
| Card | Official | Ours | Official effect | Our effect | Status |
|---|---|---|---|---|---|
| 10's Play Again | 8 (2/color) | 8 (`n10`) | "When you play this card, immediately take another turn." | `again`, so `endTurn(0)` (`engine.ts:312`) | match |
| Wild Discard All | 8 | 8 | pick a color, discard all of it; this card goes on top; you choose the next color | `discardColor` (`engine.ts:277-282`) | match |
| Wild Reverse Draw 8 | 4 | 4 | reverse, next player in the new direction draws 8, loses turn, you choose color. The Spanish text says 10; that is a translation error | draw 8 with reverse; the 2-player rule is inherited from Wild Reverse Draw 4 | match; the 2-player behavior is inferred, see D8 |
| Wild Final Attack | 2 | 2 | reveal your hand; next player loses turn and draws 1 per Action/Wild card in your hand. At 7 or more: they draw **25** and every other player draws 5 | `finalAttack` (`engine.ts:333-341`); the 7+ draw is `mercyLimit`, not the literal 25 | match at default settings (D9) |
| Wild Sudden Death | 2 | 2 | everyone **including you** draws until holding 24 | `fillTo`, draws up to `mercyLimit-1` (`engine.ts:314-319`) | match |
| Coins | 6 (1 per player) | `coinsEnabled` | declare the Mercy or No Mercy side **at the start of each game**; use it **on your turn**, once per game | `CoinSide` declared per seat | match |
| Mercy side | — | — | "discard your ENTIRE HAND to the bottom of the Discard Pile, then draw 7 fresh… You may use this even if you would have been knocked out for having more than 25 cards." | manual on your turn, plus it **fires automatically** at knockout (`engine.ts:419-427`) | deviation (D5) |
| No Mercy side | — | — | "Immediately doubles the penalty of any Draw Card you play (Reverse Draw 8 becomes 16). NOTE: the new value of the penalty applies even when stacking." | the total doubles; the stack-legality `lastValue` keeps the printed value (`engine.ts:300-304`) | ambiguous (D4) |

The Expansion Pack contains no other cards. The sheet lists exactly 24 cards: 8 + 8 + 4 + 2 + 2 [JJB29].

### All Wild, 112 cards [HHL33 for effects; counts from GH and FW, which agree]
| Card | Count | Ours | Official effect | Status |
|---|---|---|---|---|
| Wild | 54 | 54 | no action | match |
| Wild Reverse / Wild Skip | 14 / 14 | 14 / 14 | reverse / next player loses turn | match |
| Wild Skip Two | 6 | 6 | next two players lose their turns | match |
| Wild Draw Two / Wild Draw Four | 10 / 6 | 10 / 6 | next player draws N, loses turn | match |
| Wild Targeted Draw Two | 4 | 4 | a player you choose draws 2 and keeps their turn | match |
| Wild Forced Swap | 4 | 4 | you MUST swap hands with a player you choose; whoever ends up with 1 card must shout UNO | swap happens before the win check; the catch window covers only the player who played it (`engine.ts:283`) | minor gap (D10) |

The other All Wild rules match HHL33: anything can be played on anything; you may draw voluntarily and must then play the drawn card or pass; the first card's action is ignored; Wild scores 20 and every other card 50; the match goes to 500. gamerules101's counts of 16 Targeted Draw Two and 12 Forced Swap don't add up to 112, so we rejected them.

### Classic, "Normal" [W2087, GDJ85]
| Card | Official (current, 112) | Older edition (108) | Ours | Status |
|---|---|---|---|---|
| Numbers | 76 (one 0, two each of 1-9, per color) | same | 76 | match |
| Skip / Reverse / Draw 2 | 8 / 8 / 8 | same | 8 / 8 / 8 | match |
| Wild / Wild Draw 4 | 4 / 4 | same | 4 / 4 | match |
| Wild Shuffle Hands | 1: collect every hand, shuffle, deal from your left, choose a color | — | missing | **missing** in the 112 edition (D7) |
| Wild Customizable | 3 (house rule written in pencil) | — | missing | skip; it has no fixed effect |

## 2. Rules table

| Rule | Official | Ours | Status |
|---|---|---|---|
| Players | No Mercy 2-6 [HWV18]; All Wild and classic 2-10 | 2-10 for every mode (`config.ts:11`) | deviation (D6) |
| First card | NM, Expansion, classic (2021): "If this card is an Action Card, ignore it and flip over the next card". All Wild: ignore the action | redraw (`engine.ts:109-113`) | match. The GDD §3.6 "Normal [std] resolves" line follows the **old** sheet (D11) |
| Draw when you can't play | NM: draw **until** you can play, then play that card | `untilPlayable` + `mustPlayDrawn` | match |
| Classic draw | draw 1, may play it; "you may choose to draw a card instead of playing one, even if you have a playable card" [W2087] | voluntary draw only in All Wild (`engine.ts:163`) | **wrong** for Normal (D3) |
| Stacking | NM: the next card must be **equal or higher** than the LAST card's value; penalties add up | `value >= lastValue` (`engine.ts:208`) | match |
| Stacking in classic / All Wild | not mentioned (not allowed) | `stackingMode: none` | match |
| Mercy | 25 or more cards: out; the hand is set aside until the next reshuffle | `mercyLimit 25`, `mercyHandReturns` | match |
| 7 swap / 0 pass | 7 MUST swap with a player of your choice; 0: every player passes their hand in the current direction | mandatory; rotate | match |
| UNO call | caught before the next player begins their turn: draw 2 | `callPenalty 2`, `catchWindowSec 8` | match. The 8-second window is an online adaptation |
| Wild Draw 4 (classic) | legal only without a card of the current color; can be **challenged** (bluff caught: offender draws 4; failed challenge: challenger draws 6) | an illegal WD4 is **blocked** (`engine.ts:177`); no challenge | deviation (D12) |
| Win | empty hand, or all other players knocked out | same | match |
| Scoring NM | numbers at face value, colored action 20, wild 50, **+250 per player knocked out** (their cards ignored) | `cardPoints` / `roundScore` | match |
| Match target | NM **1000**; classic **500** [W2087]; All Wild 500 | `round(base × N/6)` (`scoring.ts:27`); Normal base **1000** (`normal.json`) | **wrong** for Normal (D3b); the N/6 scaling is ours (D6b) |
| 2-player Reverse / Skip Everyone | Reverse acts as Skip | same | match |

## 3. Discrepancies by severity

1. **D1 HIGH: Color Roulette chooser.** [HWV18] prints "The next player chooses a color." We have the player who plays the card choose it: `engine.ts:174-178` lists wild plays with a `color`, and `engine.ts:321-325` draws until `s.activeColor`. The GDD (`design/gdd/rules-variants.md:45` "choose color; next draws…") and the AC-7/EC-6 tests encode the same error. Mechanically this matters: the victim picks the color they think is most likely to come up quickly. **Fix:** play Roulette with no color. Set a `pendingChoice {player: victim}`; the victim acts with `{type:'chooseColor'}`, then draws until that color shows. That color becomes `activeColor`. Timeout auto-pick: the color the victim holds most of. Optional knob `rouletteChooser: 'victim'|'player'` (default `victim`).
2. **D2 MED: Discard All top card default.** The sheet says the extras go *under* the Discard All, so the Discard All stays on top and no other effect fires. `noMercy.json` and `expansion.json` set `"discardAllTop": "choose"`, which is the [OM] house rule (`engine.ts:189-193`, `:269-275`). **Fix:** set `"self"` in the official presets and keep `choose` available in Custom.
3. **D3 MED: Normal mode drifts from the current classic sheet.** (a) The classic sheet allows a voluntary draw even when you hold a playable card. `engine.ts:163` allows it only in `allWild`. Fix: add a knob `voluntaryDraw` (true for Normal and All Wild). (b) `normal.json` `baseTarget: 1000` should be **500** [W2087]. With N/6 scaling, 4 players currently need 667 instead of about 333.
4. **D4 MED (ambiguous): No Mercy coin while stacking.** The sheet says "the new value of the penalty applies even when stacking." We double the total but keep `lastValue` at the printed value (`engine.ts:300-304`), so a coin-doubled Draw 4 (+8) can still be answered with a Draw 4. A literal reading makes the doubled card an 8, so a reply must be at least 8. **Recommend:** set `lastValue: amount`; this follows the printed text. Only a Draw 10 (or 6/10 after another coin) could then answer a doubled Draw 6, which is harsh but it is what the sheet says.
5. **D5 LOW: Mercy coin auto-fires** at knockout (`engine.ts:419-427`). The sheet says "You **may** use this", and on your turn. A stack penalty is drawn on your turn, so the timing holds. Making it automatic removes the choice, which is a documented `ponytail` simplification. Keep it, or add the accept/coin pause later. Note the case of a knockout during someone else's Final Attack or Sudden Death: it is not your turn there, and we still save you.
6. **D6 LOW: Player count and target scaling.** No Mercy prints 2-6 players and only 6 coins exist. We allow up to 10 (`config.ts:11`), and the 168-card deck runs thin past about 8 players. We also scale the target by N/6, while the sheet uses a fixed 1000 (`scoring.ts:27`). Both are acceptable house choices. Label them "house" in the GDD and offer a "fixed target" option.
7. **D7 LOW: Wild Shuffle Hands is missing** from Normal, though it is in the current 112-card classic deck. Either add it (1 card: collect every hand, shuffle, deal from the player's left, choose a color; deterministic with the seeded RNG) or label Normal "classic 108 (pre-2018)".
8. **D8 LOW: Wild Reverse Draw 8 with 2 players** isn't printed. We reuse the RD4 rule, so the player draws 8 unless they stack back. Document this as inferred.
9. **D9 INFO: Final Attack at 7 or more** makes the victim draw `mercyLimit` cards; the sheet prints 25. This only matters in Custom when `mercyLimit` isn't 25. Option: a literal 25, which is a guaranteed knockout either way.
10. **D10 LOW: All Wild Forced Swap.** The swap target can end up with 1 card and gets no catch window (`engine.ts:283` checks only `me`). Fix: open the catch window for either swapped seat left with 1 card.
11. **D11 DOC:** GDD §3.6 (`rules-variants.md:110`) says Normal resolves its first card. The current W2087 sheet says ignore and flip again, which is what the engine already does. Update the GDD.
12. **D12 DOC:** In Normal, an illegal Wild Draw 4 is blocked rather than left open to challenge. That is a valid online simplification, and it hides no information. Correct the GDD note "(challengeable)" (`rules-variants.md:29`).

## 4. Q3: Is there a "meteor" card?

**No official Mattel product we checked has a "Meteor" card.** The word "meteor" appears zero times in the text of HWV18, JJB29, JNK69 (No Mercy Attack), HHL33 and W2087/GDJ85, checked with `pdftotext | grep -ic meteor`. Web searches for UNO + meteor turned up only unrelated Yu-Gi-Oh!, MTG and fan art. Searches for the UNO! mobile app and its space season ("WILD for the UNOverse", 2025: https://invisioncommunity.co.uk/uno-mobile-reveals-space-themed-season/) found no meteor card either. Likely explanations, all unconfirmed:
- The user remembers a **No Mercy Attack (JNK69)** "big hit" card, which is official. Those cards are Hit 2x, Hit 4x, Wild Reverse Hit 4x, Wild Hit 6x, **Wild Ultra Hit** and **Wild Duel to the Death**. They need the physical launcher, so they are out of scope.
- A meteor or asteroid VFX on **Wild Final Attack** or **Sudden Death** in a fan or online implementation, or a limited-time effect in the UNO! mobile app.
- A house rule written on a Wild Customizable card.

Verdict: do not add a Meteor card as "official". If the user wants one, it belongs in Custom as an original card, which also fits our trademark-safe branding.

## 5. Q5: Hot-seat (pass-and-play)

The evidence is thin. Board Game Arena offers hot-seat only as a **Premium** feature, with a white hand-off screen between turns [BGA]. Browser UNO clones mostly use one device per player (LAN or room code) or play against bots, and none of those surveyed offered real pass-and-play (search, 2026-12-06). With hidden hands in our game, hot-seat needs a hand-off screen for every turn and for every off-turn event (7-swap, Roulette color choice after D1, catch window), which is real UX work. **Recommendation: cut it from v1.** Rooms on separate phones plus bots cover the same need. Revisit if playtests ask for it; the offline engine makes it cheap later.

## 6. Q6: Timer-low and Sudden Death cues

There is no formal standard; these are the common patterns [T1]:
- Stage the warnings. Change the timer's color at about 25% remaining (15 s on our 60 s timer). Start an audible tick, once per second, on the **acting player's device only** for the last **10 s**. Fire one distinct "time out" sting at 0.
- Show the urgency on the action bar (play/draw buttons) as well as on the timer, so an auto-play never surprises the player.
- Schedule the cues from the server's `turnEndsAt`, not a local count, so a reconnect does not tick twice. Respect mute and `prefers-reduced-motion` (static red instead of a pulse). Browsers block audio before the first user gesture, so the cue must not depend on sound.
- Sudden Death, Final Attack at 7 or more, and a knockout are one-shot table-wide events. Play one sting for everyone, duck the music, and show a matching visual banner, so the cue is not sound-only. Do not reuse the timer tick.

## Status
Done. Official sheets for HWV18, JJB29, HHL33 and W2087/GDJ85 were read. Not verified: per-card counts for No Mercy and All Wild (not printed; secondary sources agree and sum to the printed totals), and the fan-wiki pages (402).
