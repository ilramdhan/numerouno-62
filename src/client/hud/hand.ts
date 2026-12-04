import type { OfflineView } from '../offline/host';
import { STR } from './strings';

export type HandCard = { id: number; color: string; glyph: string; label: string; playable: boolean };
export type HandState = { cards: HandCard[]; draw: boolean; pass: boolean };

/** Suit shape glyphs (art bible: Bara triangle, Kunyit circle, Daun diamond, Laut star); wilds get a four-point mark. */
const GLYPH: Record<string, string> = { red: '▲', yellow: '●', green: '◆', blue: '★', wild: '✦' };
const LABEL: Record<string, string> = {
  skip: 'Skip', reverse: 'Rev', draw2: '+2', draw4: '+4', skipAll: 'Skip All', discardAll: 'Buang',
  wild: 'W', wildDraw4: 'W+4', wildRevDraw4: 'WR+4', wildDraw6: 'W+6', wildDraw10: 'W+10', wildRoulette: 'Roul', wildDiscardAll: 'WBuang',
  wildRevDraw8: 'WR+8', wildFinalAttack: 'Final', wildSuddenDeath: 'Mati',
  awWild: 'W', awReverse: 'Rev', awSkip: 'Skip', awSkipTwo: 'Skip 2', awDraw2: '+2', awDraw4: '+4', awTargetDraw2: 'Target', awSwap: 'Tukar',
};
export const cardLabel = (type: string): string => /^n\d+$/.test(type) ? type.slice(1) : LABEL[type] ?? type;

/** Pure: every hand card with a legal play is playable, unless the table is animating or the host is busy (`locked`). */
export function handState(view: OfflineView, locked: boolean): HandState {
  const legal = new Set(view.legal.flatMap(a => a.type === 'play' ? [a.card] : []));
  const cards = view.hand.map(id => {
    const c = view.cards[id]!, color = c.color ?? 'wild';
    return { id, color, glyph: GLYPH[color]!, label: cardLabel(c.type), playable: !locked && legal.has(id) };
  });
  return { cards, draw: !locked && view.legal.some(a => a.type === 'draw'), pass: !locked && view.legal.some(a => a.type === 'pass') };
}

/** Horizontal strip of card buttons. Rebuilt only when the hand or playability changes. */
export function createHand(onPick: (id: number) => void): { el: HTMLElement; update(s: HandState): void } {
  const el = document.createElement('div'); el.className = 'hud-hand'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', STR.hand);
  let key = '';
  return { el, update(s) {
    const k = s.cards.map(c => `${c.id}${c.playable ? '!' : ''}`).join(',');
    if (k === key) return;
    key = k;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.card;
    el.replaceChildren(...s.cards.map(c => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hud-card'; b.dataset.card = String(c.id); b.dataset.color = c.color;
      b.disabled = !c.playable; b.classList.toggle('playable', c.playable);
      b.setAttribute('aria-label', `${c.label} ${STR.colour[c.color] ?? ''}`.trim());
      b.innerHTML = `<span class="hud-chip" aria-hidden="true">${c.glyph}</span><span class="hud-card-label" aria-hidden="true">${c.label}</span>`;
      b.addEventListener('click', () => onPick(c.id));
      return b;
    }));
    if (focused) el.querySelector<HTMLElement>(`[data-card="${focused}"]:not(:disabled)`)?.focus();
  } };
}
