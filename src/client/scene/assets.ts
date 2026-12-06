// M1-E4-S09 asset loading for the M1 pack (assets/m1/): KTX2 textures (Basis transcoder),
// meshopt-compressed GLBs, and the URL table that maps the files' relative URIs to the
// hashed URLs Vite emits (or data: URIs in the single-file build). Errors surface: a missing
// or broken asset throws — there is no fallback to PNG (handover "Integration facts").
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { arenaUrl } from './arenaUrls';
import { arenaTuning } from './layout';
// The Basis transcoder: KTX2Loader's default (transcoderPath '') resolves it with
// new URL('../libs/basis/…', import.meta.url), which Vite emits (dist/) or inlines (dist-single/).
// Card atlas: 4k UASTC for the folder build (2k when the GPU caps textures below 4096),
// 2k ETC1S for the single file (AC4 decision in the signoff: inlining the 4k atlas would add
// ~2.5 MB of base64 for little gain at the card's on-screen size). import.meta.env.MODE folds
// at build time, so the 4k atlas is tree-shaken out of the single file.
import atlas4kUrl from '../../../assets/m1/cards/card_atlas_4k.ktx2?url';
import atlas2kUrl from '../../../assets/m1/cards/card_atlas_2k.ktx2?url';
import vfxAtlasUrl from '../../../assets/m1/vfx/vfx_atlas.ktx2?url';
import cardMeshUrl from '../../../assets/m1/cards/card_mesh_std.glb?url';
import warungUrl from '../../../assets/m1/env/warung_kopi.glb?url';
import tableUrl from '../../../assets/m1/env/table_base.glb?url';
import stoolUrl from '../../../assets/m1/env/stool.glb?url';
import bodyUrl from '../../../assets/m1/avatars/base_body.glb?url';
import animsUrl from '../../../assets/m1/avatars/anims.glb?url';
import flairUrl from '../../../assets/m1/avatars/flair.glb?url';

// Textures the GLBs reference by relative URI ("warung_atlas.ktx2", "palette_strip.png"):
// basename → emitted URL. eager + ?url keeps this a plain table, no async import step.
const uriTable: Record<string, string> = {};
for (const [path, url] of Object.entries({
  ...import.meta.glob('../../../assets/m1/env/*.ktx2', { query: '?url', import: 'default', eager: true }),
  ...import.meta.glob('../../../assets/m1/avatars/palette_strip.png', { query: '?url', import: 'default', eager: true }),
  ...import.meta.glob('../../../assets/m1/avatars/faces_atlas.ktx2', { query: '?url', import: 'default', eager: true }),
} as Record<string, string>)) {
  uriTable[path.split('/').pop()!] = url;
}

// Avatar wardrobe GLBs (hair, tops, accessories), keyed the way bot_presets.json names them ("avatars/hair_peci.glb").
const wardrobeUrls: Record<string, string> = {};
for (const [path, url] of Object.entries(
  import.meta.glob('../../../assets/m1/avatars/{hair,top,acc}_*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>,
)) {
  wardrobeUrls[`avatars/${path.split('/').pop()!}`] = url;
}

/** Everything the scene builders need, loaded and decoded. */
export interface M1Assets {
  /** Card atlas (4k folder build / 2k single file), sRGB, mips from the file. */
  cardAtlas: THREE.CompressedTexture;
  /** card_mesh_std.glb's geometry: `uv` + `_face` (0 front, 1 back, 2 edge), unit 1.0 × 1.4 card. */
  cardGeometry: THREE.BufferGeometry;
  warung: GLTF;
  table: GLTF;
  stool: GLTF;
  /** Arena lightmap, bound on UV2 (texture.channel = 1), sRGB. */
  lightmap: THREE.CompressedTexture;
  blobShadow: THREE.CompressedTexture;
  body: GLTF;
  anims: GLTF;
  /** Hair/top/accessory GLBs by preset path ("avatars/hair_peci.glb", "avatars/acc_glasses.glb"). */
  /** M4-E2-S03: the VFX atlas, decoded on first call (lazy: not needed in reduced motion). */
  loadVfxAtlas(): Promise<THREE.CompressedTexture>;
  wardrobe: Map<string, GLTF>;
  /** flair.glb: the table props, four unskinned named meshes on one `avatar_flair` material (palette strip). */
  flair: GLTF;
  /** Lazy-loads an M4 arena pack (assets/m4/arenas/<id>/), cached per id; 'warung' resolves to the M1 pack. Rejects on any failure. */
  /** Loads the match-only pack (card atlas, avatars, wardrobe, flair); idempotent. Await before createCardLayer / createAvatarLayer. */
  loadTable(): Promise<void>;
  loadArena(id: string): Promise<ArenaAssets>;
}

/** One arena's files: the merged glb, its lightmap (UV2) and felt, and the animated glbs (nodes moved by the scene). */
export interface ArenaAssets {
  id: string;
  arena: GLTF;
  lightmap: THREE.CompressedTexture;
  /** felt_<id> for the shared table's `felt` slot; undefined keeps the table's own (warung). */
  felt?: THREE.CompressedTexture;
  animated: GLTF[];
}


/** The lightmap userData binding the pack writes on every unlit arena material (README "Arena"). */
export function bindLightmap(root: THREE.Object3D, lightmap: THREE.Texture): number {
  let n = 0;
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if ((m.userData as { lightMap?: string }).lightMap) {
        (m as THREE.MeshBasicMaterial).lightMap = lightmap;
        m.needsUpdate = true;
        n++;
      }
    }
  });
  return n;
}

const first = (g: GLTF): THREE.Mesh => {
  let mesh: THREE.Mesh | undefined;
  g.scene.traverse(o => { if (!mesh && o instanceof THREE.Mesh) mesh = o; });
  if (!mesh) throw new Error('GLB has no mesh');
  return mesh;
};

/**
 * Loads the whole M1 pack. Throws (rejects) on any failure — a broken asset must be seen,
 * never silently replaced. `renderer` feeds KTX2Loader.detectSupport.
 */
export async function loadM1Assets(renderer: THREE.WebGLRenderer): Promise<M1Assets> {
  const manager = new THREE.LoadingManager();
  // Arena textures are referenced by basename too ("pasarmalam_atlas.ktx2" → arenas/pasarmalam/); ids prefix every name.
  manager.setURLModifier(url => {
    const b = url.split('/').pop()!.split('?')[0]!;
    return uriTable[b] ?? arenaUrl(b.replace(/^felt_/, '').split(/[_.]/)[0]!, b) ?? url;
  });
  const ktx2 = new KTX2Loader(manager).detectSupport(renderer);
  const gltf = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);

  const srgb = async (url: string, channel = 0): Promise<THREE.CompressedTexture> => {
    const t = await ktx2.loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.channel = channel;
    return t;
  };

  const atlasUrl = import.meta.env.MODE === 'single' || renderer.capabilities.maxTextureSize < 4096 ? atlas2kUrl : atlas4kUrl;
  // Boot set: what the title backdrop shows. The table pack (cards, avatars, wardrobe) loads via loadTable().
  const [warung, table, stool, lightmap, blobShadow] = await Promise.all([
    gltf.loadAsync(warungUrl),
    gltf.loadAsync(tableUrl),
    gltf.loadAsync(stoolUrl),
    srgb(uriTable['warung_lightmap.ktx2']!, 1),
    srgb(uriTable['blob_shadow.ktx2']!),
  ]);
  // M4-E3-S03: the match-only files (card atlas 1.8 MB, avatars, wardrobe, flair) load after the menu is up; cached promise, fields filled on resolve.
  let tableLoad: Promise<void> | undefined;
  const loadTable = (): Promise<void> => (tableLoad ??= (async () => {
    const [cardAtlas, cardMesh, body, anims, flair, ...wardrobeList] = await Promise.all([
      srgb(atlasUrl),
      gltf.loadAsync(cardMeshUrl),
      gltf.loadAsync(bodyUrl),
      gltf.loadAsync(animsUrl),
      gltf.loadAsync(flairUrl),
      ...Object.values(wardrobeUrls).map(u => gltf.loadAsync(u)),
    ]);
    const cardGeometry = first(cardMesh).geometry;
    if (!cardGeometry.attributes._face) {
      throw new Error(`card_mesh_std.glb: _face attribute missing (has: ${Object.keys(cardGeometry.attributes).join(',')})`);
    }
    const wardrobe = new Map(Object.keys(wardrobeUrls).map((k, i) => [k, wardrobeList[i]!]));
    Object.assign(out, { cardAtlas, cardGeometry, body, anims, flair, wardrobe });
  })().catch(e => { tableLoad = undefined; throw e; }));

  const arenas = new Map<string, Promise<ArenaAssets>>([['warung', Promise.resolve({ id: 'warung', arena: warung, lightmap, animated: [] })]]);
  const url = (id: string, file: string): string => {
    const u = arenaUrl(id, file);
    if (!u) throw new Error(`arena ${id}: ${file} is not in this build`);
    return u;
  };
  const loadArena = (id: string): Promise<ArenaAssets> => {
    let p = arenas.get(id);
    if (!p) {
      p = (async () => {
        const [arena, lm, felt, ...animated] = await Promise.all([
          gltf.loadAsync(url(id, `${id}.glb`)),
          srgb(url(id, `${id}_lightmap.ktx2`), 1),
          srgb(url(id, `felt_${id}.ktx2`)),
          ...(arenaTuning(id)?.animated ?? []).map(f => gltf.loadAsync(url(id, f))),
        ]);
        // The animated glbs reference the arena atlas again: share the arena's copy, drop the duplicate upload.
        let atlas: THREE.Texture | undefined;
        arena.scene.traverse(o => { if (!atlas && o instanceof THREE.Mesh) atlas = (o.material as THREE.MeshBasicMaterial).map ?? undefined; });
        for (const g of animated) g.scene.traverse(o => {
          const m = o instanceof THREE.Mesh ? o.material as THREE.MeshBasicMaterial : undefined;
          if (m?.map && atlas && m.map !== atlas) { m.map.dispose(); m.map = atlas; }
        });
        return { id, arena, lightmap: lm, felt, animated };
      })();
      p.catch(() => arenas.delete(id)); // a failed load may be retried
      arenas.set(id, p);
    }
    return p;
  };
  let vfxAtlas: Promise<THREE.CompressedTexture> | undefined;
  const loadVfxAtlas = (): Promise<THREE.CompressedTexture> => (vfxAtlas ??= srgb(vfxAtlasUrl));
  // ponytail: cardAtlas/cardGeometry/body/anims/wardrobe/flair are undefined until loadTable() resolves; callers await it first (main.ts buildTable). Upgrade: split the type in two.
  const out = { warung, table, stool, lightmap, blobShadow, loadArena, loadVfxAtlas, loadTable } as M1Assets;
  return out;
}
