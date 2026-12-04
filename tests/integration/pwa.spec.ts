// M1-E4-S07: dist/ served over http is installable and plays a full offline match with the network cut.
import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const DIST = resolve('dist');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const preset = JSON.parse(readFileSync('data/config/modes/noMercy.json', 'utf8'));
let server: Server, base = '';

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const file = join(DIST, path.endsWith('/') ? 'index.html' : path);
    if (!file.startsWith(DIST) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
});
test.afterAll(() => { server.close(); });

test('dist is installable and plays a full match offline', async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}?manual=1`);

  // installable: linked manifest with the required fields, reachable icons
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const man = await (await page.request.get(new URL(href!, base).href)).json();
  expect(man).toMatchObject({ name: 'NumeroUno +62', id: './', start_url: './', scope: './', display: 'standalone' });
  expect(man.short_name).toBeTruthy();
  expect(man.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
  expect(man.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
  expect(man.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
  for (const i of man.icons) expect((await page.request.get(new URL(i.src, base).href)).status()).toBe(200);

  // SW installed and controlling; then the network goes away
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // first load is not controlled; the reload is
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await context.setOffline(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');

  const result = await page.evaluate(async ({ config, max }) => {
    const off = window.game!.offline!;
    let m = await off.start(config, ['human', 'santai', 'lihai', 'kejam'], 0), intents = 0;
    if (m.type !== 'update') return { error: m.message };
    while (m.type === 'update' && m.view.phase === 'playing' && intents++ < max) m = await off.intent(m.view.legal[0]!);
    off.stop();
    return m.type === 'update' ? { phase: m.view.phase } : { error: m.message };
  }, { config: { ...preset, players: 4 }, max: 2000 });
  expect(result).toEqual({ phase: 'roundOver' });
  await page.screenshot({ path: process.env.PWA_SHOT ?? test.info().outputPath('offline.png') });
  expect(errors).toEqual([]);
});
