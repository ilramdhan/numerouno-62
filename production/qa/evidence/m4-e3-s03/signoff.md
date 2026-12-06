# M4-E3-S03 signoff

Criterion: first playable (menu interactive) <= 5 s on 4G / mid-range profile. Result: PASS. Slow 4G + 4x CPU: 2.4 s (was 32.8 s). Fast 4G: 0.6 s (was 6.1 s). Screenshots: `menu-after-slow4g.png`, `menu-after-fast4g.png` (before: `menu-before-*.png`). Lazy per-mode assets: match pack loads after menu; non-selected arenas were already lazy (`loadArena`); SW precache deferred.

Caveats
- Emulated, not a device: Chrome desktop with CDP throttling. Menu backdrop (Warung) appears after the 3D pack (~8 s on Slow 4G, ~1.7 MB total boot set); the menu itself is on a plain background until then.
- Start before the match pack finishes waits on it (up to ~12 s on Slow 4G); on Fast 4G click->table was 12.5 s at 4x CPU, which is over the 2 s join note. Not met; likely dominated by shader/avatar build + HUD chunk on throttled CPU, needs a profile.
- Still not lazy: both font weights in hud.css (hud chunk), 20 duplicate palette_strip requests (GLTFLoader, not cached under throttle; dedupe candidate).
- Full-run unit flake: server/reconnect.test.ts (passes alone).

Real-device checklist (user)
1. Mid-range Android, Chrome, throttled "Slow 4G" in DevTools remote or real 4G: cold install, time to tappable mode cards <= 5 s.
2. Tap Start immediately, then after 10 s: table appears, no blank/black canvas, no "Asset load failed" box.
3. Reload (SW active): offline mode still plays a match with network off.
4. iOS Safari: same as 1-2.
