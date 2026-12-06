// M4-E5-S01: the trademark guard flags whole-word "UNO" and any-case "mattel" in shipped files, and nothing else.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error plain .mjs tool without types
import { scanText, scanTree } from '../../../tools/check-legal.mjs';
import { afterEach, describe, expect, it } from 'vitest';

let dir: string | undefined;
afterEach(() => { if (dir) rmSync(dir, { recursive: true }); dir = undefined; });
const tree = (files: Record<string, string | Buffer>) => {
  dir = mkdtempSync(join(tmpdir(), 'legal-'));
  for (const [f, c] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), c); }
  return dir;
};

describe('scanText', () => {
  it('flags whole-word UNO case-sensitively', () => {
    expect(scanText('play UNO now')).toEqual([{ line: 1, word: 'UNO' }]);
    for (const ok of ['NumeroUno', 'uno', 'Uno', 'UNOS', 'MUNO', 'numerouno-62']) expect(scanText(ok), ok).toEqual([]);
  });
  it('flags mattel in any case, inside words too', () => {
    for (const s of ['Mattel', 'MATTEL', 'by mattel inc', 'xMattelx']) expect(scanText(s), s).toHaveLength(1);
  });
  it('reports the line number', () => {
    expect(scanText('a\nb\nUNO')).toEqual([{ line: 3, word: 'UNO' }]);
  });
});

describe('scanTree', () => {
  it('flags shipped dirs, skips docs/design/tests and binaries', () => {
    const root = tree({
      'src/a.ts': '// ok', 'src/client/index.html': '<title>UNO</title>', 'data/i18n/en.json': '{"x":"Mattel"}',
      'assets/m1/x.md': 'fine', 'assets/m1/tex.bin': Buffer.from([0, 85, 78, 79]), 'dist/assets/app.js': 'var a="UNO"',
      'docs/research/r.md': 'UNO Mattel', 'design/g.md': 'UNO', 'tests/t.ts': 'UNO',
    });
    expect(scanTree(root).map((h: { file: string }) => h.file).sort()).toEqual(['data/i18n/en.json', 'dist/assets/app.js', 'src/client/index.html'].sort());
  });
  it('is clean on a clean tree', () => {
    expect(scanTree(tree({ 'src/a.ts': 'const x = 1' }))).toEqual([]);
  });
});
