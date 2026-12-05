// M4-E2-S03 particle pool (vfx-audio-cues.md §2): fixed typed arrays allocated once at load, so emitting and
// updating never allocate (no GC in play). The arrays are the per-instance GPU attributes the renderer uploads
// as they are. Pure: no three.js, no DOM. When the pool is full an emit takes the slot at the cursor (an old
// particle), so the live count never passes the cap.

/** What a particle is, so a caller can cap one effect (`liveOf`) without scanning. */
export const KINDS = ['puff', 'spark', 'confetti', 'scatter'] as const;
export type Kind = (typeof KINDS)[number];

/** Fraction of its life over which a particle fades out at the end. */
const FADE = 0.4;

export type Pool = {
  readonly cap: number;
  /** Per instance: world x,y,z (3) · size · atlas uv rect u0,v0,u1,v1 (4) · colour r,g,b,alpha (4). Dead slots have size 0. */
  readonly pos: Float32Array; readonly size: Float32Array; readonly uv: Float32Array; readonly col: Float32Array;
  /** Highest used slot + 1: the instance count to draw. */
  readonly hi: number;
  /** Particles alive now. */
  readonly live: number;
  /** Alive particles of one kind. */
  liveOf(kind: Kind): number;
  /**
   * Starts a particle. `spr` is an index into the uv table, `frames` > 1 plays consecutive sprites over its life,
   * `grow` is size added per second, `grav` pulls it down (units/s²), `rgb` tints (0..1 each).
   */
  emit(kind: Kind, spr: number, frames: number, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    size: number, grow: number, grav: number, life: number, r: number, g: number, b: number): void;
  /** Advances every live particle by dt seconds and rewrites the instance arrays. */
  update(dt: number): void;
  /** Kills everything. */
  clear(): void;
};

/** `uvs` is the sprite table: one `[u0, v0, u1, v1]` per sprite id (the atlas json's `uv`). */
export function createPool(cap: number, uvs: readonly (readonly number[])[]): Pool {
  const n = Math.max(1, Math.floor(cap));
  const pos = new Float32Array(n * 3), size = new Float32Array(n), uv = new Float32Array(n * 4), col = new Float32Array(n * 4);
  const vel = new Float32Array(n * 3), age = new Float32Array(n), life = new Float32Array(n), grow = new Float32Array(n), grav = new Float32Array(n), base = new Float32Array(n), size0 = new Float32Array(n);
  const frames = new Uint8Array(n), alive = new Uint8Array(n), kind = new Uint8Array(n), tint = new Float32Array(n * 3);
  const counts = new Uint16Array(KINDS.length);
  let cursor = 0, hi = 0, live = 0;

  const kill = (i: number): void => { alive[i] = 0; size[i] = 0; col[i * 4 + 3] = 0; counts[kind[i]!]!--; live--; };
  const pool: Pool = {
    cap: n,
    pos, size, uv, col,
    get hi() { return hi; },
    get live() { return live; },
    liveOf: k => counts[KINDS.indexOf(k)]!,
    emit(k, spr, fr, x, y, z, vx, vy, vz, sz, gw, gr, lf, r, g, b) {
      let i = -1;
      for (let s = 0; s < n; s++) { const j = (cursor + s) % n; if (!alive[j]) { i = j; break; } }
      if (i < 0) { i = cursor; kill(i); } // full: the cursor's particle is the one reused
      cursor = (i + 1) % n;
      alive[i] = 1; kind[i] = KINDS.indexOf(k); counts[kind[i]!]!++; live++; if (i + 1 > hi) hi = i + 1;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      age[i] = 0; life[i] = Math.max(1e-3, lf); size0[i] = sz; grow[i] = gw; grav[i] = gr; base[i] = spr; frames[i] = Math.max(1, fr);
      tint[i * 3] = r; tint[i * 3 + 1] = g; tint[i * 3 + 2] = b;
    },
    update(dt) {
      let top = 0;
      for (let i = 0; i < hi; i++) {
        if (!alive[i]) continue;
        const a = (age[i]! += dt);
        if (a >= life[i]!) { kill(i); continue; }
        const f = a / life[i]!;
        vel[i * 3 + 1] = vel[i * 3 + 1]! - grav[i]! * dt;
        pos[i * 3] = pos[i * 3]! + vel[i * 3]! * dt; pos[i * 3 + 1] = pos[i * 3 + 1]! + vel[i * 3 + 1]! * dt; pos[i * 3 + 2] = pos[i * 3 + 2]! + vel[i * 3 + 2]! * dt;
        size[i] = size0[i]! + grow[i]! * a;
        const t = uvs[Math.min(uvs.length - 1, base[i]! + Math.min(frames[i]! - 1, Math.floor(f * frames[i]!)))]!;
        uv[i * 4] = t[0]!; uv[i * 4 + 1] = t[1]!; uv[i * 4 + 2] = t[2]!; uv[i * 4 + 3] = t[3]!;
        col[i * 4] = tint[i * 3]!; col[i * 4 + 1] = tint[i * 3 + 1]!; col[i * 4 + 2] = tint[i * 3 + 2]!;
        col[i * 4 + 3] = f > 1 - FADE ? (1 - f) / FADE : 1;
        top = i + 1;
      }
      hi = top;
    },
    clear() { for (let i = 0; i < hi; i++) if (alive[i]) kill(i); hi = 0; },
  };
  return pool;
}
