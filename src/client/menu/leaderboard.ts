// M3-E5-S01 leaderboard screen body: season/all-time tabs, mode selector, own row pinned, min-games note.
import { el } from './dom';
import { MSTR } from './strings';
import { t } from '../i18n';
import { fetchLeaderboard, type LeaderboardRow } from '../net/stats';

const MODES = ['normal', 'noMercy', 'expansion', 'allWild'];
const MIN_GAMES = 10; // mirrors LEADERBOARD_MIN_GAMES (server)

/** Leaderboard view; `load()` (re)fetches. `onOff` runs when the server has no accounts. */
export function createLeaderboardView(onOff: () => void) {
  const root = el('div', 'history');
  let season: 'current' | 'all' = 'current';
  const tabs = el('div', 'menu-foot', '', { role: 'group', 'aria-label': t('lb.title') });
  const tab = (s: 'current' | 'all', key: string) => { const b = el('button', 'menu-btn', t(key), { type: 'button' }); b.onclick = () => { season = s; sync(); void load(); }; return [s, b] as const; };
  const tabBtns = [tab('current', 'lb.season'), tab('all', 'lb.all')];
  tabs.append(...tabBtns.map(x => x[1]));
  const sync = () => tabBtns.forEach(([s, b]) => b.setAttribute('aria-pressed', String(s === season)));
  const modeSel = el('select', 'menu-input lobby-input', '', { id: 'lb-lbmode', 'aria-label': t('lobby.mode') });
  for (const m of MODES) modeSel.append(el('option', '', MSTR.modes[m]![0], { value: m }));
  modeSel.value = 'noMercy'; modeSel.onchange = () => void load();
  const status = el('p', 'menu-summary', '', { role: 'status' });
  const wrap = el('div', 'stats-wrap');
  const retry = el('button', 'menu-btn', t('history.retry'), { type: 'button' }); retry.hidden = true;
  root.append(tabs, modeSel, status, wrap, el('p', 'history-meta', t('lb.note', { n: MIN_GAMES })), retry);
  sync();
  let seq = 0;
  async function load(): Promise<void> {
    const my = ++seq;
    status.textContent = t('lb.loading'); status.classList.remove('bad'); retry.hidden = true; wrap.replaceChildren();
    const r = await fetchLeaderboard(modeSel.value, season);
    if (my !== seq) return; // a newer request superseded this one
    if (r.kind === 'off') { status.textContent = ''; return onOff(); }
    if (r.kind !== 'ok') { status.textContent = t('lb.error'); status.classList.add('bad'); retry.hidden = r.kind !== 'error'; return; }
    const { rows, me } = r.data;
    status.textContent = rows.length ? '' : t('lb.empty');
    const table = el('table', 'stats-table'), head = el('tr');
    table.append(el('caption', 'history-meta', `${t(season === 'all' ? 'lb.all' : 'lb.season')} · ${MSTR.modes[modeSel.value]![0]}`), el('thead'));
    for (const k of ['rank', 'name', 'wins', 'games', 'rate']) head.append(el('th', '', t(`lb.col.${k}`), { scope: 'col' }));
    table.firstElementChild!.nextElementSibling!.append(head);
    const row = (x: LeaderboardRow, cls = '') => {
      const tr = el('tr', cls); tr.append(el('td', '', `#${x.rank}`), el('th', '', x.displayName, { scope: 'row' }));
      for (const v of [x.wins, x.games, `${Math.round(x.winRate * 100)}%`]) tr.append(el('td', '', String(v)));
      return tr;
    };
    const body = el('tbody');
    if (me) { const tr = row(me, 'lb-me'); tr.querySelector('th')!.append(` (${t('lb.you')})`); body.append(tr); }
    for (const x of rows) body.append(row(x, me && x.userId === me.userId ? 'lb-me' : ''));
    if (rows.length || me) { table.append(body); wrap.append(table); }
    if (!me) status.textContent = rows.length ? t('lb.notListed', { n: MIN_GAMES }) : status.textContent;
  }
  retry.onclick = () => { void load(); retry.focus(); };
  return { root, load };
}
