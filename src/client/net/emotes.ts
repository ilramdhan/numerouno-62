// M2-E4-S02 emote chips: bar (toggle + 12 chips), bubbles near the sender's nameplate (toast for spectators), per-player mute.
// Mute is client-only and keyed by seat; a spectator has no seat, so it is keyed by name. Pure `senderKey`/`isMuted` are unit-tested.
import emoteCfg from '../../../data/config/emotes.json';
import type { ServerMessage } from '@numerouno/protocol';
import { t } from '../i18n';

type Emote = Extract<ServerMessage, { type: 'emote' }>;
/** Chip ids in wire order (data/config/emotes.json); wire `emote` is an index into this list. */
export const EMOTE_IDS: readonly string[] = emoteCfg.chips;
/** Mute key of an emote's sender: `seat:N` or `spec:NAME`. */
export const senderKey = (m: Pick<Emote, 'seat' | 'name'>): string => (m.seat === null ? `spec:${m.name ?? ''}` : `seat:${m.seat}`);
/** True when `m` should be dropped (sender muted, or an id this build has no chip for). */
export const isMuted = (muted: ReadonlySet<string>, m: Pick<Emote, 'seat' | 'name' | 'emote'>): boolean => muted.has(senderKey(m)) || m.emote >= EMOTE_IDS.length;

const BUBBLE_MS = 2200;
/** Mounts the chip bar and the toast. `bubbleAt(seat)` returns the nameplate to anchor a bubble to (null ⇒ toast). */
export function createEmotes(send: (emote: number) => void, bubbleAt: (seat: number) => HTMLElement | null): { show(m: Emote): void; muted: Set<string>; stop(): void } {
  const muted = new Set<string>();
  const mk = (tag: string, cls: string): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };
  const wrap = mk('div', 'emote-bar'), toggle = mk('button', 'emote-toggle') as HTMLButtonElement, panel = mk('div', 'emote-panel'), toast = mk('div', 'emote-toast');
  toggle.type = 'button'; toggle.textContent = t('emote.title'); toggle.setAttribute('aria-expanded', 'false');
  panel.hidden = true; panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', t('emote.title')); toast.hidden = true; toast.setAttribute('role', 'status');
  toggle.onclick = () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); };
  EMOTE_IDS.forEach((id, i) => {
    const b = mk('button', 'emote-chip') as HTMLButtonElement; b.type = 'button'; b.textContent = t(`emote.${id}`); b.dataset.emote = id;
    b.onclick = () => { send(i); panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); };
    panel.append(b);
  });
  wrap.append(panel, toggle); document.body.append(wrap, toast);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void): void => { const h = setTimeout(() => { timers.delete(h); fn(); }, BUBBLE_MS); timers.add(h); };
  return {
    muted,
    show(m) {
      if (isMuted(muted, m)) return;
      const text = t(`emote.${EMOTE_IDS[m.emote]}`), plate = m.seat === null ? null : bubbleAt(m.seat);
      if (plate) { const b = mk('span', 'emote-bubble'); b.textContent = text; plate.append(b); later(() => b.remove()); return; }
      toast.textContent = m.seat === null ? `${m.name ?? ''}: ${text}` : `${t('hud.seat', { n: m.seat })}: ${text}`; toast.hidden = false;
      later(() => { toast.hidden = true; });
    },
    stop() { timers.forEach(clearTimeout); wrap.remove(); toast.remove(); },
  };
}
