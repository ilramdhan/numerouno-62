// M1-E4-S02 instanced cards (design/assets/cards.md §6): one rounded-corner extruded card
// geometry, one InstancedMesh, one material = 1 draw call for every table card. Each instance
// picks its atlas cell through the `aFace` attribute; a small onBeforeCompile patch turns
// (face, side) into the map UV, so the front shows the face, the back the shared back and the
// edge a paper strip.
import * as THREE from 'three';
import { ATLAS, BACK_INDEX, EDGE_INDEX, FACES, drawAtlas, faceIndex, type Face } from './cardAtlas';

/** Card world size (5:7) and thickness, in scene units; table oval is 4.4×3.0 (layout.ts). */
export const CARD_TUNING = { width: 0.3, height: 0.42, thickness: 0.003, cornerRadius: 0.021, cornerSegments: 3 } as const;

/** Rounded-rect extrusion lying flat (front = +y, top edge toward −z); `aSide` 0 front, 1 back, 2 edge. */
function cardGeometry(): THREE.BufferGeometry {
  const { width: w, height: h, thickness: d, cornerRadius: r, cornerSegments } = CARD_TUNING;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: cornerSegments });
  geo.translate(0, 0, -d / 2);
  const pos = geo.attributes.position!, nrm = geo.attributes.normal!, n = pos.count;
  const uv = new Float32Array(n * 2), side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const nz = nrm.getZ(i), u = pos.getX(i) / w + 0.5, v = pos.getY(i) / h + 0.5;
    side[i] = nz > 0.5 ? 0 : nz < -0.5 ? 1 : 2;
    uv[i * 2] = side[i] === 1 ? 1 - u : u; // the back is seen from behind: mirror u
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.clearGroups(); // one material → one draw call
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** The atlas as an sRGB, mipmapped canvas texture (cards.md §5: full mip chain against shimmer). */
function atlasTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS.size;
  drawAtlas(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

const f = (x: number): string => x.toFixed(1);

/** Card faces as the client names them: an engine card, a coin side, or the back. */
export type CardFace = Pick<Face, 'type' | 'color' | 'variant'>;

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

/** Builds the card layer. `anisotropy` = renderer.capabilities.getMaxAnisotropy() for crisp tilted cards. */
export function createCardLayer(capacity: number, anisotropy = 1): CardLayer {
  const geo = cardGeometry();
  const aFace = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geo.setAttribute('aFace', aFace);
  const mat = new THREE.MeshLambertMaterial({ map: atlasTexture(anisotropy) });
  const { size, cols, cellW, cellH, gutter } = ATLAS;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFace;\nattribute float aSide;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  float cell = aSide < 0.5 ? aFace : (aSide < 1.5 ? ${f(BACK_INDEX)} : ${f(EDGE_INDEX)});
  float row = floor((cell + 0.5) / ${f(cols)});
  vec2 o = vec2((cell - row * ${f(cols)}) * ${f(cellW)} + ${f(gutter)}, ${f(size)} - (row + 1.0) * ${f(cellH)} + ${f(gutter)});
  vMapUv = (o + uv * vec2(${f(cellW - 2 * gutter)}, ${f(cellH - 2 * gutter)})) / ${f(size)};`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false; // ponytail: instances span the table; per-instance culling not worth it at ≤~150 cards
  return {
    mesh,
    set(i, face, matrix, faceUp = true) {
      const idx = face.type === 'back' ? BACK_INDEX
        : face.type === 'coinNoMercy' || face.type === 'coinMercy' ? FACES.findIndex(x => x.type === face.type)
        : faceIndex(face.type, face.color, face.variant);
      aFace.setX(i, idx);
      aFace.needsUpdate = true;
      mesh.setMatrixAt(i, faceUp ? matrix : tmp.multiplyMatrices(matrix, FLIP));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = Math.max(mesh.count, i + 1);
    },
  };
}

/**
 * Debug layouts for evidence shots (?cards=gallery|table). Gallery: every atlas face in a grid
 * plus a row of face-down cards. Table: draw pile, discard pile, a fanned hand at seat 0 and
 * face-down hands at opponent seats. Returns the camera pose the shot wants (gallery = top-down).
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
  let i = 0;
  if (mode === 'gallery') {
    const cols = 14, gap = 1.06, all = [...FACES.slice(0, BACK_INDEX), ...Array.from({ length: 4 }, () => FACES[BACK_INDEX]!)];
    const rows = Math.ceil(all.length / cols);
    all.forEach((face, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      put(i++, face, (c - (cols - 1) / 2) * w * gap, tableY + 0.025, (r - (rows - 1) / 2) * h * gap, 0, 0, face.type !== 'back' || k < BACK_INDEX + 2);
    });
    return;
  }
  const y = tableY + 0.025; // felt top is table height + 0.02 (warung.ts)
  const gap = CARD_TUNING.thickness + 0.001; // stacked cards sit one card + 1 mm apart, never inside each other
  for (let k = 0; k < 12; k++) put(i++, FACES[0]!, -0.25 + k * 0.0004, y + k * gap, -0.05, 0.08 + (k % 3) * 0.02, 0, false); // draw pile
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
    put(i++, FACES[0]!, s.x * 0.8 + Math.cos(s.yaw) * (k - 2) * 0.09, y + k * gap, s.z * 0.8 - Math.sin(s.yaw) * (k - 2) * 0.09, s.yaw, 0, false, a);
  }
}
