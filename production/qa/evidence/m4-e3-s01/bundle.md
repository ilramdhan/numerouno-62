# Bundle before / after (gzip KB, level 9)

Before: check-bundle summed every .js in dist/assets = 312.7 KB (FAIL vs 300). Entry chain: index 229.7 (raw 821 KB) + vfxConfig 65.3 + i18n 8.5 = 292.3; basis transcoder 14.7 (boot); lazy audio 3.1, vfx 2.7 were wrongly counted.

After (`node tools/check-bundle.mjs`, boot walked from dist/.vite/manifest.json):
BOOT: index 154.3 | vfxConfig 61.2 | protocol 27.7 | i18n 8.1 | store 6.7 | layout 1.7 | hook 0.2 | basis_transcoder 14.7 = 274.6-275.4 KB (headroom ~25 KB)
LAZY: hud 11.0 | menu 13.3 | audio 3.0 | worker (rules+bots) 7.6 | online 2.9 | vfx 2.6 | net 0.6 = 41.1 KB

Moved out of boot: menu screens/lobby/history/friends/leaderboard, HUD, online adapter, offline worker (rules + bots).
