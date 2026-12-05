// M2-E3-S02: host timer actions — forcedAction (turn timeout auto-play), forfeit (3 timeouts), closeCatch (window expiry).
import { describe, expect, it } from 'vitest';
import { applyAction, forcedAction, legalActions, replay, roundScore, RULES_VERSION } from '@numerouno/rules';
import { run, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';
import normal from '../../../data/config/modes/normal.json';

describe('forcedAction', () => {
  it('draws when a draw is legal; null off-turn', () => {
    const { state } = setup(normal, { hands: [['n1:red', 'n2:blue'], ['n3:green'], ['n4:green']], top: 'n5:yellow', pile: ['n6:green'] });
    expect(forcedAction(state, 0)).toEqual({ type: 'draw', player: 0 });
    expect(forcedAction(state, 1)).toBeNull();
  });

  it('accepts a pending stack instead of stacking', () => {
    const { state } = setup(noMercy, { hands: [['draw4:blue', 'n1:red'], ['n2:green'], ['n3:green']], top: 'draw4:red', pending: { total: 4, lastValue: 4 }, pile: ['n6', 'n7', 'n8', 'n9'] });
    expect(forcedAction(state, 0)).toEqual({ type: 'draw', player: 0 });
  });

  it('mustPlayDrawn: plays the drawn wild in the most-held color', () => {
    const { state } = setup(noMercy, { hands: [['n1:green', 'n2:green', 'n3:blue'], ['n4:yellow'], ['n5:yellow']], top: 'n9:red', pile: ['wildDraw6'] });
    const drew = run(state, forcedAction(state, 0)!).state;
    expect(drew.drawn).not.toBeNull();
    const a = forcedAction(drew, 0)!;
    expect(a).toMatchObject({ type: 'play', card: drew.drawn, color: 'green' });
    expect(legalActions(drew, 0)).toContainEqual(a);
  });

  it('passes when a drawn card may be kept', () => {
    const { state } = setup(normal, { hands: [['n1:green'], ['n4:yellow'], ['n5:yellow']], top: 'n9:red', pile: ['n2:red'] });
    const drew = run(state, { type: 'draw', player: 0 }).state;
    expect(forcedAction(drew, 0)).toEqual({ type: 'pass', player: 0 });
  });
});

describe('forfeit', () => {
  it('eliminates the seat on turn, voids the stack, advances; not legal for clients or off-turn; worth no mercyBonus', () => {
    const { state } = setup(noMercy, { hands: [['n1:red', 'n2:red'], ['n3:green'], ['n4:green']], top: 'draw4:red', pending: { total: 4, lastValue: 4 } });
    expect(legalActions(state, 0).some(a => a.type === 'forfeit')).toBe(false);
    expect(() => applyAction(state, { type: 'forfeit', player: 1 })).toThrow(/illegal/);
    const { state: s, events } = run(state, { type: 'forfeit', player: 0 });
    expect([s.players[0]!.eliminated, s.players[0]!.forfeited, s.players[0]!.hand, s.pendingDraw, s.current]).toEqual([true, true, [], null, 1]);
    expect(events).toEqual([{ type: 'PlayerEliminated', player: 0 }, { type: 'TurnChanged', player: 1 }]);
    // Last opponent standing wins; the forfeited seat adds 0, the survivor's hand counts.
    const end = run(s, { type: 'forfeit', player: 1 }).state;
    expect([end.phase, end.winner]).toEqual(['roundOver', 2]);
    expect(roundScore(end)).toBe(0);
  });
});

describe('closeCatch', () => {
  it('closes the window on its offender only; a late catch is then illegal; turn unchanged', () => {
    const { state, id } = setup(noMercy, { hands: [['n1:red', 'n2:blue'], ['n4:green', 'n5:green'], ['n6:green', 'n7:green']], top: 'n5:red' });
    const open = run(state, { type: 'play', player: 0, card: id('n1:red') }).state;
    expect(open.catchWindow).toEqual({ offender: 0 });
    expect(() => applyAction(open, { type: 'closeCatch', player: 1 })).toThrow(/illegal/);
    const closed = run(open, { type: 'closeCatch', player: 0 }).state;
    expect([closed.catchWindow, closed.current]).toEqual([null, open.current]);
    expect(legalActions(closed, 2).some(a => a.type === 'catch')).toBe(false);
    expect(() => applyAction(closed, { type: 'closeCatch', player: 0 })).toThrow(/illegal/);
  });

  it('host actions replay exactly from the round log', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], ['n3:green'], ['n4:green']], top: 'n5:red' });
    const rec = { rulesVersion: RULES_VERSION, config: state.config, seed: 1, firstPlayer: 0, actions: [] as any[] };
    let s = replay(rec).state;
    for (const a of [forcedAction(s, 0)!, { type: 'forfeit' as const, player: 1 }]) {
      const cur = a.type === 'forfeit' ? { ...a, player: s.current } : a;
      rec.actions.push(cur);
      s = applyAction(s, cur).state;
    }
    expect(replay(rec).state).toEqual(s);
  });
});
