// M1-E4-S01 Warung Kopi arena (design/assets/table-arenas.md §1 A1): procedural geometry and
// canvas-drawn textures only — no external art, nothing resembling UNO trade dress. Colours
// come from the art-bible §3 palette; lighting per §5 + the table-arenas lighting note.
// Budget (A1): ≤25k tris, ≤20 draw calls for the arena itself.
import * as THREE from 'three';
import { cameraPreset, seatAnchors, WARUNG_TUNING as T } from './layout';

// Art-bible §3 palette (neutrals + suit pastels used as prop accents, never as a R/Y/G/B set).
const INK = '#3B332C', PAPER = '#FAF3E7', PANEL = '#F1E6D4';
const CORAL = '#F6A48B', TEAL = '#8FD4CD', ROSE = '#F2AEC1', LAVENDER = '#C5B8EE', GOLD = '#F0D48A';

/** A 2D canvas drawn once and used as an sRGB texture. */
function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm wood planks for the table rim and stall. */
function woodTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#B98A5F';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { // soft grain streaks, 2–3 value steps (art-bible §8)
      g.fillStyle = i % 2 ? '#A97C52' : '#C69A6E';
      g.fillRect(0, Math.floor((i / 40) * s) + ((i * 7) % 5), s, 2 + (i % 3));
    }
  });
}

/** Chalk menu board: "KOPI 5RB" ID copy (table-arenas A1 props). */
function menuTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#4A4138'; // chalkboard: warm dark, never pure black (§8)
    g.fillRect(0, 0, s, s);
    g.strokeStyle = GOLD;
    g.lineWidth = 6;
    g.strokeRect(8, 8, s - 16, s - 16);
    g.fillStyle = PAPER;
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.fillText('MENU', s / 2, 70);
    g.font = 'bold 36px sans-serif';
    g.fillText('KOPI  5RB', s / 2, 135);
    g.fillText('TEH   3RB', s / 2, 185);
    g.strokeStyle = PAPER;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(40, 90); g.lineTo(s - 40, 90); g.stroke();
  });
}

/** Awning canvas: warm cream/coral stripes (fabric awning filtering soft sun). */
function awningTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? CORAL : PAPER;
      g.fillRect((i / 8) * s, 0, s / 8, s);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

const lambert = (opts: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(opts);

/** The built arena: scene + camera + the hooks main.ts drives. */
export interface WarungScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Re-aims the camera for a window size; `orient` forces a preset (?orient= for screenshots). */
  resize(width: number, height: number, orient?: 'portrait' | 'landscape'): void;
}

/**
 * Builds the Warung Kopi table scene (table-arenas.md A1 + §3 camera): oval table, stools on
 * the §2 seat anchors, warung backdrop, golden-hour lighting. All tunables in WARUNG_TUNING.
 */
export function createWarungScene(): WarungScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(T.light.sky);
  scene.fog = new THREE.Fog(T.light.sky, 14, 34);

  // ---- Lighting (table-arenas lighting note + art-bible §5): warm sun + hemisphere, no shadows.
  const sun = new THREE.DirectionalLight(T.light.sun.color, T.light.sun.intensity);
  sun.position.set(...T.light.sun.position);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(T.light.hemi.sky, T.light.hemi.ground, T.light.hemi.intensity));

  // ---- Ground: warm packed earth with a baked-in golden sun pool and soft awning dapples
  // (the "soft dappled lightmap" of A1, faked in one canvas texture — still one draw call).
  const groundTex = canvasTexture(512, (g, s) => {
    const warm = g.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.55);
    warm.addColorStop(0, '#E8CB9B');
    warm.addColorStop(0.55, '#D9BE96');
    warm.addColorStop(1, '#C9AE88');
    g.fillStyle = warm;
    g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.10; // dapples: barely-there warm blobs, no deep shadow anywhere (A1)
    for (let i = 0; i < 24; i++) {
      g.fillStyle = i % 2 ? '#F0D48A' : '#B59B77';
      g.beginPath();
      g.ellipse(((i * 97) % 512), ((i * 193) % 512), 30 + (i % 4) * 12, 18 + (i % 3) * 10, i, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 40), lambert({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // ---- Table: shared oval mesh — wood rim, felt-toned top, pedestal (env_table_base_std).
  const { ovalX, ovalZ, height } = T.table;
  const wood = woodTexture();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 48), lambert({ map: wood }));
  rim.scale.set(ovalX, 1, ovalZ);
  rim.position.y = height - 0.05;
  scene.add(rim);
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.02, 48), lambert({ color: PANEL }));
  felt.scale.set(ovalX - 0.18, 1, ovalZ - 0.18);
  felt.position.y = height + 0.01;
  scene.add(felt);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, height, 16), lambert({ map: wood }));
  pedestal.position.y = height / 2;
  scene.add(pedestal);

  // ---- Stools on the §2 anchors (plastic, suit-pastel accents — deliberately not R/Y/G/B).
  const stoolColors = [TEAL, CORAL, LAVENDER, ROSE, GOLD];
  const stoolGeo = new THREE.CylinderGeometry(0.26, 0.2, 0.45, 12);
  seatAnchors(6).forEach((a, i) => {
    const stool = new THREE.Mesh(stoolGeo, lambert({ color: stoolColors[i % stoolColors.length] }));
    stool.position.set(a.x * 1.15, 0.225, a.z * 1.15); // pushed out so knees clear the rim
    scene.add(stool);
  });

  // ---- Backdrop: plastered wall + zinc roof edge + awning, all on the far side (−z).
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(44, 9), lambert({ color: '#EADFCB' }));
  wall.position.set(0, 4.5, -8);
  scene.add(wall);
  const roofEdge = new THREE.Mesh(new THREE.BoxGeometry(44, 0.4, 0.6), lambert({ color: '#9AA0A6' }));
  roofEdge.position.set(0, 7.2, -7.7);
  scene.add(roofEdge);
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.2), lambert({ map: awningTexture(), side: THREE.DoubleSide }));
  awning.position.set(0, 3.5, -2.6);
  awning.rotation.x = -Math.PI / 2.55; // nearly overhead, so its striped underside roofs the table
  scene.add(awning);
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.0, 8);
  for (const px of [-6.4, 6.4]) {
    const pole = new THREE.Mesh(poleGeo, lambert({ map: wood }));
    pole.position.set(px, 1.5, -1.2);
    scene.add(pole);
  }

  // ---- Props outside the play circle (A1): menu board, stall with jar, glasses, crate.
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), lambert({ map: menuTexture() }));
  menu.position.set(-2.6, 2.6, -7.95);
  scene.add(menu);
  const stall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.8), lambert({ map: wood }));
  stall.position.set(3.6, 0.45, -5.8);
  scene.add(stall);
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 12), lambert({ color: PAPER, transparent: true, opacity: 0.55 }));
  jar.position.set(3.2, 1.12, -5.8);
  scene.add(jar);
  const glassGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.16, 10);
  const kopi = lambert({ color: '#5A4634' }); // kopi tubruk
  [[4.0, -5.7], [4.25, -5.9], [0.5, -0.1]].forEach(([x, z]) => {
    const glass = new THREE.Mesh(glassGeo, kopi);
    glass.position.set(x!, x! < 1 ? T.table.height + 0.1 : 0.98, z!);
    scene.add(glass);
  });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), lambert({ color: ROSE }));
  crate.position.set(-4.4, 0.25, -6.2);
  scene.add(crate);

  // ---- Camera rig (§3): FOV 40, portrait/landscape presets.
  const camera = new THREE.PerspectiveCamera(T.camera.fov, 1, T.camera.near, T.camera.far);
  const resize = (width: number, height: number, orient?: 'portrait' | 'landscape'): void => {
    const aspect = width / height;
    const p = cameraPreset(orient ? (orient === 'portrait' ? 9 / 16 : 16 / 9) : aspect);
    camera.aspect = aspect;
    camera.fov = p.fov;
    camera.position.set(p.position.x, p.position.y, p.position.z);
    camera.lookAt(p.target.x, p.target.y, p.target.z);
    camera.updateProjectionMatrix();
  };
  resize(16, 9);

  return { scene, camera, resize };
}
