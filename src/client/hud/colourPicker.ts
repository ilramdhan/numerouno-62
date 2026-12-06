import type { Action } from '@numerouno/rules';
import { STR } from './strings';

export type Field = 'color' | 'discard' | 'target' | 'top';
export type Chosen = Partial<Record<Field, string | number>>;
export type PickerState =
  | { kind: 'closed' }
  | { kind: 'done'; action: Action }
  | { kind: 'choose'; field: Field; options: (string | number)[] };

const ORDER: Field[] = ['color', 'discard', 'target', 'top'];
type Play = Extract<Action, { type: 'play' }>;

/**
 * Pure: narrows the legal plays of `card` by what was chosen so far. The first field whose remaining values differ
 * is asked next (colour, discard colour, 7-swap target, Discard All top); none left -> the action to send. A plain
 * card is `done` at once; a card with no legal play is `closed`. A coin variant is never picked by default.
 */
export function pickerState(legal: readonly Action[], card: number, chosen: Chosen): PickerState {
  let rest = legal.filter((a): a is Play => a.type === 'play' && a.card === card);
  for (const f of ORDER) if (chosen[f] !== undefined) rest = rest.filter(a => (a[f] as unknown) === chosen[f]);
  if (!rest.length) return { kind: 'closed' };
  for (const f of ORDER) {
    const options = [...new Set(rest.map(a => a[f] as string | number | undefined))].filter(v => v !== undefined) as (string | number)[];
    if (options.length > 1) return { kind: 'choose', field: f, options };
  }
  return { kind: 'done', action: rest.find(a => !a.coin) ?? rest[0]! };
}

const TITLE: Record<Field, string> = { color: STR.pickColor, discard: STR.pickDiscard, target: STR.pickTarget, top: STR.pickTop };
const GLYPH: Record<string, string> = { red: '▲', yellow: '●', green: '◆', blue: '★' };

/** A dialog of option buttons: swatch + shape glyph + name for colours, so colour is never the only cue. */
export function createPicker(onChoose: (field: Field, value: string | number) => void, onCancel: () => void, onHover?: (field: Field, index: number) => void): { el: HTMLElement; update(s: PickerState, name: (seat: number) => string, cardName: (id: number) => string): void } {
  const el = document.createElement('div'); el.className = 'hud-picker'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'false');
  let key = '', opening = false;
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } });
  return { el, update(s, name, cardName) {
    el.hidden = s.kind !== 'choose';
    if (s.kind !== 'choose') { key = ''; return; }
    const k = s.field + s.options.join();
    if (k === key) return;
    key = k;
    el.setAttribute('aria-label', TITLE[s.field]);
    const title = document.createElement('div'); title.className = 'hud-picker-title'; title.textContent = TITLE[s.field];
    const row = document.createElement('div'); row.className = 'hud-picker-row';
    row.append(...s.options.map(v => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hud-pick';
      if (s.field === 'color' || s.field === 'discard') { b.dataset.color = String(v); b.innerHTML = `<span class="hud-chip" aria-hidden="true">${GLYPH[v]}</span><span>${STR.colour[v] ?? v}</span>`; }
      else b.textContent = s.field === 'target' ? name(Number(v)) : cardName(Number(v));
      b.addEventListener('click', () => onChoose(s.field, v));
      if (s.field === 'color' || s.field === 'discard') { // AUDIO-CUES-01 colorHover: pointer or keyboard focus on a colour (never the auto-focus on open)
        const i = s.options.indexOf(v), hover = (): void => { if (!opening) onHover?.(s.field, i); };
        b.addEventListener('pointerenter', hover); b.addEventListener('focus', hover);
      }
      return b;
    }));
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'hud-pick hud-cancel'; cancel.textContent = STR.cancel;
    cancel.addEventListener('click', onCancel);
    el.replaceChildren(title, row, cancel);
    opening = true; row.querySelector<HTMLElement>('button')?.focus(); opening = false;
  } };
}
