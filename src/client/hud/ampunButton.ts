import type { OfflineView } from '../offline/host';
import idle from '../../../assets/m1/ui/btn_ampun_idle.svg?url';
import hover from '../../../assets/m1/ui/btn_ampun_hover.svg?url';
import pressed from '../../../assets/m1/ui/btn_ampun_pressed.svg?url';
import disabled from '../../../assets/m1/ui/btn_ampun_disabled.svg?url';
import catchArt from '../../../assets/m1/ui/btn_ampun_catch.svg?url';
import { STR } from './strings';

export type AmpunState = { kind: 'idle' | 'disabled' | 'catch'; offender: number };

/** Pure: own call legal -> idle; an open catch window -> catch; neither -> disabled. Legal off turn too. */
export function ampunState(view: OfflineView): AmpunState {
  const has = (t: string) => view.legal.some(a => a.type === t);
  return { kind: has('call') ? 'idle' : has('catch') ? 'catch' : 'disabled', offender: view.catchWindow?.offender ?? -1 };
}

/** The brand button: one <button>, art swapped by state and by hover / press. `onPress` receives the action type to send. */
export function createAmpun(onPress: (type: 'call' | 'catch') => void): { el: HTMLButtonElement; update(s: AmpunState, locked: boolean, offenderName: string): void } {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'hud-ampun';
  const img = document.createElement('img'); img.alt = ''; el.append(img);
  let s: AmpunState = { kind: 'disabled', offender: -1 }, over = false, down = false, last = '';
  const art = () => s.kind === 'disabled' ? disabled : s.kind === 'catch' ? catchArt : down ? pressed : over ? hover : idle;
  const paint = () => { const u = art(); if (u !== last) { last = u; img.src = u; } };
  el.addEventListener('pointerenter', () => { over = true; paint(); });
  el.addEventListener('pointerleave', () => { over = down = false; paint(); });
  el.addEventListener('pointerdown', () => { down = true; paint(); });
  el.addEventListener('pointerup', () => { down = false; paint(); });
  el.addEventListener('click', () => { if (s.kind !== 'disabled' && !el.disabled) onPress(s.kind === 'catch' ? 'catch' : 'call'); });
  return { el, update(next, locked, offenderName) {
    s = next; paint();
    el.dataset.state = s.kind; el.disabled = s.kind === 'disabled' || locked;
    el.setAttribute('aria-label', s.kind === 'catch' ? `${STR.catch} ${offenderName}` : s.kind === 'idle' ? STR.ampun : STR.ampunDisabled);
  } };
}
