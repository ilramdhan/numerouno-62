// M1-E3-S04: the single-file build, opened from disk, plays a full round through the real Web Worker.
// The test is the human seat: it plays the first legal action from each view until roundOver.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const preset = JSON.parse(readFileSync('data/config/modes/noMercy.json', 'utf8'));
const MAX_INTENTS = 2000;

test('a human seat plays a full round against santai, lihai and kejam through the worker', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');

  const result = await page.evaluate(async ({ config, max }) => {
    const off = window.game!.offline!;
    let m = await off.start(config, ['human', 'santai', 'lihai', 'kejam'], 0), intents = 0, rejected = 0;
    if (m.type !== 'update') return { error: m.message };
    rejected += (await off.intent({ type: 'draw', player: 1 })).type === 'error' ? 1 : 0; // a bot's seat
    while (m.type === 'update' && m.view.phase === 'playing' && intents++ < max) m = await off.intent(m.view.legal[0]!);
    off.stop();
    return m.type === 'update' ? { phase: m.view.phase, winner: m.view.winner, intents, rejected } : { error: m.message };
  }, { config: { ...preset, players: 4 }, max: MAX_INTENTS });

  expect(result).toMatchObject({ phase: 'roundOver', rejected: 1 });
  expect(errors).toEqual([]);
});
