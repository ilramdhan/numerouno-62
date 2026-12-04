// Bundle budget (PRD §6, plan M1-E5-S01): JS loaded at boot <= 300 KB gzipped.
// "Main bundle" = the entry chunk(s) index.html loads (the offline worker is inlined into it via ?worker&inline,
// so it is counted). Also reported, and gated: the Basis transcoder JS that KTX2 loading fetches at boot.
// Lazy arena/asset files (glb, ktx2, wasm) are not JS and are excluded. Run after `pnpm build`.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const BUDGET_KB = 300; // ponytail: single constant; move to project.yaml if budgets multiply
const dir = 'dist/assets/';
const html = readFileSync('dist/index.html', 'utf8');
const entries = [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.js)"/g)].map(m => m[1]);
const gz = f => gzipSync(readFileSync(dir + f), { level: 9 }).length;
const sum = fs => fs.reduce((a, f) => a + gz(f), 0);
const boot = readdirSync(dir).filter(f => f.endsWith('.js')); // entry + basis transcoder (+ any other JS)
if (!entries.length) { console.error('no entry chunk found in dist/index.html'); process.exit(1); }
const kb = n => (n / 1024).toFixed(1);
console.log(`main entry (incl. inlined worker): ${kb(sum(entries))} KB gz [${entries.join(', ')}]`);
console.log(`all boot JS (entry + basis transcoder): ${kb(sum(boot))} KB gz [${boot.length} files]`);
const total = sum(boot);
if (total > BUDGET_KB * 1024) { console.error(`FAIL: ${kb(total)} KB gz > ${BUDGET_KB} KB`); process.exit(1); }
console.log(`OK: within ${BUDGET_KB} KB gz`);
