// Profile rules (M3-E5-S02): display-name profanity filter and the rename cooldown, both data-driven (data/config).
import { readFileSync } from 'node:fs';

const load = <T>(f: string) => JSON.parse(readFileSync(new URL(`../../data/config/${f}`, import.meta.url), 'utf8')) as T;
/** Milliseconds a non-guest account must wait between renames. */
export const RENAME_COOLDOWN_MS = load<{ renameCooldownDays: number }>('profile.json').renameCooldownDays * 86_400_000;
const { id, en } = load<{ id: string[]; en: string[] }>('profanity.json');
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

/**
 * True when the name contains a listed word. ponytail: plain substring on lower-cased, accent-stripped, leet-folded
 * letters, so it misses spaced-out or homoglyph spellings and may hit an innocent name; upgrade to a maintained list
 * plus a report flow when moderation load shows it.
 */
export function isProfane(name: string): boolean {
  const n = name.normalize('NFKD').toLowerCase().replace(/[0-9@$!]/g, c => LEET[c]!).replace(/[^a-z]/g, '');
  return [...id, ...en].some(w => n.includes(w));
}
