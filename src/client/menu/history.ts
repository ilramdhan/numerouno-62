// M3-E2-S03 match history screen body: loading / error / empty / list (a11y: <ol>, status text announced via role=status).
import { el } from './dom';
import { MSTR } from './strings';
import { locale, t } from '../i18n';
import { fetchHistory, type HistoryEntry } from '../net/history';

/** "mm:ss" for a duration in seconds. */
export const fmtDuration = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Builds one row. */
export function historyRow(e: HistoryEntry): HTMLLIElement {
  const li = el('li', 'history-row');
  const place = e.placement === 1 ? t('history.win') : t('history.place', { p: e.placement, n: e.players });
  const date = new Date(e.endedAt).toLocaleDateString(locale() === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  li.append(
    el('strong', 'history-mode', (MSTR.modes[e.mode]?.[0] ?? e.mode) + (e.ranked ? ` · ${t('history.ranked')}` : '')),
    el('span', e.placement === 1 ? 'lobby-badge' : 'history-place', place),
    el('span', 'history-meta', `${t('history.score')} ${e.score} · ${t('history.duration')} ${fmtDuration(e.durationSec)} · ${date}`),
    el('span', 'history-opps', `${t('history.vs')}: ${e.opponents.map(o => o.displayName + (o.botLevel ? ` (${t('lobby.bot')})` : '')).join(', ') || '-'}`),
  );
  return li;
}

/** The history list with its loading/error/empty states; `load()` (re)fetches. `onOff` runs when the server has no accounts. */
export function createHistoryView(onOff?: () => void) {
  const root = el('div', 'history');
  const status = el('p', 'menu-summary', '', { role: 'status' });
  const list = el('ol', 'history-list', '', { 'aria-label': t('history.title') });
  const retry = el('button', 'menu-btn', t('history.retry'), { type: 'button' });
  retry.hidden = true;
  root.append(status, list, retry);
  async function load(): Promise<void> {
    status.textContent = t('history.loading'); status.classList.remove('bad'); retry.hidden = true; list.replaceChildren();
    const r = await fetchHistory();
    if (r.kind === 'off') { status.textContent = ''; return onOff?.(); }
    if (r.kind === 'error') { status.textContent = t('history.error'); status.classList.add('bad'); retry.hidden = false; return; }
    status.textContent = r.entries.length ? '' : t('history.empty');
    list.replaceChildren(...r.entries.map(historyRow));
  }
  retry.onclick = () => { void load(); retry.focus(); };
  return { root, load };
}
