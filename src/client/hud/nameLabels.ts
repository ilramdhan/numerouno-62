// DOM name labels over each opponent's avatar. The caller supplies `project` (world seat -> screen px); this file reads no scene data.
import type { OfflineView } from '../offline/host';
import { seatName } from './seats';
import { STR } from './strings';

export type Project = (seat: number, players: number, me: number) => { x: number; y: number } | null;

/** One label per opponent seat, repositioned every frame; turn = gold ring + marker, eliminated = word + grey (no opacity, contrast stays). */
export function createNameLabels(parent: HTMLElement): { update(v: OfflineView, project: Project): void; destroy(): void } {
  const root = document.createElement('div'); root.className = 'hud-labels'; root.setAttribute('aria-hidden', 'true'); // the nameplate bar is the accessible list
  parent.append(root);
  const labels = new Map<number, { el: HTMLElement; text: string; pos: string; cls: string }>();
  return {
    update(v, project) {
      const n = v.players.length;
      for (let seat = 0; seat < n; seat++) {
        if (seat === v.me) continue;
        let l = labels.get(seat);
        if (!l) { const el = document.createElement('div'); root.append(el); labels.set(seat, l = { el, text: '', pos: '', cls: '' }); }
        const p = project(seat, n, v.me), out = v.players[seat]!.eliminated, turn = v.phase === 'playing' && v.current === seat;
        const text = `${turn ? '▶ ' : ''}${seatName(v, seat)}${out ? ` · ${STR.out}` : ''}`;
        if (text !== l.text) { l.text = text; l.el.textContent = text; }
        const cls = `hud-label${turn ? ' turn' : ''}${out ? ' out' : ''}`;
        if (cls !== l.cls) { l.cls = cls; l.el.className = cls; }
        const pos = p ? `${Math.round(p.x)}|${Math.round(p.y)}` : 'x';
        if (pos !== l.pos) { l.pos = pos; l.el.hidden = !p; if (p) l.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`; }
      }
    },
    destroy() { root.remove(); labels.clear(); },
  };
}
