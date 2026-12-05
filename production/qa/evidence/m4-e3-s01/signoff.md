# M4-E3-S01 sign-off: perf pass

Measured with `tools/perf-measure.mjs` (Chrome, Playwright, built `dist/` via vite preview), 10 bot players, `?play=bots&seed=7`, 20 s per run. Raw: `budget-table.md/.json`. Screenshots: `tier-low|medium|high.png`.

| PRD §6 budget | Target | Measured | Result |
|---|---|---|---|
| FPS | 60 | desktop 59.4-60; mobile-emulated (4x CPU, DPR 3, medium tier) 59.8 | PASS (emulated only) |
| Draw calls | <=100 | peak 70-73 (10 players) | PASS |
| Triangles | <=150k | peak 50-59.5k | PASS |
| GPU textures | <=64 MB | 78-83 texture objects; byte size not exposed by renderer.info | NOT MEASURED in MB (see below) |
| Boot JS | <=300 KB gz | 275 KB (was 312.7 by old method, 292.3 entry chain) | PASS |
| GC hitches | none | desktop: 1 long task (114 ms) on warung at start only, 0 elsewhere; mobile 4x: 1 long task 78-85 ms per run, frame max 67-83 ms | WATCH |

Tiers (desktop, ?quality=): low dpr 1, no shadows, particle cap 120; medium dpr 1.25, cap 300; high dpr 1.5, shadows on, cap 800 (verified via window.__perf and canvas width 1280/1600/1920). Mobile profile auto-picked medium. Post: the game has no post pass yet, so the flag is data only.

## Misses / caveats
- Runs of 20 s did not reach round end (phase still `playing`), so confetti at the win cue was not captured in these numbers; `confetti` column only means some particles were live. Re-run with `RUN_MS=120000` for a full round.
- The single long task per run (78-114 ms) is first-match setup (table/avatar build, worker spawn), not GC; there are no mid-play long tasks. Heap grew 50 -> 58 MB across arenas, no per-round growth test yet.
- GPU texture MB not measured: take it from Chrome's GPU memory (chrome://gpu / about:tracing) on the device. KTX2 sizes on disk (assets/m1, m4) are the upper bound proxy.
- Emulated CPU throttle is not a real Android GPU.
- Port 4795 was held by another process, so the preview ran on 4797 (`BASE=` env).

## Checklist: real mid-range Android
1. `pnpm build`, serve `dist/` over LAN HTTPS or deploy; open `?perf=1&play=bots&players=10&arena=<id>` in Chrome.
2. Remote-debug via chrome://inspect; run `RUN_MS=120000` equivalent: record Performance trace for one full round with confetti.
3. Read fps (rAF), `__perf.info`, `__perf.tier`; note device model, RAM, Chrome version.
4. Repeat with `?quality=low|medium|high`; record which tier holds 60 fps.
5. GPU memory: chrome://gpu or Perfetto; compare to 64 MB.
6. Long tasks / GC: Performance trace, look for >50 ms tasks or major GC mid-round.
