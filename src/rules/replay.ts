// ADR-003 round record + replay runner (GDD AC-15). State and events are always derived, never stored.
import { validateConfig, type RoomConfig } from './config';
import { applyAction, startRound, type Action, type CoinSide, type GameEvent, type GameState } from './engine';

/** The rules engine's version; bumps when a rule or RNG consumption order changes (ADR-005). */
export const RULES_VERSION = 0;

/** Source of truth for one round (ADR-003): header + every accepted action, in order. */
export type RoundRecord = {
  readonly rulesVersion: number;
  readonly config: RoomConfig;
  readonly seed: number;
  readonly firstPlayer: number;
  /** Unspent coin sides at round start (expansion with coinsEnabled). */
  readonly coins?: readonly CoinSide[];
  readonly actions: readonly Action[];
};

/** Re-folds a stored record. Throws on another rules version, an invalid config, or the first illegal action. */
export function replay(record: RoundRecord): { state: GameState; events: GameEvent[] } {
  if (record.rulesVersion !== RULES_VERSION) throw new Error(`rulesVersion ${record.rulesVersion} needs engine ${record.rulesVersion}, this is ${RULES_VERSION}`);
  let { state, events } = startRound(validateConfig(record.config), record.seed, record.firstPlayer, record.coins);
  record.actions.forEach((a, i) => {
    try {
      const r = applyAction(state, a);
      state = r.state; events.push(...r.events);
    } catch (e) {
      throw new Error(`action ${i}: ${(e as Error).message}`);
    }
  });
  return { state, events };
}
