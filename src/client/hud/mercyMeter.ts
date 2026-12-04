import largeSafe from '../../../assets/m1/ui/mercy_meter_large_safe.svg?raw';
import largeWarn from '../../../assets/m1/ui/mercy_meter_large_warn.svg?raw';
import largeShattered from '../../../assets/m1/ui/mercy_meter_large_shattered.svg?raw';
import miniSafe from '../../../assets/m1/ui/mercy_meter_mini_safe.svg?raw';
import miniWarn from '../../../assets/m1/ui/mercy_meter_mini_warn.svg?raw';
import miniShattered from '../../../assets/m1/ui/mercy_meter_mini_shattered.svg?raw';
import { STR } from './strings';

export type Tier = 'safe' | 'warn' | 'shattered';
export type MeterState = { tier: Tier; ratio: number; label: string; glow: boolean; count: number; limit: number };

/** Pure mapping (ui-hud.md §4): safe below a third, warn up to the limit, shattered at the limit; glow from 80% (20 of 25). */
export function meterState(count: number, limit: number): MeterState {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, count / limit)) : 0;
  return { tier: count >= limit ? 'shattered' : ratio >= 1 / 3 ? 'warn' : 'safe', ratio, label: `${count}/${limit}`, glow: ratio >= 0.8, count, limit };
}

// ponytail: track lengths read off the art (path 133..315 + r15 caps, mini 69..155 + r11); re-measure if the SVGs are redrawn.
const ART = { large: { safe: largeSafe, warn: largeWarn, shattered: largeShattered, track: 212 }, mini: { safe: miniSafe, warn: miniWarn, shattered: miniShattered, track: 108 } };
let uid = 0;

/** One meter: builds its SVG on a tier change (ids made unique, since clip-path urls resolve document-wide) and resizes the fill clip rect. */
export function createMeter(kind: 'large' | 'mini'): { el: HTMLElement; update(s: MeterState): void } {
  const el = document.createElement('div');
  el.className = `hud-meter hud-meter-${kind}`;
  el.setAttribute('role', 'meter');
  const art = document.createElement('span'); art.setAttribute('aria-hidden', 'true'); art.className = 'hud-meter-art';
  const label = document.createElement('span'); label.className = 'hud-meter-label';
  el.append(art, label);
  let tier: Tier | '' = '', rect: SVGRectElement | null = null, key = '';
  return { el, update(s) {
    const k = `${s.tier}|${s.ratio}|${s.label}|${s.glow}`;
    if (k === key) return;
    key = k;
    if (s.tier !== tier) {
      tier = s.tier; const n = ++uid;
      art.innerHTML = ART[kind][s.tier].replace(/id="([^"]+)"/g, `id="$1-${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${n})`);
      rect = art.querySelector<SVGRectElement>('rect[id*="-fill-clip-rect"]');
    }
    rect?.setAttribute('width', String(ART[kind].track * s.ratio));
    el.classList.toggle('glow', s.glow);
    el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', String(s.limit)); el.setAttribute('aria-valuenow', String(Math.min(s.count, s.limit)));
    el.setAttribute('aria-label', STR.mercyOf(s.count, s.limit));
    label.textContent = s.label;
  } };
}
