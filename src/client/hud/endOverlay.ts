// End-of-round / end-of-match overlay: standings, winner highlight, Next round / Rematch / Back to menu. DOM only; the data is built by the caller.
import { t } from '../i18n';
import type { StandingRow } from './standings';

export type EndInfo = {
  rows: StandingRow[]; target: number; matchOver: boolean; winnerName: string; score: number;
  /** "Ronde berikutnya" is offered (match still running). "Main lagi" is offered when the match is over (offline: always). */
  canNext: boolean; canRematch: boolean;
};
export type EndActions = { next(): void; rematch(): void; menu?: () => void };

/** Mounts the (hidden) overlay on `parent`. `show` replaces its content and focuses the primary button. */
export function createEndOverlay(parent: HTMLElement, a: EndActions): { show(i: EndInfo): void; wait(): void; hide(): void } {
  const root = document.createElement('div'); root.className = 'end-overlay'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'end-h');
  parent.append(root);
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  let buttons: HTMLButtonElement[] = [], status: HTMLElement;
  const btn = (text: string, fn: () => void, primary = false): HTMLButtonElement => { const b = mk('button', primary ? 'end-btn end-primary' : 'end-btn', text); b.type = 'button'; b.onclick = fn; buttons.push(b); return b; };
  return {
    show(i) {
      buttons = [];
      const panel = mk('div', 'end-panel');
      const h = mk('h2', 'end-title', t(i.matchOver ? 'end.match' : 'end.round')); h.id = 'end-h';
      const win = mk('p', 'end-win', i.matchOver ? t('end.matchWinner', { n: i.winnerName }) : t('end.winner', { n: i.winnerName, score: i.score }));
      const table = mk('table', 'end-table'), head = mk('tr');
      for (const k of ['rank', 'name', 'cards', 'points']) { const th = mk('th', '', t(`end.col.${k}`)); th.scope = 'col'; head.append(th); }
      const thead = mk('thead'); thead.append(head); table.append(thead);
      const body = mk('tbody');
      for (const r of i.rows) {
        const tr = mk('tr', `${r.winner ? 'win' : ''} ${r.me ? 'me' : ''} ${r.eliminated ? 'out' : ''}`.trim());
        const name = mk('th', 'end-name', `${r.winner ? '★ ' : ''}${r.name}`); name.scope = 'row';
        if (r.eliminated) name.append(mk('span', 'end-tag', ` ${t('end.out')}`));
        tr.append(mk('td', '', `#${r.place}`), name, mk('td', '', String(r.cards)), mk('td', '', `${r.total} / ${i.target}`));
        body.append(tr);
      }
      table.append(body);
      const prog = mk('p', 'end-progress', t('end.progress', { n: i.target }));
      status = mk('p', 'end-status'); status.setAttribute('role', 'status');
      const foot = mk('div', 'end-foot');
      if (i.canNext) foot.append(btn(t('end.next'), a.next, true));
      if (i.canRematch) foot.append(btn(t('end.rematch'), a.rematch, !i.canNext));
      if (a.menu) foot.append(btn(t('end.menu'), a.menu));
      panel.append(h, win, table, prog, status, foot); root.replaceChildren(panel); root.hidden = false;
      (buttons[0] ?? panel).focus({ preventScroll: true });
    },
    /** Online: after "ready", the buttons that wait for others lock and say so. */
    wait() { status.textContent = t('end.waiting'); for (const b of buttons) if (!b.classList.contains('end-leave') && b.textContent !== t('end.menu')) b.disabled = true; },
    hide() { root.hidden = true; root.replaceChildren(); },
  };
}
