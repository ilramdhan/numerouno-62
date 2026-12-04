import { KNOBS } from './rulesConfig';
import { el, type Screen } from './dom';
import { KNOB_GROUPS, defaultCount, familyTypes, validateDraft, type MenuEvent, type MenuState } from './state';
import noMercy from '../../../data/config/modes/noMercy.json';
import { MSTR } from './strings';

type Spec = { type: 'int' | 'bool' | 'enum'; min?: number; max?: number; values?: readonly (string | number)[] };
const defaultOf = (key: string): unknown => key === 'mode' ? 'custom' : key === 'players' ? 4 : (noMercy as Record<string, unknown>)[key];
const showDefault = (key: string, v: unknown): string => typeof v === 'boolean' ? (v ? MSTR.yes : MSTR.no) : (KNOBS as Record<string, Spec>)[key]!.type === 'enum' ? MSTR.enumName(key, v) : String(v);

/**
 * Custom editor. Controls are generated from the KNOBS table (int -> number input, bool -> checkbox, enum -> select),
 * built once so typing never loses focus; `update` only syncs values, inline errors and the Start button.
 */
export function createCustomEditor(get: () => MenuState, send: (e: MenuEvent) => void, start: () => void, back: () => void): Screen {
  const root = el('section', 'menu-screen menu-editor', '', { 'aria-labelledby': 'menu-ed-h' });
  root.append(el('h1', 'menu-title', MSTR.modes.custom![0], { id: 'menu-ed-h' }));
  const summary = el('p', 'menu-summary', '', { role: 'status', 'aria-live': 'polite' });
  const form = el('div', 'menu-form');
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement>(), errs = new Map<string, HTMLElement>();

  const errSlot = (key: string, id: string): HTMLElement => { const e = el('span', 'menu-error', '', { id: `${id}-err` }); errs.set(key, e); return e; };
  for (const [group, keys] of Object.entries(KNOB_GROUPS)) {
    const fs = el('fieldset', 'menu-group'); fs.append(el('legend', 'menu-legend', MSTR.groups[group]!));
    for (const key of keys) {
      const k = (KNOBS as Record<string, Spec>)[key]!, id = `knob-${key}`;
      let c: HTMLInputElement | HTMLSelectElement;
      if (k.type === 'bool') { c = el('input', 'menu-check', '', { type: 'checkbox' }); c.onchange = () => send({ type: 'setKnob', key, raw: (c as HTMLInputElement).checked }); }
      else if (k.type === 'int') { c = el('input', 'menu-input', '', { type: 'number', step: '1', min: String(k.min), max: String(k.max), inputmode: 'numeric' }); c.oninput = () => send({ type: 'setKnob', key, raw: c.value }); }
      else {
        c = el('select', 'menu-input'); for (const v of k.values!) c.append(el('option', '', MSTR.enumName(key, v), { value: String(v) }));
        c.onchange = () => send({ type: 'setKnob', key, raw: c.value });
      }
      c.id = id; c.setAttribute('aria-describedby', `${id}-err`); inputs.set(key, c);
      const row = el('div', 'menu-row'), l = el('label', 'menu-field', '', { for: id });
      const hint = k.type === 'int' ? `${k.min}–${k.max}` : '';
      l.append(el('span', 'menu-label', MSTR.knobs[key]!), c);
      row.append(l, el('span', 'menu-default', [hint, MSTR.defaultIs(showDefault(key, defaultOf(key)))].filter(Boolean).join(' · ')), errSlot(key, id));
      fs.append(row);
    }
    form.append(fs);
  }

  // Deck types: rebuilt when the mode (and so the card family) changes.
  const deck = el('fieldset', 'menu-group'); deck.append(el('legend', 'menu-legend', MSTR.deckTypes));
  const deckBody = el('div', 'menu-types'), deckErr = errSlot('cardCounts', 'cards'), typeErr = errSlot('enabledCardTypes', 'types');
  deck.append(deckBody, deckErr, typeErr); form.append(deck);
  let family = '';
  const typeRows = new Map<string, { on: HTMLInputElement; n: HTMLInputElement; err: HTMLElement }>();
  function buildDeck(mode: unknown): void {
    family = String(mode); deckBody.textContent = ''; typeRows.clear();
    for (const t of familyTypes(mode)) {
      const row = el('div', 'menu-type'), on = el('input', 'menu-check', '', { type: 'checkbox', id: `type-${t}`, 'aria-label': MSTR.cardName(t) });
      const n = el('input', 'menu-input menu-count', '', { type: 'number', min: '0', max: '12', step: '1', inputmode: 'numeric', id: `count-${t}`, 'aria-label': `${t} ${MSTR.perColour}`, 'aria-describedby': `count-${t}-err` });
      const err = el('span', 'menu-error', '', { id: `count-${t}-err` });
      on.onchange = () => send({ type: 'toggleType', cardType: t, on: on.checked });
      n.oninput = () => send({ type: 'setCount', cardType: t, raw: n.value });
      row.append(el('label', 'menu-type-name', MSTR.cardName(t), { for: `type-${t}` }), on, n, err); deckBody.append(row); typeRows.set(t, { on, n, err });
    }
  }

  const reset = el('button', 'menu-btn menu-danger', MSTR.reset, { type: 'button' }); reset.onclick = () => send({ type: 'reset' });
  const foot = el('div', 'menu-foot');
  const go = el('button', 'menu-btn menu-primary', MSTR.start, { type: 'button' }); go.onclick = start;
  const bk = el('button', 'menu-btn', MSTR.back, { type: 'button' }); bk.onclick = back;
  foot.append(go, reset, bk);
  root.append(summary, form, foot);

  return {
    root,
    update() {
      const { draft } = get(), { errors } = validateDraft(draft);
      if (family !== String(draft.knobs.mode)) buildDeck(draft.knobs.mode);
      for (const [key, c] of inputs) {
        const v = draft.knobs[key], bad = key in errors;
        if (document.activeElement !== c) { if (c instanceof HTMLInputElement && c.type === 'checkbox') c.checked = v === true; else c.value = typeof v === 'number' && Number.isNaN(v) ? '' : String(v); }
        c.setAttribute('aria-invalid', String(bad)); errs.get(key)!.textContent = errors[key] ?? '';
      }
      for (const [t, r] of typeRows) {
        const bad = `cardCounts.${t}` in errors;
        r.on.checked = draft.enabled.includes(t); r.n.disabled = !r.on.checked;
        if (document.activeElement !== r.n) { const n = draft.counts[t] ?? defaultCount(t); r.n.value = Number.isNaN(n) ? '' : String(n); }
        r.n.setAttribute('aria-invalid', String(bad)); r.err.textContent = errors[`cardCounts.${t}`] ?? '';
      }
      errs.get('cardCounts')!.textContent = errors.cardCounts ?? ''; errs.get('enabledCardTypes')!.textContent = errors.enabledCardTypes ?? '';
      const n = Object.keys(errors).length;
      summary.textContent = n ? MSTR.summaryInvalid(n) : MSTR.summaryOk; summary.classList.toggle('bad', n > 0);
      go.disabled = n > 0;
    },
  };
}
