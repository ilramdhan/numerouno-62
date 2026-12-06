// M1-E3-S02 Lihai tier (architecture §5): scores every legal action by simple heuristics. Pacing belongs to the host.
import { CARD_TYPES, cardPoints, type Action, type Color, type GameState } from '@numerouno/rules';

/** Tunable scores. Plays start from the card's point value, so these are in "points". */
const LIHAI_WEIGHTS = {
  call: 1000, catch: 500, mercyCoin: 500, mercyCoinIdle: -200, draw: -100,
  stack: 200, wildHold: 150, drawHold: 30, drawAtVictim: 60, leader: 40, freq: 5, coinAtVictim: 10,
} as const;
const W = LIHAI_WEIGHTS;

/**
 * Lihai: call, catch, then the best-scoring play: dump high points, hold wilds, name the most frequent
 * color (Wild Discard All also dumps the costliest color), aim at the leader, time draw cards and coins.
 * `legal` must be `legalActions(state, seat)`; the seat is `legal[0].player`. Ties keep the earlier entry.
 */
export function lihai(state: GameState, legal: readonly Action[]): Action {
  const first = legal[0];
  if (!first) throw new Error('lihai: no legal actions');
  const scores = lihaiScores(state, legal);
  let best = 0;
  for (let i = 1; i < legal.length; i++) if (scores[i]! > scores[best]!) best = i;
  return legal[best]!;
}

/** Lihai's score for each entry of `legal` (same order); higher is better. Kejam uses it to order and prune candidates. */
export function lihaiScores(state: GameState, legal: readonly Action[]): number[] {
  const first = legal[0];
  if (!first) return [];
  const { players, cards, config } = state, me = first.player, hand = players[me]!.hand, n = players.length;
  // ponytail: leader = fewest cards this round, not match standings (GameState has none); upgrade when the host passes standings.
  const leader = players.flatMap((p, i) => (i === me || p.eliminated ? [] : [i])).reduce((a, b) => (players[b]!.hand.length < players[a]!.hand.length ? b : a));
  let victim = me;
  do victim = (victim + state.direction + n) % n; while (players[victim]!.eliminated && victim !== me);
  const low = players[victim]!.hand.length <= 2;
  const hasColored = legal.some(a => a.type === 'play' && cards[a.card]!.color !== null);

  const score = (a: Action): number => {
    if (a.type === 'call') return W.call;
    if (a.type === 'catch') return W.catch;
    if (a.type === 'draw' || a.type === 'pass') return W.draw;
    // Roulette victim (D1): name the color it holds most of, so the matching card likely comes up soon.
    if (a.type === 'chooseColor') return hand.filter(h => cards[h]!.color === a.color).length;
    if (a.type === 'coin') return hand.length >= config.mercyLimit - 3 ? W.mercyCoin : W.mercyCoinIdle;
    if (a.type !== 'play') return -Infinity; // host-only forfeit/closeCatch never appear in `legal`
    const card = cards[a.card]!;
    const dumped = a.discard ? hand.filter(h => h !== a.card && cards[h]!.color === a.discard) : [];
    const rest = hand.filter(h => h !== a.card && !dumped.includes(h));
    let s = cardPoints(card, config) + dumped.reduce((t, h) => t + cardPoints(cards[h]!, config), 0);
    if (a.color) s += W.freq * rest.filter(h => cards[h]!.color === (a.color as Color)).length;
    if (card.color === null && hasColored) s -= W.wildHold;
    if (a.target !== undefined && a.target === leader) s += W.leader;
    if ((CARD_TYPES[card.type] as { draw?: number }).draw) {
      if (state.pendingDraw) s += W.stack;
      else s += low || victim === leader ? W.drawAtVictim : -W.drawHold;
      if (a.coin) s += low ? W.coinAtVictim : -W.coinAtVictim;
    }
    return s;
  };

  return legal.map(score);
}
