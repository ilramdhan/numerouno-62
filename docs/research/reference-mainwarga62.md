# Reference: mainwarga62.id ("Warga +62")
Observational only: public HTML/headers, route chunk names, string literals in served JS. No assets saved. No browser run (playwright-cli not installed), so no screenshots; visual notes come from page meta and asset names only.

## Tech stack (evidence)
- Vite build: hashed `/assets/index-*.js`, `modulepreload`, comment "seo.config.ts (vite.seo.ts)". React: `jsx-runtime-*.js` chunk. react-router (string hits in the main bundle). zustand (`middleware-*.js` chunk). Lazy route chunks.
- 3D: WebGL2 context (`getContext('webgl2')`), `.glb` models under `/models/`. The renderer lib is bundled and minified, so it is unnamed. It is almost certainly three.js (possibly via R3F), but I did not confirm this.
- Realtime: not conclusively identified. Only `/api/auth` and plain `fetch` calls were found. A WebSocket URL was not visible in the chunks I read. Likely a custom server. Treat as unknown.
- Hosting: Cloudflare (`server: cloudflare`, cf-ray). HTML is `no-cache`. Assets are `max-age=31536000, immutable`. HTTP/3 is on.
- Audio: plain `fetch` of mp3 files plus a custom `voice` chunk. No Howler or Tone strings found, so it is probably WebAudio.
- PWA: `manifest.webmanifest` (standalone, theme #a9ddf5), apple-touch-icon. Strong SEO: JSON-LD, OG tags, Indonesian copy.

## Multiplayer UX
- Local pass-and-play on one phone, and online for 2-8 players (meta says 2-8, in-app text says 6). Play without an account ("Langsung mulai tanpa akun").
- Chunks: Online, RoomPage, Teman (friends), FriendsDialog, InboxDialog, SocialLayer, Peringkat (leaderboard), Profil, Kios, Kartu, CaraMain (how to play).
- Room: 6-character code, shareable link, "Minta ikut" (join request) flow, host-driven start, optional accounts via `/api/auth`.
- Voice: `/audio/vo/*.mp3` is pre-recorded narration (turn announcements, numbers, event names). It is not live voice chat.
- Not verified: bots, reconnect, spectators, emotes.

## UI and visual style (from meta and asset names)
- 3D board seen from above ("papan 3D"), with a stage, pawns, buildings and city themes. Maps: kota-banjir, desa-sawah, ibu-kota-baru, plus an island env.
- 14 or more themed dice skins (emas, berlian, kristal, batako...), with per-skin bounce and throw SFX. Physical dice rolling is a core feel.
- Pale sky-blue theme color (#a9ddf5). Dark Indonesian satire (floods, toll hikes, bills). Heavy use of local humor and billboards in-scene.
- Cards are 2D webp illustrations (`/cards/<deck>-NN.webp`, 190+ images).
- PWA, standalone, mobile-first (the single-phone mode implies a touch UI).

## Assets
- glb sizes: board 420 KB, buildings 34 KB, pawns 815 KB, stage 228 KB, dice 127 KB, env-pulau 2.35 MB, peta/kota-banjir 734 KB. All are small, which suggests low-poly or stylized models.
- A "basis" string appears in the main bundle, so KTX2/Basis textures are possible. Draco/meshopt were not confirmed.
- Cards and UI art: webp. Audio: mp3 only, about 270 references in total across music, sfx and vo, split into folders.
- Per-map models are lazy-loaded, and audio is fetched at low priority.
- JS: the main bundle is 350 KB, and the `src-*` chunk is 179 KB (probably the 3D engine or game logic).

## Does well
- Zero-friction start (no account) and a local mode on one device.
- Small models, long cache lifetimes, lazy routes and per-map loading.
- Strong theme and localization. Full narration and sfx variants (multiple variants per sound).
- Shareable room link and code.

## We can improve for a 3D card game
- Use meshopt/Draco plus KTX2 for textures, and ogg/opus audio with a sprite sheet instead of hundreds of mp3 files.
- Make card hand and play-area readability, and large touch targets, the focus (their game is board-first).
- Show visible reconnect state, bots as seat fillers, spectators and quick emote chips.
- Ship a quality tier setting (DPR and shadow toggles) and honor `prefers-reduced-motion`.
- Add accessibility features (colorblind-safe card suits and colors, captions for voice).
- Define the realtime protocol (authoritative server, snapshots, resume token) up front.
