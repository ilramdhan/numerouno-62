// M1-E4-S09 instanced cards from the M1 asset pack: card_mesh_std.glb (one mesh, `_face`
// vertex attribute 0 front / 1 back / 2 edge) + card_atlas_4k/2k.ktx2, one InstancedMesh,
// one material = 1 draw call for every table card. Each instance carries its atlas cell's
// face-art UV rect (`aCell`); a small onBeforeCompile patch remaps the glb's 0-1 UVs into
// that rect (front), the shared back cell (back) or the cell's gutter colour (edge).
// UVs and atlas rects are glTF convention (v = 0 at top) and the KTX2 texture has
// flipY = false, so the numbers are used as they are (assets/m1/README.md "Card atlas").
import * as THREE from 'three';
import type { M1Assets } from './assets';
import { CARD_ATLAS, cellOf, type CardFace } from './cardKeys';

export type { CardFace } from './cardKeys';

/** Card world size (5:7): the 1.0 × 1.4 × 0.012 glb scaled to the table (thickness 0.0036 < STACK_GAP). */
export const CARD_TUNING = { scale: 0.3, width: 0.3, height: 0.42, thickness: 0.0036 } as const;

/** The card layer: one InstancedMesh holding up to `capacity` cards. */
export interface CardLayer {
  readonly mesh: THREE.InstancedMesh;
  /**
   * Places card `i`: its face, a placement (card lies flat, front up, top edge toward −z, before
   * the matrix) and whether the face shows. Grows `mesh.count` to cover `i`.
   */
  set(i: number, face: CardFace, matrix: THREE.Matrix4, faceUp?: boolean): void;
}

const FLIP = new THREE.Matrix4().makeRotationZ(Math.PI), tmp = new THREE.Matrix4();
const f = (x: number): string => x.toFixed(5);

/**
 * Builds the card layer from the loaded pack. `anisotropy` =
 * renderer.capabilities.getMaxAnisotropy() for crisp tilted cards.
 */
export function createCardLayer(capacity: number, anisotropy: number, assets: M1Assets): CardLayer {
  // The glb stands in XY (front +Z): lay it flat, front up, top edge toward −z, at table scale.
  const geo = assets.cardGeometry.clone();
  geo.scale(CARD_TUNING.scale, CARD_TUNING.scale, CARD_TUNING.scale);
  geo.rotateX(-Math.PI / 2);
  geo.clearGroups(); // one material → one draw call
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geo.setAttribute('aCell', aCell);

  const tex = assets.cardAtlas;
  tex.anisotropy = anisotropy;
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const back = CARD_ATLAS.cells[CARD_ATLAS.backIndex]!.uv;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;\nattribute float _face;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vec4 rect = _face < 0.5 ? aCell : vec4(${f(back[0])}, ${f(back[1])}, ${f(back[2])}, ${f(back[3])});
  vMapUv = _face < 1.5 ? mix(rect.xy, rect.zw, uv) : aCell.xy + vec2(0.002);`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false; // instances span the table; per-instance culling not worth it at ≤~200 cards
  return {
    mesh,
    set(i, face, matrix, faceUp = true) {
      const uv = cellOf(face).uv; // throws on a face the shipped atlas does not carry
      aCell.setXYZW(i, uv[0], uv[1], uv[2], uv[3]);
      aCell.needsUpdate = true;
      mesh.setMatrixAt(i, faceUp ? matrix : tmp.multiplyMatrices(matrix, FLIP));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = Math.max(mesh.count, i + 1);
    },
  };
}

/**
 * Debug layouts for evidence shots (?cards=gallery|table). Gallery: every atlas face in a grid
 * plus a row of face-down cards. Table: draw pile, discard pile, a fanned hand at seat 0 and
 * face-down hands at opponent seats.
 */
export function layoutDemo(layer: CardLayer, mode: 'gallery' | 'table', seats: ReadonlyArray<{ x: number; z: number; yaw: number }>, tableY: number): void {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const r = new THREE.Quaternion();
  // Ry(yaw)·Rx(pitch)·Ry(spin): `spin` fans inside the card's own plane, so a tilted fan stays parallel.
  const put = (i: number, face: CardFace, x: number, y: number, z: number, yaw: number, pitch = 0, up = true, spin = 0): void => {
    q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')).multiply(r.setFromEuler(e.set(0, spin, 0)));
    layer.set(i, face, m.compose(p.set(x, y, z), q, one), up);
  };
  const { width: w, height: h } = CARD_TUNING;
  const BACK: CardFace = { type: 'back', color: null };
  let i = 0;
  if (mode === 'gallery') {
    const faces = CARD_ATLAS.cells.filter(c => c.key !== 'back').map(c => c as unknown as CardFace & { key: string });
    const cols = 14, gap = 1.06, all = [...faces, BACK, BACK, BACK, BACK];
    const rows = Math.ceil(all.length / cols);
    all.forEach((face, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      put(i++, face, (c - (cols - 1) / 2) * w * gap, tableY + 0.025, (r - (rows - 1) / 2) * h * gap, 0, 0, face.type !== 'back' || k < faces.length + 2);
    });
    return;
  }
  const y = tableY + 0.025; // felt top is table height + 0.02 (warung.ts)
  const gap = CARD_TUNING.thickness + 0.001; // stacked cards sit one card + 1 mm apart, never inside each other
  for (let k = 0; k < 12; k++) put(i++, BACK, -0.25 + k * 0.0004, y + k * gap, -0.05, 0.08 + (k % 3) * 0.02, 0, false); // draw pile
  const discard: CardFace[] = [{ type: 'n7', color: 'green' }, { type: 'draw2', color: 'red' }, { type: 'wildDraw10', color: null }];
  discard.forEach((face, k) => put(i++, face, 0.22 + k * 0.01, y + k * gap, -0.05, -0.3 + k * 0.25));
  const hand: CardFace[] = [
    { type: 'n3', color: 'red' }, { type: 'n7', color: 'yellow', variant: 'swap' }, { type: 'skip', color: 'green' },
    { type: 'reverse', color: 'blue' }, { type: 'draw4', color: 'yellow' }, { type: 'wildRoulette', color: null },
    { type: 'n0', color: 'blue', variant: 'rotate' }, { type: 'wildSuddenDeath', color: null },
  ];
  const s0 = seats[0]!;
  const tilt = 0.9, R = 0.9;
  hand.forEach((face, k) => { // fan at seat 0 in one plane tilted toward the camera; card k is k gaps up the normal
    const a = (k - (hand.length - 1) / 2) * 0.12, w = R * (1 - Math.cos(a));
    put(i++, face, s0.x * 0.62 + Math.sin(a) * R, y + 0.12 - w * Math.sin(tilt) + k * gap * Math.cos(tilt), s0.z * 0.62 + w * Math.cos(tilt) + k * gap * Math.sin(tilt), 0, tilt, true, -a);
  });
  for (const s of seats.slice(1)) for (let k = 0; k < 5; k++) { // opponents: face-down fans by their seat
    const a = (k - 2) * 0.14;
    put(i++, BACK, s.x * 0.8 + Math.cos(s.yaw) * (k - 2) * 0.09, y + k * gap, s.z * 0.8 - Math.sin(s.yaw) * (k - 2) * 0.09, s.yaw, 0, false, a);
  }
}
