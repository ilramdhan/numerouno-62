import type { OfflineView } from '../offline/host';
import { STR } from './strings';
import { t } from '../i18n';

export type HandCard = { id: number; color: string; glyph: string; label: string; playable: boolean };
export type HandState = { cards: HandCard[]; draw: boolean; pass: boolean };

/** Suit shape glyphs (art bible: Bara triangle, Kunyit circle, Daun diamond, Laut star); wilds get a four-point mark. */
const GLYPH: Record<string, string> = { red: '▲', yellow: '●', green: '◆', blue: '★', wild: '✦' };
export const cardLabel = (type: string): string => /^n\d+$/.test(type) ? type.slice(1) : t(`short.${type}`);

/** Pure: every hand card with a legal play is playable, unless the table is animating or the host is busy (`locked`). */
export function handState(view: OfflineView, locked: boolean): HandState {
  const legal = new Set(view.legal.flatMap(a => a.type === 'play' ? [a.card] : []));
  const cards = view.hand.map(id => {
    const c = view.cards[id]!, color = c.color ?? 'wild';
    return { id, color, glyph: GLYPH[color]!, label: cardLabel(c.type), playable: !locked && legal.has(id) };
  });
  return { cards, draw: !locked && view.legal.some(a => a.type === 'draw'), pass: !locked && view.legal.some(a => a.type === 'pass') };
}

/**
 * `onHover(id)` follows the pointer and keyboard focus over the strip (−1 = left it): the 3D fan raises that card (M4-FX-03).
 * `update(s, selected)` marks the selected card (aria-pressed); Left / Right move focus along the strip.
 */
/** Horizontal strip (unplayable cards are aria-disabled, not disabled: still focusable; `onReject` gives the feedback) of card buttons. Rebuilt only when the hand or playability changes. */
export function createHand(onPick: (id: number) => void, onReject: (id: number, el: HTMLElement) => void, onHover: (id: number) => void = () => {}): { el: HTMLElement; update(s: HandState, selected?: number): void } {
  const el = document.createElement('div'); el.className = 'hud-hand'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', STR.hand);
  let key = '', marked = -1;
  const idOf = (t: EventTarget | null): number => { const b = t instanceof Element ? t.closest<HTMLElement>('[data-card]') : null; return b ? Number(b.dataset.card) : -1; };
  el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') onHover(idOf(e.target)); }); // a touch has no hover: its tap selects
  el.addEventListener('pointerleave', () => onHover(idOf(document.activeElement)));
  el.addEventListener('focusin', e => onHover(idOf(e.target)));
  el.addEventListener('focusout', () => onHover(-1));
  el.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const b = e.target instanceof Element ? e.target.closest('[data-card]') : null, to = e.key === 'ArrowLeft' ? b?.previousElementSibling : b?.nextElementSibling;
    if (to instanceof HTMLElement) { to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); e.preventDefault(); }
  });
  const mark = (selected: number): void => {
    for (const b of el.children) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.card) === selected));
    marked = selected;
  };
  return { el, update(s, selected = -1) {
    const k = s.cards.map(c => `${c.id}${c.playable ? '!' : ''}`).join(',');
    if (k === key) { if (selected !== marked) mark(selected); return; }
    key = k;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.card;
    el.replaceChildren(...s.cards.map(c => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hud-card'; b.dataset.card = String(c.id); b.dataset.color = c.color;
      b.setAttribute('aria-disabled', String(!c.playable)); b.classList.toggle('playable', c.playable);
      b.setAttribute('aria-label', `${c.label} ${STR.colour[c.color] ?? ''}`.trim());
      b.innerHTML = `<span class="hud-chip" aria-hidden="true">${c.glyph}</span><span class="hud-card-label" aria-hidden="true">${c.label}</span>`;
      b.addEventListener('click', () => c.playable ? onPick(c.id) : onReject(c.id, b)); // aria-disabled: focusable, never plays
      return b;
    }));
    mark(selected);
    if (focused) el.querySelector<HTMLElement>(`[data-card="${focused}"]`)?.focus();
  } };
}
