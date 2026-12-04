// M1-E5-S02 bot-vs-bot playtest simulation: 4 players x 5 modes x 20 fixed seeds, pure rules engine + bots, headless.
// Mirrors src/client/offline/host.ts (seat 0 = the "human", played by Lihai; bots call/catch off-turn at once).
// Wall-clock is ESTIMATED: sum of the animator's real step durations (stepsFor, normal motion profile, shipped
// data/config/motion.json) per action + a think-time per turn (HUMAN_THINK_S for seat 0, BOT_THINK_S for bots).
// Rerun: `pnpm vitest run tests/unit/playtest`; PLAYTEST_OUT=<file> also writes the JSON the report was built from.
import { expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { kejam, kejamMemory, kejamObserve, lihai, santai } from '@numerouno/bots';
import { applyAction, legalActions, startRound, validateConfig, type Action, type GameEvent, type GameState } from '@numerouno/rules';
import { stepsFor } from '../../../src/client/scene/animator';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';
import motionJson from '../../../data/config/motion.json';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const HUMAN_THINK_S = 5, BOT_THINK_S = 1.2; // human 4-6 s/turn; Santai's documented ~1.2 s bot pace
const SEEDS = 20, PLAYERS = 4, MAX_ACTIONS = 5000, FIRST = 1;
const P = profile(loadMotion(motionJson).motion, 'normal');
const MODES: Record<string, object> = { normal, noMercy, expansion, allWild, custom: { ...noMercy, mode: 'custom' } };
const TIERS = ['lihai', 'santai', 'lihai', 'kejam'] as const; // seat 0 stands in for the human

const pct = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]!; };
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function playRound(mode: string, seed: number) {
  const config = validateConfig({ ...MODES[mode], players: PLAYERS });
  const coins = config.coinsEnabled ? TIERS.map((_, i) => (i % 2 ? 'mercy' : 'noMercy') as 'mercy' | 'noMercy') : undefined;
  let { state, events: first } = startRound(config, seed, FIRST, coins);
  let memo = kejamMemory(PLAYERS);
  const view = { config, players: state.players } as never; // stepsFor reads only config.handSize + players.length
  const anim = (evs: readonly GameEvent[]) => sum(evs.flatMap(e => stepsFor((e.type === 'CardsDrawn' ? { ...e, count: e.cards.length } : e) as never, 0, P, view)).map(s => s.dur));
  let seconds = anim(first), turns = 0, actions = 0, elim = 0, maxStack = 0, draws = 0, reshuffles = 0, humanTurns = 0;
  const apply = (a: Action) => {
    const r = applyAction(state, a);
    memo = kejamObserve(memo, state, a, r.events); state = r.state;
    seconds += anim(r.events); actions++;
    for (const e of r.events) {
      if (e.type === 'PlayerEliminated') elim++;
      else if (e.type === 'StackGrew') maxStack = Math.max(maxStack, e.total);
      else if (e.type === 'CardsDrawn') draws += e.cards.length;
      else if (e.type === 'DeckReshuffled') reshuffles++;
    }
    return a;
  };
  const decide = (s: GameState, seat: number, legal: Action[]): Action => {
    const t = TIERS[seat]!;
    return t === 'kejam' ? kejam(s, legal, (seed ^ Math.imul(s.seq * PLAYERS + seat + 1, 0x9e3779b9)) >>> 0, memo) : t === 'lihai' ? lihai(s, legal) : santai(legal);
  };
  while (state.phase === 'playing') {
    expect(actions, `${mode} seed ${seed} ends`).toBeLessThan(MAX_ACTIONS);
    let off = false;
    for (let s = 0; s < PLAYERS && state.phase === 'playing' && !off; s++) {
      if (s === state.current) continue;
      const legal = legalActions(state, s);
      const a = legal.find(x => x.type === 'call') ?? (s !== 0 && TIERS[s] !== 'santai' ? legal.find(x => x.type === 'catch') : undefined);
      if (a) { apply(a); off = true; }
    }
    if (off) continue;
    const cur = state.current, mine = cur === 0;
    const a = apply(decide(state, cur, legalActions(state, cur)));
    if (a.type !== 'call' && a.type !== 'catch' && a.type !== 'coin') { turns++; seconds += mine ? HUMAN_THINK_S : BOT_THINK_S; if (mine) humanTurns++; }
  }
  return { turns, actions, minutes: seconds / 60, elim, maxStack, draws, reshuffles, winner: state.winner, humanTurns };
}

it('simulates 20 seeded rounds per mode, 4 players, and every round ends', () => {
  const out: Record<string, unknown> = { assumptions: { HUMAN_THINK_S, BOT_THINK_S, seeds: SEEDS, players: PLAYERS, tiers: TIERS, motion: 'normal' } };
  for (const mode of Object.keys(MODES)) {
    const rs = Array.from({ length: SEEDS }, (_, i) => playRound(mode, i + 1));
    const m = rs.map(r => r.minutes), t = rs.map(r => r.turns);
    out[mode] = {
      turnsMedian: pct(t, 0.5), turnsP90: pct(t, 0.9), turnsMax: Math.max(...t),
      minMedian: +pct(m, 0.5).toFixed(1), minP90: +pct(m, 0.9).toFixed(1), minMin: +Math.min(...m).toFixed(1), minMax: +Math.max(...m).toFixed(1),
      inRange8to15: rs.filter(r => r.minutes >= 8 && r.minutes <= 15).length,
      elimTotal: sum(rs.map(r => r.elim)), roundsWithElim: rs.filter(r => r.elim > 0).length, elimSeeds: rs.flatMap((r, i) => (r.elim ? [i + 1] : [])),
      maxStack: Math.max(...rs.map(r => r.maxStack)), drawsMedian: pct(rs.map(r => r.draws), 0.5), drawsTotal: sum(rs.map(r => r.draws)),
      reshuffles: sum(rs.map(r => r.reshuffles)),
    };
    expect(rs.every(r => r.winner !== null), `${mode}: every round has a winner`).toBe(true);
  }
  console.table(Object.fromEntries(Object.entries(out).filter(([k]) => k !== 'assumptions')));
  if (process.env.PLAYTEST_OUT) writeFileSync(process.env.PLAYTEST_OUT, JSON.stringify(out, null, 1));
}, 300_000);
