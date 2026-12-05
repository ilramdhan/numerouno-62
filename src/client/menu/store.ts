// Saved settings, kept apart from the menu screens so boot can read the arena without loading them (M4-E3-S01).
import { parseSettings, serializeSettings, type Settings } from './state';

const KEY = 'nu62.settings';
/** Loads saved settings (defaults on any failure: storage may be blocked on file://). */
export function loadSettings(): Settings { try { return parseSettings(localStorage.getItem(KEY)); } catch { return parseSettings(null); } }
export function saveSettings(s: Settings): void { try { localStorage.setItem(KEY, serializeSettings(s)); } catch { /* ponytail: private mode / blocked storage just forgets; add a toast if it matters */ } }
