// M4-E3-S03 load-time measurement. Usage: node tools/load-measure.mjs [outDir] [label]  (needs `pnpm build` + `vite preview --port 4799`)
// Cold cache, CPU 4x, DPR 3 phone viewport; network = Lighthouse Slow 4G and Fast 4G. Menu interactive = first mode card visible in the DOM + enabled.
import { chromium } from '/Users/ilhamramadhan/WebstormProjects/uno-no-mercy/node_modules/@playwright/test/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2] ?? 'production/qa/evidence/m4-e3-s03', LABEL = process.argv[3] ?? 'run', BASE = process.env.BASE ?? 'http://localhost:4799/';
mkdirSync(OUT, { recursive: true });
const NET = { slow4g: { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }, fast4g: { latency: 40, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 } };
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal'] });
const res = {};
for (const [name, net] of Object.entries(NET)) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const reqs = new Map(); let t0 = 0;
  cdp.on('Network.requestWillBeSent', e => { if (!reqs.has(e.requestId)) reqs.set(e.requestId, { url: e.request.url.replace(BASE, ''), t: Date.now() - t0, sw: false }); });
  cdp.on('Network.loadingFinished', e => { const r = reqs.get(e.requestId); if (r) { r.bytes = e.encodedDataLength; r.done = Date.now() - t0; } });
  cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) r.fromSW = e.response.fromServiceWorker; });
  t0 = Date.now(); await page.goto(BASE, { waitUntil: 'commit' });
  await page.waitForFunction(() => { const b = document.querySelector('.menu-card[data-mode]'); return b && !b.closest('[hidden]') && !b.disabled && b.getBoundingClientRect().width > 0; }, null, { timeout: 120000, polling: 50 });
  const tInteractive = Date.now() - t0;
  await page.screenshot({ path: `${OUT}/menu-${LABEL}-${name}.png` });
  const before = [...reqs.values()].filter(r => r.t <= tInteractive);
  const sum = a => a.reduce((s, r) => s + (r.bytes ?? 0), 0);
  const swCompete = before.filter(r => /sw\.js|manifest/.test(r.url)).length;
  const row = { net: name, interactiveMs: tInteractive, requestsBefore: before.length, bytesBeforeKB: +(sum(before.filter(r => r.done && r.done <= tInteractive)) / 1024).toFixed(0),
    byKind: {}, list: before.map(r => ({ url: r.url, kb: +((r.bytes ?? 0) / 1024).toFixed(1), start: r.t, done: r.done })), swFetches: swCompete };
  for (const r of before) { const k = r.url.split('?')[0].split('.').pop(); row.byKind[k] = +(((row.byKind[k] ?? 0) * 1024 + (r.bytes ?? 0)) / 1024).toFixed(0); }
  // Join: Main (first mode card) -> Start -> table rendered (cards layer present: window.renderInfo.calls > 0 after start)
  if (name === 'fast4g') {
    const tj = Date.now();
    await page.click('.menu-card[data-mode]'); const start = page.locator(".menu-primary").first();
    try { await start.click({ timeout: 3000 }); await page.waitForFunction(() => { const h = document.querySelector('.hud'); return h && !h.hidden; }, null, { timeout: 60000 }); row.joinToTableMs = Date.now() - tj; } catch (e) { row.joinToTableMs = null; row.joinNote = String(e).slice(0, 120); }
  }
  res[name] = row; console.log(name, row.interactiveMs, 'ms', row.requestsBefore, 'req', row.bytesBeforeKB, 'KB', row.byKind, row.joinToTableMs ?? ''); await ctx.close();
}
writeFileSync(`${OUT}/load-${LABEL}.json`, JSON.stringify({ label: LABEL, at: new Date().toISOString(), res }, null, 2));
await browser.close();
