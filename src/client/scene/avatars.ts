// M1-E4-S09 bot avatars from the M1 pack: base_body.glb cloned per seat, hair/top/accessory GLBs re-bound
// to that body's skeleton by bone name (assets/m1/README.md "Avatars"), palette swap by U offset
// on cloned palette textures (no mips), face swap by UV offset on the faces atlas, clips from
// anims.glb. M4-E1-S04: which clip + face an event plays is data (assets/m1/avatars/reactions.json via
// avatarReactions.ts: thresholds, `then` chains, holds, loops, queued rows, settle faces), every clip the
// file names is registered (the `crowded` far-reach collapse pair for 0.85-scale seats included), idles alternate, each seat gets a table flair (one merged mesh: one draw
// call for the whole table), and the layer's own numbers live in data/config/avatars.json
// (avatarConfig.ts). The local seat's avatar is built only when that config says so (it must never cover
// the player's own hand). Skinned mixers update at 30 Hz. M4-FX-05: an opponent with cards holds its fan — after
// each mixer step the left arm is re-solved onto the fan's grip point (armHold.ts), blended over the clip's pose.
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { M1Assets } from './assets';
import botPresetsJson from '../../../assets/m1/avatars/bot_presets.json';
import facesJson from '../../../assets/m1/avatars/faces_atlas.json';
import reactionsJson from '../../../assets/m1/avatars/reactions.json';
import { parseAvatarId, AVATAR_HAIRS, AVATAR_TOPS, AVATAR_ACCS, AVATAR_FLAIRS } from '@numerouno/protocol';
import { ownAvatarId } from '../net/profile';
import { armSolve, clearEase, clearSeat, clearSlide, elbowHint, gripPoint, heldShift, holdEase, holdsFan, holdWeight, solveArm, type ArmSolve, type Ball, type ClearSeat, type Vec3 } from './armHold';
import { DEFAULT_AVATAR_CONFIG, flairSpot, seatPlacement, type AvatarConfig } from './avatarConfig';
import { heldAnchor } from './heldFan';
import { loadReactions, reactionsFor, resolveReaction, seededRng, usedClips, type AvatarEvent, type Reaction, type ReactionTable } from './avatarReactions';
import { seatAnchors, WARUNG_TUNING } from './layout';

export type { AvatarEvent } from './avatarReactions';

/** Elimination desaturate target (art-bible mist) and the untinted base. */
const MIST = new THREE.Color('#A89F94'), WHITE = new THREE.Color('#ffffff');
/** Skinned-mesh animation rate (handover AC3). */
const MIXER_HZ = 30;

interface Preset {
  name: string; skinUOffset: number; hairMesh: string; hairUOffset: number;
  underHairUOffset: number | null; topMesh: string; topUOffset: number;
  /** Accessory GLB (null = none) and its palette U offset. */
  accMesh: string | null; accUOffset: number;
  /** The seat's table flair: node name inside flair.glb. */
  flairNode: string;
}
const PRESETS = (botPresetsJson as { bots: Preset[] }).bots;
/** A Preset from a chosen avatar id (M3-E5-S02); null when unset or invalid. Offsets: skin/hair variants step 1/8, top/accessory 1/4 (palette.json). */
function presetFromId(id: string | null): Preset | null {
  const s = parseAvatarId(id);
  if (!s) return null;
  const hair = AVATAR_HAIRS[s.hair], acc = AVATAR_ACCS[s.acc];
  return {
    name: '', skinUOffset: s.skin / 8, hairMesh: `avatars/hair_${hair}.glb`, hairUOffset: s.hairVariant / 8,
    underHairUOffset: ['peci', 'bucket', 'helm_ojek', 'cap'].includes(hair) ? 0 : null, // headwear kinds keep the first hair colour
    topMesh: `avatars/top_${AVATAR_TOPS[s.top]}.glb`, topUOffset: s.colourway / 4,
    accMesh: acc === 'none' ? null : `avatars/acc_${acc}.glb`, accUOffset: s.accVariant / 4, flairNode: `flair_${AVATAR_FLAIRS[s.flair]}`,
  };
}
const FACE_CELLS = new Map((facesJson as unknown as { faces: { id: string; uvOffset: [number, number] }[] }).faces.map(f => [f.id, f.uvOffset]));

/** A prop (speech burst, VFX) a reaction asks for. The layer draws none of it: HUD / VFX code may. */
export interface AvatarPropCue {
  /** Engine player index and seat (0 = the local seat) of the avatar. */
  readonly player: number; readonly seat: number;
  /** Key into reactions.json `props`, and that row (`kind`, `at` seconds into the clip, `anchor`, …). */
  readonly key: string; readonly data: Readonly<Record<string, unknown>>;
}

/** What `createAvatarLayer` may be given; everything has a default. */
export interface AvatarLayerOptions {
  /** Layer tuning (data/config/avatars.json through `loadAvatarConfig`). Default: the built-in defaults. */
  readonly config?: AvatarConfig;
  /** The reaction table. Default: the shipped assets/m1/avatars/reactions.json. */
  readonly reactions?: ReactionTable;
  /** Seed of the cosmetic RNG (lose pick, alternate idles): the same seed repeats the same picks. Default 0. */
  readonly seed?: number;
  /** Ambient motion: alternate idles and per-avatar idle phase. Pass false for the reduced-motion profile. Default true. */
  readonly ambient?: boolean;
  /** Called when a reaction with a `prop` starts on an avatar that exists. */
  readonly onProp?: (cue: AvatarPropCue) => void;
}

/** The avatar layer main.ts drives. */
export interface AvatarLayer {
  readonly group: THREE.Group;
  /** Builds one bot per non-local seat, the local seat's avatar when the config shows it, and the table flair. `players` 2–10. */
  setSeats(players: number): void;
  /** Reacts to one host event (starts the reactions reactions.json maps it to, on the call — the animator's cue is the beat); `me` = the local player index. */
  onEvent(e: AvatarEvent, me: number): void;
  /**
   * Starts reaction `key` of reactions.json (`emote_laugh`, `timer_low`, `eliminator`, …) on `player`'s avatar;
   * `me` = the local player index. Returns false when the key is unknown, the seat has no avatar, or the
   * avatar is eliminated (it ignores reactions until the next `setSeats`).
   */
  playReaction(player: number, me: number, key: string): boolean;
  /** Greys `player`'s bot toward mist by `amount` 0..1 (elimination beat, M4-E2-S01); `me` = the local player index. */
  setDesaturation(player: number, me: number, amount: number): void;
  /**
   * Tells the layer how many cards `player` is shown holding (M4-FX-05); `me` = the local player index. An
   * opponent with at least one card holds its fan (avatars.json `hold`); the local seat's arms are never touched.
   */
  setHeld(player: number, me: number, cards: number): void;
  /**
   * How far `player`'s resting held fan is to be drawn off its rest anchor to stay in the holder's hand (world
   * units; zero while the arm reaches the grip and the body is clear of the fan), or null for a seat that holds nothing. The same object every call.
   */
  heldOffset(player: number, me: number): Readonly<Vec3> | null;
  /** Debug / QA: per opponent seat, the hold weight and the wrist's distance from its grip point, in scene units (allocates). */
  holdDebug(): { seat: number; cards: number; weight: number; gap: number; shoulder: number[]; grip: number[]; hand: number[]; world: number[][]; push: number; clear: number; shift: number[]; balls: number[][]; fan: number[] }[];
  /** Advances the mixers; call every frame — internally throttled to 30 Hz. */
  update(dt: number): void;
}

type Bot = {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  /** The idle loop now playing (or to return to). */
  idle: THREE.AnimationAction;
  /** The reaction clip playing, and its row; undefined while idling. */
  current?: THREE.AnimationAction;
  reaction?: Reaction;
  /** A `queue` reaction waiting for the running one-shot to end. */
  queued?: Reaction;
  /** Face to switch to once the current clip passes `at` seconds. */
  settle?: { at: number; face: string };
  /** Collapsed (eliminated): ignores further reactions. */
  down: boolean;
  /** Every material of this bot (all cloned per bot), and the desaturation last applied. */
  mats: THREE.MeshBasicMaterial[];
  desat: number;
  rng: () => number;
  /** Seat scale from the layout (not the local seat's own config scale): picks reactions.json `crowded` clips. */
  seatScale: number;
  setFace(id: string): void;
  /** The arm that holds the fan (M4-FX-05); absent on the local seat. */
  hold?: Hold;
};

/** One fan-holding arm: its two bones, the pose the clips gave them, and the solve's fixed inputs. */
type Hold = {
  arm: THREE.Bone; fore: THREE.Bone;
  /** Each bone's direction toward its child, in its own space. */
  armAxis: THREE.Vector3; foreAxis: THREE.Vector3;
  /** The bones' rotations as the mixer left them: restored before each mixer step, blended from after it. */
  clipArm: THREE.Quaternion; clipFore: THREE.Quaternion;
  /** Whether the bones now carry the solved pose instead of the clip's. */
  posed: boolean;
  /** Bone lengths in the world (the seat's scale is in them). */
  upper: number; lower: number;
  /** Wrist target and elbow hint in the world: fixed per seat, the fan rests on a seat-relative anchor. */
  grip: THREE.Vector3; pole: THREE.Vector3;
  /** Cards the seat is shown holding, the hold weight 0..1 and the last solve. */
  cards: number; weight: number; solve: ArmSolve;
  /** The fan's drawn offset from its rest anchor: the slide that clears the body plus what the arm cannot reach (armHold.ts `heldShift`). */
  shift: THREE.Vector3;
  /** M4-FX-06: the bones the body balls hang on, the balls, the fan centre and grip at rest, the seat's limits, the move that clears the body (wanted and drawn). */
  chest: THREE.Bone; head: THREE.Bone; balls: [Ball, Ball];
  rest: THREE.Vector3; restGrip: THREE.Vector3; clear: ClearSeat; want: THREE.Vector3; push: THREE.Vector3;
};

/** Switches a cloned palette-strip / face map to 12 px-cell sampling: no mips, linear (palette.json meta). */
function noMips(t: THREE.Texture): void {
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
}

/** Clones a material with a cloned, U-offset map (palette/face swap per mesh). */
function offsetMaterial(mesh: THREE.Mesh, u: number, v = 0): THREE.Material {
  const m = (mesh.material as THREE.Material).clone();
  const map = (m as THREE.MeshBasicMaterial).map;
  if (map) {
    const t = map.clone();
    t.offset.set(u, v);
    if (m.name === 'avatar_palette' || m.name === 'avatar_hair') noMips(t); // mips would bleed between cells
    t.needsUpdate = true;
    (m as THREE.MeshBasicMaterial).map = t;
  }
  mesh.material = m;
  return m;
}

/**
 * Builds the avatar layer; throws when a preset mesh, bone, clip, face or flair node is missing (no silent fallback).
 * @param assets the loaded M1 pack
 * @param options tuning, reaction table, cosmetic seed, ambient switch, prop callback
 */
export function createAvatarLayer(assets: M1Assets, options: AvatarLayerOptions = {}): AvatarLayer {
  const cfg = options.config ?? DEFAULT_AVATAR_CONFIG;
  const table = options.reactions ?? loadReactions(reactionsJson);
  const seed = options.seed ?? 0, ambient = options.ambient ?? true;
  const group = new THREE.Group();
  // Scratch for the arm solve: one set for the layer, nothing is allocated per step.
  const hS = new THREE.Vector3(), hD = new THREE.Vector3(), hC = new THREE.Vector3(), hT = new THREE.Vector3(), hSc = new THREE.Vector3();
  const hP = new THREE.Quaternion(), hI = new THREE.Quaternion(), hA = new THREE.Quaternion(), hF = new THREE.Quaternion(), hQ = new THREE.Quaternion();
  let bots: (Bot | undefined)[] = [], seats = 2;
  /** One stream for table-wide picks (who claps, who sulks); each bot has its own for its idles. */
  let tableRng = seededRng(seed, 0);

  const clips = assets.anims.animations;
  const clipOf = (name: string): THREE.AnimationClip => {
    const c = clips.find(c => c.name === name);
    if (!c) throw new Error(`anims.glb: clip ${name} missing (has: ${clips.map(c => c.name).join(',')})`);
    return c;
  };
  const clipNames = usedClips(table);
  for (const name of clipNames) clipOf(name); // fail at build, not at the first reaction
  for (const row of Object.values(table.reactions)) {
    for (const face of [...(row.choice ?? [row]).map(p => p.face!), ...(row.settleFace ? [row.settleFace] : [])]) {
      if (!FACE_CELLS.has(face)) throw new Error(`faces_atlas.json: face ${face} (reactions.json) missing`);
    }
  }

  /** Starts reaction `r` on `b`. `chained` = started by the layer itself (`then`), which an eliminated bot still follows. */
  function start(b: Bot, seat: number, r: Reaction, fade: number, chained = false): boolean {
    if (b.down && !chained) return false; // eliminated: stays collapsed for the rest of the round
    if (r.queue && b.current?.isRunning() && b.reaction && !b.reaction.loop) { b.queued = r; return true; }
    const a = b.actions.get(r.clip)!, from = b.current;
    a.reset().setLoop(r.loop ? THREE.LoopRepeat : THREE.LoopOnce, r.loop ? Infinity : 1);
    a.clampWhenFinished = r.hold || r.then !== undefined; // a `then` clip takes over from the held last frame
    if (fade > 0) {
      if (from && from !== a) from.fadeOut(fade);
      b.idle.fadeOut(fade);
      a.fadeIn(fade);
    } else {
      if (from && from !== a) from.stop();
      b.idle.stop();
      a.stopFading().setEffectiveWeight(1);
    }
    a.play();
    b.current = a;
    b.reaction = r;
    b.queued = undefined;
    b.down ||= r.hold;
    b.setFace(r.face);
    b.settle = r.settleFace !== undefined && r.settleAt !== undefined ? { at: r.settleAt, face: r.settleFace } : undefined;
    if (r.prop !== undefined) options.onProp?.({ player: r.player, seat, key: r.prop, data: table.props[r.prop]! });
    return true;
  }

  /** A one-shot ended on the idle base pose (reactions.json meta): the idle restarts from its first frame, no blend needed. */
  function toIdle(b: Bot, ended: THREE.AnimationAction): void {
    ended.stop();
    b.current = b.reaction = b.settle = undefined;
    b.idle.stop();
    b.idle = b.actions.get(table.idles[0]!)!;
    b.idle.reset().stopFading().setEffectiveWeight(1).play();
    b.setFace('neutral');
  }

  function buildBot(preset: Preset, seat: number): Bot {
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

    // Hair, top and accessory re-bound to the body's bones by name (viewer `attach`).
    const attach = (path: string, u: number, underU = 0): void => {
      const g = assets.wardrobe.get(path);
      if (!g) throw new Error(`wardrobe GLB ${path} not loaded`);
      const src: THREE.SkinnedMesh[] = [];
      g.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) src.push(o as THREE.SkinnedMesh); });
      if (src.length === 0) throw new Error(`wardrobe GLB ${path} has no skinned mesh`);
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
    if (preset.accMesh) attach(preset.accMesh, preset.accUOffset);

    const mixer = new THREE.AnimationMixer(rig);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const name of clipNames) actions.set(name, mixer.clipAction(clipOf(name)));
    const rng = seededRng(seed, seat + 1);
    const idle = actions.get(table.idles[0]!)!;
    idle.play();
    if (ambient) idle.time = rng() * idle.getClip().duration; // avatars do not breathe in step
    const setFace = (id: string): void => {
      const uv = FACE_CELLS.get(id);
      if (!uv) throw new Error(`faces_atlas.json: face ${id} missing`);
      (faceMat as THREE.MeshBasicMaterial).map!.offset.set(uv[0], uv[1]);
    };
    const mats: THREE.MeshBasicMaterial[] = [];
    rig.traverse(o => { if ((o as THREE.Mesh).isMesh) mats.push((o as THREE.Mesh).material as THREE.MeshBasicMaterial); });
    const bot: Bot = { root: rig, mixer, actions, idle, setFace, down: false, mats, desat: 0, rng, seatScale: 1 };
    if (seat !== 0) { // the local seat's cards are the own fan on the table: its arms stay the clips'
      const bone = (name: string): THREE.Bone => { const b = bones[name]; if (!b) throw new Error(`base_body.glb: bone ${name} missing (has: ${Object.keys(bones).join(',')})`); return b; };
      const arm = bone('armL'), fore = bone('forearmL'), hand = bone('handL'); // GLTFLoader drops the dot of arm.L
      bot.hold = {
        arm, fore, armAxis: fore.position.clone().normalize(), foreAxis: hand.position.clone().normalize(),
        clipArm: arm.quaternion.clone(), clipFore: fore.quaternion.clone(), posed: false, upper: 0, lower: 0,
        grip: new THREE.Vector3(), pole: new THREE.Vector3(), cards: 0, weight: 0, solve: armSolve(), shift: new THREE.Vector3(),
        chest: bone('spine2'), head: bone('head'), balls: [{ x: 0, y: 0, z: 0, r: 0 }, { x: 0, y: 0, z: 0, r: 0 }],
        rest: new THREE.Vector3(), restGrip: new THREE.Vector3(), clear: clearSeat({ x: 0, y: 0, z: 0, yaw: 0, scale: 1 }, cfg.hold.clear), want: new THREE.Vector3(), push: new THREE.Vector3(),
      };
    }

    mixer.addEventListener('finished', e => {
      const a = e.action as THREE.AnimationAction, r = bot.reaction;
      if (a !== bot.current || !r) return;
      // collapse → slump_idle (or the far pair, by the same seat scale): same pose, a short cross-fade, no pop
      const next = r.then === undefined ? null : resolveReaction(table, r.then, r.player, bot.rng, bot.seatScale);
      if (next) start(bot, seat, next, cfg.blend.thenFade, true);
      else if (r.hold) return; // held on its last frame
      else if (bot.queued) { const q = bot.queued; toIdle(bot, a); start(bot, seat, q, cfg.blend.fade); }
      else toIdle(bot, a);
    });
    // Alternate idles (reactions.json `idles`): all share the first/last pose, so they swap at a loop end with no blend.
    mixer.addEventListener('loop', e => {
      if (!ambient || bot.current || e.action !== bot.idle || table.idles.length < 2) return;
      const base = actions.get(table.idles[0]!)!;
      let next = base;
      if (bot.idle === base) {
        if (bot.rng() >= cfg.idle.altChance) return;
        next = actions.get(table.idles[1 + Math.floor(bot.rng() * (table.idles.length - 1))]!)!;
      }
      bot.idle.stop();
      bot.idle = next;
      next.reset().stopFading().setEffectiveWeight(1).play();
    });
    return bot;
  }

  // ---- Table flair: every seat's prop merged into one mesh (one draw call), rebuilt per setSeats.
  let flairMat: THREE.MeshBasicMaterial | undefined;
  const flair = new THREE.Mesh(new THREE.BufferGeometry());
  flair.visible = false;
  group.add(flair);
  function buildFlair(anchors: ReturnType<typeof seatAnchors>): void {
    assets.flair.scene.updateMatrixWorld(true);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
    const m = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    for (let seat = cfg.flair.local ? 0 : 1; seat < anchors.length; seat++) {
      const node = presetOf(seat).flairNode, src = assets.flair.scene.getObjectByName(node) as THREE.Mesh | undefined;
      if (!src?.isMesh) throw new Error(`flair.glb: mesh ${node} missing`);
      flairMat ??= (() => {
        const mat = (src.material as THREE.MeshBasicMaterial).clone();
        if (!mat.map) throw new Error('flair.glb: avatar_flair has no map');
        mat.map = mat.map.clone(); // never offset: the flair rows hold fixed colours
        noMips(mat.map);
        mat.map.needsUpdate = true;
        return mat;
      })();
      const g = src.geometry, P = g.attributes.position!, N = g.attributes.normal, U = g.attributes.uv!, base = pos.length / 3;
      const spot = flairSpot(anchors, seat, cfg.flair), s = cfg.flair.scale * anchors[seat]!.scale;
      m.compose(v.set(spot.x, WARUNG_TUNING.table.height + cfg.flair.lift, spot.z), q.setFromEuler(e.set(0, spot.yaw, 0)), sc.setScalar(s)).multiply(src.matrixWorld);
      n3.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z); }
        uv.push(U.getX(i), U.getY(i));
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(base + g.index.getX(i));
      else for (let i = 0; i < P.count; i++) index.push(base + i);
    }
    flair.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor.length === pos.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    flair.geometry = geo;
    if (flairMat) flair.material = flairMat;
    flair.visible = index.length > 0;
  }

  /**
   * One step of bot `b`'s fan-holding arm, right after its mixer: moves the hold weight toward holding / released
   * (avatars.json `hold.blend`), and while it is above 0 turns the upper arm and forearm so the wrist sits on the
   * grip point, blended over the clip's own pose by the eased weight. The hand tracks the fan; only the part of the
   * way the arm cannot reach is handed back as the fan's drawn offset (`heldOffset`). M4-FX-06: before that, the fan
   * (and the grip with it) is moved out of the chest and head balls until they are `hold.clear.distance` off it, so a
   * body that leans in pushes the fan ahead of itself instead of passing through it.
   */
  function holdArm(b: Bot, h: Hold, dt: number): void {
    h.clipArm.copy(h.arm.quaternion); h.clipFore.copy(h.fore.quaternion); // what the clips gave this step
    h.weight = holdWeight(h.weight, holdsFan(h.cards, b.down, b.reaction?.key, cfg.hold), dt, cfg.hold.blend);
    h.posed = h.weight > 0;
    const parent = h.arm.parent!, cl = cfg.hold.clear;
    h.want.set(0, 0, 0);
    if (h.cards > 0 && !b.down) { // a collapsed holder's fan is on its way off the table (animator `eliminate`)
      h.head.updateWorldMatrix(true, false);
      const c0 = h.balls[0], c1 = h.balls[1];
      hD.set(0, cl.chestUp, cl.chestForward).applyMatrix4(h.chest.matrixWorld); c0.x = hD.x; c0.y = hD.y; c0.z = hD.z;
      hD.set(0, cl.headUp, cl.headForward).applyMatrix4(h.head.matrixWorld); c1.x = hD.x; c1.y = hD.y; c1.z = hD.z;
      clearSlide(h.rest, h.balls, 2, h.clear, h.want);
    }
    clearEase(h.push, h.want, dt, cl.speed * b.root.scale.x);
    h.grip.copy(h.restGrip).add(h.push);
    if (!h.posed) { h.shift.copy(h.push); return; }
    parent.updateWorldMatrix(true, false);
    hS.copy(h.arm.position).applyMatrix4(parent.matrixWorld); // the shoulder joint
    const sol = solveArm(hS, h.grip, h.upper, h.lower, h.pole, cfg.hold.stretch, h.solve), e = holdEase(h.weight);
    parent.matrixWorld.decompose(hT, hP, hSc);
    // Upper arm: the smallest turn that points the bone at the elbow, on top of the clip's rotation (its twist stays).
    hD.set(sol.ex - hS.x, sol.ey - hS.y, sol.ez - hS.z).normalize().applyQuaternion(hI.copy(hP).invert());
    hC.copy(h.armAxis).applyQuaternion(h.clipArm);
    hA.setFromUnitVectors(hC, hD).multiply(h.clipArm);
    // Forearm, in the solved upper arm's space: point it from the elbow at the wrist.
    hQ.copy(hP).multiply(hA).invert();
    hD.set(sol.hx - sol.ex, sol.hy - sol.ey, sol.hz - sol.ez).normalize().applyQuaternion(hQ);
    hC.copy(h.foreAxis).applyQuaternion(h.clipFore);
    hF.setFromUnitVectors(hC, hD).multiply(h.clipFore);
    h.arm.quaternion.slerp(hA, e); h.fore.quaternion.slerp(hF, e);
    heldShift(sol, h.grip, e, h.shift); // out of reach (a lean, a recoil): the fan comes along instead of leaving the hand
    h.shift.add(h.push);
  }

  /** Seats 1..n−1 take presets 0..; the local seat takes the one before them, so no two seats share a look up to 10 players. */
  const presetOf = (seat: number): Preset => (seat === 0 ? presetFromId(ownAvatarId()) : null) ?? PRESETS[(seat + PRESETS.length - 1) % PRESETS.length]!;
  /** `player`'s bot: seats are relative to you (layout.ts: index 0 = you). */
  const seatOf = (player: number, me: number): number => (((player - me) % seats) + seats) % seats;

  return {
    group,
    setSeats(players) {
      for (const b of bots) {
        if (!b) continue;
        group.remove(b.root);
        b.mixer.stopAllAction();
        for (const m of b.mats) { m.map?.dispose(); m.dispose(); }
      }
      bots = [];
      seats = players;
      tableRng = seededRng(seed, 0);
      const anchors = seatAnchors(players);
      // Seat 0 is the local player: built only when the config shows it (it must not cover the hand). Bots fill seats 1..n-1.
      for (let seat = cfg.seat0.show ? 0 : 1; seat < anchors.length; seat++) {
        const a = anchors[seat]!;
        const bot = buildBot(presetOf(seat), seat);
        const at = seatPlacement(a, seat, cfg); // avatar origin = floor under the stool centre; the stool (warung.ts) takes the same root
        bot.root.position.set(at.x, at.y, at.z); // an eliminated avatar stays here: the crowded-seat reach is in the clip
        bot.root.rotation.y = at.yaw; // glb front is +Z; yaw turns +Z toward the table centre
        bot.root.scale.setScalar(at.scale);
        bot.seatScale = a.scale;
        group.add(bot.root);
        const h = bot.hold;
        if (h) { // the grip hangs on the same seat-relative anchor as the fan (heldFan.ts), so it follows the seat's scale
          const fan = heldAnchor(at, cfg.heldFan);
          h.rest.set(fan.x, fan.y, fan.z); h.push.set(0, 0, 0); clearSeat(fan, cfg.hold.clear, h.clear);
          h.balls[0].r = cfg.hold.clear.chestRadius * at.scale; h.balls[1].r = cfg.hold.clear.headRadius * at.scale;
          gripPoint(fan, cfg.hold, h.restGrip); h.grip.copy(h.restGrip); elbowHint(at.yaw, cfg.hold, h.pole);
          h.upper = h.fore.position.length() * at.scale; h.lower = h.fore.children[0]!.position.length() * at.scale;
        }
        bots[seat] = bot;
      }
      buildFlair(anchors);
    },
    onEvent(e, me) {
      const out = (p: number): boolean => bots[seatOf(p, me)]?.down ?? false;
      const scaleOf = (p: number): number => bots[seatOf(p, me)]?.seatScale ?? 1;
      for (const r of reactionsFor(table, e, { players: seats, isOut: out, rng: tableRng, scaleOf })) {
        const seat = seatOf(r.player, me), b = bots[seat];
        if (b) start(b, seat, r, cfg.blend.fade); // a seat without an avatar has nothing to move
      }
    },
    playReaction(player, me, key) {
      const seat = seatOf(player, me), b = bots[seat], r = b && resolveReaction(table, key, player, b.rng, b.seatScale);
      return b && r ? start(b, seat, r, cfg.blend.fade) : false;
    },
    setDesaturation(player, me, amount) {
      const b = bots[seatOf(player, me)];
      if (!b || b.desat === amount) return;
      b.desat = amount;
      // ponytail: a colour multiply toward mist, not a true saturation drop (the map's hue survives, dimmed).
      // Ceiling: reads as "greyed out", not monochrome. Upgrade: a saturation uniform via onBeforeCompile.
      for (const m of b.mats) m.color.copy(WHITE).lerp(MIST, amount);
    },
    setHeld(player, me, cards) {
      const h = bots[seatOf(player, me)]?.hold;
      if (h) h.cards = cards;
    },
    heldOffset(player, me) {
      return bots[seatOf(player, me)]?.hold?.shift ?? null;
    },
    holdDebug() {
      const out: ReturnType<AvatarLayer['holdDebug']> = [];
      bots.forEach((b, seat) => {
        const h = b?.hold;
        if (!b || !h) return;
        h.arm.parent!.updateWorldMatrix(true, false);
        const s = h.arm.position.clone().applyMatrix4(h.arm.parent!.matrixWorld);
        const fan = h.rest.clone().add(h.shift), sc = b.root.scale.x, m = cfg.hold.clear.fanRadius * sc;
        out.push({
          seat, cards: h.cards, weight: h.weight, gap: h.weight > 0 ? h.solve.gap : -1, shoulder: b.root.worldToLocal(s).toArray(), grip: b.root.worldToLocal(h.grip.clone()).toArray(), hand: b.root.worldToLocal(h.fore.children[0]!.getWorldPosition(new THREE.Vector3())).toArray(), world: [fan.toArray(), h.fore.children[0]!.getWorldPosition(new THREE.Vector3()).toArray(), ...h.balls.map(c => [c.x, c.y, c.z])],
          push: h.push.length(), clear: Math.min(...h.balls.map(c => Math.hypot(fan.x - c.x, fan.y - c.y, fan.z - c.z) - c.r - m)), shift: h.shift.toArray(),
          balls: h.balls.map(c => [...b.root.worldToLocal(new THREE.Vector3(c.x, c.y, c.z)).toArray(), c.r / sc]), fan: b.root.worldToLocal(fan).toArray(),
        });
      });
      return out;
    },
    update: (() => {
      let acc = 0;
      return (dt: number): void => {
        acc += dt;
        const step = 1 / MIXER_HZ;
        if (acc < step) return;
        const t = acc;
        acc = 0;
        for (const b of bots) {
          if (!b) continue;
          const h = b.hold;
          if (h?.posed) { h.arm.quaternion.copy(h.clipArm); h.fore.quaternion.copy(h.clipFore); } // the mixer only rewrites a bone whose track value changed
          b.mixer.update(t);
          if (h) holdArm(b, h, t);
          if (b.settle && b.current && b.current.time >= b.settle.at) { b.setFace(b.settle.face); b.settle = undefined; }
        }
      };
    })(),
  };
}
