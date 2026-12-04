// M1-E4-S08 i18n scaffold: key parity, every card type / knob enum labelled, interpolation, fallback, language setting.
import { describe, expect, it } from 'vitest';
import id from '../../../data/i18n/id.json';
import en from '../../../data/i18n/en.json';
import { CARD_TYPES, KNOBS } from '../../../src/client/menu/rulesConfig';
import { defaultSettings, parseSettings } from '../../../src/client/menu/state';
import { translate, type Locale } from '../../../src/client/i18n';

const TABLES: Record<Locale, Record<string, string>> = { id, en };
const both = (key: string) => (['id', 'en'] as const).map(l => TABLES[l][key]);

describe('i18n tables', () => {
  it('every id key exists in en and vice versa', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });

  it('every CARD_TYPES id has a name and a HUD short label in both locales', () => {
    for (const t of Object.keys(CARD_TYPES)) {
      expect(both(`card.${t}`), `card.${t}`).not.toContain(undefined);
      if (!/^n\d+$/.test(t)) expect(both(`short.${t}`), `short.${t}`).not.toContain(undefined);
    }
  });

  it('every KNOBS key and enum value has a label in both locales', () => {
    for (const [key, k] of Object.entries(KNOBS)) {
      expect(both(`knob.${key}`), `knob.${key}`).not.toContain(undefined);
      if (k.type === 'enum') for (const v of k.values) expect(both(`knob.${key}.${v}`), `knob.${key}.${v}`).not.toContain(undefined);
    }
  });
});

describe('translate', () => {
  it('interpolates {name} parameters', () => {
    expect(translate(TABLES, 'en', 'hud.seat', { n: 3 })).toBe('Player 3');
    expect(translate(TABLES, 'id', 'hud.seat', { n: 3 })).toBe('Pemain 3');
  });

  it('falls back to id, then to the key itself', () => {
    const partial = { id: { 'a': 'A-id', 'b': 'B-id' }, en: { 'a': 'A-en' } } as Record<Locale, Record<string, string>>;
    expect(translate(partial, 'en', 'a')).toBe('A-en');
    expect(translate(partial, 'en', 'b')).toBe('B-id');
    expect(translate(partial, 'en', 'missing.key')).toBe('missing.key');
  });
});

describe('language setting', () => {
  it('defaults to id and round-trips en', () => {
    expect(defaultSettings().lang).toBe('id');
    expect(parseSettings('{"lang":"en"}').lang).toBe('en');
  });

  it('defensive parse: unknown or wrong-typed language falls back to id', () => {
    expect(parseSettings('{"lang":"fr"}').lang).toBe('id');
    expect(parseSettings('{"lang":3}').lang).toBe('id');
  });
});
