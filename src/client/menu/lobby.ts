// M2-E5-S01 online lobby (ADR-006 vanilla DOM): entry, create, join, room (seats + host panel), started placeholder.
// Online play itself (snapshot -> animator, reconnect) is M2-E5-S02: it plugs into `onMatch`.
import type { ServerMessage } from '@numerouno/protocol';
import { ROOM_CODE_LENGTH } from '@numerouno/protocol';
import { el } from './dom';
import { presetConfig, MODES, type Mode } from './state';
import { MSTR } from './strings';
import { t } from '../i18n';
import { cleanNick, inviteUrl, isValidCode, normalizeCode, resolveWsUrl } from '../net/helpers';
import { createNet, type Net } from '../net/net';
import { ensureGuest } from '../net/guest';
import { accountsOn } from '../net/history';
import { fetchFriends } from '../net/friends';
import { fetchProfile } from '../net/profile';
import { createHistoryView } from './history';
import { createFriendsView } from './friends';
import { createProfileView } from './stats';
import { createLeaderboardView } from './leaderboard';
import { fetchProviders, googleStartUrl, requestMagicLink } from '../net/magic';

type RoomUpdate = Extract<ServerMessage, { type: 'roomUpdate' }>;
type Snapshot = Extract<ServerMessage, { type: 'snapshot' }>;
export type LobbyScreen = 'entry' | 'quick' | 'create' | 'join' | 'room' | 'started' | 'history' | 'friends' | 'profile' | 'board' | 'login';
const NICK_KEY = 'nu62.nick', LEVELS = ['santai', 'lihai', 'kejam'] as const;
const PRESET_MODES = MODES.filter(m => m !== 'custom'); // ponytail: Custom knob editor reuse for online rooms later

/**
 * Mounts the lobby. `onBack` returns to the mode select; `onMatch` is the hook S02 fills (gets each `snapshot`).
 * `open(screen, code?)` is also the QA/`?room=` door; `room` seeds the room screen without a server (QA only).
 */
export function createLobby(parent: HTMLElement, opts: { onBack(): void; onMatch?(s: Snapshot, net: Net, room?: RoomUpdate): void; net?: Net }) {
  const wsUrl = resolveWsUrl(location.search, import.meta.env.VITE_WS_URL as string | undefined);
  let net = opts.net, unsub: (() => void) | undefined;
  let direct = false; // opened straight from the main menu (account pages): Back returns there, not to the online entry
  let screen: LobbyScreen = 'entry', seat = -1, room: RoomUpdate | undefined, code = '', pending = false;
  const root = el('div', 'menu menu-lobby'); root.hidden = true;
  const sec = (name: LobbyScreen, title: string) => { const s = el('section', 'menu-screen menu-lobby-screen', '', { 'aria-labelledby': `lb-${name}-h`, 'data-screen': name }); s.append(el('h1', 'menu-title', title, { id: `lb-${name}-h` })); return s; };
  const btn = (text: string, fn: () => void, cls = '') => { const b = el('button', `menu-btn ${cls}`.trim(), text, { type: 'button' }); b.onclick = fn; return b; };
  const field = (label: string, input: HTMLElement) => { const l = el('label', 'menu-field'); l.append(el('span', 'menu-label', label), input); return l; };
  const err = el('p', 'menu-error lobby-error', '', { role: 'alert' });
  const setErr = (m = ''): void => { err.textContent = m; };

  // Entry + shared nickname
  const nick = el('input', 'menu-input lobby-input', '', { type: 'text', maxlength: '24', autocomplete: 'nickname', 'aria-label': t('lobby.nick') });
  try { nick.value = localStorage.getItem(NICK_KEY) ?? ''; } catch { /* storage blocked */ }
  const entry = sec('entry', t('lobby.title'));
  entry.append(field(t('lobby.nick'), nick), el('p', 'menu-default', t('lobby.nickHint')));
  const buildMailBox = (): HTMLElement => {
    const mail = el('input', 'menu-input lobby-input', '', { type: 'email', maxlength: '254', autocomplete: 'email', 'aria-label': t('magic.email'), placeholder: t('magic.email') });
    const mailMsg = el('p', 'menu-default', '', { role: 'status' });
    const mailGo = btn(t('magic.send'), () => {
      if (!mail.value.trim()) return;
      mailGo.disabled = true;
      void requestMagicLink(mail.value).then(ok => { mailMsg.textContent = t(ok ? 'magic.sent' : 'magic.err'); mailGo.disabled = false; });
    });
    const mailBox = el('fieldset', 'menu-group'); mailBox.append(el('legend', 'menu-legend', t('magic.title')), mail, mailGo, el('p', 'menu-default', t('magic.hint')), mailMsg);
    const googleBtn = btn(t('google.btn'), () => { const u = googleStartUrl(); if (u) location.href = u; });
    googleBtn.hidden = true;
    void fetchProviders().then(p => { googleBtn.hidden = !p.google; });
    mailBox.append(googleBtn);
    return mailBox;
  };
  entry.append(buildMailBox());
  // Match history (M3-E2-S03): the button only appears when the server has accounts.
  const histBtn = btn(t('history.btn'), () => { show('history'); void hv.load(); }); histBtn.hidden = true;
  const hv = createHistoryView(() => { histBtn.hidden = true; if (direct) gate('off'); else show('entry'); });
  const hist = sec('history', t('history.title'));
  hist.querySelector('h1')!.tabIndex = -1;
  const histFoot = el('div', 'menu-foot'); histFoot.append(btn(MSTR.back, () => home()));
  hist.append(hv.root, histFoot);
  const home = (): void => { if (direct) opts.onBack(); else show('entry'); };
  const hideAcc = () => { histBtn.hidden = frBtn.hidden = frBtn2.hidden = profBtn.hidden = lbBtn.hidden = true; if (direct) gate('off'); else show('entry'); };
  const profBtn = btn(t('profile.btn'), () => { show('profile'); void pv.load(); }); profBtn.hidden = true;
  const pv = createProfileView(hideAcc, () => { show('history'); void hv.load(); });
  const prof = sec('profile', t('profile.title')); prof.querySelector('h1')!.tabIndex = -1;
  const profFoot = el('div', 'menu-foot'); profFoot.append(btn(MSTR.back, () => home())); prof.append(pv.root, profFoot);
  const lbBtn = btn(t('lb.btn'), () => { show('board'); void lv.load(); }); lbBtn.hidden = true;
  const lv = createLeaderboardView(hideAcc);
  const board = sec('board', t('lb.title')); board.querySelector('h1')!.tabIndex = -1;
  const lbFoot = el('div', 'menu-foot'); lbFoot.append(btn(MSTR.back, () => home())); board.append(lv.root, lbFoot);
  const frBtn = btn(t('friends.btn'), () => { show('friends'); void fv.load(); }); frBtn.hidden = true;
  const frBtn2 = btn(t('friends.btn'), () => { show('friends'); void fv.load(); }); frBtn2.hidden = true; // room screen: the Undang buttons live there
  const fv = createFriendsView(() => { frBtn.hidden = frBtn2.hidden = true; if (direct) gate('off'); else show('entry'); }, () => code);
  const fr = sec('friends', t('friends.title'));
  fr.querySelector('h1')!.tabIndex = -1;
  const frFoot = el('div', 'menu-foot'); frFoot.append(btn(MSTR.back, () => { fv.stop(); if (code) show('room'); else home(); }));
  fr.append(fv.root, frFoot);
  void accountsOn().then(on => { histBtn.hidden = frBtn.hidden = frBtn2.hidden = profBtn.hidden = lbBtn.hidden = !on; });
  // Login gate (guests and accounts-off servers): a plain message plus the email / Google sign-in.
  const login = sec('login', t('gate.title')); login.querySelector('h1')!.tabIndex = -1;
  const gateMsg = el('p', 'menu-summary', '', { role: 'status' });
  const loginFoot = el('div', 'menu-foot'); loginFoot.append(btn(MSTR.back, () => opts.onBack()));
  login.append(gateMsg, buildMailBox(), loginFoot);
  function gate(kind: 'off' | 'auth'): void { gateMsg.textContent = t(kind === 'off' ? 'gate.off' : 'gate.auth'); show('login'); }
  const entryFoot = el('div', 'menu-foot');
  entryFoot.append(btn(t('lobby.quick'), () => nickOk() && show('quick'), 'menu-primary'), btn(t('lobby.create'), () => nickOk() && show('create'), 'menu-primary'), btn(t('lobby.join'), () => nickOk() && show('join')), profBtn, lbBtn, histBtn, frBtn, btn(MSTR.back, () => opts.onBack()));
  entry.append(entryFoot);
  function nickOk(): boolean {
    const n = cleanNick(nick.value); setErr(n ? '' : t('lobby.err.nick'));
    if (n) try { localStorage.setItem(NICK_KEY, n); } catch { /* ignore */ }
    else nick.focus();
    return n !== null;
  }

  // Create
  const create = sec('create', t('lobby.create'));
  const modeSel = el('select', 'menu-input lobby-input', '', { id: 'lb-mode' });
  for (const m of PRESET_MODES) modeSel.append(el('option', '', MSTR.modes[m]![0], { value: m }));
  modeSel.value = 'noMercy';
  const players = el('input', 'menu-input lobby-input', '', { type: 'number', min: '2', max: '10', step: '1', value: '4', inputmode: 'numeric' });
  const priv = el('input', 'menu-check', '', { type: 'checkbox' });
  const createGo = btn(t('lobby.makeRoom'), () => {
    const n = Number(players.value);
    if (!Number.isInteger(n) || n < 2 || n > 10) return setErr(t('lobby.err.players'));
    if (!nickOk()) return;
    busy(true); hello();
    net!.send({ type: 'create', config: presetConfig(modeSel.value as Mode, n) as never, private: priv.checked });
  }, 'menu-primary');
  create.append(field(t('lobby.mode'), modeSel), field(t('lobby.players'), players), field(t('lobby.private'), priv));
  const createFoot = el('div', 'menu-foot'); createFoot.append(createGo, btn(MSTR.back, () => show('entry'))); create.append(createFoot);

  // Quick match (M2-E4-S01): queue for a mode; the server seats us (joined → room → snapshot) or backfills bots.
  const quick = sec('quick', t('lobby.quick'));
  const qMode = el('select', 'menu-input lobby-input', '', { id: 'lb-qmode' });
  for (const m of PRESET_MODES) qMode.append(el('option', '', MSTR.modes[m]![0], { value: m }));
  qMode.value = 'noMercy';
  const qStatus = el('p', 'menu-summary lobby-queue', '', { role: 'status' });
  const qGo = btn(t('lobby.quickGo'), () => { if (!nickOk()) return; busy(true); hello(); net!.send({ type: 'queue', mode: qMode.value as Mode }); }, 'menu-primary');
  const qCancel = btn(t('lobby.quickCancel'), () => { if (pending) net?.send({ type: 'leave' }); reset(); qStatus.textContent = ''; show('entry'); });
  quick.append(field(t('lobby.mode'), qMode), qStatus);
  const quickFoot = el('div', 'menu-foot'); quickFoot.append(qGo, qCancel); quick.append(quickFoot);

  // Join
  const join = sec('join', t('lobby.join'));
  const codeIn = el('input', 'menu-input lobby-input lobby-code-input', '', { type: 'text', maxlength: '80', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': t('lobby.code') });
  codeIn.oninput = () => { codeIn.value = normalizeCode(codeIn.value); };
  const joinGo = btn(t('lobby.joinGo'), () => {
    const c = normalizeCode(codeIn.value);
    if (!isValidCode(c)) return setErr(t('lobby.err.code', { n: ROOM_CODE_LENGTH }));
    if (!nickOk()) return;
    busy(true); hello(); net!.send({ type: 'join', code: c });
  }, 'menu-primary');
  join.append(field(t('lobby.code'), codeIn), el('p', 'menu-default', t('lobby.codeHint', { n: ROOM_CODE_LENGTH })));
  const joinFoot = el('div', 'menu-foot'); joinFoot.append(joinGo, btn(MSTR.back, () => show('entry'))); join.append(joinFoot);

  // Room: static host panel, rebuilt seat list
  const rm = sec('room', t('lobby.roomTitle'));
  const codeBig = el('p', 'lobby-code');
  const meta = el('p', 'menu-summary');
  const invite = el('input', 'menu-input lobby-input lobby-invite', '', { type: 'text', readonly: 'readonly', 'aria-label': t('lobby.invite') });
  invite.onfocus = () => invite.select();
  const copyMsg = el('span', 'menu-default', '', { role: 'status' });
  const copy = btn(t('lobby.copy'), () => {
    const done = (ok: boolean): void => { copyMsg.textContent = ok ? t('lobby.copied') : t('lobby.copyFail'); if (!ok) invite.select(); };
    (navigator.clipboard?.writeText(invite.value) ?? Promise.reject()).then(() => done(true), () => { invite.select(); done(document.execCommand?.('copy') ?? false); });
  });
  const inviteRow = el('div', 'lobby-invite-row'); inviteRow.append(invite, copy);
  const seats = el('ul', 'lobby-seats', '', { 'aria-label': t('lobby.seats') });
  const host = el('fieldset', 'menu-group lobby-host'); host.append(el('legend', 'menu-legend', t('lobby.hostPanel')));
  const lvl = el('select', 'menu-input lobby-input', '', { 'aria-label': t('lobby.botTier') });
  for (const l of LEVELS) lvl.append(el('option', '', MSTR.botOpt[l]!, { value: l }));
  const addBot = btn(t('lobby.addBot'), () => net?.send({ type: 'addBot', level: lvl.value as (typeof LEVELS)[number] }));
  const privT = el('input', 'menu-check', '', { type: 'checkbox', id: 'lb-priv' });
  privT.onchange = () => net?.send({ type: 'setPrivate', private: privT.checked });
  const privL = el('label', 'menu-field'); privL.append(el('span', 'menu-label', t('lobby.private')), privT);
  const startBtn = btn(t('lobby.start'), () => net?.send({ type: 'start' }), 'menu-primary');
  const hostRow = el('div', 'menu-foot'); hostRow.append(lvl, addBot);
  host.append(privL, hostRow, startBtn, el('p', 'menu-default lobby-need', t('lobby.needTwo')));
  const readyBtn = btn(t('lobby.ready'), () => net?.send({ type: 'ready' }));
  const leave = btn(t('lobby.leave'), () => { net?.send({ type: 'leave' }); reset(); show('entry'); });
  const roomFoot = el('div', 'menu-foot'); roomFoot.append(readyBtn, frBtn2, leave);
  rm.append(codeBig, meta, inviteRow, copyMsg, seats, host, roomFoot);

  // Started placeholder (S02 replaces it with the table)
  const st = sec('started', t('lobby.started'));
  st.append(el('p', 'menu-summary', t('lobby.startedNote')), btn(t('lobby.leave'), () => { net?.send({ type: 'leave' }); reset(); show('entry'); }));

  // Invite from a friend (M3-E3-S02): non-modal alertdialog; "Gabung" runs the normal join.
  const dlgText = el('p', 'menu-summary', '', { id: 'lb-invite-t' });
  let inviteCode = '';
  const dlgGo = btn(t('invite.join'), () => { dlg.hidden = true; if (nickOk()) { busy(true); hello(); net!.send({ type: 'join', code: inviteCode }); } }, 'menu-primary');
  const dlgNo = btn(t('invite.decline'), () => { dlg.hidden = true; });
  const dlg = el('div', 'menu-group lobby-invite-dlg', '', { role: 'alertdialog', 'aria-labelledby': 'lb-invite-t' }); dlg.hidden = true;
  dlg.onkeydown = (e) => { if (e.key === 'Escape') dlgNo.click(); };
  dlg.append(dlgText, dlgGo, dlgNo);

  const screens: Record<LobbyScreen, HTMLElement> = { entry, quick, create, join, room: rm, started: st, history: hist, friends: fr, profile: prof, board, login };
  root.append(...Object.values(screens), dlg, err);

  function busy(on: boolean): void { pending = on; createGo.disabled = joinGo.disabled = qGo.disabled = qMode.disabled = on; }
  function reset(): void { seat = -1; room = undefined; code = ''; busy(false); }
  function hello(): void { net!.send({ type: 'hello', name: cleanNick(nick.value)! }); }
  function show(s: LobbyScreen): void {
    if (s !== 'friends') fv.stop();
    screen = s; setErr(); copyMsg.textContent = '';
    for (const [n, e] of Object.entries(screens)) e.hidden = n !== s;
    screens[s].querySelector<HTMLElement>(s === 'history' || s === 'friends' || s === 'profile' || s === 'board' || s === 'login' ? 'h1' : 'input, select, button')?.focus({ preventScroll: true });
  }
  function ensureNet(): void {
    if (net) { unsub?.(); } else net = createNet(wsUrl, () => ensureGuest(wsUrl, cleanNick(nick.value)));
    unsub = net.on(e => {
      if (e.kind === 'status') { if (e.status === 'closed' && screen !== 'entry') { reset(); show('entry'); setErr(t('lobby.err.closed')); } return; }
      onMsg(e.msg);
    });
  }
  function onMsg(m: ServerMessage): void {
    if (m.type === 'error') { busy(false); if (screen === 'room' || screen === 'started') { if (m.code === 'kicked') { reset(); show('entry'); } } setErr(t(`lobby.err.${m.code}`)); return; }
    if (m.type === 'invite') { if (code || pending) return; inviteCode = m.code; dlgText.textContent = t('invite.text', { n: m.from, c: m.code }); dlg.hidden = false; dlgGo.focus(); return; }
    if (m.type === 'queueStatus') { if (m.mode) qStatus.textContent = t('lobby.queueStatus', { n: m.size, s: Math.max(0, Math.ceil((m.backfillAt! - Date.now()) / 1000)) }); return; }
    if (m.type === 'joined') { dlg.hidden = true; seat = m.seat; code = m.code; busy(false); if (screen !== 'started') show('room'); }
    else if (m.type === 'roomUpdate') { room = m; renderRoom(); if (m.started && screen === 'room' && !opts.onMatch) show('started'); else if (!m.started && screen === 'started') show('room'); }
    else if (m.type === 'snapshot') {
      if (!opts.onMatch) { if (screen !== 'started') show('started'); return; }
      root.hidden = true; unsub?.(); unsub = undefined; // the table (online.ts) owns the socket from here: resume, errors, rounds
      opts.onMatch(m, net!, room);
    }
  }
  function renderRoom(): void {
    if (!room) return;
    const r = room, amHost = r.host === seat, n = r.seats.filter(Boolean).length;
    code = r.code; codeBig.textContent = r.code; invite.value = inviteUrl(wsUrl, r.code);
    meta.textContent = t('lobby.meta', { mode: MSTR.modes[r.config.mode]?.[0] ?? r.config.mode, n, max: r.seats.length });
    privT.checked = r.private;
    host.hidden = !amHost; startBtn.disabled = n < 2; host.querySelector<HTMLElement>('.lobby-need')!.hidden = n >= 2;
    addBot.disabled = n >= r.seats.length;
    const me = r.seats[seat]; readyBtn.disabled = !!me?.ready; readyBtn.textContent = me?.ready ? t('lobby.readyDone') : t('lobby.ready');
    seats.replaceChildren(...r.seats.map((s, i) => {
      const li = el('li', 'lobby-seat'); li.dataset.seat = String(i);
      if (!s) { li.append(el('span', 'lobby-name lobby-empty', t('lobby.empty'))); return li; }
      li.append(el('span', 'lobby-name', s.name + (i === seat ? ` (${t('lobby.you')})` : '')));
      if (i === r.host) li.append(el('span', 'lobby-badge lobby-crown', `♛ ${t('lobby.hostBadge')}`));
      if (s.bot) li.append(el('span', 'lobby-badge', t('lobby.bot')));
      if (s.reconnecting) li.append(el('span', 'lobby-badge lobby-warn', t('lobby.reconnecting')));
      if (s.ready && !s.bot) li.append(el('span', 'lobby-badge', t('lobby.readyDone')));
      if (amHost && i !== r.host) {
        const k = btn(t('lobby.kick'), () => net?.send({ type: 'kick', seat: i }), 'menu-danger lobby-act'); k.setAttribute('aria-label', `${t('lobby.kick')} ${s.name}`);
        li.append(k);
        if (!s.bot && s.connected) { const h = btn(t('lobby.makeHost'), () => net?.send({ type: 'transfer', seat: i }), 'lobby-act'); h.setAttribute('aria-label', `${t('lobby.makeHost')} ${s.name}`); li.append(h); }
      }
      return li;
    }));
  }
  /** Account pages from the main menu: no server accounts or no session ⇒ the login gate, never an error. The leaderboard is public. */
  async function openAccount(s: 'profile' | 'history' | 'board' | 'friends'): Promise<void> {
    if (!(await accountsOn())) return gate('off');
    if (s !== 'board' && !(await fetchProfile())) return gate('auth');
    show(s); void ({ profile: pv, history: hv, board: lv, friends: fv })[s].load();
  }
  function destroy(): void { unsub?.(); net?.close(); root.remove(); }

  parent.append(root);
  return {
    /** Opens a screen; `join` prefilled with `c` (`?room=`). Leaves the socket alone until an action needs it. */
    open(s: LobbyScreen = 'entry', c?: string) { root.hidden = false; ensureNet();
      if (s === 'profile' || s === 'history' || s === 'board' || s === 'friends') { direct = true; void openAccount(s); return; }
      // Signed in: open the socket now so friends see us online and invites reach the lobby (M3-E3-S02). No session = stay lazy (no guest is minted).
      void fetchFriends().then(r => { if (r.kind === 'ok') net?.connect?.(); }); if (c) codeIn.value = normalizeCode(c); show(s); },
    /** QA only: the room screen from a canned update, no server. */
    debugRoom(u: RoomUpdate, mySeat: number) { root.hidden = false; seat = mySeat; room = u; show('room'); renderRoom(); },
    destroy, get screen() { return screen; }, get pending() { return pending; }, get code() { return code; },
  };
}
