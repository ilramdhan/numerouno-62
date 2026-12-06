// Trademark guard (plan M4-E5-S01, risk R3): fails when the whole word "UNO" (case-sensitive) or "mattel" (any case)
// appears in a shipped text file. Scans src/, data/, assets/, index.html and the dist outputs.
// docs/, design/, research and tests are not scanned (tests assert this check, so they must name the words).
// Usage: node tools/check-legal.mjs [root]   (exit 1 on any hit)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Directories/files scanned, relative to the repo root. Missing ones (no build yet) are skipped. */
export const SCAN = ['src', 'data', 'assets', 'dist', 'dist-single', 'index.html'];
const SKIP_DIRS = new Set(['node_modules', '.git', '.vite']);
const FORBIDDEN = [{ name: 'UNO', re: /\bUNO\b/ }, { name: 'mattel', re: /mattel/i }];

/** True for a buffer that looks like text (no NUL byte in the first 8 KB): binaries (png, ktx2, glb, mp3) are skipped. */
export const isText = (buf) => !buf.subarray(0, 8192).includes(0);

/** Forbidden-word hits in `text` as `{ line, word }`. */
export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((l, i) => { for (const f of FORBIDDEN) if (f.re.test(l)) hits.push({ line: i + 1, word: f.name }); });
  return hits;
}

function* walk(p) {
  const s = statSync(p);
  if (s.isFile()) return yield p;
  for (const e of readdirSync(p)) if (!SKIP_DIRS.has(e)) yield* walk(join(p, e));
}

/** All hits under `root` as `{ file, line, word }`. */
export function scanTree(root, targets = SCAN) {
  const out = [];
  for (const t of targets) {
    const p = join(root, t);
    if (!existsSync(p)) continue;
    for (const f of walk(p)) {
      const buf = readFileSync(f);
      if (isText(buf)) for (const h of scanText(buf.toString('utf8'))) out.push({ file: relative(root, f), ...h });
    }
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? '.');
  const hits = scanTree(root);
  for (const h of hits) console.error(`${h.file}:${h.line}: forbidden word "${h.word}"`);
  if (hits.length) { console.error(`FAIL: ${hits.length} trademark hit(s) in shipped files`); process.exit(1); }
  console.log('OK: no "UNO"/"mattel" in shipped files');
}
