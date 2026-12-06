// M1-E4-S09 Warung Kopi arena from the M1 asset pack: warung_kopi.glb (stall, awning, props,
// bulbs on one atlas) + table_base.glb (wood + felt) + stool.glb instanced and tinted per seat.
// Materials are KHR_materials_unlit with the baked lightmap bound on UV2 (assets/m1/README.md
// "Arena"); the scene lights shade the avatars only (cards are unlit, cards.ts). Blob-shadow
// quads sit under each stool. Layout contract unchanged: table ellipse 2.2 × 1.5 at y 0.75,
// seatAnchors, cameraPreset (layout.ts).
import * as THREE from 'three';
import { bindLightmap, type ArenaAssets, type M1Assets } from './assets';
import { DEFAULT_AVATAR_CONFIG, seatPlacement, type AvatarConfig } from './avatarConfig';
import { arenaTuning, cameraPreset, seatAnchors, WARUNG_TUNING as T, type ArenaSway, type ArenaTuning } from './layout';

/** The built arena: scene + camera + the hooks main.ts drives. */
export interface WarungScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Re-aims the camera for a window size; `orient` forces a preset (?orient= for screenshots). */
  resize(width: number, height: number, orient?: 'portrait' | 'landscape'): void;
  /**
   * Places `players` stools (suit-tinted, instanced) with blob shadows. `seats` is the avatar layer's seat tuning
   * (data/config/avatars.json `seat`, `seat0`): each stool takes its avatar's root and scale (avatarConfig.ts
   * `seatPlacement`). Default: full-size stools on the bare anchors (the title backdrop, which seats no avatar).
   */
  setSeats(players: number, seats?: Pick<AvatarConfig, 'seat' | 'seat0'>): void;
  /** Greys seat `seat`'s stool (seat index, 0 = you) toward mist by `amount` 0..1 (elimination beat). */
  setSeatDesaturation(seat: number, amount: number): void;
  /**
   * Swaps the arena around the shared table (M4-E1-S01): arena glb, lightmap on arena + table, felt, lights, sky and
   * fog from data/config/arenas.json. Returns that tuning (main.ts sets the renderer's tone mapping from it).
   */
  setArena(arena: ArenaAssets): ArenaTuning;
  /** Advances the arena's animated nodes (ferris wheel spin) by `dt` seconds; `still` (reduced motion) holds the rest pose. */
  update(dt: number, still: boolean): void;
}

/** Seats with no avatar on them (the title backdrop): no local avatar to follow back or down. */
const BARE_SEATS: Pick<AvatarConfig, 'seat' | 'seat0'> = { seat: DEFAULT_AVATAR_CONFIG.seat, seat0: { ...DEFAULT_AVATAR_CONFIG.seat0, show: false } };

/**
 * Builds the table scene from the loaded pack, Warung Kopi first (the boot arena); setArena swaps in another
 * (M4-E1-S01). All tunables in layout.ts (WARUNG_TUNING, arenaTuning; lightmap intensity / exposure tuned
 * against the Blender previews in assets/m1/preview, assets/m4/preview).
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
  const hemi = new THREE.HemisphereLight(T.light.hemi.sky, T.light.hemi.ground, T.light.hemi.intensity);
  scene.add(hemi);
  let fogStart: number = T.light.fog.start, fogDepth: number = T.light.fog.depth, fogFrom = 0;

  // ---- Arena + table: lightmap on UV2 (texture.channel = 1 set by the loader), sRGB. The table glb is shared by
  // every arena: its lightmap and felt follow the arena (same UV2 region in every bake, assets/m4/README.md).
  let feltMat: THREE.MeshBasicMaterial | undefined;
  assets.table.scene.traverse(o => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) if (m.name === 'felt') feltMat = m as THREE.MeshBasicMaterial; });
  const feltDefault = feltMat?.map ?? null;
  scene.add(assets.table.scene);
  let arenaRoot: THREE.Object3D | undefined;
  const sways: { node: THREE.Object3D; w: ArenaSway; r0: number; y0: number }[] = [];
  const spins: { node: THREE.Object3D; rate: number; z0: number }[] = [];
  const setArena = (a: ArenaAssets): ArenaTuning => {
    const t = arenaTuning(a.id);
    if (!t) throw new Error(`arena ${a.id}: not in data/config/arenas.json`);
    if (arenaRoot) scene.remove(arenaRoot);
    arenaRoot = new THREE.Group();
    arenaRoot.add(a.arena.scene, ...a.animated.map(g => g.scene));
    for (const g of [a.arena.scene, assets.table.scene]) {
      if (bindLightmap(g, a.lightmap) === 0) throw new Error(`${a.id}: no material carries userData.lightMap — wrong GLB?`);
      g.traverse(o => {
        if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) (m as THREE.MeshBasicMaterial).lightMapIntensity = t.light.lightMapIntensity;
      });
    }
    if (feltMat) { feltMat.map = a.felt ?? feltDefault; feltMat.needsUpdate = true; }
    // Animated glbs: unlit, no lightmap. BLEND parts (the wheel) draw after the opaque and MASK passes, never write depth.
    for (const g of a.animated) g.scene.traverse(o => {
      if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) if (m.transparent) { m.depthWrite = false; o.renderOrder = 2; }
    });
    spins.length = 0;
    for (const sp of t.spin) {
      const node = arenaRoot.getObjectByName(sp.node);
      if (!node) throw new Error(`${a.id}: animated node ${sp.node} missing`);
      spins.push({ node, rate: sp.radPerSec, z0: node.rotation.z });
    }
    sways.length = 0;
    for (const w of t.sway) {
      const node = arenaRoot.getObjectByName(w.node);
      if (!node) throw new Error(`${a.id}: animated node ${w.node} missing`);
      sways.push({ node, w, r0: (node.rotation as unknown as Record<string, number>)[w.axis]!, y0: node.position.y });
    }
    scene.add(arenaRoot);
    const L = t.light;
    (scene.background as THREE.Color).set(L.sky); fog.color.set(L.sky);
    sun.color.set(L.sun.color); sun.intensity = L.sun.intensity; sun.position.set(...L.sun.position);
    hemi.color.set(L.hemi.sky); hemi.groundColor.set(L.hemi.ground); hemi.intensity = L.hemi.intensity;
    fogStart = L.fog.start; fogDepth = L.fog.depth;
    fog.near = fogFrom + fogStart; fog.far = fog.near + fogDepth;
    return t;
  };
  let spinT = 0;
  const update = (dt: number, still: boolean): void => {
    if (!still) spinT += dt;
    for (const { node, w, r0, y0 } of sways) {
      const ph = still ? 0 : (spinT / w.periodSec) * Math.PI * 2 + ((w.phaseDeg ?? 0) * Math.PI) / 180;
      (node.rotation as unknown as Record<string, number>)[w.axis] = r0 + (still ? 0 : Math.sin(ph) * (w.amplitudeDeg * Math.PI) / 180);
      if (w.bobM) node.position.y = y0 + (still ? 0 : Math.sin(ph + 1.3) * w.bobM);
    }
    for (const sp of spins) sp.node.rotation.z = sp.z0 + (still ? 0 : spinT * sp.rate);
  };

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

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3();
  const tints = T.seat.stoolTints.map(c => new THREE.Color(c));
  const mist = new THREE.Color(T.seat.mist), tint = new THREE.Color(), desat: number[] = [];
  const setSeatDesaturation = (seat: number, amount: number): void => {
    if (seat < 0 || seat >= stools.count || desat[seat] === amount) return;
    desat[seat] = amount;
    stools.setColorAt(seat, tint.copy(tints[seat % tints.length]!).lerp(mist, amount));
    if (stools.instanceColor) stools.instanceColor.needsUpdate = true;
  };
  const setSeats = (players: number, seats: Pick<AvatarConfig, 'seat' | 'seat0'> = BARE_SEATS): void => {
    desat.length = 0;
    const anchors = seatAnchors(players);
    stools.count = blobs.count = anchors.length;
    anchors.forEach((a, i) => {
      const at = seatPlacement(a, i, seats); // the avatar's own root and scale (README "Avatars": origin = floor under the stool centre)
      stools.setMatrixAt(i, m.compose(p.set(at.x, at.y, at.z), q.setFromEuler(e.set(0, at.yaw, 0)), sv.setScalar(at.stoolScale)));
      stools.setColorAt(i, tints[i % tints.length]!);
      blobs.setMatrixAt(i, m.compose(p.set(at.x, 0.002, at.z), q.identity(), sv.setScalar(at.stoolScale)));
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
    fogFrom = pz.distance;
    fog.near = fogFrom + fogStart;
    fog.far = fog.near + fogDepth;
    camera.updateProjectionMatrix();
  };
  resize(16, 9);
  setArena({ id: 'warung', arena: assets.warung, lightmap: assets.lightmap, animated: [] });

  return { scene, camera, resize, setSeats, setSeatDesaturation, setArena, update };
}
