import type { OfflineView } from '../offline/host';
import type { Fx } from '../scene/animator';
import stamp2 from '../../../assets/m1/ui/stack_stamp_2.svg?url';
import stamp4 from '../../../assets/m1/ui/stack_stamp_4.svg?url';
import stamp6 from '../../../assets/m1/ui/stack_stamp_6.svg?url';
import stamp8 from '../../../assets/m1/ui/stack_stamp_8.svg?url';
import stamp10 from '../../../assets/m1/ui/stack_stamp_10.svg?url';
import { STR } from './strings';

export type StackState = { visible: boolean; total: number; stamp: 2 | 4 | 6 | 8 | 10; scale: number; opacity: number; victim: number };
const LADDER = [2, 4, 6, 8, 10] as const, URLS = { 2: stamp2, 4: stamp4, 6: stamp6, 8: stamp8, 10: stamp10 };

/** Pure: the running stamp (fx) while it animates, else the shown view's pending total at rest. The stamp art is the ladder rung at or below the total. */
export function stackState(view: OfflineView, fx: Readonly<Fx>): StackState {
  const live = fx.stampTotal > 0, total = live ? fx.stampTotal : view.pendingDraw?.total ?? 0;
  const stamp = [...LADDER].reverse().find(r => r <= total) ?? 2;
  return { visible: total > 0 && (!live || fx.stampOpacity > 0), total, stamp, scale: live ? fx.stampScale : 1, opacity: live ? fx.stampOpacity : 1, victim: view.current };
}

/** Center overlay: stamp art, running total in Bungee, "balas / ambil" hint. */
export function createStack(): { el: HTMLElement; update(s: StackState, victimName: string): void } {
  const el = document.createElement('div'); el.className = 'hud-stack'; el.hidden = true;
  el.setAttribute('role', 'status');
  const img = document.createElement('img'); img.alt = ''; img.className = 'hud-stack-img';
  const num = document.createElement('div'); num.className = 'hud-stack-num';
  const hint = document.createElement('div'); hint.className = 'hud-stack-hint';
  const box = document.createElement('div'); box.className = 'hud-stack-box'; box.append(img, num);
  el.append(box, hint);
  let total = -1, stamp = 0, name = '';
  return { el, update(s, victimName) {
    el.hidden = !s.visible;
    if (!s.visible) return;
    box.style.transform = `scale(${s.scale})`; box.style.opacity = String(s.opacity);
    if (s.stamp !== stamp) { stamp = s.stamp; img.src = URLS[s.stamp]; }
    if (s.total !== total) { total = s.total; num.textContent = `+${s.total}`; el.setAttribute('aria-label', STR.stackTitle(s.total)); }
    if (victimName !== name) { name = victimName; hint.textContent = STR.stackHint(victimName); }
  } };
}
