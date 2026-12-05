// M4-E3-S01 PRD §6 budget measurement. Usage: node tools/perf-measure.mjs [outDir]  (needs `pnpm build` + `vite preview --port 4795` running)
// Per arena x profile (desktop, mobile = 4x CPU throttle + DPR 3 phone viewport) plays 10 bots through a full round (?play=bots),
// samples rAF frame times, renderer.info (window.__perf, ?perf=1), JS heap and long tasks (GC-hitch proxy). Then per tier: screenshots + switch checks.
import { chromium } from '/Users/ilhamramadhan/WebstormProjects/uno-no-mercy/node_modules/@playwright/test/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2] ?? 'production/qa/evidence/m4-e3-s01', BASE = process.env.BASE ?? 'http://localhost:4795/', ARENAS = ['warung', 'pasarmalam', 'rooftop', 'posronda'];
const RUN_MS = Number(process.env.RUN_MS ?? 45000);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-precise-memory-info', '--use-angle=metal'] });
const P = { desktop: { viewport: { width: 1280, height: 720 }, dpr: 2, cpu: 1 }, mobile: { viewport: { width: 412, height: 915 }, dpr: 3, cpu: 4, mobileUa: true } };
const pct = (a, p) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;

async function open(prof, qs) {
  const p = P[prof], ctx = await browser.newContext({ viewport: p.viewport, deviceScaleFactor: p.dpr, isMobile: !!p.mobileUa, hasTouch: !!p.mobileUa });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
  await page.addInitScript(() => { window.__lt = []; window.__ft = [];
    new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] });
    let last = 0; const f = t => { if (last) window.__ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`${BASE}?perf=1&${qs}`);
  await page.waitForFunction(() => window.__perf && window.arenaState && !window.arenaState.loading, null, { timeout: 60000 });
  return { page, ctx, errs };
}

const rows = [];
for (const prof of Object.keys(P)) for (const arena of ARENAS) {
  const { page, ctx, errs } = await open(prof, `arena=${arena}&play=bots&players=10&seed=7`);
  await page.waitForTimeout(1500); await page.evaluate(() => { window.__ft.length = 0; window.__lt.length = 0; window.__peak = { calls: 0, triangles: 0, textures: 0, heap: 0 }; });
  const t0 = Date.now(); let confetti = false;
  while (Date.now() - t0 < RUN_MS) {
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => { const i = window.__perf.info, k = window.__peak;
      k.calls = Math.max(k.calls, window.renderInfo.calls); k.triangles = Math.max(k.triangles, window.renderInfo.triangles); k.textures = Math.max(k.textures, i.textures); k.heap = Math.max(k.heap, performance.memory?.usedJSHeapSize ?? 0);
      return { stats: window.vfxStats?.(), phase: window.__perf.phase }; });
    if (s.stats && JSON.stringify(s.stats).match(/[1-9]/)) confetti = true;
    if (s.phase && s.phase !== 'playing') { await page.waitForTimeout(3000); break; } // round over: let the confetti play
  }
  const r = await page.evaluate(() => ({ ft: window.__ft, lt: window.__lt, peak: window.__peak, phase: window.__perf.phase, tier: window.__perf.tier }));
  const avg = r.ft.reduce((a, b) => a + b, 0) / Math.max(1, r.ft.length);
  const row = { prof, arena, tier: r.tier, phase: r.phase, confetti, frames: r.ft.length, fps: +(1000 / avg).toFixed(1), p95ms: +pct(r.ft, 0.95).toFixed(1), p99ms: +pct(r.ft, 0.99).toFixed(1), maxMs: +Math.max(0, ...r.ft).toFixed(1),
    calls: r.peak.calls, tris: r.peak.triangles, textures: r.peak.textures, heapMB: +(r.peak.heap / 2 ** 20).toFixed(1), longTasks: r.lt.length, longTaskMaxMs: +Math.max(0, ...r.lt).toFixed(0), errs: errs.length };
  console.log(JSON.stringify(row)); rows.push(row); await ctx.close();
}

const tiers = [];
for (const tier of ['low', 'medium', 'high']) {
  const { page, ctx } = await open('desktop', `quality=${tier}&arena=warung&play=bots&players=6&seed=7`);
  await page.waitForTimeout(3000);
  const t = await page.evaluate(() => ({ tier: window.__perf.tier, quality: window.__perf.quality, dpr: window.__perf.dpr, shadows: window.__perf.shadows, calls: window.renderInfo.calls, cap: window.__perf.vfxCap, canvasW: document.querySelector('canvas').width }));
  await page.screenshot({ path: `${OUT}/tier-${tier}.png` }); console.log(JSON.stringify(t)); tiers.push(t); await ctx.close();
}
writeFileSync(`${OUT}/budget-table.json`, JSON.stringify({ rows, tiers, runMs: RUN_MS, at: new Date().toISOString() }, null, 2));
const md = ['| profile | arena | tier | fps | p95 ms | p99 ms | max ms | calls | tris | tex | heap MB | long tasks (max ms) | confetti | round end |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(r => `| ${r.prof} | ${r.arena} | ${r.tier} | ${r.fps} | ${r.p95ms} | ${r.p99ms} | ${r.maxMs} | ${r.calls} | ${r.tris} | ${r.textures} | ${r.heapMB} | ${r.longTasks} (${r.longTaskMaxMs}) | ${r.confetti} | ${r.phase} |`)];
writeFileSync(`${OUT}/budget-table.md`, md.join('\n') + '\n'); console.log(md.join('\n'));
await browser.close();
