# Web card game references (UNO-like, multiplayer)

Researched 2026-12-03. Only pages listed below were fetched; features come from their README/product pages, not from playing them.

## Games and sites

| # | Name / URL | Stack | Multiplayer model | Worth copying | Weaknesses |
|---|---|---|---|---|---|
| 1 | [colyseus/turnbased-cards-demo](https://github.com/colyseus/turnbased-cards-demo) | Colyseus 0.17 server; clients in React+R3F, Haxe/Heaps, GameMaker, Defold, Godot, Unity | Shared authoritative server, 4 players, bots fill empty seats (per search summary) | Official Colyseus pattern for turn-based cards; many client front ends | Rooms, matchmaking and reconnect not documented on the page; 2 open issues |
| 2 | [GDDuong/uno-but-browser](https://github.com/GDDuong/uno-but-browser) | Node 20+, zero deps, plain JS, SSE, no build | 4-letter room codes, 2-10 seats, 0-9 bots, spectators, host kick/disband | Spectator/sit-in toggle, hand redaction on server, house rules, reduced-motion support | In-memory rooms (lost on restart), no accounts or DB |
| 3 | [jackerle/uno](https://github.com/jackerle/uno) | Node WebSocket server, vanilla ES modules, no build step | RoomManager, 2-8 players, lobby/playing/round-end phases, host-added bots | Session token in sessionStorage restores seat after refresh; pauses turn when no human connected; npm test covers engine and multiplayer | No license stated; 0 stars; reverse acts as skip at 2 players |
| 4 | [stenlysayd/uno-online](https://github.com/stenlysayd/uno-online) | Next.js 16, React 19, Socket.io 4.8, Prisma 6 + SQLite, Web Audio SFX | Create/join by code, public room list, host starts, `add_bot` fills seats | Bots pause 1.2s per move (feels human); Elo leaderboard; UNO call/catch penalties | Needs a dedicated Node process (no serverless); no turn timer, reconnect or emotes documented |
| 5 | [Erwann-Cognet/uno-online](https://github.com/Erwann-Cognet/uno-online) | Flask-SocketIO, SQLAlchemy, Flask-Login, vanilla JS, pytest + GitHub Actions | Public rooms in lobby, password-protected private rooms, late joiners become spectators | Clean spectator-on-join rule; per-game house-rule toggles (stack +2, stack +4 on +2, jump-in) | Bots play first legal card (naive, by its own README); in-memory state; ELO is fixed +/- not real Elo; license not stated |
| 6 | [Hunter87ff/uno](https://github.com/Hunter87ff/uno) | Bun, Elysia, React + Vite | No signup: create room, share 5-char code or link, unique names per room | Zero-friction join flow | Only seen via search snippet; license and bot/reconnect behaviour not checked |
| 7 | [uno-online.io/uno-multiplayer](https://uno-online.io/uno-multiplayer) | Not stated | Fixed 4 players; create/join room or Quick Match (no opponent count choice); AI bots in Computer mode only | Quick Match as one-click matchmaking; special-card variants (rotate, forbid) | Mouse-only controls; no turn timer, stacking, emotes, reconnect or chat documented; no room-size limits |

Not verified (searches returned no relevant results): **Playok** (no UNO page found) and **CardGames.io** (its multiplayer list has no UNO; it lists Hearts, Spades, Euchre, Whist, Chess, Checkers and others). Official UNO on Mattel163 was not searched.

Pattern across sites: 4-letter or 5-char room codes plus invite links; bots fill seats; auto-destroy on inactivity; very few document turn timers, emotes or reconnect. Reconnect via session token (row 3) and paced bot moves (row 4) are the two cheapest UX wins to copy.

## Open-source architecture references

| Repo | License | Why it is useful |
|---|---|---|
| [colyseus/turnbased-cards-demo](https://github.com/colyseus/turnbased-cards-demo) | MIT | Authoritative Colyseus server with multiple client engines; closest match to a Colyseus + three.js setup (React Three Fiber client) |
| [GDDuong/uno-but-browser](https://github.com/GDDuong/uno-but-browser) | MIT | Zero-dependency server and engine with tests; room codes, spectators, redacted hands |
| [stenlysayd/uno-online](https://github.com/stenlysayd/uno-online) | MIT | Modern Next.js + Socket.io stack; `lib/UnoEngine.js` separates rules from transport |
| [jackerle/uno](https://github.com/jackerle/uno) | None stated (treat as all rights reserved; ask before reuse) | Best reconnect and session-token design; RoomManager/Room/Game split |
| [kingzxch/threes-online](https://github.com/kingzxch/threes-online) | Not checked | Server-authoritative card game with hidden hands and 26 engine tests; license unknown, verify before reuse |

Lazier option: fork `GDDuong/uno-but-browser` (MIT, no deps) for the room and rules layer, and copy the reconnect idea from `jackerle/uno` instead of building it.
