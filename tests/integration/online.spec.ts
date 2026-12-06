// M2-E5-S02 online e2e: real server (tsx, free port, fast bots) + two single-file clients. Both see the same events,
// A's socket drops and resumes (B sees the reconnecting badge, then none), the round ends with the online round-end panel.
// Driven through window.onlineDebug (state / act = the Space-key auto-move / drop / pause), the online twin of window.game.
import { expect, test, type Page } from '@playwright/test';
import { CI_Q } from './ciQuality';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'production/qa/evidence/m2-e5-s02';
let server: ChildProcess, port: number;
test.beforeAll(async () => {
  port = await new Promise<number>(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });
  server = spawn(resolve('src/server/node_modules/.bin/tsx'), ['main.ts'], { cwd: 'src/server', env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', BOT_DELAY_MS: '60', QUICK_MATCH_WAIT_MS: '3000' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((ok, bad) => { server.stdout!.on('data', d => String(d).includes('listening') && ok()); server.on('exit', c => bad(new Error(`server exited ${c}`))); setTimeout(() => bad(new Error('server start timeout')), 20_000); });
});
test.afterAll(() => { server?.kill('SIGTERM'); });

const url = (q = '') => `${pathToFileURL(resolve('dist-single/index.html')).href}?ws=ws://127.0.0.1:${port}&motion=fast${CI_Q}${q}`;
type S = { seq: number; me: number; current: number; top: number; counts: number[]; hand: number; phase: string };
const st = (p: Page) => p.evaluate(() => (window as unknown as { onlineDebug?: { state(): S | undefined } }).onlineDebug?.state());
const act = (p: Page) => p.evaluate(() => (window as unknown as { onlineDebug: { act(): void } }).onlineDebug.act());

for (const [orient, size] of Object.entries({ portrait: { width: 390, height: 844 }, landscape: { width: 1280, height: 720 } })) {
  test(`online table, reconnect, round end ${orient}`, async ({ browser }) => {
    test.setTimeout(240_000);
    const a = await browser.newContext({ viewport: size }), b = await browser.newContext({ viewport: size });
    const pa = await a.newPage(), pb = await b.newPage(), errors: string[] = [];
    for (const p of [pa, pb]) p.on('pageerror', e => errors.push(e.message));
    const shot = (p: Page, n: string) => p.screenshot({ path: `${OUT}/${orient}-${n}.png` });

    await pa.goto(url()); await pa.waitForSelector('.menu', { state: 'attached' });
    await pa.click('#menu-online');
    await pa.getByLabel('Nama panggilan').fill('Budi');
    await pa.getByRole('button', { name: 'Buat room' }).click();
    await pa.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(pa.locator('.lobby-code')).toHaveText(/^[A-Z0-9]{6}$/, { timeout: 15_000 }); // the room screen shows up before the code is filled in
    const code = (await pa.locator('.lobby-code').textContent())!;
    await pb.goto(url(`&room=${code}`)); await pb.waitForSelector('.menu', { state: 'attached' });
    await expect(pb.getByLabel('Kode room')).toBeVisible({ timeout: 30_000 }); // ?room= opens the join screen
    await pb.getByRole('button', { name: 'Kembali', exact: true }).click();
    await pb.getByLabel('Nama panggilan').fill('Sari');
    await pb.getByRole('button', { name: 'Gabung pakai kode' }).click();
    await pb.getByLabel('Kode room').fill(code);
    await pb.getByRole('button', { name: 'Gabung', exact: true }).click();
    await expect(pa.locator('.lobby-seat', { hasText: 'Sari' })).toBeVisible();
    for (let i = 0; i < 2; i++) { await pa.getByRole('button', { name: 'Tambah bot' }).click(); await expect(pa.locator('.lobby-seat')).toHaveCount(4); }
    await pa.getByRole('button', { name: 'Mulai main' }).click();

    // Both tables start; the HUD (shared with offline) is on screen.
    await expect(pa.locator('.hud-seat')).toHaveCount(3, { timeout: 30_000 });
    await expect(pb.locator('.hud-seat')).toHaveCount(3);
    await expect.poll(async () => (await st(pa))?.seq !== undefined && (await st(pb))?.seq !== undefined).toBe(true);
    await pa.waitForTimeout(1500);
    await shot(pa, '1-table');

    // A human plays: whoever's turn it is acts; both pages then agree on seq and discard top.
    await expect.poll(async () => { for (const p of [pa, pb]) { const s = await st(p); if (s && s.current === s.me && s.phase === 'playing') { await act(p); return true; } } return false; }, { timeout: 60_000 }).toBe(true);
    await expect.poll(async () => { const [x, y] = [await st(pa), await st(pb)]; return !!x && !!y && x.seq > 0 && x.seq === y.seq ? `${x.top}` === `${y.top}` : 'wait'; }, { timeout: 20_000 }).toBe(true);

    // Drop A's socket and hold it down: B shows the badge, A shows the banner.
    await pa.evaluate(() => { const d = (window as unknown as { onlineDebug: { pause: boolean; drop(): void } }).onlineDebug; d.pause = true; d.drop(); });
    await expect(pa.locator('.online-banner')).toBeVisible();
    await expect(pb.locator('.hud-seat-rc:not([hidden])')).toBeVisible({ timeout: 10_000 });
    await shot(pa, '2-reconnecting'); await shot(pb, '3-badge');
    await pa.evaluate(() => { (window as unknown as { onlineDebug: { pause: boolean } }).onlineDebug.pause = false; });
    await expect(pa.locator('.online-banner')).toBeHidden({ timeout: 15_000 });
    await expect(pb.locator('.hud-seat-rc:not([hidden])')).toHaveCount(0, { timeout: 10_000 });
    // Consistent after resume: same seq, and A's hand size is what B sees for A's seat.
    await expect.poll(async () => { const [x, y] = [await st(pa), await st(pb)]; return !!x && !!y && x.seq === y.seq && y.counts[x.me] === x.hand && x.top === y.top; }, { timeout: 20_000 }).toBe(true);

    // Play the round out; the round-end overlay appears (standings) and "ready" is wired via Next round.
    const end = pa.locator('.end-overlay');
    for (let i = 0; i < 4000 && !(await end.isVisible()); i++) {
      for (const p of [pa, pb]) { const s = await st(p); if (s && s.current === s.me && s.phase === 'playing') await act(p); }
      await pa.waitForTimeout(80);
    }
    await expect(end).toBeVisible();
    await expect(end.locator('tbody tr')).toHaveCount(4);
    await shot(pa, '4-round-end');
    await end.getByRole('button', { name: /Ronde berikutnya|Main lagi/ }).click();
    await expect(end.locator('.end-status')).toHaveText('Menunggu pemain lain...');
    expect(errors).toEqual([]);
    await a.close(); await b.close();
  });
}

// M2-E4-S01: one human queues for quick match, sees the queue status, and is backfilled with bots after the (shortened) wait.
test('quick match: queue status then bot backfill', async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), errors: string[] = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url()); await p.waitForSelector('.menu', { state: 'attached' });
  await p.click('#menu-online');
  await p.getByLabel('Nama panggilan').fill('Budi');
  await p.getByRole('button', { name: 'Main cepat' }).click();
  await p.getByRole('button', { name: 'Cari lawan' }).click();
  await expect(p.locator('.lobby-queue')).toContainText('antre');
  await p.screenshot({ path: 'production/qa/evidence/m2-e4-s01/quick-queue.png' });
  await expect(p.locator('.hud-seat')).toHaveCount(3, { timeout: 30_000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'production/qa/evidence/m2-e4-s01/quick-backfilled.png' });
  expect(errors).toEqual([]);
  await ctx.close();
});

// M2-E4-S02: a late joiner of a started room spectates (no hand, "Menonton"), emotes show on the players' page, spectator emote is a toast.
test('late joiner spectates and emotes', async ({ browser }) => {
  test.setTimeout(120_000);
  const OUT4 = 'production/qa/evidence/m2-e4-s02', size = { width: 390, height: 844 };
  const pages: Page[] = [], errors: string[] = [];
  for (let i = 0; i < 3; i++) { const p = await (await browser.newContext({ viewport: size })).newPage(); p.on('pageerror', e => errors.push(e.message)); pages.push(p); }
  const [pa, pb, ps] = pages as [Page, Page, Page];
  await pa.goto(url()); await pa.waitForSelector('.menu', { state: 'attached' });
  await pa.click('#menu-online');
  await pa.getByLabel('Nama panggilan').fill('Budi');
  await pa.getByRole('button', { name: 'Buat room' }).click();
  await pa.getByRole('button', { name: 'Buat', exact: true }).click();
  await expect(pa.locator('.lobby-code')).toHaveText(/^[A-Z0-9]{6}$/, { timeout: 15_000 });
  const code = (await pa.locator('.lobby-code').textContent())!;
  const join = async (p: Page, nick: string) => {
    await p.goto(url()); await p.waitForSelector('.menu', { state: 'attached' });
    await p.click('#menu-online');
    await p.getByLabel('Nama panggilan').fill(nick);
    await p.getByRole('button', { name: 'Gabung pakai kode' }).click();
    await p.getByLabel('Kode room').fill(code);
    await p.getByRole('button', { name: 'Gabung', exact: true }).click();
  };
  await join(pb, 'Sari');
  await expect(pa.locator('.lobby-seat', { hasText: 'Sari' })).toBeVisible();
  for (let i = 0; i < 2; i++) { await pa.getByRole('button', { name: 'Tambah bot' }).click(); await expect(pa.locator('.lobby-seat')).toHaveCount(4); }
  await pa.getByRole('button', { name: 'Mulai main' }).click();
  await expect(pa.locator('.hud-seat')).toHaveCount(3, { timeout: 30_000 });

  await join(ps, 'Penonton'); // the round is running: spectate
  await expect(ps.locator('.hud-seat')).toHaveCount(4, { timeout: 30_000 }); // every seat is an opponent plate
  await expect(ps.locator('.hud-status')).toHaveText('Menonton');
  await expect(ps.locator('.hud-dock')).toBeHidden();
  await pa.waitForTimeout(1500);

  // Players emote: bar open, then bubble near the sender's chip on the other page.
  await pa.locator('.emote-toggle').click();
  await expect(pa.locator('.emote-chip')).toHaveCount(12);
  await pa.screenshot({ path: `${OUT4}/emote-bar.png` });
  await pa.locator('.emote-chip[data-emote="gg"]').click();
  await expect(pb.locator('.emote-bubble')).toHaveText('GG');
  await expect(ps.locator('.emote-bubble')).toHaveText('GG');
  await pb.screenshot({ path: `${OUT4}/emote-bubble.png` });
  await ps.screenshot({ path: `${OUT4}/spectator.png` });

  // Spectator emotes: a toast on the player's page; muting the spectator hides the next one.
  await ps.locator('.emote-toggle').click();
  await ps.locator('.emote-chip[data-emote="wow"]').click();
  await expect(pa.locator('.emote-toast')).toContainText('Penonton');
  await expect(pa.locator('.emote-toast')).toBeHidden({ timeout: 6000 });
  await pb.locator('.hud-seat-mute').first().click();
  await expect(pb.locator('.hud-seat-mute[aria-pressed=true]')).toHaveCount(1);
  await pa.locator('.emote-toggle').click();
  await pa.locator('.emote-chip[data-emote="nice"]').click(); // pa is seat 0; pb mutes the first plate it shows
  expect(errors).toEqual([]);
});
