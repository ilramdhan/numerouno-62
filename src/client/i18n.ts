// Localisation (M1-E4-S08): flat key tables in data/i18n/*.json. `id` is the default; fallback is locale, then id, then the key.
import id from '../../data/i18n/id.json';
import en from '../../data/i18n/en.json';

export const LOCALES = ['id', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export type Table = Record<string, string>;
export const TABLES: Record<Locale, Table> = { id, en };

/** Looks `key` up in `locale`, then `id`, then returns the key itself. `{name}` placeholders take `params`. */
export function translate(tables: Record<Locale, Table>, locale: Locale, key: string, params?: Record<string, string | number>): string {
  const raw = tables[locale][key] ?? tables.id[key] ?? key;
  return params ? raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m)) : raw;
}

let current: Locale = 'id';
export const locale = (): Locale => current;
/** Switches the language and sets `<html lang>`. */
export function setLocale(l: Locale): void { current = l; document.documentElement.lang = l; }
/** Translates a key in the current language. */
export const t = (key: string, params?: Record<string, string | number>): string => translate(TABLES, current, key, params);
