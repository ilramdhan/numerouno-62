// M4-FX-04 free camera, DOM input layer over freeCam.ts. Loaded lazily with the match (main.ts buildTable),
// so it is not in the boot chunk. Mouse: drag = orbit, right/middle drag = pan, wheel = zoom. Touch: one
// finger = orbit, two = pan (midpoint) + pinch zoom. A press that travels less than `tapPx` stays a tap, so
// the canvas click still selects / cancels a card (handSelect.ts); after a drag `dragged()` tells main.ts to
// drop that click. Keyboard (arrows / + - / R) is read by main.ts, which knows when focus is in a control.
// The reset button lives here: shown only while the view differs from the preset.

import { createFreeCam, type FreeCam, type FreeCamLimits, type FreeCamTuning } from './freeCam';
import type { CameraView } from './cameraMath';
import { t } from '../i18n';

/** The free camera with its input wired to a canvas. */
export type FreeCamInput = {
  /** The pure controller (main.ts calls `step`, keyboard orbit/zoom, `setPreset`, `setLimits`). */
  readonly cam: FreeCam;
  /** True once after a pointer sequence that moved past the tap threshold: the click that follows is not a pick. */
  dragged(): boolean;
  /** Shows / hides the reset button to match `cam.changed`; call once per frame (touches the DOM only on change). */
  sync(): void;
};

/**
 * Wires the free camera to `canvas` and adds the reset-view button to `parent`.
 * @param canvas the WebGL canvas (gets `touch-action: none`)
 * @param parent where the reset button goes (document.body)
 * @param tuning motion profile `freeCam` speeds
 * @param limits the arena's limits
 * @param preset the current layout preset view
 */
export function attachFreeCam(canvas: HTMLCanvasElement, parent: HTMLElement, tuning: FreeCamTuning, limits: FreeCamLimits, preset: CameraView): FreeCamInput {
  const cam = createFreeCam(tuning, limits, preset);
  canvas.style.touchAction = 'none'; // the page must not scroll or zoom under a drag / pinch

  // Pointers down on the canvas: id → last x / y. Two slots are enough (orbit + pan/pinch).
  const pts = new Map<number, { x: number; y: number }>();
  let mode: 'orbit' | 'pan' = 'orbit', sx = 0, sy = 0, travel = 0, dragging = false, wasDrag = false, pinch = 0, midX = 0, midY = 0;
  const twoFinger = (): void => { // midpoint and spread of the first two touches
    let i = 0, ax = 0, ay = 0, bx = 0, by = 0;
    for (const p of pts.values()) { if (i === 0) { ax = p.x; ay = p.y; } else if (i === 1) { bx = p.x; by = p.y; } i++; }
    midX = (ax + bx) / 2; midY = (ay + by) / 2; pinch = Math.hypot(ax - bx, ay - by);
  };
  canvas.addEventListener('pointerdown', e => {
    if (pts.size === 0) { sx = e.clientX; sy = e.clientY; travel = 0; dragging = false; wasDrag = false; mode = e.button === 0 ? 'orbit' : 'pan'; }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { twoFinger(); dragging = true; } // a second finger is never a tap
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size >= 2) {
      const mx = midX, my = midY, spread = pinch;
      twoFinger();
      cam.panPx(midX - mx, midY - my);
      if (spread > 0 && pinch > 0) cam.zoom(spread / pinch); // fingers apart → closer
      return;
    }
    if (!dragging) {
      travel = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (travel < cam.tuning.tapPx) return;
      dragging = true;
    }
    if (mode === 'orbit') cam.orbitPx(dx, dy); else cam.panPx(dx, dy);
  });
  const up = (e: PointerEvent): void => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size === 1) { const p = pts.values().next().value!; sx = p.x; sy = p.y; } // back to one finger: orbit from here
    if (pts.size === 0) wasDrag = dragging;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault()); // right-drag pans
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
    cam.zoom(Math.exp(e.deltaY * px * cam.tuning.wheelZoom));
  }, { passive: false });

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'cam-reset'; btn.hidden = true; btn.disabled = true;
  btn.textContent = t('hud.resetView'); btn.setAttribute('aria-label', t('hud.resetViewLabel'));
  btn.dataset.testid = 'cam-reset';
  btn.addEventListener('click', () => { cam.reset(); btn.blur(); });
  parent.appendChild(btn);
  let shown = false;

  return {
    cam,
    dragged() { const d = wasDrag; wasDrag = false; return d; },
    sync() {
      const c = cam.changed;
      if (c === shown) return;
      shown = c; btn.hidden = !c; btn.disabled = !c;
    },
  };
}
