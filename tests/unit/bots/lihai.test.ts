// M1-E3-S02: Lihai bot — plan AC: hoard wilds, dump high points, target the leader, color frequency, stack timing; always legal.
import { describe, expect, it } from 'vitest';
import { lihai } from '@numerouno/bots';
import { applyAction, legalActions, randInt, seedRng, startRound, validateConfig, type Action, type CardId, type CardType, type Color, type GameState } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const MODES = { normal, noMercy, expansion, allWild };

type Setup = { hand: (s: GameState) => CardId[]; opp?: number[]; extra?: Partial<GameState>; top?: [CardType, Color]; preset?: object };

/** Real round state for seat 0 on turn; top card defaults to a blue 5. Opponents hold filler cards (counts in `opp`). */
function setup({ hand, opp = [5, 5, 5], extra = {}, top = ['n5', 'blue'], preset = noMercy }: Setup) {
  const s0 = startRound(validateConfig({ ...preset, players: 4 }), 1, 0).state;
  const filler = s0.cards.filter(c => ['n2', 'n3', 'n4'].includes(c.type)).map(c => c.id);
  const s: GameState = {
    ...s0, current: 0, direction: 1, pendingDraw: null, drawn: null, catchWindow: null,
    discardPile: [find(s0, top[0], top[1])], activeColor: top[1],
    players: s0.players.map((p, i) => ({ ...p, called: false, hand: i === 0 ? hand(s0) : filler.slice(i * 6, i * 6 + opp[i - 1]!) })),
    ...extra,
  };
  return { s, legal: legalActions(s, 0) };
}
const find = (s: GameState, type: CardType, color?: Color, nth = 0) => s.cards.filter(c => c.type === type && (color === undefined || c.color === color))[nth]!.id;
/** Unplayable on a blue or red 5 and not a 5/7: k non-blue number cards not in `used`. */
const junk = (s: GameState, k: number, used: CardId[] = []) =>
  s.cards.filter(c => /^n\d$/.test(c.type) && c.color !== 'blue' && c.color !== 'red' && c.type !== 'n5' && c.type !== 'n7' && !used.includes(c.id)).slice(0, k).map(c => c.id);
const pick = (o: Setup) => { const { s, legal } = setup(o); return lihai(s, legal); };

describe('Lihai priorities', () => {
  it('calls MERCY before anything else', () => {
    const a = pick({ hand: s => [find(s, 'n1', 'blue'), find(s, 'n9', 'blue')] });
    expect(a).toEqual({ type: 'call', player: 0 });
  });

  it('catches an uncalled one-card player (unlike Santai)', () => {
    const { s } = setup({ hand: s => junk(s, 5), extra: { current: 1, catchWindow: { offender: 2 } } });
    expect(lihai(s, legalActions(s, 0))).toEqual({ type: 'catch', player: 0 });
  });

  it('dumps the higher-point card', () => {
    const { s } = setup({ hand: s => [find(s, 'n1', 'blue'), find(s, 'n9', 'blue'), find(s, 'n6', 'blue')] });
    expect(lihai(s, legalActions(s, 0))).toMatchObject({ card: find(s, 'n9', 'blue') });
  });

  it('holds a wild while a colored play exists', () => {
    const { s, legal } = setup({ hand: s => [find(s, 'wildDraw10'), find(s, 'n1', 'blue'), ...junk(s, 2)] });
    expect(lihai(s, legal)).toMatchObject({ type: 'play', card: find(s, 'n1', 'blue') });
  });

  it('names the color most frequent in the rest of the hand', () => {
    const { s, legal } = setup({ hand: s => [find(s, 'wildDraw6'), find(s, 'n1', 'red'), find(s, 'n2', 'red'), find(s, 'n0', 'green')] });
    expect(lihai(s, legal)).toMatchObject({ card: find(s, 'wildDraw6'), color: 'red' });
  });

  it('as the Roulette victim it names the color it holds most of [HWV18 "The next player chooses a color."]', () => {
    const { s } = setup({ hand: s => [find(s, 'n1', 'green'), find(s, 'n2', 'green'), find(s, 'n3', 'red')], extra: { pendingChoice: { kind: 'rouletteColor', player: 0 } } });
    expect(lihai(s, legalActions(s, 0))).toEqual({ type: 'chooseColor', player: 0, color: 'green' });
  });

  it('Wild Discard All dumps the costliest color, then names the most frequent survivor', () => {
    const { s, legal } = setup({
      preset: expansion,
      hand: s => [find(s, 'wildDiscardAll'), find(s, 'n9', 'red'), find(s, 'n8', 'red'), find(s, 'n1', 'green'), find(s, 'n2', 'green'), find(s, 'n3', 'green')],
    });
    expect(lihai(s, legal)).toMatchObject({ card: find(s, 'wildDiscardAll'), discard: 'red', color: 'green' });
  });

  it('targets the leader (fewest cards) with a 7 swap', () => {
    const { s, legal } = setup({ top: ['n5', 'red'], opp: [5, 2, 6], hand: s => [find(s, 'n7', 'red'), ...junk(s, 3)] });
    expect(lihai(s, legal)).toMatchObject({ type: 'play', card: find(s, 'n7', 'red'), target: 2 });
  });

  it('stacks onto a pending draw instead of drawing, even with a wild', () => {
    const extra = { pendingDraw: { total: 2, lastValue: 2 } };
    const a = setup({ extra, hand: s => [find(s, 'draw2', 'red'), ...junk(s, 2)] });
    expect(lihai(a.s, a.legal)).toMatchObject({ type: 'play', card: find(a.s, 'draw2', 'red') });
    const b = setup({ extra, hand: s => [find(s, 'wildDraw10'), ...junk(s, 2)] });
    expect(lihai(b.s, b.legal)).toMatchObject({ type: 'play', card: find(b.s, 'wildDraw10') });
  });

  it('holds a draw card unless the next player is nearly out', () => {
    const hand = (s: GameState) => [find(s, 'draw2', 'blue'), find(s, 'n1', 'blue'), ...junk(s, 2)];
    const held = setup({ opp: [6, 4, 6], hand });
    expect(lihai(held.s, held.legal)).toMatchObject({ card: find(held.s, 'n1', 'blue') });
    const fired = setup({ opp: [2, 4, 6], hand });
    expect(lihai(fired.s, fired.legal)).toMatchObject({ card: find(fired.s, 'draw2', 'blue') });
  });

  it('plays a draw card onto the leader even with more than 2 cards', () => {
    const { s, legal } = setup({ opp: [3, 6, 6], hand: s => [find(s, 'draw2', 'blue'), find(s, 'n1', 'blue'), ...junk(s, 2)] });
    expect(lihai(s, legal)).toMatchObject({ card: find(s, 'draw2', 'blue') });
  });

  it('spends the No Mercy coin only when the victim has 2 or fewer cards', () => {
    const extra = { coins: ['noMercy', null, null, null] as GameState['coins'] };
    const hand = (s: GameState) => [find(s, 'draw2', 'blue'), ...junk(s, 2)];
    const plain = setup({ extra, opp: [5, 5, 5], hand });
    expect(lihai(plain.s, plain.legal)).toEqual({ type: 'play', player: 0, card: find(plain.s, 'draw2', 'blue') });
    const low = setup({ extra, opp: [2, 5, 5], hand });
    expect(lihai(low.s, low.legal)).toEqual({ type: 'play', player: 0, card: find(low.s, 'draw2', 'blue'), coin: true });
  });

  it('uses the Mercy coin only when the hand is within 3 of the mercy limit', () => {
    const extra = { coins: ['mercy', null, null, null] as GameState['coins'] };
    const near = setup({ extra, hand: s => [find(s, 'n1', 'blue'), ...junk(s, 21)] }); // 22 >= 25 - 3
    expect(lihai(near.s, near.legal)).toEqual({ type: 'coin', player: 0 });
    const far = setup({ extra, hand: s => [find(s, 'n1', 'blue'), ...junk(s, 20)] });
    expect(lihai(far.s, far.legal)).toMatchObject({ type: 'play' });
    const idle = setup({ extra, hand: s => junk(s, 5) });
    expect(lihai(idle.s, idle.legal)).toEqual({ type: 'draw', player: 0 });
  });

  it('throws when there is nothing to choose from', () => {
    const { s } = setup({ hand: s => junk(s, 5) });
    expect(() => lihai(s, [])).toThrow();
  });
});

/** Visits states reached by random legal play (any seat, incl. off-turn) from a fixed seed. */
function* randomStates(preset: object, seed: number, steps: number): Generator<GameState> {
  let { state } = startRound(validateConfig({ ...preset, players: 4 }), seed, 0);
  let rng = seedRng(seed + 7);
  for (let i = 0; i < steps && state.phase === 'playing'; i++) {
    yield state;
    const options = state.players.flatMap((_, p) => legalActions(state, p));
    let k: number;
    [k, rng] = randInt(rng, options.length);
    state = applyAction(state, options[k]!).state;
  }
}

it('picks a legal action in 200 random seeded states across all modes', () => {
  let checked = 0;
  for (const [i, preset] of Object.values(MODES).entries()) {
    for (let seed = 100 * (i + 1), mine = 0; mine < 50; seed++) {
      for (const s of randomStates(preset, seed, 50 - mine)) {
        const legal: Action[] = legalActions(s, s.current);
        expect(legal).toContainEqual(lihai(s, legal));
        mine++; checked++;
      }
    }
  }
  expect(checked).toBe(200);
});

describe('completes full games', () => {
  it.each(Object.keys(MODES).flatMap(m => Array.from({ length: 10 }, (_, k) => [m, k + 1] as const)))('%s seed %i: 4 Lihai reach roundOver', (m, seed) => {
    let { state } = startRound(validateConfig({ ...MODES[m as keyof typeof MODES], players: 4 }), seed, 0);
    let n = 0;
    while (state.phase === 'playing' && n++ < 3000) state = applyAction(state, lihai(state, legalActions(state, state.current))).state;
    expect(state.phase).toBe('roundOver');
  });
});
