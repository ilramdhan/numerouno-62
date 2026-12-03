// M1-E3-S03: Kejam bot — ADR-008; plan AC: ≤50 ms/decision on the 2 vCPU profile (measured); beats Santai over M seeded games.
import { describe, expect, it, vi } from 'vitest';
import { KEJAM_BUDGET, determinize, kejam, kejamMemory, kejamObserve, lihai, observe, santai, type KejamMemory } from '@numerouno/bots';
import { applyAction, legalActions, randInt, seedRng, shuffle, startRound, validateConfig, type Action, type GameState } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

// Counts every applyAction call, including the ones Kejam makes inside @numerouno/bots (same module instance).
const calls = vi.hoisted(() => ({ n: 0 }));
vi.mock('@numerouno/rules', async importOriginal => {
  const mod = await importOriginal<typeof import('@numerouno/rules')>();
  return { ...mod, applyAction: (s: GameState, a: Action) => { calls.n++; return mod.applyAction(s, a); } };
});

const MODES = { normal, noMercy, expansion, allWild };
/** ADR-008: a 2 vCPU VPS is assumed about 4× slower than the dev machine. */
const VPS_SLOWDOWN = 4;
const BUDGET_MS = 50;
/** Vitest hides console output of passing tests; measurements go straight to stderr. */
const log = (msg: string) => process.stderr.write(`${msg}\n`);

/** Visits states reached by random legal play (any seat, incl. off-turn) from a fixed seed. */
function* randomStates(preset: object, seed: number, steps: number, players = 4): Generator<GameState> {
  let { state } = startRound(validateConfig({ ...preset, players }), seed, 0);
  let rng = seedRng(seed + 7);
  for (let i = 0; i < steps && state.phase === 'playing'; i++) {
    yield state;
    const options = state.players.flatMap((_, p) => legalActions(state, p));
    let k: number;
    [k, rng] = randInt(rng, options.length);
    state = applyAction(state, options[k]!).state;
  }
}
const take = (preset: object, n: number, players = 4, seed0 = 1) => {
  const out: GameState[] = [];
  for (let seed = seed0; out.length < n; seed++) for (const s of randomStates(preset, seed, 30, players)) if (out.length < n) out.push(s);
  return out;
};

type Bot = 'kejam' | 'santai' | 'lihai';
/** Plays one round; only the current player acts. Kejam seats share one inference memory (it is public info). */
function playRound(preset: object, seed: number, first: number, seats: Bot[]): GameState {
  let { state } = startRound(validateConfig({ ...preset, players: seats.length }), seed, first);
  let memo: KejamMemory = kejamMemory(seats.length);
  for (let n = 0; state.phase === 'playing' && n < 3000; n++) {
    const legal = legalActions(state, state.current), bot = seats[state.current]!;
    const a = bot === 'kejam' ? kejam(state, legal, seed * 7919 + n, memo) : bot === 'lihai' ? lihai(state, legal) : santai(legal);
    const r = applyAction(state, a);
    memo = kejamObserve(memo, state, a, r.events);
    state = r.state;
  }
  return state;
}

it('picks a legal action in 80 random seeded states across all modes', () => {
  for (const preset of Object.values(MODES)) for (const s of take(preset, 20)) {
    const legal = legalActions(s, s.current);
    expect(legal).toContainEqual(kejam(s, legal, 42));
  }
});

it('is deterministic: same state and seed give the same action', () => {
  for (const s of take(noMercy, 20, 4, 50)) {
    const legal = legalActions(s, s.current);
    expect(kejam(s, legal, 9, kejamMemory(4))).toEqual(kejam(s, legal, 9, kejamMemory(4)));
  }
});

it('leaks nothing: permuting hidden cards (opponent hands, draw pile, rng) does not change the decision', () => {
  let rng = seedRng(3);
  for (const s of take(noMercy, 40, 4, 70)) {
    const hidden = s.players.flatMap((p, i) => (i === s.current ? [] : p.hand)).concat(s.drawPile);
    let mixed: number[];
    [mixed, rng] = shuffle(rng, hidden);
    const players = s.players.map((p, i) => (i === s.current ? p : { ...p, hand: mixed.splice(0, p.hand.length) }));
    const t: GameState = { ...s, players, drawPile: mixed, rng: seedRng(999) };
    const legal = legalActions(s, s.current);
    expect(legalActions(t, t.current)).toEqual(legal);
    expect(observe(t, s.current)).toEqual(observe(s, s.current));
    expect(kejam(t, legal, 5, kejamMemory(4))).toEqual(kejam(s, legal, 5, kejamMemory(4)));
  }
});

it(`stays within ${KEJAM_BUDGET} applyAction calls per decision (4 and 10 players)`, () => {
  let max = 0;
  for (const [players, preset] of [[4, noMercy], [10, noMercy], [10, expansion], [4, allWild]] as const) for (const s of take(preset, 25, players, 200)) {
    calls.n = 0;
    kejam(s, legalActions(s, s.current), 1);
    max = Math.max(max, calls.n);
  }
  log(`kejam peak applyAction calls per decision: ${max}`);
  expect(max).toBeGreaterThan(0);
  expect(max).toBeLessThanOrEqual(KEJAM_BUDGET);
});

it(`p95 decision time × ${VPS_SLOWDOWN} (2 vCPU profile) is within ${BUDGET_MS} ms`, () => {
  for (const players of [4, 10]) {
    const states = take(noMercy, 120, players, 300);
    for (const s of states.slice(0, 10)) kejam(s, legalActions(s, s.current), 0); // warm-up
    const times = states.map((s, i) => {
      const legal = legalActions(s, s.current), t0 = performance.now();
      kejam(s, legal, i);
      return performance.now() - t0;
    }).sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)]!;
    log(`kejam ${players}p p95 ${p95.toFixed(2)} ms raw, ${(p95 * VPS_SLOWDOWN).toFixed(2)} ms scaled`);
    expect(p95 * VPS_SLOWDOWN).toBeLessThanOrEqual(BUDGET_MS);
  }
});

describe('hand inference', () => {
  it('records a no-match draw and stops dealing matching cards to that seat', () => {
    const base = startRound(validateConfig({ ...noMercy, players: 4 }), 11, 0).state;
    // Seat 1 is to move with no blue card, no 5 and no wild, so it must draw.
    const top = base.cards.find(c => c.type === 'n5' && c.color === 'blue')!.id;
    const ok = (id: number) => { const c = base.cards[id]!; return c.color !== null && c.color !== 'blue' && c.type !== 'n5'; };
    const pool = base.cards.map(c => c.id).filter(id => id !== top);
    const hand1 = pool.filter(ok).slice(0, 6), rest = pool.filter(id => !hand1.includes(id));
    const s: GameState = {
      ...base, current: 1, discardPile: [top], activeColor: 'blue',
      players: base.players.map((p, i) => ({ ...p, hand: i === 1 ? hand1 : rest.splice(0, 7) })), drawPile: rest,
    };
    const r = applyAction(s, { type: 'draw', player: 1 });
    const memo = kejamObserve(kejamMemory(4), s, { type: 'draw', player: 1 }, r.events);
    const drawn = r.events.flatMap(e => (e.type === 'CardsDrawn' ? e.cards : []));
    expect(memo.noMatch[1]).toEqual({ color: 'blue', type: 'n5', free: drawn.length });
    const after = r.state;
    for (let k = 0; k < 8; k++) {
      const d = determinize(observe(after, 0), memo, seedRng(k));
      // The seat keeps its count; every card except the ones it drew since avoids blue, 5s and wilds.
      expect(d.players[1]!.hand.length).toBe(after.players[1]!.hand.length);
      const bad = d.players[1]!.hand.filter(id => !ok(id));
      expect(bad.length).toBeLessThanOrEqual(drawn.length);
      expect(d.players[0]!.hand).toEqual(after.players[0]!.hand);
      expect([...d.players.flatMap(p => p.hand), ...d.drawPile, ...d.discardPile, ...d.outOfPlay].sort((a, b) => a - b)).toEqual(base.cards.map(c => c.id));
    }
  });

  it('forgets the fact when the seat draws again', () => {
    const memo: KejamMemory = { noMatch: [null, { color: 'red', type: 'n3', free: 0 }, null, null] };
    const s = startRound(validateConfig({ ...noMercy, players: 4 }), 2, 0).state;
    const next = kejamObserve(memo, s, { type: 'catch', player: 0 }, [{ type: 'CallCaught', by: 0, offender: 1 }, { type: 'CardsDrawn', player: 1, cards: [1, 2] }]);
    expect(next.noMatch[1]).toBeNull();
  });
});

describe('strength (fixed seeds, deterministic)', () => {
  const rate = (seats: Bot[], m: number) => {
    let wins = 0;
    for (let g = 0; g < m; g++) if (playRound(noMercy, 1000 + g, g % 4, seats).winner === 0) wins++;
    return wins / m;
  };
  // Observed 2026-12-04 over 200 rounds: Kejam 40.5% vs Santai, 33% vs Lihai; Lihai itself scores 26.5% vs Santai.
  const M = 100;
  it(`Kejam (seat 0) beats 3 Santai in No Mercy over ${M} rounds`, () => {
    const r = rate(['kejam', 'santai', 'santai', 'santai'], M);
    log(`kejam vs 3 santai: ${(r * 100).toFixed(1)}% (fair share 25%)`);
    expect(r).toBeGreaterThan(0.33);
  });
  it('Kejam vs 3 Lihai (informational, no assert)', () => {
    log(`kejam vs 3 lihai: ${(rate(['kejam', 'lihai', 'lihai', 'lihai'], M) * 100).toFixed(1)}% (fair share 25%)`);
  });
});

describe('completes full games', () => {
  it.each(Object.keys(MODES).flatMap(m => [1, 2].map(seed => [m, seed] as const)))('%s seed %i: 4 Kejam reach roundOver', (m, seed) => {
    expect(playRound(MODES[m as keyof typeof MODES], seed, 0, ['kejam', 'kejam', 'kejam', 'kejam']).phase).toBe('roundOver');
  });
});
