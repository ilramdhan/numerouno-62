// M2-E5-S01 lobby e2e: the real server (tsx, free port) + the single-file client with ?ws=. A creates, B joins by code.
import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'production/qa/evidence/m2-e5-s01';
const SIZES = { portrait: { width: 390, height: 844 }, landscape: { width: 1280, height: 720 } } as const;
let server: ChildProcess, port: number;

test.beforeAll(async () => {
  port = await new Promise<number>(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });
  server = spawn(resolve('src/server/node_modules/.bin/tsx'), ['main.ts'], { cwd: 'src/server', env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((ok, bad) => { server.stdout!.on('data', d => String(d).includes('listening') && ok()); server.on('exit', c => bad(new Error(`server exited ${c}`))); setTimeout(() => bad(new Error('server start timeout')), 20_000); });
});
test.afterAll(() => { server?.kill('SIGTERM'); });

const url = (q = '') => `${pathToFileURL(resolve('dist-single/index.html')).href}?ws=ws://127.0.0.1:${port}&manual=1${q}`;
async function open(page: Page, q = '') { await page.goto(url(q)); await page.waitForSelector('.menu', { state: 'attached' }); }
const vis = (page: Page, s: string) => page.locator(`.menu-lobby [data-screen=${s}]`);

for (const [orient, size] of Object.entries(SIZES)) {
  test(`lobby flow ${orient}`, async ({ browser }) => {
    test.setTimeout(90_000);
    const a = await browser.newContext({ viewport: size }), b = await browser.newContext({ viewport: size });
    const pa = await a.newPage(), pb = await b.newPage(), errors: string[] = [];
    for (const p of [pa, pb]) p.on('pageerror', e => errors.push(e.message));
    const shot = (p: Page, n: string) => p.screenshot({ path: `${OUT}/${orient}-${n}.png` });

    await open(pa);
    await pa.click('#menu-online');
    await expect(vis(pa, 'entry')).toBeVisible();
    await pa.getByLabel('Nama panggilan').fill('Budi');
    await shot(pa, '1-entry');
    await pa.getByRole('button', { name: 'Buat room' }).click();
    await expect(vis(pa, 'create')).toBeVisible();
    await shot(pa, '2-create');
    await pa.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(vis(pa, 'room')).toBeVisible();
    const code = (await pa.locator('.lobby-code').textContent())!;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    await expect(pa.locator('.lobby-invite')).toHaveValue(`http://127.0.0.1:${port}/r/${code}`);

    // B arrives through the invite door (?room=) and joins; the join screen is prefilled.
    await open(pb, `&room=${code}`);
    await expect(vis(pb, 'join')).toBeVisible();
    await expect(pb.getByLabel('Kode room')).toHaveValue(code);
    await shot(pb, '3-join');
    // The nick field belongs to the entry screen; go there, set it, come back.
    await pb.getByRole('button', { name: 'Kembali' }).click();
    await pb.getByLabel('Nama panggilan').fill('Sari');
    await pb.getByRole('button', { name: 'Gabung pakai kode' }).click();
    await pb.getByLabel('Kode room').fill(code.toLowerCase());
    const t0 = Date.now();
    await pb.getByRole('button', { name: 'Gabung', exact: true }).click();
    await expect(pa.locator('.lobby-seat', { hasText: 'Sari' })).toBeVisible({ timeout: 2000 });
    const ms = Date.now() - t0;
    console.log(`join latency (B click -> in A's seat list): ${ms} ms`);
    expect(ms).toBeLessThanOrEqual(2000);
    await expect(vis(pb, 'room')).toBeVisible();

    // Host: add a bot, then guest sees it; host view and guest view shots.
    await pa.locator('.lobby-host select').selectOption('lihai');
    await pa.getByRole('button', { name: 'Tambah bot' }).click();
    await expect(pb.locator('.lobby-seat', { hasText: 'Bot Lihai' })).toBeVisible();
    await expect(pb.locator('.lobby-host')).toBeHidden();
    await shot(pa, '4-lobby-host'); await shot(pb, '5-lobby-guest');

    // Transfer host to B, back-and-forth not needed: B becomes host (panel appears), A loses it.
    await pa.getByRole('button', { name: 'Jadikan host Sari' }).click();
    await expect(pb.locator('.lobby-host')).toBeVisible();
    await expect(pa.locator('.lobby-host')).toBeHidden();
    // New host kicks the old one: A is sent to entry with the kicked message.
    await pb.getByRole('button', { name: 'Keluarkan Budi' }).click();
    await expect(pa.locator('.lobby-error')).toHaveText('Kamu dikeluarkan oleh host.');
    await expect(vis(pa, 'entry')).toBeVisible();
    await shot(pa, '6-error-kicked');

    // Error state: unknown code.
    await pa.getByRole('button', { name: 'Gabung pakai kode' }).click();
    await pa.getByLabel('Kode room').fill('ZZZZZZ');
    await pa.getByRole('button', { name: 'Gabung', exact: true }).click();
    await expect(pa.locator('.lobby-error')).toHaveText('Room tidak ditemukan. Cek kodenya.');
    await shot(pa, '7-error-notfound');
    expect(errors).toEqual([]);
    await a.close(); await b.close();
  });
}
