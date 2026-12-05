// M3-E3-S01 "Teman" screen body: my handle, add by handle, incoming / friends (online dot) / outgoing / blocked.
// Polls every POLL_MS while open (`stop()` on leave). a11y: lists are <ul>, status is role=status, dot has a text label.
import { el } from './dom';
import { t } from '../i18n';
import { fetchFriends, friendAction, type FriendProfile } from '../net/friends';

const POLL_MS = 15_000;

/** The friends view; `load()` starts (and polls), `stop()` ends polling. `onOff` runs when the server has no accounts. */
export function createFriendsView(onOff?: () => void, roomCode?: () => string) {
  const root = el('div', 'friends');
  const status = el('p', 'menu-summary', '', { role: 'status' });
  const mine = el('p', 'menu-default'), copy = el('button', 'menu-btn', t('friends.copy'), { type: 'button' });
  const input = el('input', 'menu-input lobby-input', '', { type: 'text', maxlength: '64', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': t('friends.addLabel'), placeholder: t('friends.addLabel') });
  const add = el('button', 'menu-btn', t('friends.add'), { type: 'button' });
  const addRow = el('div', 'menu-foot'); addRow.append(input, add);
  const lists = el('div', 'friends-lists');
  root.append(mine, copy, addRow, status, lists);
  let timer: ReturnType<typeof setInterval> | undefined, handle = '';

  const say = (key: string, bad = false) => { status.textContent = key ? t(key) : ''; status.classList.toggle('bad', bad); };
  const act = (a: 'accept' | 'remove' | 'block', id: string) => async () => { say(await friendAction(a, { userId: id }) === 200 ? '' : 'friends.err', false); await refresh(); };
  const b = (key: string, fn: () => void, label: string) => { const x = el('button', 'menu-btn', t(key), { type: 'button', 'aria-label': `${t(key)}: ${label}` }); x.onclick = fn; return x; };
  const section = (key: string, rows: FriendProfile[], buttons: (p: FriendProfile) => HTMLElement[], dot = false) => {
    if (!rows.length) return [];
    const ul = el('ul', 'history-list', '', { 'aria-label': t(key) });
    for (const p of rows) {
      const li = el('li', 'history-row');
      const state = dot ? (p.inGame ? t('friends.inGame') : p.online ? t('friends.online') : t('friends.offline')) : '';
      const name = el('strong', '', p.displayName);
      if (dot) name.prepend(el('span', `presence-dot${p.online ? ' on' : ''}`, '', { 'aria-hidden': 'true' })); // filled+green online, hollow offline; state text follows
      li.append(name, el('span', 'history-meta', `@${p.handle}${state ? ` · ${state}` : ''}`), ...buttons(p));
      ul.append(li);
    }
    return [el('h2', 'menu-legend', t(key)), ul];
  };
  const invite = async (p: FriendProfile) => { const s = await friendAction('invite', { userId: p.id }); say(s === 200 ? '' : s === 409 ? 'friends.inviteFail' : s === 429 ? 'friends.rate' : 'friends.err', s !== 200); if (s === 200) status.textContent = t('friends.invited', { n: p.displayName }); };
  async function refresh(): Promise<void> {
    const r = await fetchFriends();
    if (r.kind === 'off') { stop(); return onOff?.(); }
    if (r.kind === 'auth') { say('friends.noSession', true); return; }
    if (r.kind !== 'ok') { say('friends.err', true); return; }
    const l = r.list; handle = l.handle; mine.textContent = `${t('friends.mine')}: @${handle}`;
    lists.replaceChildren(
      ...section('friends.incoming', l.incoming, p => [b('friends.accept', act('accept', p.id), p.displayName), b('friends.decline', act('remove', p.id), p.displayName)]),
      ...section('friends.list', l.friends, p => [...(roomCode?.() && p.online ? [b('friends.invite', () => void invite(p), p.displayName)] : []), b('friends.block', () => { if (confirm(t('friends.blockConfirm', { n: p.displayName }))) void act('block', p.id)(); }, p.displayName), b('friends.remove', act('remove', p.id), p.displayName)], true),
      ...section('friends.outgoing', l.outgoing, p => [b('friends.cancel', act('remove', p.id), p.displayName)]),
      ...section('friends.blocked', l.blocked, p => [b('friends.unblock', act('remove', p.id), p.displayName)]),
    );
    if (!l.friends.length && !l.incoming.length && !l.outgoing.length && !l.blocked.length) say('friends.empty');
  }
  function stop(): void { if (timer) clearInterval(timer); timer = undefined; }
  copy.onclick = () => { void navigator.clipboard?.writeText(`@${handle}`).then(() => say('friends.copied'), () => {}); };
  add.onclick = async () => {
    const h = input.value.trim(); if (!h) return;
    add.disabled = true;
    const s = await friendAction('request', { handle: h });
    add.disabled = false;
    if (s === 200) { input.value = ''; say('friends.sent'); } else say(s === 404 ? 'friends.unknown' : s === 400 ? 'friends.self' : s === 429 ? 'friends.rate' : 'friends.err', true);
    await refresh();
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') add.click(); };
  return {
    root, stop,
    async load(): Promise<void> { stop(); say('friends.loading'); await refresh(); if (status.textContent === t('friends.loading')) say(''); timer = setInterval(() => void refresh(), POLL_MS); },
  };
}
