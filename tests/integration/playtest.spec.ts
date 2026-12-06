// M1-E5-S02 structured playtest (Integration, BLOCKING): per-mode screenshots, unplayable-card feedback latency (<0.5 s),
// and an elimination capture. Screenshots are retained in production/qa/evidence/m1-e5-s02/. Bot-vs-bot numbers: tests/unit/playtest/sim.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { CI_Q } from './ciQuality';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'production/qa/evidence/m1-e5-s02';
const URL = (q: string) => `${pathToFileURL(resolve('dist-single/index.html')).href}?${q}`;
const FEEDBACK_BUDGET_MS = 500;

for (const mode of ['normal', 'noMercy', 'expansion', 'allWild', 'custom']) {
  test(`${mode}: starts a 4-player table and shows the HUD @playtest`, async ({ page }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(URL(`menu=modes&seed=1&motion=fast${CI_Q}`));
    await page.locator(`.menu-card[data-mode="${mode}"]`).click();
    await page.locator('.menu-btn.menu-primary:visible').click(); // Custom opens its editor first; its Start sits there with the defaults
    await expect(page.locator('.hud-status')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.hud-seats')).toContainText(/\d/);
    await page.waitForTimeout(4000); // the deal
    await page.screenshot({ path: `${OUT}/${mode}.png` });
    expect(errors).toEqual([]);
  });
}

/** Opens the offline match as a human (manual start, no auto-play) and waits until a card is on screen. */
async function humanTable(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL(`play=offline&seed=1&motion=fast${CI_Q}`));
  await expect(page.locator('.hud-card').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.hud-status')).toHaveText('Giliranmu', { timeout: 30_000 });
}

// The unplayable card is an aria-disabled button (src/client/hud/hand.ts): the click must shake it and show a reason.
test('clicking an unplayable card gives visible feedback within 500 ms @playtest', async ({ page }) => {
  test.setTimeout(60_000);
  await humanTable(page);
  const card = page.locator('.hud-card[aria-disabled=true]').first();
  if (!(await card.count())) test.skip(true, 'every card is playable on this seed');
  const box = (await card.boundingBox())!;
  // Control: the same window with no click. Feedback = a mutation that the idle table does not produce on its own.
  const watch = (ms: number) => page.evaluate(ms => new Promise<string[]>(done => {
    const seen: string[] = [], t0 = performance.now();
    const mo = new MutationObserver(list => { for (const m of list) seen.push(`${(performance.now() - t0).toFixed(0)}ms ${m.type} ${(m.target as HTMLElement).className || (m.target.parentElement?.className ?? '')}`); });
    mo.observe(document.querySelector('.hud')!, { subtree: true, childList: true, attributes: true, characterData: true });
    setTimeout(() => { mo.disconnect(); done(seen); }, ms);
  }), ms);
  const idle = await watch(FEEDBACK_BUDGET_MS + 300);
  const clickWatch = watch(FEEDBACK_BUDGET_MS + 300);
  await page.waitForTimeout(50); // let the observer attach before the click
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const after = await clickWatch;
  console.log(`idle mutations: ${idle.length}; with click: ${after.length}; sample: ${after.slice(0, 3).join(' | ')}`);
  // The idle HUD mutates every frame, so only mutations on the feedback elements count; the idle window must have none.
  const fb = (l: string[]) => l.filter(x => /hud-hint|shake/.test(x));
  expect(fb(idle), 'idle table must not produce feedback').toHaveLength(0);
  const ms = fb(after).length ? Number(fb(after)[0]!.split('ms')[0]) : null;
  console.log(`unplayable-card feedback: ${ms === null ? 'none within 800 ms' : `${ms} ms`}`);
  await page.screenshot({ path: `${OUT}/unplayable-click.png` });
  await page.screenshot({ path: 'production/qa/evidence/m1-e5-s03/feedback-landscape.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300); // let the HUD relayout before re-triggering the hint
  await page.locator('.hud-card[aria-disabled=true]').first().click({ force: true });
  await page.screenshot({ path: 'production/qa/evidence/m1-e5-s03/feedback-portrait.png' });
  expect(ms, 'no visible feedback').not.toBeNull();
  expect(ms!).toBeLessThan(FEEDBACK_BUDGET_MS);
});

// The capture goes through the menu (?seed= works there) and the test plays the human seat by DOM clicks.
test('a No Mercy round reaches an elimination and the nameplate reads "Keluar" @playtest', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const seed of [11, 20, 16, 3, 2]) { // a host-level probe found an early elimination on each
    await page.goto(URL(`menu=modes&seed=${seed}&motion=fast${CI_Q}`));
    await page.locator('.menu-card[data-mode="noMercy"]').click();
    await page.locator('.menu-btn.menu-primary:visible').click();
    const out = page.locator('.hud-seats .hud-seat.out'), win = page.locator('.hud-win');
    const picker = page.locator('.hud-picker'), ampun = page.locator('.hud-ampun:not(:disabled)');
    const playable = page.locator('.hud-card.playable:not(:disabled)'), draw = page.locator('.hud-draw:not(:disabled)'), pass = page.locator('.hud-pass:not(:disabled):not([hidden])');
    const click = async (l: ReturnType<Page['locator']>) => { try { await l.click({ timeout: 3000 }); } catch { /* HUD locked between check and click */ } };
    const end = Date.now() + 45_000;
    while (Date.now() < end && !(await out.count()) && !(await win.isVisible())) {
      if (await picker.isVisible()) await click(picker.locator('.hud-pick:not(.hud-cancel)').first());
      else if (await ampun.count()) await click(ampun);
      else if (await playable.count()) { const id = await playable.first().getAttribute('data-card'); await click(playable.first()); await click(page.locator(`.hud-card[data-card="${id}"]`)); } // select, then play (M4-FX-03)
      else if (await draw.count()) await click(draw);
      else if (await pass.count()) await click(pass);
      else await page.waitForTimeout(50);
    }
    if (await out.count()) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/elimination.png` });
      const tag = await out.first().locator('.hud-seat-tag').textContent();
      console.log(`elimination at seed ${seed}: tag="${tag}"`);
      expect(tag).toBe('Keluar');
      return;
    }
  }
  throw new Error('no elimination on seeds 11,20,16,3,2');
});
