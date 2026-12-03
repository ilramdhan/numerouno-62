// M1-E2-S12: determinism & replay — GDD AC-15; ADR-003 (RoundRecord), ADR-005 (rulesVersion).
import { describe, expect, it } from 'vitest';
import {
  RULES_VERSION, applyAction, legalActions, randInt, replay, seedRng, startRound,
  type Action, type GameEvent, type RoundRecord,
} from '@numerouno/rules';
import { cfg } from './fixtures';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

/** Plays one live round with a seeded chooser over every seat's legal actions; returns its record and outcome. */
function live(preset: object, seed: number) {
  const config = cfg(preset, { players: 4 });
  let { state, events } = startRound(config, seed, 0);
  const all: GameEvent[] = [...events], actions: Action[] = [];
  let pick = seedRng(seed + 1000);
  for (let i = 0; i < 400 && state.phase === 'playing'; i++) {
    const options = state.players.flatMap((_, p) => legalActions(state, p));
    let k: number;
    [k, pick] = randInt(pick, options.length);
    const r = applyAction(state, options[k]!);
    actions.push(options[k]!); state = r.state; all.push(...r.events);
  }
  const record: RoundRecord = { rulesVersion: RULES_VERSION, config, seed, firstPlayer: 0, actions };
  return { record, state, events: all };
}

describe('replay (AC-15)', () => {
  const modes = { normal, noMercy, expansion, allWild };
  it.each(Object.keys(modes).flatMap(m => [11, 22, 33].map(seed => [m, seed] as const)))('%s seed %i replays to the identical state and events', (m, seed) => {
    const run = live(modes[m as keyof typeof modes], seed);
    expect(run.record.actions.length).toBeGreaterThan(0);
    expect(replay(run.record)).toEqual({ state: run.state, events: run.events });
  });

  it('names the first illegal action in a tampered log', () => {
    const { record } = live(noMercy, 11);
    const bad = { ...record, actions: [...record.actions.slice(0, 3), { type: 'pass', player: 9 } as Action] };
    expect(() => replay(bad)).toThrow(/action 3/);
  });

  it('rejects a record from another rules version (ADR-005)', () => {
    const { record } = live(noMercy, 11);
    expect(() => replay({ ...record, rulesVersion: RULES_VERSION + 1 })).toThrow(/rulesVersion/);
  });

  it('re-validates the stored config', () => {
    const { record } = live(noMercy, 11);
    expect(() => replay({ ...record, config: { ...record.config, mercyLimit: 9999 } })).toThrow(/mercyLimit/);
  });
});
