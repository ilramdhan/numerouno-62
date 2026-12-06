import type { Action } from '@numerouno/rules';
import type { OfflineView } from '../offline/host';
import type { Frame } from '../scene/animator';
import type { Selection } from '../scene/handSelect';
import { ampunState, createAmpun } from './ampunButton';
import { cardLabel, createHand, handState } from './hand';
import { createPicker, pickerState, type Chosen, type Field } from './colourPicker';
import { createMeter, meterState } from './mercyMeter';
import { createSeats, seatName, seatsState, winnerState } from './seats';
import { createStack, stackState } from './stackCounter';
import { STR } from './strings';
import './hud.css';

/** QA door (`?hud=meter:21,stack:14,ampun:catch,picker`): forces what the shown view would not show, for evidence captures only. */
export type HudDebug = { meter?: number; stack?: number; ampun?: 'idle' | 'disabled' | 'catch'; picker?: boolean };

/** Parses the `?hud=` value. */
export function parseHudDebug(q: string | null): HudDebug {
  const d: HudDebug = {};
  for (const part of (q ?? '').split(',')) {
    const [k, v] = part.split(':');
    if (k === 'meter' && Number.isFinite(Number(v))) d.meter = Number(v);
    else if (k === 'stack' && Number.isFinite(Number(v))) d.stack = Number(v);
    else if (k === 'ampun' && (v === 'idle' || v === 'disabled' || v === 'catch')) d.ampun = v;
    else if (k === 'picker') d.picker = true;
  }
  return d;
}

/**
 * Mounts the DOM HUD over the canvas (ADR-006). `send` hands a legal action to the game layer (the HUD never changes state);
 * `update` is called every frame with the animator's frame and whether input is locked (animating or host busy).
 */
export function createHud(parent: HTMLElement, send: (a: Action) => void, opts: { reduced: boolean; debug: HudDebug; onColorHover?: (index: number) => void }): { update(f: Frame, locked: boolean): void; hint(text: string): void; destroy(): void; selection(): Readonly<Selection>; hover3d(id: number): void; pick(id: number): void } {
  const root = document.createElement('div'); root.className = 'hud'; root.hidden = true; if (opts.reduced) root.classList.add('reduced');
  let chosen: Chosen = {}, pending = -1, view: OfflineView | null = null, seq = -1;
  let rawView: OfflineView | null = null, locked_ = false, hintTimer: ReturnType<typeof setTimeout> | undefined;
  const hint = document.createElement('div'); hint.className = 'hud-hint'; hint.setAttribute('role', 'alert'); hint.hidden = true;
  const status = document.createElement('div'); status.className = 'hud-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const win = document.createElement('div'); win.className = 'hud-win'; win.hidden = true;
  const seats = createSeats(), stack = createStack();
  const ownMeter = createMeter('large');
  // Card select (M4-FX-03): one path for the strip, the keyboard and the 3D fan. The first pick selects a playable
  // card (it stays raised), picking it again plays it; Escape, a pick of nothing or a new snapshot cancels.
  const sel: Selection = { hover: -1, selected: -1, hoverPlayable: false };
  let hoverStrip = -1, hover3d = -1, playable = new Set<number>();
  const cancel = (): void => { sel.selected = -1; pending = -1; chosen = {}; };
  const pickCard = (id: number): void => {
    if (!view) return;
    if (sel.selected === id) { chosen = {}; pending = id; tryPlay(); return; }
    sel.selected = id; pending = -1; chosen = {};
    hint.textContent = STR.selectHint; hint.hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(() => { hint.hidden = true; }, 2200);
  };
  addEventListener('keydown', e => { if (e.key === 'Escape' && sel.selected >= 0) cancel(); });
  const reject = (_id: number, el: HTMLElement): void => { // F1: an unplayable card shakes and says why (reason from the unlocked view)
    if (!rawView) return;
    const v = rawView;
    hint.textContent = v.phase !== 'playing' || v.current !== v.me || locked_ ? STR.rejectTurn : v.pendingDraw ? STR.rejectStack(v.pendingDraw.total) : STR.rejectMatch;
    hint.hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(() => { hint.hidden = true; }, 2200);
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  };
  const hand = createHand(pickCard, reject, id => { hoverStrip = id; });
  const ampun = createAmpun(type => { if (view) { const a = view.legal.find(x => x.type === type); if (a) send(a); } });
  const draw = btn('hud-draw', STR.draw, () => { const a = view?.legal.find(x => x.type === 'draw'); if (a) send(a); });
  const pass = btn('hud-pass', STR.pass, () => { const a = view?.legal.find(x => x.type === 'pass'); if (a) send(a); });
  const picker = createPicker((f: Field, v) => {
    // Color Roulette victim (D1): the pick is a chooseColor answer, not part of a card play.
    const answer = pending < 0 && view?.legal.find(a => a.type === 'chooseColor' && a.color === v);
    if (answer) { send(answer); return; }
    chosen = { ...chosen, [f]: v }; tryPlay();
  }, cancel, (_f, i) => opts.onColorHover?.(i));
  const dock = document.createElement('div'); dock.className = 'hud-dock';
  const strip = document.createElement('div'); strip.className = 'hud-strip';
  strip.append(ownMeter.el, draw, pass);
  dock.append(strip, hand.el, ampun.el);
  root.append(seats.el, status, hint, stack.el, win, picker.el, dock);
  parent.append(root);

  function btn(cls: string, text: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button'); b.type = 'button'; b.className = `hud-btn ${cls}`; b.textContent = text; b.addEventListener('click', fn); return b;
  }
  /** Sends the pending card once the picker has nothing left to ask; a card that is no longer legal drops the pick. */
  function tryPlay(): void {
    if (!view || pending < 0) return;
    const s = pickerState(view.legal, pending, chosen);
    if (s.kind === 'done') { cancel(); send(s.action); } else if (s.kind === 'closed') cancel(); // played: the raise eases out as the card leaves
  }

  return { destroy() { root.remove(); }, selection: () => sel, hover3d(id) { hover3d = id; }, pick(id) {
    if (id < 0) { if (sel.selected >= 0) cancel(); return; }
    if (playable.has(id)) { pickCard(id); return; }
    const el = hand.el.querySelector<HTMLElement>(`[data-card="${id}"]`);
    if (el) reject(id, el);
  }, hint(text) { hint.textContent = text; hint.hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(() => { hint.hidden = true; }, 2200); }, update(f, locked) {
    const v = f.view;
    if (!v) return;
    root.hidden = false;
    if (v.seq !== seq) { seq = v.seq; cancel(); } // a new snapshot closes any open pick
    rawView = v; locked_ = locked;
    view = locked ? { ...v, legal: [] } : v;
    const d = opts.debug, lim = v.config.mercyLimit;
    const roulette = view.legal.filter(a => a.type === 'chooseColor').map(a => (a as { color: string }).color);
    const ps = pending >= 0 ? pickerState(view.legal, pending, chosen) : roulette.length ? { kind: 'choose' as const, field: 'color' as const, options: roulette } : { kind: 'closed' as const };
    picker.update(d.picker ? { kind: 'choose', field: 'color', options: ['red', 'yellow', 'green', 'blue'] } : ps, s => seatName(v, s), id => cardLabel(v.cards[id]!.type));
    seats.update(v, seatsState(v, f.fx));
    ownMeter.el.hidden = !v.config.mercyEnabled;
    ownMeter.update(meterState(d.meter ?? v.hand.length, lim));
    const st = stackState(d.stack ? { ...v, pendingDraw: { total: d.stack, lastValue: 2 } } : v, f.fx);
    stack.update(st, seatName(v, st.victim));
    const h = handState(view, locked);
    playable.clear();
    for (const c of h.cards) if (c.playable) playable.add(c.id);
    if (sel.selected >= 0 && !playable.has(sel.selected)) cancel(); // no longer playable (locked, or gone): nothing stays raised
    sel.hover = hoverStrip >= 0 ? hoverStrip : hover3d; sel.hoverPlayable = playable.has(sel.hover);
    hand.update(h, sel.selected);
    draw.disabled = !h.draw; pass.disabled = !h.pass; pass.hidden = !view.legal.some(a => a.type === 'pass');
    const as = d.ampun ? { kind: d.ampun, offender: 1 } : ampunState(view);
    ampun.update(as, locked && !d.ampun, seatName(v, as.offender));
    const w = winnerState(v, f.fx);
    win.hidden = !w;
    if (w) { win.textContent = STR.wins(seatName(v, w.seat)); win.style.transform = `scale(${0.6 + 0.4 * w.pop})`; }
    const spec = v.me < 0 || !!v.players[v.me]?.eliminated; // spectator or mercy-eliminated: no hand, no actions
    dock.hidden = spec; ownMeter.el.hidden = spec || !v.config.mercyEnabled;
    status.textContent = spec && v.phase === 'playing' ? STR.spectating : v.phase === 'roundOver' ? STR.roundOver : v.current === v.me ? STR.yourTurn : STR.turnOf(seatName(v, v.current));
  } };
}
