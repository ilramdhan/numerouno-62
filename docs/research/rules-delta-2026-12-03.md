# Rules delta research (2026-12-03)
Sources: [OM] open-mercy.com/rules,/how-to-play,/rules/stacking,/rules/mercy-rule,/rules/regular-deck; [NM] nomercy.uno; [GH] geekyhobbies.com All Wild; [SN] search snippets (fandom 402-blocked).

## Stacking modes [OM] (host picks per room)
- OFFICIAL (default): draw card must be >= top draw value. HOUSE: Wild draws stack on any draw; colored strict. CASUAL: any draw on any draw.
- Non-app house rules: draw-1-only, optional 7-swap, 2p Wild Reverse Draw 4 hits opponent. Regular deck: mercy limit 15 suggested.

## Expansion Pack (+24 cards, 6 coins) [SN,NM] -> 192 deck
- "10 Play Again" x8 (2/color): play again. TBD: must the next card match normally?
- Wild Discard All x8: name color, discard all your cards of that color.
- Wild Reverse Draw 8 x4: reverse; next (new direction) draws 8, loses turn; stacks as +8; 2p returns to you(? like RD4).
- Final Attack x2: reveal up to 7 Action/Wild from hand (keep them); next draws 1 per revealed, loses turn; reveal 7 => next draws 25, all others draw 5. TBD wording.
- Sudden Death x2: everyone (incl. player) draws up to 24.
- Coins (1 per player-ish, once per game): No Mercy coin = your next penalty doubled (not the accumulated stack). Mercy coin: CONFLICT [NM] discard hand & draw 7 / auto-save at 25 vs [SN] negate a passed penalty. TBD via Mattel PDF JJB29.

## All Wild (112) [GH]
- 54 Wild, 14 Wild Reverse, 14 Wild Skip, 6 Wild Skip Two, 10 Wild Draw Two, 6 Wild Draw Four, 4 Wild Targeted Draw Two, 4 Wild Forced Swap. 2-10 players.
- Everything playable on anything, no color. No stacking. Targeted Draw 2: chosen player draws 2, keeps turn. Forced Swap: must swap with chosen player; if last card -> other player wins. First flipped action ignored. UNO call at 1, catch = draw 2.
- Scoring: winner collects; plain Wild 20, others 50; match to 500.

## No Mercy confirmations [OM]
- Scoring number=face, action 20, wild 50, +250 per mercy-eliminated (their hand not scored). Match 500 or 1000. 2-20 players, best 3-6.
- Mercy check after each drawn card; cap 25; remaining penalty cancelled, stack->0; Color Roulette stops without changing color; 7-swap/0-rotate cap hands at 24 and skip eliminated. Eliminated hand goes under discard top, returns on reshuffle.
- Eliminations: 2p first elimination ends; 3+ continue until one left.
- Discard All with multiple cards: player chooses top card; its effect fires.
- Online MERCY call: button at <=2 cards even off-turn, catch window 8s, penalty 10 cards (online), no penalty if effect jumps to 0.
- Special first card resolves immediately.

## open-mercy room features [OM]
- Private room 6-char code + share link, quick match, bot ladder (8 bots Scrap..Terminator). Public tables up to 7.
- Host: start, play vs bot, leave, rematch. Turn timer 2 min, auto-play on timeout, 3 consecutive timeouts = eliminated. Disconnect 20s then auto-draw. Eliminated players spectate. Daily challenge.
- NOT configurable there (our Custom improvement): timer, mercy limit, 7/0 toggle, draw-one rule, card counts.

## RESOLVED from official Mattel expansion sheet JJB29 (English text, ©2024) — overrides [SN]/[NM] above
- Coins: each player gets 1 coin; declares Mercy or No Mercy side at the START of each game; use on your turn, whenever, once per game. (6 coins => coins for max 6 players; Custom decides beyond.)
- 10's Play Again: "When you play this card, immediately take another turn." (colored card, matches normally by color/number.)
- Wild Discard All: matches anything; pick a color, discard all of that color from hand; this card goes on top; you choose next color.
- Wild Reverse Draw 8: reverse, next player in new direction draws 8 and loses turn; you choose color. (Spanish text says 10 = translation error; use English.)
- Wild Final Attack: reveal your WHOLE hand (not "choose up to 7"); next player loses turn and draws 1 per Action/Wild card in your hand (numbers don't count); 7+ => that player draws 25 AND all others draw 5. You choose color.
- Wild Sudden Death: all players incl. you draw until they hold 24. You choose color.
- Mercy coin: immediately discard ENTIRE hand to BOTTOM of discard pile, draw 7 fresh. Usable "even if you would have been knocked out for having more than 25 cards" -> engine: may be used as a reaction at the moment a mercy knockout would trigger (design choice, flag).
- No Mercy coin: doubles the penalty of a Draw card you play (e.g. Reverse Draw 8 -> 16); new value applies when stacking (contributes doubled to the stack).
