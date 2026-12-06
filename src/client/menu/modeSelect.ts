import normalArt from '../../../assets/m1/ui/mode_normal.webp?url';
import noMercyArt from '../../../assets/m1/ui/mode_nomercy.webp?url';
import expansionArt from '../../../assets/m1/ui/mode_expansion.webp?url';
import allWildArt from '../../../assets/m1/ui/mode_allwild.webp?url';
import customArt from '../../../assets/m1/ui/mode_custom.webp?url';
import { el, type Screen } from './dom';
import { MODES, type Mode, type MenuState } from './state';
import { MSTR } from './strings';

const ART: Record<Mode, string> = { normal: normalArt, noMercy: noMercyArt, expansion: expansionArt, allWild: allWildArt, custom: customArt };

/** Mode select: five mode cards (radio-style buttons), Start, and a link to Settings. */
export function createModeSelect(get: () => MenuState, pick: (m: Mode) => void, start: () => void, settings: () => void, online: () => void, account: (s: 'profile' | 'history' | 'board' | 'friends') => void): Screen {
  const root = el('section', 'menu-screen menu-modes', '', { 'aria-labelledby': 'menu-modes-h' });
  root.append(el('h1', 'menu-title', MSTR.title), el('h2', 'menu-sub', MSTR.pick, { id: 'menu-modes-h' }));
  const list = el('div', 'menu-cards', '', { role: 'radiogroup', 'aria-labelledby': 'menu-modes-h' });
  const cards = MODES.map(m => {
    const b = el('button', 'menu-card', '', { type: 'button', role: 'radio', 'data-mode': m });
    const [name, tag] = MSTR.modes[m]!;
    const img = el('img', 'menu-card-art', '', { src: ART[m], alt: '', width: '512', height: '512' });
    const t = el('span', 'menu-card-text'); t.append(el('span', 'menu-card-name', name), el('span', 'menu-card-tag', tag));
    b.append(img, t); b.onclick = () => pick(m);
    return b;
  });
  list.append(...cards);
  const foot = el('div', 'menu-foot');
  const go = el('button', 'menu-btn menu-primary', MSTR.start, { type: 'button' }); go.onclick = start;
  const set = el('button', 'menu-btn', MSTR.settings, { type: 'button' }); set.onclick = settings;
  const on = el('button', 'menu-btn', MSTR.online, { type: 'button', id: 'menu-online' }); on.onclick = online;
  foot.append(go, on, set);
  const acc = el('div', 'menu-foot menu-account', '', { role: 'group', 'aria-label': MSTR.account });
  for (const [k, label] of [['profile', MSTR.profile], ['history', MSTR.history], ['board', MSTR.board], ['friends', MSTR.friends]] as const) {
    const b = el('button', 'menu-btn', label, { type: 'button', 'data-account': k }); b.onclick = () => account(k); acc.append(b);
  }
  root.append(list, foot, acc);
  return { root, update() { const sel = get().selected; for (const c of cards) c.setAttribute('aria-checked', String(c.dataset.mode === sel)); } };
}
