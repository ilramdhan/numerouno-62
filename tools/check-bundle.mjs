// Bundle budget (PRD §6, plan M1-E5-S01 / M4-E3-S01): JS loaded at BOOT <= 300 KB gzipped.
// BOOT = the entry chunk + its static imports (walked from dist/.vite/manifest.json) + the Basis transcoder JS
// that KTX2 loading fetches at boot. Dynamic-import chunks are LAZY: listed, not gated. Run after `pnpm build`.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const BUDGET_KB = 300; // ponytail: single constant; move to project.yaml if budgets multiply
const m = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const gz = f => gzipSync(readFileSync('dist/' + f), { level: 9 }).length;
const boot = new Set(), walk = k => { if (boot.has(m[k].file)) return; boot.add(m[k].file); (m[k].imports ?? []).forEach(walk); };
walk(Object.keys(m).find(k => m[k].isEntry));
const all = readdirSync('dist/assets').filter(f => f.endsWith('.js')).map(f => 'assets/' + f);
for (const f of all) if (/basis_transcoder/.test(f)) boot.add(f);
const kb = n => (n / 1024).toFixed(1), row = f => `  ${kb(gz(f)).padStart(7)} KB  ${f}`;
const sum = fs => fs.reduce((a, f) => a + gz(f), 0), lazy = all.filter(f => !boot.has(f));
console.log('BOOT:'); [...boot].forEach(f => console.log(row(f)));
console.log('LAZY:'); lazy.forEach(f => console.log(row(f)));
console.log(`boot ${kb(sum([...boot]))} KB gz | lazy total ${kb(sum(lazy))} KB gz`);
if (sum([...boot]) > BUDGET_KB * 1024) { console.error(`FAIL: boot ${kb(sum([...boot]))} KB gz > ${BUDGET_KB} KB`); process.exit(1); }
console.log(`OK: boot within ${BUDGET_KB} KB gz`);
