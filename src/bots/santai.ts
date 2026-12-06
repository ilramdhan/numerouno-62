// M1-E3-S01 Santai tier (architecture §5): baseline bot and fuzz driver. Pacing (~1.2 s) belongs to the host.
import type { Action } from '@numerouno/rules';

/**
 * Santai: call MERCY when possible, else the first legal play, else draw/pass, else the first Roulette color.
 * Never catches or spends a coin.
 * `legal` must be `legalActions(state, seat)` for the seat whose turn it is.
 */
export function santai(legal: readonly Action[]): Action {
  const pick = legal.find(a => a.type === 'call') ?? legal.find(a => a.type === 'play') ?? legal.find(a => a.type === 'draw' || a.type === 'pass') ?? legal.find(a => a.type === 'chooseColor');
  if (!pick) throw new Error('santai: no turn action among the legal options');
  return pick;
}
