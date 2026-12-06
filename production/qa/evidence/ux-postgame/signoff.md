# UX post-game sign-off

Shots (viewed by author, 1280x720, Chrome, `vite preview :4800`):
- `menu-entries.png`, `account-{profile,history,board,friends}.png`: new main-menu row (Profil saya / Riwayat / Peringkat / Teman). Against a server without accounts or a session, each shows the login gate ("Masuk dulu") with the email form, not an error.
- `lobby-room.png`: room waiting screen (`?menu=room`, canned room; code, invite, seats with ready state, host Start).
- `labels-6p.png`: bot-name labels over each opponent head at 6 players, `Kamu` omitted. Turn highlight reuses gold ring + marker. Dark ink on cream, above 4.5:1.
- `round-end.png`, `round-end-menu-flow.png`: standings overlay (rank, name, cards left, points / target, mercy-eliminated tagged, winner starred, Main lagi / Kembali ke menu).
- `after-back-to-menu.png`, `second-match.png`: Back to menu tears down worker + HUD and shows the menu with no reload; a second match starts cleanly.

Not verified: online round-end overlay and online leave (no server here; the code path is `createOnline` `onEnd` + `leaveMatch`); Kamu/mercy-eliminated row shows 0 cards.
