// M1-E4-S05 menu logic: pure functions only (no DOM), unit-tested in tests/unit/client/menu.test.ts.
import { CARD_TYPES, KNOBS, MODE_TYPES, validateConfig } from './rulesConfig';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';
import { MSTR } from './strings';
import { LOCALES, type Locale } from '../i18n';
import { ARENAS, type ArenaId } from '../scene/layout';
import { TIERS, type Tier } from '../scene/quality';

/** A mode card on the select screen. */
export type Mode = 'normal' | 'noMercy' | 'expansion' | 'allWild' | 'custom';
export const MODES: readonly Mode[] = ['normal', 'noMercy', 'expansion', 'allWild', 'custom'];
export type Screen = 'modes' | 'custom' | 'settings';
/** Saved player settings. `auto` motion = follow prefers-reduced-motion. */
export type Settings = { motion: 'auto' | 'normal' | 'fast' | 'reduced'; muted: boolean; players: number; botMix: 'mix' | 'santai' | 'lihai' | 'kejam'; arena: ArenaId; lang: Locale; quality: 'auto' | Tier };
/** The Custom editor's working copy: typed knob values (may be invalid mid-edit), per-type count overrides, enabled card types. */
export type Draft = { knobs: Record<string, unknown>; counts: Record<string, number>; enabled: string[] };
export type MenuState = { screen: Screen; selected: Mode; settings: Settings; draft: Draft };
export type MenuEvent =
  | { type: 'select'; mode: Mode } | { type: 'back' } | { type: 'settings' } | { type: 'reset' }
  | { type: 'setKnob'; key: string; raw: string | boolean } | { type: 'setCount'; cardType: string; raw: string }
  | { type: 'toggleType'; cardType: string; on: boolean } | { type: 'setSetting'; key: keyof Settings; raw: string | boolean };
/** What Start hands to the game layer. */
export type StartRequest = { config: Record<string, unknown> & { mode: Mode; players: number }; seats: ('human' | 'santai' | 'lihai' | 'kejam')[]; motion: Settings['motion']; arena: ArenaId };

/** Knob groups for the editor (ui-hud.md §1); every KNOBS key is in exactly one. */
export const KNOB_GROUPS: Record<string, string[]> = {
  deck: ['mode', 'handSize', 'startCardBehavior', 'drawRule', 'mustPlayDrawn'],
  mercy: ['mercyEnabled', 'mercyLimit', 'mercyBonus', 'mercyHandReturns'],
  timing: ['turnTimerSec', 'catchWindowSec', 'disconnectGraceSec', 'callPenalty'],
  scoring: ['baseTarget', 'actionPointValue', 'coinsEnabled'],
  rules: ['players', 'stackingMode', 'sevenZeroEnabled', 'sevenSwapMandatory', 'revDraw4TwoPlayer', 'discardAllTop'],
};

const PRESETS: Record<Mode, Record<string, unknown>> = { normal, noMercy, expansion, allWild, custom: { ...noMercy, mode: 'custom' } };
const MOTIONS = ['auto', 'normal', 'fast', 'reduced'] as const, BOTS = ['mix', 'santai', 'lihai', 'kejam'] as const;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(n)));
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Settings defaults: 4 players, mixed bots, motion follows the device, Warung Kopi table. */
export const defaultSettings = (): Settings => ({ motion: 'auto', muted: false, players: 4, botMix: 'mix', arena: 'warung', lang: 'id', quality: 'auto' });

/** Defensive: keeps each valid field of untrusted input, defaults and clamps the rest. */
function cleanSettings(raw: unknown): Settings {
  const d = defaultSettings(), o = isObj(raw) ? raw : {};
  return {
    motion: MOTIONS.find(m => m === o.motion) ?? d.motion,
    muted: typeof o.muted === 'boolean' ? o.muted : d.muted,
    players: typeof o.players === 'number' && Number.isFinite(o.players) ? clamp(o.players, 2, 10) : d.players,
    botMix: BOTS.find(b => b === o.botMix) ?? d.botMix,
    arena: ARENAS.find(a => a === o.arena) ?? d.arena,
    lang: LOCALES.find(l => l === o.lang) ?? d.lang,
    quality: TIERS.find(q => q === o.quality) ?? d.quality,
  };
}
/** Parses a stored settings string (localStorage value or null); any garbage gives defaults. */
export function parseSettings(text: string | null): Settings {
  try { return cleanSettings(text ? JSON.parse(text) : null); } catch { return defaultSettings(); }
}
/** Serialises settings for localStorage. */
export const serializeSettings = (s: Settings): string => JSON.stringify(s);

/** The fixed-mode RoomConfig input (preset + player count); Custom's base is No Mercy. */
export function presetConfig(mode: Mode, players: number): Record<string, unknown> { return { ...PRESETS[mode], players }; }
/** Seat kinds: you first, then bots (cycling santai/lihai/kejam for `mix`). */
export function seatKinds(players: number, mix: Settings['botMix']): StartRequest['seats'] {
  const cyc = ['santai', 'lihai', 'kejam'] as const;
  return ['human', ...Array.from({ length: players - 1 }, (_, i) => mix === 'mix' ? cyc[i % 3]! : mix)];
}
/** Card types the editor offers for a mode: the all-wild family or the coloured one. */
export const familyTypes = (mode: unknown): string[] => Object.keys(CARD_TYPES).filter(t => Boolean((CARD_TYPES as Record<string, { allWild?: true }>)[t]!.allWild) === (mode === 'allWild'));
/** The catalog's default per-colour (or total, for wilds) count for a type. ponytail: Normal's own overrides (one 0 per colour) are not shown as the default. */
export const defaultCount = (t: string): number => (CARD_TYPES as Record<string, { count: number }>)[t]!.count;

const freshDraft = (players: number): Draft => {
  const { mode, ...rest } = presetConfig('custom', players);
  return { knobs: { mode, ...rest }, counts: {}, enabled: [...MODE_TYPES.custom] };
};
/** The first state: mode select, No Mercy highlighted. */
export const initialState = (settings: Settings): MenuState => ({ screen: 'modes', selected: 'noMercy', settings, draft: freshDraft(settings.players) });

/** Form string to the knob's own type; anything that does not fit stays a raw string so validation flags it. */
function coerce(key: string, raw: string | boolean): unknown {
  const k = (KNOBS as Record<string, { type: string; values?: readonly (string | number)[] }>)[key];
  if (!k) return raw;
  if (k.type === 'bool') return typeof raw === 'boolean' ? raw : raw === 'true' ? true : raw === 'false' ? false : raw;
  if (typeof raw === 'boolean') return raw;
  if (k.type === 'int') return raw.trim() === '' ? NaN : Number(raw);
  return k.values!.find(v => String(v) === raw) ?? raw;
}

/** One transition of the menu state machine. */
export function reduce(s: MenuState, e: MenuEvent): MenuState {
  switch (e.type) {
    case 'select': return e.mode === 'custom' ? { ...s, selected: e.mode, screen: 'custom' } : { ...s, selected: e.mode };
    case 'back': return { ...s, screen: 'modes' };
    case 'settings': return { ...s, screen: 'settings' };
    case 'reset': return { ...s, draft: freshDraft(s.settings.players) };
    case 'setKnob': {
      const v = coerce(e.key, e.raw);
      let draft: Draft = { ...s.draft, knobs: { ...s.draft.knobs, [e.key]: v } };
      if (e.key === 'mode') draft = { ...draft, counts: {}, enabled: [...(MODE_TYPES as Record<string, readonly string[]>)[String(v)] ?? []] };
      const settings = e.key === 'players' && typeof v === 'number' && v >= 2 && v <= 10 && Number.isInteger(v) ? { ...s.settings, players: v } : s.settings;
      return { ...s, draft, settings };
    }
    case 'setCount': return { ...s, draft: { ...s.draft, counts: { ...s.draft.counts, [e.cardType]: e.raw.trim() === '' ? NaN : Number(e.raw) } } };
    case 'toggleType': {
      const enabled = s.draft.enabled.filter(t => t !== e.cardType);
      if (e.on) enabled.push(e.cardType);
      return { ...s, draft: { ...s.draft, enabled: familyTypes(s.draft.knobs.mode).filter(t => enabled.includes(t)) } };
    }
    case 'setSetting': {
      const v = e.key === 'players' && typeof e.raw === 'string' ? Number(e.raw) : e.raw;
      const settings = cleanSettings({ ...s.settings, [e.key]: v });
      return { ...s, settings, draft: e.key === 'players' ? { ...s.draft, knobs: { ...s.draft.knobs, players: settings.players } } : s.draft };
    }
  }
}

/** Turns a validateConfig RangeError ("key: why") into {key, message}; null for anything else. Card-type errors land on enabledCardTypes. */
export function mapRangeError(err: unknown): { key: string; message: string } | null {
  if (!(err instanceof RangeError)) return null;
  const m = /^(\w+): (.*)$/.exec(err.message);
  if (!m || /^card type /.test(err.message) || /^unknown card type/.test(err.message)) return { key: 'enabledCardTypes', message: err.message };
  const key = m[1]!, why = m[2]!;
  const small = /deck has (\d+) cards/.exec(why);
  return { key, message: small ? MSTR.deckSmall(Number(small[1])) : /number card/.test(why) ? MSTR.noNumber : explain(key, why) };
}
/** Indonesian message for a knob's range failure, from the KNOBS table itself. */
function explain(key: string, why: string): string {
  const k = (KNOBS as Record<string, { type: string; min?: number; max?: number; values?: readonly (string | number)[] }>)[key];
  if (!k) return why;
  return k.type === 'int' ? MSTR.rangeInt(k.min!, k.max!) : k.type === 'bool' ? MSTR.notBool : MSTR.oneOf(k.values!.map(v => MSTR.enumName(key, v)).join(' / '));
}

/** The RoomConfig input the draft stands for (typed, not yet validated). */
export function draftConfig(d: Draft): Record<string, unknown> {
  const cardCounts: Record<string, number> = {};
  for (const t of d.enabled) if (t in d.counts) cardCounts[t] = d.counts[t]!;
  return { ...d.knobs, cardCounts, enabledCardTypes: [...d.enabled] };
}

/**
 * Validates the draft: a per-field check for each knob and count (so a typed bad number is flagged at once), then
 * validateConfig (AC-14) for the cross-field rules. Errors are keyed by knob, `cardCounts.<type>`, `cardCounts` or `enabledCardTypes`.
 */
export function validateDraft(d: Draft): { errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  for (const key of Object.keys(KNOBS)) {
    const k = (KNOBS as Record<string, { type: string; min?: number; max?: number; values?: readonly (string | number)[] }>)[key]!, v = d.knobs[key];
    const ok = k.type === 'int' ? Number.isInteger(v) && (v as number) >= k.min! && (v as number) <= k.max!
      : k.type === 'bool' ? typeof v === 'boolean' : k.values!.includes(v as string);
    if (!ok) errors[key] = explain(key, '');
  }
  for (const t of d.enabled) {
    const n = d.counts[t];
    if (n !== undefined && !(Number.isInteger(n) && n >= 0 && n <= 12)) errors[`cardCounts.${t}`] = MSTR.count;
  }
  if (Object.keys(errors).length) return { errors };
  try { validateConfig(draftConfig(d)); } catch (err) { const m = mapRangeError(err); if (m) errors[m.key] = m.message; else throw err; }
  return { errors };
}

/** What Start would launch, or null while the Custom draft is invalid. */
export function startRequest(s: MenuState): StartRequest | null {
  const custom = s.selected === 'custom';
  if (custom && Object.keys(validateDraft(s.draft).errors).length) return null;
  const config = (custom ? { ...draftConfig(s.draft), players: s.settings.players } : presetConfig(s.selected, s.settings.players)) as StartRequest['config'];
  return { config, seats: seatKinds(config.players, s.settings.botMix), motion: s.settings.motion, arena: s.settings.arena };
}
