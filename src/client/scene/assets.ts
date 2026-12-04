// M1-E4-S09 asset loading for the M1 pack (assets/m1/): KTX2 textures (Basis transcoder),
// meshopt-compressed GLBs, and the URL table that maps the files' relative URIs to the
// hashed URLs Vite emits (or data: URIs in the single-file build). Errors surface: a missing
// or broken asset throws — there is no fallback to PNG (handover "Integration facts").
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
// The Basis transcoder: KTX2Loader's default (transcoderPath '') resolves it with
// new URL('../libs/basis/…', import.meta.url), which Vite emits (dist/) or inlines (dist-single/).
// Card atlas: 4k UASTC for the folder build (2k when the GPU caps textures below 4096),
// 2k ETC1S for the single file (AC4 decision in the signoff: inlining the 4k atlas would add
// ~2.5 MB of base64 for little gain at the card's on-screen size). import.meta.env.MODE folds
// at build time, so the 4k atlas is tree-shaken out of the single file.
import atlas4kUrl from '../../../assets/m1/cards/card_atlas_4k.ktx2?url';
import atlas2kUrl from '../../../assets/m1/cards/card_atlas_2k.ktx2?url';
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
  wardrobe: Map<string, GLTF>;
  /** flair.glb: the table props, four unskinned named meshes on one `avatar_flair` material (palette strip). */
  flair: GLTF;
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
  manager.setURLModifier(url => uriTable[url.split('/').pop()!.split('?')[0]!] ?? url);
  const ktx2 = new KTX2Loader(manager).detectSupport(renderer);
  const gltf = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);

  const srgb = async (url: string, channel = 0): Promise<THREE.CompressedTexture> => {
    const t = await ktx2.loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.channel = channel;
    return t;
  };

  const atlasUrl = import.meta.env.MODE === 'single' || renderer.capabilities.maxTextureSize < 4096 ? atlas2kUrl : atlas4kUrl;
  const [cardAtlas, cardMesh, warung, table, stool, lightmap, blobShadow, body, anims, flair, ...wardrobeList] = await Promise.all([
    srgb(atlasUrl),
    gltf.loadAsync(cardMeshUrl),
    gltf.loadAsync(warungUrl),
    gltf.loadAsync(tableUrl),
    gltf.loadAsync(stoolUrl),
    srgb(uriTable['warung_lightmap.ktx2']!, 1),
    srgb(uriTable['blob_shadow.ktx2']!),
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
  return { cardAtlas, cardGeometry, warung, table, stool, lightmap, blobShadow, body, anims, wardrobe, flair };
}
