// M1-E4-S09 Warung Kopi arena from the M1 asset pack: warung_kopi.glb (stall, awning, props,
// bulbs on one atlas) + table_base.glb (wood + felt) + stool.glb instanced and tinted per seat.
// Materials are KHR_materials_unlit with the baked lightmap bound on UV2 (assets/m1/README.md
// "Arena"); the scene lights shade the avatars only (cards are unlit, cards.ts). Blob-shadow
// quads sit under each stool. Layout contract unchanged: table ellipse 2.2 × 1.5 at y 0.75,
// seatAnchors, cameraPreset (layout.ts).
import * as THREE from 'three';
import { bindLightmap, type M1Assets } from './assets';
import { avatarRoot } from './avatarConfig';
import { cameraPreset, seatAnchors, WARUNG_TUNING as T } from './layout';

/** The built arena: scene + camera + the hooks main.ts drives. */
export interface WarungScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Re-aims the camera for a window size; `orient` forces a preset (?orient= for screenshots). */
  resize(width: number, height: number, orient?: 'portrait' | 'landscape'): void;
  /**
   * Places `players` stools (suit-tinted, instanced) with blob shadows on the seat anchors. `localBack` moves the
   * local seat's stool that far back from the table, with its avatar (data/config/avatars.json `seat0.back`; default 0).
   */
  setSeats(players: number, localBack?: number): void;
  /** Greys seat `seat`'s stool (seat index, 0 = you) toward mist by `amount` 0..1 (elimination beat). */
  setSeatDesaturation(seat: number, amount: number): void;
}

/**
 * Builds the Warung Kopi table scene from the loaded pack. All tunables in WARUNG_TUNING
 * (lightmap intensity / exposure tuned against assets/m1/preview/warung_landscape.png).
 */
export function createWarungScene(assets: M1Assets): WarungScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(T.light.sky);
  const fog = new THREE.Fog(T.light.sky, 14, 34); // near/far are set per camera preset in resize()
  scene.fog = fog;

  // ---- Lighting: the arena and the cards are unlit; these lights shade the avatars.
  const sun = new THREE.DirectionalLight(T.light.sun.color, T.light.sun.intensity);
  sun.position.set(...T.light.sun.position);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(T.light.hemi.sky, T.light.hemi.ground, T.light.hemi.intensity));

  // ---- Arena + table: lightmap on UV2 (texture.channel = 1 set by the loader), sRGB.
  for (const g of [assets.warung, assets.table]) {
    const bound = bindLightmap(g.scene, assets.lightmap);
    if (bound === 0) throw new Error('warung: no material carries userData.lightMap — wrong GLB?');
    g.scene.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) (m as THREE.MeshBasicMaterial).lightMapIntensity = T.light.lightMapIntensity;
      }
    });
    scene.add(g.scene);
  }

  // ---- Stools: one InstancedMesh, tinted per seat via instanceColor (white COLOR_0 in the glb).
  let stoolSrc: THREE.Mesh | undefined;
  assets.stool.scene.traverse(o => { if (!stoolSrc && o instanceof THREE.Mesh) stoolSrc = o; });
  if (!stoolSrc) throw new Error('stool.glb has no mesh');
  const stoolMat = (stoolSrc.material as THREE.Material).clone() as THREE.MeshBasicMaterial;
  stoolMat.vertexColors = false; // white COLOR_0 only; the tint is instanceColor (README: plain lit material)
  // The glb node carries the de-quantizing scale (0.225) and lift: bake it into the geometry.
  assets.stool.scene.updateMatrixWorld(true);
  const stools = new THREE.InstancedMesh(stoolSrc.geometry.clone().applyMatrix4(stoolSrc.matrixWorld), stoolMat, 10);
  stools.count = 0;
  scene.add(stools);

  // ---- Blob shadows: one instanced alpha quad under each stool (assets blob_shadow.ktx2).
  const blobMat = new THREE.MeshBasicMaterial({ map: assets.blobShadow, transparent: true, depthWrite: false });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2), blobMat, 10);
  blobs.count = 0;
  blobs.renderOrder = 1;
  scene.add(blobs);

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1);
  const tints = T.seat.stoolTints.map(c => new THREE.Color(c));
  const mist = new THREE.Color(T.seat.mist), tint = new THREE.Color(), desat: number[] = [];
  const setSeatDesaturation = (seat: number, amount: number): void => {
    if (seat < 0 || seat >= stools.count || desat[seat] === amount) return;
    desat[seat] = amount;
    stools.setColorAt(seat, tint.copy(tints[seat % tints.length]!).lerp(mist, amount));
    if (stools.instanceColor) stools.instanceColor.needsUpdate = true;
  };
  const setSeats = (players: number, localBack = 0): void => {
    desat.length = 0;
    const anchors = seatAnchors(players);
    stools.count = blobs.count = anchors.length;
    anchors.forEach((a, i) => {
      const at = avatarRoot(a, i === 0 ? localBack : 0), x = at.x, z = at.z; // avatar origin = floor under the stool centre (README "Avatars")
      stools.setMatrixAt(i, m.compose(p.set(x, 0, z), q.setFromEuler(e.set(0, a.yaw, 0)), s1));
      stools.setColorAt(i, tints[i % tints.length]!);
      blobs.setMatrixAt(i, m.compose(p.set(x, 0.002, z), q.identity(), s1));
    });
    stools.instanceMatrix.needsUpdate = true;
    if (stools.instanceColor) stools.instanceColor.needsUpdate = true;
    blobs.instanceMatrix.needsUpdate = true;
  };
  setSeats(6);

  // ---- Camera rig (§3): FOV 40, portrait/landscape presets (near/far from WARUNG_TUNING).
  const camera = new THREE.PerspectiveCamera(T.camera.fov, 1, T.camera.near, T.camera.far);
  const resize = (width: number, height: number, orient?: 'portrait' | 'landscape'): void => {
    const aspect = width / height;
    const pz = cameraPreset(orient ? (orient === 'portrait' ? 9 / 16 : 16 / 9) : aspect);
    camera.aspect = aspect;
    camera.fov = pz.fov;
    camera.position.set(pz.position.x, pz.position.y, pz.position.z);
    camera.lookAt(pz.target.x, pz.target.y, pz.target.z);
    // Fog rides with the camera distance, so portrait hazes only the backdrop, like landscape.
    fog.near = pz.distance + T.light.fog.start;
    fog.far = fog.near + T.light.fog.depth;
    camera.updateProjectionMatrix();
  };
  resize(16, 9);

  return { scene, camera, resize, setSeats, setSeatDesaturation };
}
