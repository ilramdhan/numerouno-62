// M1-E4-S05: the menu's pure logic (state machine, draft editing, validation, settings). No DOM.
import { describe, expect, it } from 'vitest';
import { KNOBS, validateConfig } from '@numerouno/rules';
import {
  KNOB_GROUPS, defaultSettings, initialState, mapRangeError, parseSettings, presetConfig, reduce, seatKinds, serializeSettings,
  startRequest, validateDraft, type MenuEvent, type MenuState,
} from '../../../src/client/menu/state';

const run = (s: MenuState, ...ev: MenuEvent[]): MenuState => ev.reduce(reduce, s);
const fresh = () => initialState(defaultSettings());
const MODES = ['normal', 'noMercy', 'expansion', 'allWild', 'custom'] as const;

describe('screen state machine', () => {
  it('starts on mode select; custom opens the editor; back returns', () => {
    const s = fresh();
    expect(s.screen).toBe('modes');
    expect(run(s, { type: 'select', mode: 'custom' }).screen).toBe('custom');
    expect(run(s, { type: 'select', mode: 'custom' }, { type: 'back' }).screen).toBe('modes');
  });
  it('a fixed mode stays on the screen; settings opens and backs out', () => {
    const s = run(fresh(), { type: 'select', mode: 'allWild' });
    expect(s.screen).toBe('modes'); expect(s.selected).toBe('allWild');
    expect(run(s, { type: 'settings' }).screen).toBe('settings');
    expect(run(s, { type: 'settings' }, { type: 'back' }).screen).toBe('modes');
  });
  it('start returns {config, seats, motion} for a fixed mode', () => {
    const r = startRequest(run(fresh(), { type: 'select', mode: 'normal' }));
    expect(r?.config.mode).toBe('normal'); expect(r?.config.players).toBe(4);
    expect(r?.seats).toEqual(['human', 'santai', 'lihai', 'kejam']); expect(r?.motion).toBe('auto');
  });
});

describe('draft editing', () => {
  const set = (key: string, raw: string | boolean) => run(fresh(), { type: 'select', mode: 'custom' }, { type: 'setKnob', key, raw });
  it('coerces form strings to typed values', () => {
    expect(set('mercyLimit', '30').draft.knobs.mercyLimit).toBe(30);
    expect(set('mercyLimit', '').draft.knobs.mercyLimit).toBeNaN();
    expect(set('mercyEnabled', false).draft.knobs.mercyEnabled).toBe(false);
    expect(set('actionPointValue', '10').draft.knobs.actionPointValue).toBe(10); // numeric enum
    expect(set('stackingMode', 'house').draft.knobs.stackingMode).toBe('house');
  });
  it('a valid default draft validates and starts', () => {
    const s = run(fresh(), { type: 'select', mode: 'custom' });
    expect(validateDraft(s.draft).errors).toEqual({});
    expect(startRequest(s)?.config.mode).toBe('custom');
  });
  it('flags out-of-range int / enum / bool on the offending key and blocks start', () => {
    const s = set('mercyLimit', '99');
    expect(Object.keys(validateDraft(s.draft).errors)).toEqual(['mercyLimit']);
    expect(startRequest(s)).toBeNull();
    expect(validateDraft(set('stackingMode', 'bogus').draft).errors.stackingMode).toBeTruthy();
    expect(validateDraft(set('actionPointValue', '15').draft).errors.actionPointValue).toBeTruthy();
    expect(validateDraft(set('mercyEnabled', 'maybe').draft).errors.mercyEnabled).toBeTruthy();
    expect(validateDraft(set('handSize', '7.5').draft).errors.handSize).toBeTruthy();
  });
  it('card counts: per-type 0-12 and a deck under 40 cards is an error on cardCounts', () => {
    const base = run(fresh(), { type: 'select', mode: 'custom' });
    expect(validateDraft(run(base, { type: 'setCount', cardType: 'n7', raw: '13' }).draft).errors['cardCounts.n7']).toBeTruthy();
    expect(validateDraft(run(base, { type: 'setCount', cardType: 'n7', raw: '3' }).draft).errors).toEqual({});
    const tiny = run(base, ...base.draft.enabled.filter(t => t !== 'n0').map((cardType): MenuEvent => ({ type: 'toggleType', cardType, on: false })));
    expect(validateDraft(tiny.draft).errors.cardCounts).toMatch(/40/);
  });
  it('an unchecked type is dropped even when it has a count', () => {
    const s = run(fresh(), { type: 'select', mode: 'custom' }, { type: 'setCount', cardType: 'skip', raw: '5' }, { type: 'toggleType', cardType: 'skip', on: false });
    const cfg = startRequest(s)!.config;
    expect(cfg.enabledCardTypes).not.toContain('skip'); expect(cfg.cardCounts).not.toHaveProperty('skip');
  });
  it('changing mode resets the deck to that mode; reset restores defaults', () => {
    const s = run(fresh(), { type: 'select', mode: 'custom' }, { type: 'setKnob', key: 'mode', raw: 'allWild' });
    expect(s.draft.enabled).toContain('awWild'); expect(validateDraft(s.draft).errors).toEqual({});
    expect(run(set('mercyLimit', '99'), { type: 'reset' }).draft.knobs.mercyLimit).toBe(25);
  });
  it('maps validateConfig RangeErrors to {key, message}', () => {
    expect(mapRangeError(new RangeError('mercyLimit: must be an integer in 15–40'))?.key).toBe('mercyLimit');
    expect(mapRangeError(new RangeError('card type awWild is not allowed in mode noMercy'))?.key).toBe('enabledCardTypes');
    expect(mapRangeError(new TypeError('x'))).toBeNull();
  });
  it('every one of the 22 knobs sits in exactly one group', () => {
    const grouped = Object.values(KNOB_GROUPS).flat().sort();
    expect(grouped).toEqual(Object.keys(KNOBS).sort());
  });
  it('syncing players keeps settings and draft equal', () => {
    const s = run(fresh(), { type: 'setSetting', key: 'players', raw: '7' });
    expect(s.settings.players).toBe(7); expect(s.draft.knobs.players).toBe(7);
    expect(run(s, { type: 'select', mode: 'custom' }, { type: 'setKnob', key: 'players', raw: '3' }).settings.players).toBe(3);
  });
});

describe('presets', () => {
  it('every mode x player count validates', () => {
    for (const m of MODES) for (const p of [2, 4, 10]) expect(() => validateConfig(presetConfig(m, p))).not.toThrow();
  });
});

describe('settings', () => {
  it('garbage parses to defaults', () => {
    for (const bad of [null, '', 'not json', '[]', '42', '{"motion":3,"muted":"x","players":"a","botMix":9}']) expect(parseSettings(bad)).toEqual(defaultSettings());
  });
  it('clamps and keeps valid fields', () => {
    expect(parseSettings('{"players":99}').players).toBe(10);
    expect(parseSettings('{"players":1}').players).toBe(2);
    expect(parseSettings('{"motion":"fast","muted":true,"botMix":"kejam"}')).toMatchObject({ motion: 'fast', muted: true, botMix: 'kejam' });
  });
  it('arena: defaults to warung, keeps a known arena, rejects unknown ones (M4-E1-S01)', () => {
    expect(defaultSettings().arena).toBe('warung');
    expect(parseSettings('{"arena":"pasarmalam"}').arena).toBe('pasarmalam');
    for (const bad of ['"mars"', '3', 'null', '"__proto__"']) expect(parseSettings(`{"arena":${bad}}`).arena).toBe('warung');
    expect(run(fresh(), { type: 'setSetting', key: 'arena', raw: 'pasarmalam' }).settings.arena).toBe('pasarmalam');
    expect(startRequest(run(fresh(), { type: 'setSetting', key: 'arena', raw: 'pasarmalam' }))!.arena).toBe('pasarmalam');
  });
  it('round-trips', () => {
    const s = { ...defaultSettings(), motion: 'reduced' as const, players: 6 };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });
  it('seat kinds: human first, mix cycles, one kind fills', () => {
    expect(seatKinds(5, 'mix')).toEqual(['human', 'santai', 'lihai', 'kejam', 'santai']);
    expect(seatKinds(3, 'lihai')).toEqual(['human', 'lihai', 'lihai']);
  });
});
