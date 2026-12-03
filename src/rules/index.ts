/** The rules engine's version; bumps when a rule or RNG consumption order changes (ADR-005). */
export const RULES_VERSION = 0;

export { type RngState, seedRng, nextU32, randInt, shuffle } from './rng';
export { type RoomConfig, KNOBS, validateConfig } from './config';
export { type Card, type CardId, type CardType, type Color, CARD_TYPES, COLORS, MODE_TYPES, buildDeck, deckCounts, kindOf } from './cards';
export { type Action, type GameEvent, type GameState, type PlayerState, applyAction, legalActions, startRound } from './engine';
