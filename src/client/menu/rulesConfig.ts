// The one menu-side door to @numerouno/rules: config knobs, validation and the card catalog.
// This is config validation (pure data), not game logic; tests/unit/offline/host.test.ts allow-lists this file.
export { KNOBS, validateConfig, CARD_TYPES, MODE_TYPES, type RoomConfig } from '@numerouno/rules';
