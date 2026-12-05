// M4-E2-S03 reduced-motion equivalents (vfx-audio-cues.md §3): what stands in for a particle effect when motion is
// reduced. Plain DOM, no particles, no animation: a steady element that appears and goes after `hold` seconds.
// Kinds come from data/config/vfx.json `static` (vfxConfig.ts STATIC_KINDS); `none` and `counter` draw nothing here
// (the stamp / "+N kartu" ticker / win label already carry those events).
import { t } from '../i18n';
import type { StaticKind } from '../scene/vfxConfig';

/** Screen position of a seat in CSS px, or null when unknown (then the label sits at the top centre). */
export type Anchor = { readonly x: number; readonly y: number } | null;

/** The text a static kind shows (null = draws nothing). */
export const staticText = (kind: StaticKind): string | null => (kind === 'label' ? t('vfx.static.eliminated') : kind === 'spotlight' ? t('vfx.static.spotlight') : null);

/** Shows the static equivalent of an effect at `at`, removing it after `hold` s. Returns the element, or null for `none`/`counter`/`tint`. */
export function showStatic(parent: HTMLElement, kind: StaticKind, hold: number, at: Anchor = null): HTMLElement | null {
  const text = staticText(kind);
  if (text === null) return null;
  const el = document.createElement('div');
  el.className = `vfx-static vfx-static-${kind}`; el.setAttribute('role', 'status');
  if (kind === 'spotlight') {
    // a steady warm radial glow behind the win label (never dark), the label itself names the winner
    el.style.cssText = 'position:fixed;left:50%;top:30%;width:min(80vw,520px);aspect-ratio:1;translate:-50% -50%;border-radius:50%;pointer-events:none;z-index:2;mix-blend-mode:screen;background:radial-gradient(circle,rgba(255,214,102,.85),rgba(255,214,102,.4) 45%,rgba(255,214,102,0) 70%)';
    el.textContent = ''; el.setAttribute('aria-label', text);
  } else {
    el.textContent = text;
    el.style.cssText = `position:fixed;left:${at ? at.x : innerWidth / 2}px;top:${at ? at.y : 120}px;translate:-50% -50%;pointer-events:none;z-index:3;font:400 18px 'Bungee',sans-serif;color:#FAF3E7;background:#B23A3A;border:2px solid #3B332C;border-radius:12px;padding:4px 12px;white-space:nowrap`;
  }
  parent.appendChild(el);
  setTimeout(() => el.remove(), hold * 1000);
  return el;
}
