// M1-E5-S01 perf smoke @perf: draw calls / triangles (hard, PRD §6) and average frame time (reported, loose floor only).
// SwiftShader is software GL, not the mid-range Android target: 60 fps is an on-device check.
import { expect, test } from '@playwright/test';
import { CI_Q } from './ciQuality';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_CALLS = 100, MAX_TRIS = 150_000, FLOOR_FPS = 2; // floor only catches a hang
for (const players of [4, 10]) {
  test(`perf budgets, ${players} players @perf`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?play=bots&players=${players}&seed=1&motion=fast${CI_Q}`);
    await page.waitForFunction(() => (window as any).renderInfoMax?.calls > 20, null, { timeout: 30_000 });
    await page.waitForTimeout(3000); // let the deal and first plays animate
    const r = await page.evaluate(() => new Promise<{ ms: number; max: { calls: number; triangles: number } }>(done => {
      let n = 0; const t0 = performance.now();
      const tick = () => { n++; const dt = performance.now() - t0; if (dt >= 5000) done({ ms: dt / n, max: { ...(window as any).renderInfoMax } }); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }));
    const d = `${players}p: peak ${r.max.calls} calls, ${r.max.triangles} tris, avg frame ${r.ms.toFixed(1)} ms (${(1000 / r.ms).toFixed(1)} fps, SwiftShader)`;
    info.annotations.push({ type: 'perf', description: d });
    console.log(d);
    expect(r.max.calls).toBeLessThanOrEqual(MAX_CALLS);
    expect(r.max.triangles).toBeLessThanOrEqual(MAX_TRIS);
    expect(1000 / r.ms).toBeGreaterThan(FLOOR_FPS);
    expect(errors).toEqual([]);
  });
}
