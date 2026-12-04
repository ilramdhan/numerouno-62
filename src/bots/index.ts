import { RULES_VERSION } from '@numerouno/rules';

/** The rules version the bots were built against. */
export const BOTS_RULES_VERSION = RULES_VERSION;
export { santai } from './santai';
export { lihai, lihaiScores } from './lihai';
export { type KejamMemory, type KejamView, type NoMatch, KEJAM_BUDGET, determinize, kejam, kejamMemory, kejamObserve, observe } from './kejam';
export { type BotTier, botDecide, botOffTurn } from './driver';
