// M1-E4-S05 menu overlay (ADR-006 vanilla DOM): mounts the three screens over the title scene and runs the state machine.
import { createCustomEditor } from './customEditor';
import { createModeSelect } from './modeSelect';
import { createSettings } from './settings';
import { reduce, initialState, parseSettings, serializeSettings, startRequest, type MenuEvent, type MenuState, type Mode, type Screen as Name, type Settings, type StartRequest } from './state';
import type { Screen } from './dom';
import { setLocale } from '../i18n';
import './menu.css';

const KEY = 'nu62.settings';
/** Loads saved settings (defaults on any failure: storage may be blocked on file://). */
export function loadSettings(): Settings { try { return parseSettings(localStorage.getItem(KEY)); } catch { return parseSettings(null); } }
function saveSettings(s: Settings): void { try { localStorage.setItem(KEY, serializeSettings(s)); } catch { /* ponytail: private mode / blocked storage just forgets; add a toast if it matters */ } }

/** QA door `?menu=modes|custom|settings|customError`: opens a screen directly. */
export function parseMenuDebug(q: string | null): 'modes' | 'custom' | 'settings' | 'customError' | undefined {
  return q === 'modes' || q === 'custom' || q === 'settings' || q === 'customError' ? q : undefined;
}

/** Mounts the menu. `onStart` gets the validated start request; `show()` brings the menu back after a match. */
export function createMenu(parent: HTMLElement, onStart: (r: StartRequest) => void, debug?: ReturnType<typeof parseMenuDebug>): { show(): void; hide(): void; readonly settings: Settings } {
  let s: MenuState = initialState(loadSettings());
  if (debug === 'custom' || debug === 'customError') s = reduce(s, { type: 'select', mode: 'custom' });
  if (debug === 'customError') s = reduce(s, { type: 'setKnob', key: 'mercyLimit', raw: '99' });
  if (debug === 'settings') s = reduce(s, { type: 'settings' });
  setLocale(s.settings.lang);
  const root = document.createElement('div'); root.className = 'menu';
  let screens!: Record<Name, Screen>;
  let shown: Name | undefined;
  // Static labels are read when a screen is built, so a language switch rebuilds the screens (state is kept).
  const build = (): void => {
    screens = {
      modes: createModeSelect(() => s, (mode: Mode) => send({ type: 'select', mode }), start, () => send({ type: 'settings' })),
      custom: createCustomEditor(() => s, send, start, () => send({ type: 'back' })),
      settings: createSettings(() => s, send, () => send({ type: 'back' })),
    };
    root.replaceChildren(...Object.values(screens).map(sc => sc.root));
    shown = undefined;
  };
  const send = (e: MenuEvent): void => {
    const prev = s.settings; s = reduce(s, e);
    if (s.settings !== prev) saveSettings(s.settings);
    if (s.settings.lang !== prev.lang) { setLocale(s.settings.lang); build(); }
    sync();
  };
  const start = (): void => { const r = startRequest(s); if (r) onStart(r); };
  function sync(): void {
    for (const [n, sc] of Object.entries(screens) as [Name, Screen][]) sc.root.hidden = n !== s.screen;
    screens[s.screen].update();
    if (shown !== s.screen) { shown = s.screen; screens[s.screen].root.querySelector<HTMLElement>('[aria-checked=true], button, input, select')?.focus({ preventScroll: true }); }
  }
  build(); parent.append(root); sync();
  return { show() { root.hidden = false; }, hide() { root.hidden = true; }, get settings() { return s.settings; } };
}
