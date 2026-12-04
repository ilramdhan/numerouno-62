// Package boundaries for the pnpm workspace under src/*, checked by text, zero deps.
// The rules are ADR-001 (docs/architecture/adr-001-pnpm-workspaces.md): who may import
// whom, and what the environment-free packages (rules, bots, protocol) may not touch.
// Run: pnpm lint. Prints `file:line rule` for each violation and exits 1; exits 0 when clean.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');

// ADR-001 "May import" column. A package not listed here may import no @numerouno/* package.
const allowed = {
  rules: [],
  bots: ['rules'],
  protocol: ['rules'],
  client: ['rules', 'bots', 'protocol'],
  server: ['rules', 'bots', 'protocol'],
};
// Environment-free: no DOM, no Node built-ins (ADR-001 boundary rule 2).
const pure = new Set(['rules', 'bots', 'protocol']);
const builtins = new Set(builtinModules.flatMap(m => [m, m.replace(/^node:/, '')]));

/** Every .ts, .mts or .js file under dir, skipping node_modules. */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name === 'node_modules') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|mts|js)$/.test(name) ? [p] : [];
  });
}

const violations = [];
let files = 0;

for (const pkg of readdirSync(src).filter(n => statSync(join(src, n)).isDirectory())) {
  const pkgDir = join(src, pkg);
  const allow = allowed[pkg] ?? [];
  for (const file of walk(pkgDir)) {
    files++;
    const text = readFileSync(file, 'utf8');
    const where = (index) => `${relative(root, file).split(sep).join('/')}:${text.slice(0, index).split('\n').length}`;
    const report = (index, rule) => violations.push(`${where(index)} ${rule}`);

    // Import specifiers: import/export ... from, import '...', import(...), require(...).
    const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g;
    for (const m of text.matchAll(re)) {
      const spec = m[2];
      if (spec.startsWith('@numerouno/')) {
        const target = spec.slice('@numerouno/'.length);
        if (!allow.includes(target)) report(m.index, `import ${spec} not allowed from ${pkg}`);
      } else if (spec.startsWith('.')) {
        const target = resolve(dirname(file), spec);
        const inside = relative(pkgDir, target);
        const escapes = inside.startsWith('..') || isAbsolute(inside);
        // client may reach the repo-root data/ (game config) and assets/ (the asset pack, imported so
        // Vite hashes or inlines it); nothing else leaves the package.
        const under = (dir) => { const r = relative(join(root, dir), target); return r.split(sep)[0] !== '..' && !isAbsolute(r); };
        const dataOk = pkg === 'client' && (under('data') || under('assets'));
        if (escapes && !dataOk) report(m.index, `relative import leaves package: ${spec}`);
      } else if (pure.has(pkg)) {
        const bare = spec.replace(/^node:/, '').split('/')[0];
        if (spec.startsWith('node:') || builtins.has(bare)) report(m.index, `node built-in ${spec} in ${pkg}`);
        else if (pkg === 'rules') report(m.index, `third-party import ${spec} in rules`);
      }
    }

    if (pure.has(pkg)) {
      const lines = text.split('\n');
      let offset = 0;
      for (const line of lines) {
        const t = line.trimStart();
        // Comment lines may name these words; only code counts.
        if (!t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*')) {
          for (const [rx, rule] of [
            [/\bwindow\./, 'DOM global window. in ' + pkg],
            [/\bdocument\./, 'DOM global document. in ' + pkg],
          ]) {
            const m = rx.exec(line);
            if (m) report(offset + m.index, rule);
          }
          if (pkg === 'rules') {
            for (const [rx, rule] of [
              [/\bDate\.now\b/, 'Date.now in rules (use the injected clock)'],
              [/\bnew Date\b/, 'new Date in rules (use the injected clock)'],
              [/\bMath\.random\b/, 'Math.random in rules (use the seeded rng)'],
            ]) {
              const m = rx.exec(line);
              if (m) report(offset + m.index, rule);
            }
          }
        }
        offset += line.length + 1;
      }
    }
  }
}

if (violations.length) {
  console.log(violations.join('\n'));
  process.exit(1);
}
console.log(`boundaries ok (${files} files)`);
