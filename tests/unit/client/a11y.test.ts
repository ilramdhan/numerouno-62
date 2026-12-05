import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const lum = (hex: string): number => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

// text colour / background pairs used in hud.css + menu.css (panel = #F1E6D4 at .94 alpha over the felt, approximated by its opaque colour)
const PAIRS: [string, string, string][] = [
  ['ink on paper', '#3B332C', '#FAF3E7'], ['ink on panel', '#3B332C', '#F1E6D4'], ['ink on gold', '#3B332C', '#F0D48A'],
  ['paper on ink (hint)', '#FAF3E7', '#3B332C'], ['offender red on panel', '#B23A3A', '#F1E6D4'], ['offender red on paper', '#B23A3A', '#FAF3E7'],
  ['disabled text on panel', '#6B6258', '#F1E6D4'],
  ['glyph on red chip', '#FFFFFF', '#C23A2E'], ['glyph on yellow chip', '#3B332C', '#F2C230'], ['glyph on green chip', '#3B332C', '#4EC283'], ['glyph on blue chip', '#FFFFFF', '#2A72BE'],
];

describe('a11y: WCAG AA text contrast (ui-hud §5)', () => {
  for (const [name, fg, bg] of PAIRS) it(`${name} >= 4.5`, () => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5));
});

describe('a11y: suit colours carry a glyph', () => {
  const src = readFileSync('src/client/hud/colourPicker.ts', 'utf8');
  it('each suit has a distinct glyph', () => {
    const glyphs = ['red', 'yellow', 'green', 'blue'].map(c => new RegExp(`${c}: '(.)'`).exec(src)?.[1]);
    expect(glyphs.every(Boolean)).toBe(true);
    expect(new Set(glyphs).size).toBe(4);
  });
});
