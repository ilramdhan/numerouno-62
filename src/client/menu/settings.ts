import { el, type Screen } from './dom';
import type { MenuEvent, MenuState, Settings } from './state';
import { MSTR } from './strings';
import { t } from '../i18n';
import { ARENA_BUILT } from '../scene/arenaUrls';

/** Settings: language, motion profile, mute, player count 2-10, bot mix, arena (only the arenas this build carries). Stored by the menu; the audio layer reads `muted` when it exists. */
export function createSettings(get: () => MenuState, send: (e: MenuEvent) => void, back: () => void): Screen {
  const root = el('section', 'menu-screen menu-settings', '', { 'aria-labelledby': 'menu-set-h' });
  root.append(el('h1', 'menu-title', MSTR.settings, { id: 'menu-set-h' }));
  const form = el('div', 'menu-form');
  const field = (label: string, control: HTMLElement, id: string): void => {
    const l = el('label', 'menu-field', '', { for: id }); l.append(el('span', 'menu-label', label), control); form.append(l);
  };
  const select = (key: keyof Settings, opts: Record<string, string>, id: string): HTMLSelectElement => {
    const s = el('select', 'menu-input', '', { id });
    for (const [v, t] of Object.entries(opts)) s.append(el('option', '', t, { value: v }));
    s.onchange = () => send({ type: 'setSetting', key, raw: s.value });
    return s;
  };
  const lang = select('lang', MSTR.langOpt, 'set-lang'), motion = select('motion', MSTR.motionOpt, 'set-motion'), mix = select('botMix', MSTR.botOpt, 'set-mix'), quality = select('quality', MSTR.qualityOpt, 'set-quality');
  const arena = select('arena', Object.fromEntries(Object.entries(MSTR.arenaOpt).filter(([id]) => ARENA_BUILT(id))), 'set-arena');
  const players = el('input', 'menu-input', '', { id: 'set-players', type: 'number', min: '2', max: '10', step: '1', inputmode: 'numeric' });
  players.onchange = () => send({ type: 'setSetting', key: 'players', raw: players.value });
  const muted = el('input', 'menu-check', '', { id: 'set-muted', type: 'checkbox' });
  muted.onchange = () => send({ type: 'setSetting', key: 'muted', raw: muted.checked });
  field(MSTR.language, lang, 'set-lang'); field(MSTR.motion, motion, 'set-motion'); field(MSTR.players, players, 'set-players'); field(MSTR.botMix, mix, 'set-mix'); field(MSTR.muted, muted, 'set-muted'); field(MSTR.quality, quality, 'set-quality');
  if (arena.options.length > 1) field(MSTR.arena, arena, 'set-arena'); // the single-file build carries Warung only: no choice to show
  const foot = el('div', 'menu-foot'), b = el('button', 'menu-btn menu-primary', MSTR.back, { type: 'button' }); b.onclick = back; foot.append(b);
  // Privacy policy (M4-E5-S01): in-app so it works offline and in the single-file build; text comes from the i18n tables (id + en).
  const privacy = el('section', 'menu-privacy', '', { 'aria-labelledby': 'menu-priv-h', id: 'menu-privacy' }); privacy.hidden = true;
  privacy.append(el('h2', 'menu-title', t('privacy.title'), { id: 'menu-priv-h' }));
  for (let i = 1; i <= 5; i++) privacy.append(el('p', 'history-meta', t(`privacy.p${i}`)));
  const privBtn = el('button', 'menu-btn', t('privacy.link'), { type: 'button', 'aria-controls': 'menu-privacy', 'aria-expanded': 'false' });
  privBtn.onclick = () => { privacy.hidden = !privacy.hidden; privBtn.setAttribute('aria-expanded', String(!privacy.hidden)); if (!privacy.hidden) privacy.scrollIntoView?.({ block: 'nearest' }); };
  foot.append(privBtn);
  root.append(form, privacy, foot);
  return { root, update() { const s = get().settings; lang.value = s.lang; motion.value = s.motion; mix.value = s.botMix; quality.value = s.quality; arena.value = ARENA_BUILT(s.arena) ? s.arena : 'warung'; if (document.activeElement !== players) players.value = String(s.players); muted.checked = s.muted; } };
}
