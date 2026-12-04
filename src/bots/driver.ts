// Bot seat driver shared by the offline host (M1-E3-S04) and the server loop (M2-E2-S03): which tier acts next, and how.
import { legalActions, type Action, type GameState } from '@numerouno/rules';
import { kejam, type KejamMemory } from './kejam';
import { lihai } from './lihai';
import { santai } from './santai';

/** Bot tier of a seat. */
export type BotTier = 'santai' | 'lihai' | 'kejam';

/** A tier's choice from `seat`'s legal actions. Kejam's seed derives from the round seed, the seat and `seq`, so a replay repeats it. */
export function botDecide(tier: BotTier, state: GameState, seat: number, roundSeed: number, memo?: KejamMemory): Action {
  const legal = legalActions(state, seat);
  if (tier === 'kejam') return kejam(state, legal, (roundSeed ^ Math.imul(state.seq * state.players.length + seat + 1, 0x9e3779b9)) >>> 0, memo);
  return tier === 'lihai' ? lihai(state, legal) : santai(legal);
}

/**
 * The first off-turn bot move, or null: a bot calls MERCY when it may; Lihai/Kejam catch an open window.
 * Skips the current seat (its own turn covers the call) and seats where `tierOf` is null (humans).
 */
export function botOffTurn(state: GameState, tierOf: (seat: number) => BotTier | null): Action | null {
  if (state.phase !== 'playing') return null;
  for (let s = 0; s < state.players.length; s++) {
    const tier = s === state.current ? null : tierOf(s);
    if (!tier) continue;
    const legal = legalActions(state, s);
    const a = legal.find(x => x.type === 'call') ?? (tier !== 'santai' ? legal.find(x => x.type === 'catch') : undefined);
    if (a) return a;
  }
  return null;
}
