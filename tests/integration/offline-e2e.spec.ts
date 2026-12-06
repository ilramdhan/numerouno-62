// M1-E4-S06 (Integration, BLOCKING): an offline match against bots, played as a user through the DOM only.
// Boot -> menu within the 5 s budget, pick No Mercy, Main, play a card, play on until the round ends.
// window.game is never used; actions are real Playwright clicks. ?seed= fixes the deal, ?motion=fast keeps tweens short.
// Screenshots are retained in production/qa/evidence/m1-e4-s06/.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { CI_Q } from './ciQuality';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'production/qa/evidence/m1-e4-s06';
const BOOT_BUDGET_MS = 5000;
const MAX_CLICKS = 600;
const SEED = Number(process.env.E2E_SEED) || 1;

/** Clicks if the control is still enabled; the HUD may lock between the check and the click (a bot moved). */
async function tryClick(l: Locator): Promise<boolean> {
  try { await l.click({ timeout: 5000 }); return true; } catch { return false; }
}

/** Where the loop stands, for failure messages. */
async function where(page: Page): Promise<string> {
  return page.evaluate(() => {
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const hand = [...document.querySelectorAll<HTMLButtonElement>('.hud-card')].map(b => `${b.getAttribute('aria-label')}${b.disabled ? '' : '!'}`);
    return `status="${q('.hud-status')?.textContent}" picker=${!q('.hud-picker')?.hidden} draw=${!(q('.hud-draw') as HTMLButtonElement | null)?.disabled} ampun=${q('.hud-ampun')?.dataset.state} hand=[${hand.join(' ')}]`;
  });
}

test('offline match vs bots: boot to menu, start, play a card, finish the round @e2e', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  // CSS only: stops the AMPUN button's endless breathe animation, which Playwright's "stable" check can wait on.
  // Game pacing still comes from ?motion=fast (the address wins over the device preference).
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // 1. Boot -> menu mode cards visible, measured from navigation start in the page's own clock.
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?seed=${SEED}&motion=fast${CI_Q}`);
  const noMercy = page.locator('.menu-card[data-mode="noMercy"]');
  await expect(noMercy).toBeVisible({ timeout: BOOT_BUDGET_MS * 2 });
  const bootMs = Math.round(await page.evaluate(() => performance.now()));
  info.annotations.push({ type: 'boot-to-menu-ms', description: String(bootMs) });
  console.log(`boot -> menu: ${bootMs} ms (budget ${BOOT_BUDGET_MS})`);
  expect(bootMs, 'boot -> menu over budget').toBeLessThanOrEqual(BOOT_BUDGET_MS);
  await page.screenshot({ path: `${OUT}/01-menu.png` });

  // 2. No Mercy (4 players: the default setting), Main -> HUD.
  await noMercy.click();
  await expect(noMercy).toHaveAttribute('aria-checked', 'true');
  await page.locator('.menu-modes button.menu-primary').click();
  await expect(page.locator('.menu')).toBeHidden();
  const status = page.locator('.hud-status');
  await expect(status).toBeVisible({ timeout: 30_000 });
  const t0 = Date.now();

  const picker = page.locator('.hud-picker'), ampun = page.locator('.hud-ampun:not(:disabled)');
  const playable = page.locator('.hud-card.playable:not(:disabled)'), draw = page.locator('.hud-draw:not(:disabled)'), pass = page.locator('.hud-pass:not(:disabled):not([hidden])');
  const win = page.locator('.hud-win');
  let clicks = 0, cardsPlayed = 0, idleSince = Date.now();

  // 3-4. Act whenever the HUD offers something: picker, AMPUN (call or catch), a playable card, Ambil, Lewati.
  while (!(await win.isVisible())) {
    expect(clicks, `max-click guard hit: ${await where(page)}`).toBeLessThan(MAX_CLICKS);
    expect(Date.now() - idleSince, `no HUD action offered for 60 s: ${await where(page)}`).toBeLessThan(60_000);
    let acted = false;
    if (await picker.isVisible()) acted = await tryClick(picker.locator('.hud-pick:not(.hud-cancel)').first());
    else if (await ampun.count()) acted = await tryClick(ampun);
    else if (await playable.count()) {
      const card = playable.first(), id = await card.getAttribute('data-card'), label = await card.getAttribute('aria-label'), plates = await page.locator('.hud-seats').textContent();
      // M4-FX-03: the first tap selects (card lifts), the second plays it.
      acted = await tryClick(card) && await tryClick(page.locator(`.hud-card[data-card="${id}"]`));
      if (acted && !(await picker.isVisible())) { // a plain card is sent at once; a wild opens the picker first
        if (cardsPlayed++ === 0) { console.log(`first card: ${label} (${await where(page)})`); await firstPlay(page, id!, plates!); }
      }
    } else if (await draw.count()) acted = await tryClick(draw);
    else if (await pass.count()) acted = await tryClick(pass);
    if (acted) { clicks++; idleSince = Date.now(); } else await page.waitForTimeout(50);
  }

  const roundMs = Date.now() - t0;
  await expect(status).toHaveText('Ronde selesai');
  info.annotations.push({ type: 'round', description: `${clicks} clicks, ${cardsPlayed} cards played, ${roundMs} ms` });
  console.log(`round over: ${clicks} clicks, ${cardsPlayed} cards played, ${roundMs} ms; ${await win.textContent()}`);
  await page.screenshot({ path: `${OUT}/03-round-end.png` });
  expect(errors).toEqual([]);
});

/** The first card played: it leaves the hand and the bots take their turns (both read from the DOM), then a screenshot. */
async function firstPlay(page: Page, id: string, plates: string): Promise<void> {
  await expect(page.locator(`.hud-card[data-card="${id}"]`), `played card ${id} still in hand`).toHaveCount(0, { timeout: 15_000 });
  // The turn moved on: the host runs every bot turn in one reply and the HUD shows the snapshot only after the
  // tweens, so the status may go straight back to "Giliranmu"; the opponents' nameplates (counts) show the bots acted.
  await expect(page.locator('.hud-seats'), 'no bot acted after the first play').not.toHaveText(plates, { timeout: 15_000 });
  await page.screenshot({ path: `${OUT}/02-first-card-played.png` });
}
