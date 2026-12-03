// M1-E3-S01: Santai bot — architecture §5; plan AC: legal action for N random seeded states; completes full games.
import { describe, expect, it } from 'vitest';
import { santai } from '@numerouno/bots';
import { applyAction, legalActions, randInt, seedRng, startRound, validateConfig, type Action, type GameState } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const MODES = { normal, noMercy, expansion, allWild };
const P = (card: number): Action => ({ type: 'play', player: 0, card });

describe('Santai priorities', () => {
  it('calls MERCY when it can', () => {
    expect(santai([P(3), { type: 'draw', player: 0 }, { type: 'call', player: 0 }])).toEqual({ type: 'call', player: 0 });
  });

  it('otherwise plays the first legal card', () => {
    expect(santai([{ type: 'catch', player: 0 }, { type: 'coin', player: 0 }, P(7), P(3), { type: 'draw', player: 0 }])).toEqual(P(7));
  });

  it('draws or passes when no card is playable; never catches or spends a coin', () => {
    expect(santai([{ type: 'catch', player: 0 }, { type: 'coin', player: 0 }, { type: 'draw', player: 0 }])).toEqual({ type: 'draw', player: 0 });
    expect(santai([{ type: 'pass', player: 0 }])).toEqual({ type: 'pass', player: 0 });
  });

  it('throws when given only off-turn options it never takes', () => {
    expect(() => santai([{ type: 'catch', player: 0 }])).toThrow();
  });
});

/** Visits states reached by random legal play (any seat, incl. off-turn) from a fixed seed. */
function* randomStates(preset: object, seed: number, steps: number): Generator<GameState> {
  let { state } = startRound(validateConfig({ ...preset, players: 4 }), seed, 0);
  let pick = seedRng(seed + 7);
  for (let i = 0; i < steps && state.phase === 'playing'; i++) {
    yield state;
    const options = state.players.flatMap((_, p) => legalActions(state, p));
    let k: number;
    [k, pick] = randInt(pick, options.length);
    state = applyAction(state, options[k]!).state;
  }
}

it('picks a legal action in 200 random seeded states across all modes', () => {
  let checked = 0;
  for (const [i, preset] of Object.values(MODES).entries()) {
    // Short rounds end early: keep adding seeds until this mode contributed 50 states.
    for (let seed = 100 * (i + 1), mine = 0; mine < 50; seed++) {
      for (const s of randomStates(preset, seed, 50 - mine)) {
        expect(legalActions(s, s.current)).toContainEqual(santai(legalActions(s, s.current)));
        mine++; checked++;
      }
    }
  }
  expect(checked).toBe(200);
});

describe('completes full games', () => {
  it.each(Object.keys(MODES).flatMap(m => Array.from({ length: 10 }, (_, k) => [m, k + 1] as const)))('%s seed %i: 4 Santai reach roundOver', (m, seed) => {
    let { state } = startRound(validateConfig({ ...MODES[m as keyof typeof MODES], players: 4 }), seed, 0);
    let n = 0;
    while (state.phase === 'playing' && n++ < 3000) state = applyAction(state, santai(legalActions(state, state.current))).state;
    expect(state.phase).toBe('roundOver');
  });
});
