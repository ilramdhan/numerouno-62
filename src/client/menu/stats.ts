// M3-E5-S01 profile screen body: per-mode stats table + link to Riwayat. Name + avatar editor (M3-E5-S02) on top.
import { el } from './dom';
import { MSTR } from './strings';
import { t } from '../i18n';
import { fetchStats } from '../net/stats';
import { createAvatarPicker } from './avatarPicker';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Profile view; `load()` (re)fetches. `onOff` runs when the server has no accounts; `onHistory` opens Riwayat. */
export function createProfileView(onOff: () => void, onHistory: () => void) {
  const root = el('div', 'history');
  const picker = createAvatarPicker(onOff), avatar = el('div', 'profile-avatar'); avatar.append(picker.root);
  const status = el('p', 'menu-summary', '', { role: 'status' });
  const wrap = el('div', 'stats-wrap');
  const retry = el('button', 'menu-btn', t('history.retry'), { type: 'button' }); retry.hidden = true;
  const hist = el('button', 'menu-btn', t('profile.history'), { type: 'button' }); hist.onclick = onHistory;
  root.append(avatar, status, wrap, retry, hist);
  async function load(): Promise<void> {
    void picker.load();
    status.textContent = t('profile.loading'); status.classList.remove('bad'); retry.hidden = true; wrap.replaceChildren();
    const r = await fetchStats();
    if (r.kind === 'off') { status.textContent = ''; return onOff(); }
    if (r.kind === 'auth') { status.textContent = t('profile.noSession'); status.classList.add('bad'); return; }
    if (r.kind === 'error') { status.textContent = t('profile.error'); status.classList.add('bad'); retry.hidden = false; return; }
    const rows = r.data.filter(s => s.games > 0);
    status.textContent = rows.length ? '' : t('profile.empty');
    if (!rows.length) return;
    const table = el('table', 'stats-table'), head = el('tr');
    table.append(el('caption', 'history-meta', t('profile.title')));
    for (const k of ['mode', 'games', 'wl', 'sadis', 'stack']) head.append(el('th', '', t(`profile.col.${k}`), { scope: 'col' }));
    const thead = el('thead'); thead.append(head); table.append(thead);
    const body = el('tbody');
    for (const s of rows) {
      const tr = el('tr'); tr.append(el('th', '', MSTR.modes[s.ruleMode]?.[0] ?? s.ruleMode, { scope: 'row' }));
      for (const v of [s.games, `${s.wins}/${s.games - s.wins} (${pct(s.winRate)})`, `${s.mercyDealt} / ${s.mercySuffered}`, s.largestStackSurvived]) tr.append(el('td', '', String(v)));
      body.append(tr);
    }
    table.append(body); wrap.append(table);
  }
  retry.onclick = () => { void load(); retry.focus(); };
  return { root, load };
}
