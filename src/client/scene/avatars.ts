// M1-E4-S09 bot avatars from the M1 pack: base_body.glb cloned per seat, hair/top GLBs re-bound
// to that body's skeleton by bone name (assets/m1/README.md "Avatars"), palette swap by U offset
// on cloned palette textures (no mips), face swap by UV offset on the faces atlas, clips from
// anims.glb mapped to the offline host's events. The local seat gets no avatar (it would cover
// the player's own hand — handover §3). Skinned mixers update at 30 Hz.
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { M1Assets } from './assets';
import botPresetsJson from '../../../assets/m1/avatars/bot_presets.json';
import facesJson from '../../../assets/m1/avatars/faces_atlas.json';
import { seatAnchors } from './layout';

/** Events the avatars react to — the offline host's event shapes, typed structurally
 * so this module needs no runtime import from the worker code. */
export type AvatarEvent =
  | { readonly type: 'CardPlayed'; readonly player: number }
  | { readonly type: 'CardsDrawn'; readonly player: number; readonly count: number }
  | { readonly type: 'PlayerEliminated'; readonly player: number }
  | { readonly type: 'MercyCalled'; readonly player: number }
  | { readonly type: 'RoundEnded'; readonly winner: number }
  | { readonly type: string };

/** Clip + face per reaction (anims.glb clip names; faces_atlas.json face ids). */
const REACT = {
  play_card: { clip: 'play_card', face: 'smug' },
  draw_card: { clip: 'draw_card', face: 'neutral' },
  recoil: { clip: 'recoil', face: 'shock' },
  collapse: { clip: 'collapse', face: 'dizzy' },
  shout: { clip: 'shout', face: 'shout' },
  win: { clip: 'win', face: 'laugh' },
} as const;

/** A draw this big gets the recoil + shock face instead of the plain draw. */
const BIG_DRAW = 6;
/** Elimination desaturate target (art-bible mist) and the untinted base. */
const MIST = new THREE.Color('#A89F94'), WHITE = new THREE.Color('#ffffff');
/** Skinned-mesh animation rate (handover AC3). */
const MIXER_HZ = 30;

interface Preset {
  name: string; skinUOffset: number; hairMesh: string; hairUOffset: number;
  underHairUOffset: number | null; topMesh: string; topUOffset: number;
}
const PRESETS = (botPresetsJson as { bots: Preset[] }).bots;
const FACE_CELLS = new Map((facesJson as unknown as { faces: { id: string; uvOffset: [number, number] }[] }).faces.map(f => [f.id, f.uvOffset]));

/** The avatar layer main.ts drives. */
export interface AvatarLayer {
  readonly group: THREE.Group;
  /** Builds one bot per non-local seat (seat 0 = the local player, hidden by design). `players` 2–10. */
  setSeats(players: number): void;
  /** Reacts to one host event (plays the mapped clip + face on that player's bot); `me` = the local player index. */
  onEvent(e: AvatarEvent, me: number): void;
  /** Greys `player`'s bot toward mist by `amount` 0..1 (elimination beat, M4-E2-S01); `me` = the local player index. */
  setDesaturation(player: number, me: number, amount: number): void;
  /** Advances the mixers; call every frame — internally throttled to 30 Hz. */
  update(dt: number): void;
}

type Bot = {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  idle: THREE.AnimationAction;
  current?: THREE.AnimationAction;
  /** Collapsed (eliminated): ignores further reactions. */
  down: boolean;
  /** Every material of this bot (all cloned per bot), and the desaturation last applied. */
  mats: THREE.MeshBasicMaterial[];
  desat: number;
  setFace(id: string): void;
};

/** Clones a material with a cloned, U-offset map (palette/face swap per mesh). */
function offsetMaterial(mesh: THREE.Mesh, u: number, v = 0): THREE.Material {
  const m = (mesh.material as THREE.Material).clone();
  const map = (m as THREE.MeshBasicMaterial).map;
  if (map) {
    const t = map.clone();
    t.offset.set(u, v);
    if (m.name === 'avatar_palette' || m.name === 'avatar_hair') { // 12 px cells: mips would bleed (palette.json meta)
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    }
    t.needsUpdate = true;
    (m as THREE.MeshBasicMaterial).map = t;
  }
  mesh.material = m;
  return m;
}

/** Builds the avatar layer; throws when a preset mesh, bone or clip is missing (no silent fallback). */
export function createAvatarLayer(assets: M1Assets): AvatarLayer {
  const group = new THREE.Group();
  let bots: Bot[] = [], seats = 2;

  const clips = assets.anims.animations;
  const clipOf = (name: string): THREE.AnimationClip => {
    const c = clips.find(c => c.name === name);
    if (!c) throw new Error(`anims.glb: clip ${name} missing (has: ${clips.map(c => c.name).join(',')})`);
    return c;
  };

  function buildBot(preset: Preset): Bot {
    const rig = cloneSkeleton(assets.body.scene);
    const bones: Record<string, THREE.Bone> = {};
    rig.traverse(o => { if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone; });

    let faceMat: THREE.Material | undefined;
    rig.traverse(o => {
      if (!(o as THREE.SkinnedMesh).isSkinnedMesh) return;
      const mesh = o as THREE.SkinnedMesh;
      if ((mesh.material as THREE.Material).name === 'avatar_face') faceMat = offsetMaterial(mesh, 0, 0);
      else offsetMaterial(mesh, preset.skinUOffset);
    });
    if (!faceMat) throw new Error('base_body.glb: avatar_face material missing');

    // Hair and top re-bound to the body's bones by name (viewer `attach`).
    const attach = (path: string, u: number, underU = 0): void => {
      const g = assets.wardrobe.get(path);
      if (!g) throw new Error(`wardrobe GLB ${path} not loaded`);
      const src: THREE.SkinnedMesh[] = [];
      g.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) src.push(o as THREE.SkinnedMesh); });
      for (const s of src) {
        const mesh = s.clone() as THREE.SkinnedMesh;
        const skel = new THREE.Skeleton(s.skeleton.bones.map(b => {
          const bone = bones[b.name];
          if (!bone) throw new Error(`bone ${b.name} of ${path} missing on body`);
          return bone;
        }), s.skeleton.boneInverses);
        // hair_peci / hair_bucket: the hair under the headwear has its own material and offset.
        offsetMaterial(mesh, (mesh.material as THREE.Material).name === 'avatar_hair' ? underU : u);
        rig.add(mesh);
        mesh.bind(skel, mesh.bindMatrix);
        mesh.frustumCulled = false; // bounds follow the skeleton, not the authored origin
      }
    };
    attach(preset.hairMesh, preset.hairUOffset, preset.underHairUOffset ?? 0);
    attach(preset.topMesh, preset.topUOffset);

    const mixer = new THREE.AnimationMixer(rig);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const name of ['idle', 'play_card', 'draw_card', 'recoil', 'collapse', 'shout', 'win']) {
      actions.set(name, mixer.clipAction(clipOf(name)));
    }
    const idle = actions.get('idle')!;
    idle.play();
    mixer.addEventListener('finished', e => { // one-shot done: fade back to idle (a held collapse stays)
      const a = e.action as THREE.AnimationAction;
      if (a.clampWhenFinished) return;
      idle.reset().fadeIn(0.2).play();
      a.fadeOut(0.2);
      setFace('neutral');
    });
    const setFace = (id: string): void => {
      const uv = FACE_CELLS.get(id);
      if (!uv) throw new Error(`faces_atlas.json: face ${id} missing`);
      (faceMat as THREE.MeshBasicMaterial).map!.offset.set(uv[0], uv[1]);
    };
    const mats: THREE.MeshBasicMaterial[] = [];
    rig.traverse(o => { if ((o as THREE.Mesh).isMesh) mats.push((o as THREE.Mesh).material as THREE.MeshBasicMaterial); });
    return { root: rig, mixer, actions, idle, setFace, down: false, mats, desat: 0 };
  }

  return {
    group,
    setSeats(players) {
      for (const b of bots) group.remove(b.root);
      bots = [];
      seats = players;
      const anchors = seatAnchors(players);
      // Seat 0 is the local player: no avatar (it covers the hand). Bots fill seats 1..n-1.
      for (let seat = 1; seat < anchors.length; seat++) {
        const a = anchors[seat]!;
        const bot = buildBot(PRESETS[(seat - 1) % PRESETS.length]!);
        bot.root.position.set(a.x, 0, a.z); // avatar origin = floor under the stool centre
        bot.root.rotation.y = a.yaw; // glb front is +Z; yaw turns +Z toward the table centre
        bot.root.scale.setScalar(a.scale);
        group.add(bot.root);
        bots[seat] = bot;
      }
    },
    onEvent(e, me) {
      const n = seats;
      const react = (player: number, r: { clip: string; face: string }, hold = false): void => {
        const b = bots[(player - me + n) % n]; // seats are relative to you (layout.ts: index 0 = you)
        if (!b) return; // the local seat has no avatar
        if (b.down) return; // eliminated: stays collapsed for the rest of the round
        const a = b.actions.get(r.clip)!;
        if (b.current && b.current !== a) b.current.fadeOut(0.12);
        b.idle.fadeOut(0.12);
        a.reset().setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = hold;
        a.fadeIn(0.12).play();
        b.current = a;
        b.down = hold;
        b.setFace(r.face);
      };
      switch (e.type) {
        case 'CardPlayed': react((e as { player: number }).player, REACT.play_card); break;
        case 'CardsDrawn': {
          const d = e as { player: number; count: number };
          react(d.player, d.count >= BIG_DRAW ? REACT.recoil : REACT.draw_card);
          break;
        }
        case 'PlayerEliminated': react((e as { player: number }).player, REACT.collapse, true); break;
        case 'MercyCalled': react((e as { player: number }).player, REACT.shout); break;
        case 'RoundEnded': react((e as { winner: number }).winner, REACT.win); break;
      }
    },
    setDesaturation(player, me, amount) {
      const b = bots[(player - me + seats) % seats];
      if (!b || b.desat === amount) return;
      b.desat = amount;
      // ponytail: a colour multiply toward mist, not a true saturation drop (the map's hue survives, dimmed).
      // Ceiling: reads as "greyed out", not monochrome. Upgrade: a saturation uniform via onBeforeCompile.
      for (const m of b.mats) m.color.copy(WHITE).lerp(MIST, amount);
    },
    update: (() => {
      let acc = 0;
      return (dt: number): void => {
        acc += dt;
        const step = 1 / MIXER_HZ;
        if (acc < step) return;
        const t = acc;
        acc = 0;
        for (const b of bots) b?.mixer.update(t);
      };
    })(),
  };
}
