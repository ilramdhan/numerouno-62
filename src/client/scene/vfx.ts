// M4-E2-S03 particle VFX renderer (vfx-audio-cues.md §1 VFX column, §2 budget). Loaded lazily by main.ts and
// never in the reduced-motion profile (§3: no particles at all). Draw calls: 1 instanced billboard pool (additive)
// + 1 crack decal + 1 rim-tint screen quad = 3 (budget ≤ 6). Never darkens the scene: additive and warm only;
// red appears only for the Sudden Death rim (`suddenDeath`) and the grey-mist elimination scatter.
// ponytail: the rim quad computes its radial falloff in the shader instead of sampling vignette.png (one fewer
// texture, same look). Upgrade: sample assets/m1/vfx/vignette.png if art wants a hand-painted falloff.
import * as THREE from 'three';
import vfxJson from '../../../data/config/vfx.json';
import type { CueName } from '../audio/audioConfig';
import { TABLE, TABLE_Y } from './tablePoses';
import { CUE_EFFECT, loadVfx, sparkTier, type EffectName } from './vfxConfig';
import { createPool, type Pool } from './vfxPool';

const SPRITES = ['dust_0', 'dust_1', 'dust_2', 'dust_3', 'spark', 'confetti_red', 'confetti_yellow', 'confetti_green', 'confetti_blue', 'confetti_gold_strip', 'confetti_gold_dot'] as const;
const S = Object.fromEntries(SPRITES.map((n, i) => [n, i])) as Record<(typeof SPRITES)[number], number>;
// UVs are copied from assets/m1/vfx/vfx_atlas.json into vfx.json `atlas` (a unit test keeps them in step), so the 40 KB atlas json stays out of the bundle.
const uvOf = (n: string): number[] => (vfxJson.atlas as Record<string, number[]>)[n]!;
const UVS = SPRITES.map(uvOf);

/** Validated vfx.json (clamped); the warning mirrors main.ts's other configs. */
export const loadedVfx = loadVfx(vfxJson, vfxJson);
if (loadedVfx.clamped.length || loadedVfx.defaulted.length) console.warn('vfx.json: values clamped or defaulted', loadedVfx.clamped, loadedVfx.defaulted);

export type VfxStats = { readonly live: number; readonly cap: number; readonly drawCalls: number };
export type Vfx = {
  readonly group: THREE.Group;
  /** One sound cue → its effect (the animator's single cue path); cues with no effect are ignored. `at` is the cue's table point. */
  onCue(cue: CueName, at: { x: number; z: number }, total: number): void;
  /** Starts an effect directly (debug hook and tests). */
  play(effect: EffectName, at: { x: number; z: number }, total?: number): void;
  update(dt: number): void;
  readonly stats: VfxStats;
};

const BILLBOARD_VS = `
attribute vec3 iPos; attribute float iSize; attribute vec4 iUv; attribute vec4 iCol;
varying vec2 vUv; varying vec4 vCol;
void main() {
  vUv = mix(iUv.xy, iUv.zw, vec2(position.x + 0.5, 0.5 - position.y));
  vCol = iCol;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  mv.xy += position.xy * iSize;
  gl_Position = projectionMatrix * mv;
}`;
const BILLBOARD_FS = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(t.rgb * vCol.rgb * t.a * vCol.a, t.a * vCol.a);
  #include <colorspace_fragment>
}`;

/** `atlasTex` is the loaded vfx_atlas.ktx2 (sRGB). `mobile` picks the §2 caps. */
export function createVfx(atlasTex: THREE.Texture, mobile: boolean, cfg = loadedVfx.vfx): Vfx {
  const group = new THREE.Group();
  group.name = 'vfx';
  const cap = mobile ? cfg.pool.capMobile : cfg.pool.capDesktop;
  const pool: Pool = createPool(cap, UVS);

  // Particles: one InstancedBufferGeometry over the pool's own arrays.
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const attrs = {
    iPos: new THREE.InstancedBufferAttribute(pool.pos, 3), iSize: new THREE.InstancedBufferAttribute(pool.size, 1),
    iUv: new THREE.InstancedBufferAttribute(pool.uv, 4), iCol: new THREE.InstancedBufferAttribute(pool.col, 4),
  };
  for (const [k, a] of Object.entries(attrs)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: atlasTex } }, vertexShader: BILLBOARD_VS, fragmentShader: BILLBOARD_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Mesh(geo, mat);
  points.frustumCulled = false; points.renderOrder = 5; points.visible = false;
  group.add(points);

  // Sudden Death crack decal on the felt (alpha blend: it is ink) and the rim tint (one screen quad).
  const cu = uvOf('crack');
  const crackMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlasTex }, uAlpha: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uAlpha; varying vec2 vUv;
      void main(){ vec2 r = vec2(${cu[0]}, ${cu[1]}), q = vec2(${cu[2]}, ${cu[3]}); vec4 t = texture2D(map, mix(r, q, vec2(vUv.x, 1.0 - vUv.y)));
      gl_FragColor = vec4(t.rgb, t.a * uAlpha); 
      #include <colorspace_fragment>
      }`,
  });
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), crackMat);
  crack.position.set(0, TABLE_Y + 0.012, 0); crack.scale.setScalar(cfg.suddenDeath.crackSize); crack.renderOrder = 3; crack.visible = false;
  group.add(crack);
  const rimMat = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uInner: { value: cfg.suddenDeath.rimInner }, uColor: { value: new THREE.Color(cfg.suddenDeath.rimColor) } }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `uniform float uAlpha, uInner; uniform vec3 uColor; varying vec2 vUv;
      void main(){ float d = length(vUv * 2.0 - 1.0); gl_FragColor = vec4(uColor, uAlpha * smoothstep(uInner, 1.35, d)); 
      #include <colorspace_fragment>
      }`,
  });
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rimMat);
  rim.frustumCulled = false; rim.renderOrder = 9; rim.visible = false;
  group.add(rim);

  const rgb = (hex: string): [number, number, number] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const amber = rgb(cfg.sparks.color), mist = rgb(cfg.scatter.color);
  const rnd = Math.random, spread = (s: number): number => (rnd() * 2 - 1) * s;
  let sd = -1; // seconds since Sudden Death started, -1 = off

  const play = (effect: EffectName, at: { x: number; z: number }, total = 2): void => {
    if (effect === 'puff') {
      const p = cfg.puff;
      for (let i = 0; i < p.count; i++) pool.emit('puff', S.dust_0, 4, at.x + spread(p.spread * 0.4), TABLE_Y + 0.04, at.z + spread(p.spread * 0.4), spread(p.spread), p.rise, spread(p.spread), p.size, p.size * 0.8, 0, p.life, 1, 1, 1);
    } else if (effect === 'sparks') {
      const k = cfg.sparks, n = sparkTier(total, k.perTotal, k.maxTier) * k.perTier;
      for (let i = 0; i < n && pool.liveOf('spark') < k.maxLive; i++) pool.emit('spark', S.spark, 1, at.x + spread(0.12), TABLE_Y + 0.05, at.z + spread(0.12), spread(k.spread), k.rise * (0.6 + rnd() * 0.8), spread(k.spread), k.size, -k.size * 0.5, 0, k.life * (0.7 + rnd() * 0.5), amber[0], amber[1], amber[2]);
    } else if (effect === 'confetti') {
      const c = cfg.confetti, n = mobile ? c.countMobile : c.countDesktop;
      for (let i = 0; i < n; i++) pool.emit('confetti', S.confetti_red + Math.floor(rnd() * 6), 1, at.x + spread(0.4), TABLE_Y + 0.2 + rnd() * 0.3, at.z + spread(0.4), spread(c.speed * 0.8), c.speed * (0.8 + rnd() * 0.9), spread(c.speed * 0.8), c.size, 0, c.gravity, c.life * (0.8 + rnd() * 0.2), 1, 1, 1);
    } else if (effect === 'scatter') {
      const c = cfg.scatter;
      for (let i = 0; i < c.count; i++) { const a = rnd() * Math.PI * 2, s = c.speed * (0.4 + rnd() * 0.6); pool.emit('scatter', S.confetti_red + Math.floor(rnd() * 6), 1, at.x, TABLE_Y + 0.08, at.z, Math.cos(a) * s, 0.5 + rnd() * 0.8, Math.sin(a) * s, c.size, 0, 2.6, c.life * (0.7 + rnd() * 0.3), mist[0] * 1.3, mist[1] * 1.3, mist[2] * 1.3); }
    } else {
      sd = 0; crack.visible = true; rim.visible = true;
    }
  };

  const api: Vfx = {
    group,
    onCue(cue, at, total) { const e = CUE_EFFECT[cue]; if (e) play(e, e === 'sparks' ? { x: TABLE.discard.x, z: TABLE.discard.z } : e === 'puff' ? { x: TABLE.discard.x, z: TABLE.discard.z } : at, total); },
    play,
    update(dt) {
      if (sd >= 0) {
        sd += dt;
        const h = cfg.suddenDeath.hold, k = sd < 0.12 ? sd / 0.12 : Math.max(0, 1 - (sd - 0.12) / Math.max(0.01, h - 0.12));
        rimMat.uniforms['uAlpha']!.value = cfg.suddenDeath.rimAlpha * k;
        crackMat.uniforms['uAlpha']!.value = cfg.suddenDeath.crackAlpha * Math.min(1, Math.max(0, 1 - (sd - h) / 1.5)); // the ink lingers 1.5 s after the rim
        if (sd > h + 1.5) { sd = -1; crack.visible = false; rim.visible = false; }
      }
      if (pool.live === 0 && pool.hi === 0) { points.visible = false; return; }
      pool.update(dt);
      geo.instanceCount = pool.hi; points.visible = pool.hi > 0;
      for (const a of Object.values(attrs)) a.needsUpdate = true;
    },
    get stats() { return { live: pool.live, cap: pool.cap, drawCalls: 3 }; },
  };
  return api;
}
