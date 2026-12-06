// The page: screen, input, sound, scenes and the loop, drawn with three.js. The rules are in
// game/rules.ts; what the checks drive is in hook.ts. three.js draws the field in 3D; the
// words sit in a plain HTML layer over the canvas.

import * as THREE from 'three';
import config from '../../data/config.json';
import { FIELD, STEP, makeRng, newState, update, type State, type Tuning } from './game/rules';
import { audioContext, clock, install, manual, params, seedFrom } from './hook';
import noMercy from '../../data/config/modes/noMercy.json';
import motionJson from '../../data/config/motion.json';
import avatarsJson from '../../data/config/avatars.json';
import { createOfflineClient, type OfflineClient } from './offline/client';
import type { Online } from './net/online';
import type { Net } from './net/net';
import type { Action } from '@numerouno/rules';
import type { FromWorker, OfflineView, Seat } from './offline/host';
import { avatarEventFor, createAnimator, seatDesaturation } from './scene/animator';
import { createCameraDirector, type CameraView } from './scene/cameraMath';
import type { FreeCamInput } from './scene/freeCamInput';
import type { FreeCamLimits } from './scene/freeCam';
import { loadMotion, profile, selectProfile, type Profile, type ProfileName } from './scene/motionConfig';
import { loadM1Assets } from './scene/assets';
import { loadAvatarConfig } from './scene/avatarConfig';
import { createAvatarLayer } from './scene/avatars';
import { createCardLayer, layoutDemo } from './scene/cards';
import { createHandLift, pickOwn, type Selection } from './scene/handSelect';
import { arenaTuning, cameraPreset, seatAnchors, WARUNG_TUNING, type ArenaTuning } from './scene/layout';
import { ARENA_BUILT } from './scene/arenaUrls';
import qualityJson from '../../data/config/quality.json';
import { loadQuality, resolveTier, type Quality, type QualityTable, type Tier } from './scene/quality';
import { registerServiceWorker } from './pwa/register';
import { fetchProfile } from './net/profile';
import { consumeLoginParam, consumeMagicParam } from './net/magic';
import { t } from './i18n';
import { botNames } from './hud/standings';
import { loadSettings } from './menu/store';
import { createWarungScene } from './scene/warung';
import type { createHud } from './hud/hud';
import vfxJson from '../../data/config/vfx.json';
import { CUE_EFFECT, loadVfx, type EffectName } from './scene/vfxConfig';
import { showStatic } from './hud/vfxStatic';
import type { createMenu } from './menu/menu';

// ---- Values: data/config.json holds every tuning value ----------------------------------
const tuning: Tuning = { speed: config.speed.value };
const W = FIELD.w, H = FIELD.h;
const FONT = 'sans-serif';
const TITLE = document.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); // shown as HTML below
const CONTROLS = ['Arrows: move', 'P: pause', 'M: mute'];

// ---- Screen: a 3D view of the field, and an HTML layer for the words ---------------------
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// ---- Quality tier (M4-E3-S01): data/config/quality.json; ?quality= > Settings > device. DPR cap (table-arenas §3: 1.5 on high), shadows, post, particle cap.
const qualityTable = loadQuality(qualityJson, qualityJson as QualityTable);
const nav = navigator as Navigator & { deviceMemory?: number };
const deviceSignals = { cores: nav.hardwareConcurrency, ...(nav.deviceMemory !== undefined ? { memGB: nav.deviceMemory } : {}), coarse: matchMedia('(pointer: coarse)').matches };
let tier: Tier = 'high', q: Quality = qualityTable.high;
/** Applies a tier to the renderer and lights. Particle cap is read when the VFX pool is created (next match); post: no post pass ships yet, the flag is kept for when one does. */
function applyQuality(setting?: string): void {
  tier = resolveTier(location.search, setting, deviceSignals); q = qualityTable[tier];
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dprCap));
  if (innerWidth) renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = q.shadows;
  warung?.scene.traverse(o => { if (o instanceof THREE.DirectionalLight) o.castShadow = q.shadows; }); // ponytail: arena/cards are unlit, so no mesh casts yet; set castShadow on avatar meshes when shadows are authored
}
renderer.setPixelRatio(1);
renderer.toneMapping = { none: THREE.NoToneMapping, neutral: THREE.NeutralToneMapping, aces: THREE.ACESFilmicToneMapping }[WARUNG_TUNING.light.toneMapping];
renderer.toneMappingExposure = WARUNG_TUNING.light.exposure;

// ---- M1 asset pack (M1-E4-S09): loaded before anything is built. A failure is shown on the
// page and rethrown, never replaced by a fallback (AC1).
const assetsP = loadM1Assets(renderer).catch((err: unknown) => {
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;inset:0;margin:0;padding:16px;background:#3B332C;color:#FAF3E7;font:14px monospace;white-space:pre-wrap;z-index:9';
  box.textContent = `Asset load failed:\n${err instanceof Error ? err.stack ?? err.message : String(err)}`;
  document.body.appendChild(box);
  throw err;
});

// ---- Menu first (M4-E3-S03): the menu is HTML, so it mounts before the 3D pack loads; "menu interactive" does not wait for the
// scene. Start / Online wait for `ready` (the module finished building the scene). The title backdrop appears when the pack lands.
let resolveReady!: () => void;
const ready = new Promise<void>(r => { resolveReady = r; });
let menu: ReturnType<typeof createMenu> | undefined;
if (!/^(offline|bots)$/.test(params.get('play') ?? '') && !/^(gallery|table)$/.test(params.get('cards') ?? '')) {
  const { createMenu, parseMenuDebug } = await import('./menu/menu');
  menu = createMenu(document.body, r => void ready.then(() => {
    menu!.hide(); setMuted(menu!.settings.muted); applyQuality(menu!.settings.quality);
    if (!arenaParam) useArena(r.arena);
    return startMatch(r.config, r.seats, undefined, r.motion);
  }), parseMenuDebug(params.get('menu')), (...a) => ready.then(() => startOnline(...a)));
  void ready.then(() => setMuted(menu!.settings.muted));
}

const assets = await assetsP;

// ---- The table: Warung Kopi arena (M1-E4-S01), shown on the title scene ------------------
// ?orient=portrait|landscape forces a camera preset (screenshots); otherwise the window decides.
const orientParam = params.get('orient');
const orient = orientParam === 'portrait' || orientParam === 'landscape' ? orientParam : undefined;
const warung = createWarungScene(assets);
applyQuality(loadSettings().quality);
// ---- Arena (M4-E1-S01): Settings → Arena, or ?arena=<id> (QA, wins). Warung is built above and stays the boot path;
// another arena loads lazily and swaps in when its files arrive. A failed load is shown like the boot failure.
const applyTone = (t: ArenaTuning): void => {
  renderer.toneMapping = { none: THREE.NoToneMapping, neutral: THREE.NeutralToneMapping, aces: THREE.ACESFilmicToneMapping }[t.light.toneMapping];
  renderer.toneMappingExposure = t.light.exposure;
};
let arenaId = 'warung';
/** window.arenaReady: the arena on screen (QA captures wait for it). */
const arenaState = { id: 'warung', loading: false };
function useArena(id: string): void {
  if (id === arenaId || !arenaTuning(id) || !ARENA_BUILT(id)) return;
  arenaId = id; arenaState.loading = true;
  assets.loadArena(id).then(a => {
    if (arenaId !== id) return; // a newer pick won
    applyTone(warung.setArena(a)); arenaState.id = id; arenaState.loading = false; budgetLogged = false;
    camInput?.cam.setLimits(camLimits());
  }, (err: unknown) => {
    arenaState.loading = false;
    const box = document.createElement('pre');
    box.style.cssText = 'position:fixed;inset:0;margin:0;padding:16px;background:#3B332C;color:#FAF3E7;font:14px monospace;white-space:pre-wrap;z-index:9';
    box.textContent = `Arena ${id} failed to load:\n${err instanceof Error ? err.stack ?? err.message : String(err)}`;
    document.body.appendChild(box);
    throw err;
  });
}
const arenaParam = params.get('arena');

// ---- Cards (M1-E4-S02, S09): one InstancedMesh from the pack's card mesh + atlas. Debug views for evidence:
// ?cards=gallery (every face top-down) | ?cards=table (piles + hand fan); ?cvd=protan|deutan
// views the page through a Machado-2009 colour-vision simulation (art-bible §3 CVD check).
const cardsParam = params.get('cards');
const cardsMode = cardsParam === 'gallery' || cardsParam === 'table' ? cardsParam : undefined;
if (cardsMode) await assets.loadTable();
const cards = cardsMode ? createCardLayer(160, renderer.capabilities.getMaxAnisotropy(), assets) : undefined;
if (cards && cardsMode) {
  layoutDemo(cards, cardsMode, seatAnchors(6), WARUNG_TUNING.table.height);
  warung.scene.add(cards.mesh);
  // Gallery: cards only (lights kept), so the awning and props never cover a face.
  if (cardsMode === 'gallery') warung.scene.traverse(o => { if (o instanceof THREE.Mesh && o !== cards.mesh) o.visible = false; });
  else warung.setSeats(6);
}
// ---- Offline match on the table (M1-E4-S03, debug until the S04 HUD): ?play=offline (Space plays your
// first legal move) | ?play=bots (your seat auto-plays too). Worker sends snapshot + events; the animator
// tweens the events and shows each snapshot only after its tweens: the table never leads the host.
const playParam = params.get('play');
let playMode: 'offline' | 'bots' | undefined = playParam === 'offline' || playParam === 'bots' ? playParam : undefined;
let table: ReturnType<typeof createCardLayer> | undefined; // the match's card layer, avatars and HUD are built by startMatch()
// QA door ?cam=px,py,pz,tx,ty,tz (M4-FX-01): a fixed table-scene camera for contact screenshots (seat / hip / table edge). Not part of the game.
const qaCam = ((c: number[]) => (c.length === 6 && c.every(Number.isFinite) ? c : undefined))((params.get('cam') ?? '').split(',').map(Number));
// ?players=2..10 for the ?play= match (default 4); bot personalities cycle santai/lihai/kejam.
const playersParam = Number(params.get('players') ?? 4);
const debugPlayers = Number.isInteger(playersParam) && playersParam >= 2 && playersParam <= 10 ? playersParam : 4;
// ---- Motion (M4-E2-S01, vfx-audio-cues.md §Motion Language): every duration comes from data/config/motion.json,
// clamped into its safe range. ?motion=normal|fast|reduced picks the profile until the Settings screen (M1-E4-S05)
// exists; with no param, `prefers-reduced-motion: reduce` picks `reduced`.
const loadedMotion = loadMotion(motionJson);
if (loadedMotion.clamped.length || loadedMotion.defaulted.length) console.warn('motion.json: values clamped or defaulted', loadedMotion.clamped, loadedMotion.defaulted);
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let motionName: ProfileName = selectProfile(location.search, prefersReduced); // the Settings pick replaces this in startMatch (?motion= still wins)
let motion = profile(loadedMotion.motion, motionName);
// ?seed=<n> repeats a match for evidence captures (debug; without it the worker draws a fresh CSPRNG seed).
const debugSeed = params.has('seed') && Number.isFinite(Number(params.get('seed'))) ? Number(params.get('seed')) >>> 0 : undefined;
// ---- Avatars (M1-E4-S09, M4-E1-S04): reactions from assets/m1/avatars/reactions.json, the layer's own numbers from
// data/config/avatars.json (clamped like motion.json). The cosmetic RNG follows ?seed=; the reduced profile turns the
// ambient motion (alternate idles, idle phase) off. Reaction props (speech burst, confetti) are HUD/VFX work: not drawn yet.
const loadedAvatars = loadAvatarConfig(avatarsJson);
if (loadedAvatars.clamped.length || loadedAvatars.defaulted.length) console.warn('avatars.json: values clamped or defaulted', loadedAvatars.clamped, loadedAvatars.defaulted);
let avatars: ReturnType<typeof createAvatarLayer> | undefined;
/** The rest view: layout.ts's preset for the window (or the forced ?orient=), as warung.resize aims it. */
function restView(): { view: CameraView; fov: number } {
  const pz = cameraPreset(orient ? (orient === 'portrait' ? 9 / 16 : 16 / 9) : innerWidth / innerHeight);
  return { view: { position: pz.position, target: pz.target }, fov: pz.fov };
}
// Camera director: action focus + cam_reaction around the rest view; inert in the reduced profile.
const rest0 = restView();
const makeDirector = (m: Profile) => createCameraDirector(m, rest0.view, { fovDeg: rest0.fov, aspect: innerWidth / innerHeight });
let director = makeDirector(motion);
// ---- Free camera (M4-FX-04): the player's orbit / pan / zoom (scene/freeCam.ts) is the rest view the director
// returns to after an action-focus shot. Loaded with the first match, out of the boot chunk; limits per arena and
// speeds per motion profile come from data/config/motion.json `freeCam`.
let camInput: FreeCamInput | undefined, camLoading = false;
const camLimits = (): FreeCamLimits => (motion.freeCam.arenas as Record<string, FreeCamLimits>)[arenaState.id] ?? motion.freeCam.arenas.warung;
/** True when no control has keyboard focus, so arrows / + - / R move the camera (the hand strip keeps its arrows). */
const camKeysFree = (): boolean => { const a = document.activeElement; return !a || a === document.body || a === canvas; };
let camView: CameraView = rest0.view;
let match: OfflineClient | undefined, online: Online | undefined, busy = false, latest: OfflineView | undefined, autoWait = 0, playLogged = false;
// Cues fire on the card motion's own beat (play_card at arc start, recoil when the stream lands, collapse at the
// elimination beat start, win at the win beat): the animator times them, this only routes them.
const makeAnim = (m: Profile) => createAnimator(m, (cue, shot) => {
  if (cue.type === 'sound') { playCue(cue.cue, { player: cue.player, total: cue.total }); vfxCue(cue.cue, cue.player, cue.total); }
  else if (cue.type === 'avatar') avatars?.onEvent(avatarEventFor(cue), latest?.me ?? 0);
  else if (!shot) return;
  else {
    // Portrait: the rest view only just fits ten seats and keeps the table in the upper half for the hand/HUD
    // below it. So a plain action focus stays on the rest view (legibility first), and a cam_reaction punch-in
    // keeps the rest view's downward look offset, scaled to its own distance, so its subject sits in the
    // upper half too instead of at the screen centre. Landscape uses the shot table as is.
    const portrait = orient ? orient === 'portrait' : innerWidth < innerHeight;
    if (portrait) {
      if (!cue.reaction) return;
      shot.z += restView().view.target.z * (shot.R / WARUNG_TUNING.camera.portrait.fitRadius);
    }
    if (cue.reaction) director.react(cue.reaction, shot); else director.focus(shot);
  }
});
let anim = makeAnim(motion);
let wasIdle = true;
const AUTO_DELAY = 0.4; // ponytail: debug auto-play pace for ?play=bots; the real turn pacing is S04's
// QA door ?qahand=N (M4-FX-02): the opponent on your left is shown holding N cards (table and HUD only; the host's
// hands are untouched), to look at a large held fan without playing a match into one; N = 0 (M4-FX-05) shows it
// empty-handed. Not part of the game.
const qaHand = params.has('qahand') ? Number(params.get('qahand')) : -1;
// QA door ?qaown=N (M4-FX-03): your own shown hand is padded to N cards (unplayable extras; the host's hand is untouched), to look at a large own fan.
const qaOwn = Number(params.get('qaown'));
const take = (m: FromWorker): void => {
  busy = false;
  if (m.type === 'update' && Number.isInteger(qaHand) && qaHand >= 0) { const o = m.view.players[(m.view.me + 1) % m.view.players.length] as { count: number } | undefined; if (o) o.count = qaHand; }
  if (m.type === 'update' && Number.isInteger(qaOwn) && qaOwn > 0 && m.view.me >= 0) { // pad your shown hand with cards nobody is seen holding
    const hand = m.view.hand as number[], pile = m.view.discardPile;
    for (let id = 0; id < m.view.cards.length && hand.length < qaOwn; id++) if (!hand.includes(id) && !pile.includes(id)) hand.push(id);
  }
  if (m.type === 'update') {
    // AUDIO-CUES-01: Sudden Death is one table-wide sting + caption banner + rim VFX (static tint in reduced motion); the cue is not sound-only.
    if (m.events.some(e => e.type === 'CardPlayed' && m.view.cards[e.card]?.type === 'wildSuddenDeath')) { playCue('suddenDeath'); vfxCue('suddenDeath', 0, 0); }
    latest = !online && lastStart && !m.view.names ? { ...m.view, names: botNames(lastStart.seats, l => t('bot.name', { l: t(`bot.${l}`) })) } : m.view; anim.push(online ? m : { ...m, view: latest }); } else { console.error(`host: ${m.message}`); hud?.hint(m.message); }
};
function humanAct(): void { // only once the latest snapshot is on screen and it is our turn
  if (online || !match || busy || !anim.idle || latest?.phase !== 'playing' || latest.current !== latest.me) return;
  const legal = latest.legal, a: Action | undefined = legal.find(x => x.type === 'call') ?? legal.find(x => x.type === 'play') ?? legal[0];
  if (a) { busy = true; void match.intent(a).then(take); }
}
/** The HUD sends one legal action through the offline client; it is locked while the table animates or the host is busy. */
function send(a: Action): void {
  if (online && !busy && anim.idle) { busy = true; online.intent(a); } // online: the reply arrives as events + snapshot through `take`
  else if (match && !busy && anim.idle) { busy = true; void match.intent(a).then(take); }
}
let hud: ReturnType<typeof createHud> | undefined, post: ReturnType<typeof import('./hud/postgame').createPostgame> | undefined;
let lastStart: { config: unknown; seats: readonly Seat[]; pick: 'auto' | ProfileName } | undefined, activeNet: Net | undefined;
const HEAD_Y = 1.45; // ponytail: seated avatar head height above the floor (table top is 0.75); tune with the avatar rig
const projV = new THREE.Vector3();
/** Screen position of an opponent's head: seat anchors are relative to you (layout.ts index 0 = you). Read-only use of the scene camera. */
function projectSeat(seat: number, n: number, me: number): { x: number; y: number } | null {
  const a = seatAnchors(n)[(((seat - me) % n) + n) % n]!;
  projV.set(a.x, HEAD_Y * a.scale, a.z).project(warung.camera);
  return projV.z > 1 || Math.abs(projV.x) > 1.2 || Math.abs(projV.y) > 1.2 ? null : { x: (projV.x + 1) / 2 * innerWidth, y: (1 - projV.y) / 2 * innerHeight };
}
/** Tears the match down without a reload: worker, socket, HUD, overlay, table. The menu comes back via `menu.show()`. */
function leaveMatch(): void {
  match?.stop(); match = undefined;
  if (online) { activeNet?.send({ type: 'leave' }); try { sessionStorage.removeItem('nu62.resume'); } catch { /* ignore */ } online.stop(); online = undefined; activeNet?.close(); activeNet = undefined; }
  post?.destroy(); post = undefined; hud?.destroy(); hud = undefined;
  camInput?.cam.reset(); camInput?.sync(); // back to the preset so the reset-view button hides with the table
  if (table) { warung.scene.remove(table.mesh); table.mesh.dispose(); table = undefined; }
  if (avatars) { warung.scene.remove(avatars.group); avatars = undefined; }
  latest = undefined; busy = false; playMode = undefined; playLogged = false; lastStart = undefined;
  anim = makeAnim(motion); director = makeDirector(motion); camView = restView().view;
  menu?.show();
}
/** Next round of the same match: offline keeps the totals (the overlay owns them) and lets the last winner open; online sends ready. */
function nextRound(): void {
  if (online) { activeNet?.send({ type: 'ready' }); post?.wait(); return; }
  if (!lastStart) return;
  const { config, seats } = lastStart, first = latest?.result?.winner ?? 0; match?.stop(); anim = makeAnim(motion); latest = undefined;
  match = createOfflineClient(); busy = true; void match.start(config, seats, first).then(take);
}
const rematch = (): void => {
  if (online) { activeNet?.send({ type: 'ready' }); post?.wait(); return; }
  if (!lastStart) return;
  const { config, seats } = lastStart; match?.stop(); anim = makeAnim(motion); latest = undefined;
  match = createOfflineClient(); busy = true; void match.start(config, seats, 1).then(take);
};

/**
 * Starts an offline match on the Warung table: builds the card layer, avatars and HUD, applies the motion profile
 * (`pick` is the Settings choice; ?motion= in the address still wins) and asks the host worker to deal.
 * Used by the menu's Start button and by ?play= (QA).
 */
async function startMatch(config: unknown, seats: readonly Seat[], seed?: number, pick: 'auto' | ProfileName = 'auto'): Promise<void> {
  await buildTable(seats.length, pick);
  lastStart = { config, seats, pick };
  match = createOfflineClient();
  busy = true;
  void match.start(config, seats, 1, seed ?? debugSeed).then(take);
}
/** Online (M2-E5-S02): the lobby's first snapshot starts the same table; later updates come through the adapter's `take`. */
async function startOnline(snap: Parameters<NonNullable<Parameters<typeof createMenu>[3]>>[0], net: Net, room?: Parameters<NonNullable<Parameters<typeof createMenu>[3]>>[2]): Promise<void> {
  menu?.hide(); playMode = 'offline';
  await buildTable(snap.view.players.length, 'auto');
  busy = true;
  activeNet = net;
  online = (await import('./net/online')).createOnline(net, { onMessage: take, idle: () => anim.idle, onEnd: e => post?.online(e), cue: n => playCue(n) });
  if (room) online.handle(room); // the lobby already holds the display names the adapter has not seen
  online.handle(snap);
}
async function buildTable(players: number, pick: 'auto' | ProfileName): Promise<void> {
  playMode ??= 'offline';
  await assets.loadTable(); // card atlas + avatars: prefetched when the menu is idle, awaited here if the player is faster
  motionName = new URLSearchParams(location.search).has('motion') || pick === 'auto' ? selectProfile(location.search, prefersReduced) : pick;
  motion = profile(loadedMotion.motion, motionName); anim = makeAnim(motion); director = makeDirector(motion);
  table = createCardLayer(360, renderer.capabilities.getMaxAnisotropy(), assets);
  avatars = createAvatarLayer(assets, { config: loadedAvatars.config, seed: debugSeed ?? (Math.random() * 2 ** 32) >>> 0, ambient: motionName !== 'reduced' });
  warung.scene.add(table.mesh);
  warung.setSeats(players, loadedAvatars.config); // each stool takes its avatar's root and scale
  avatars.setSeats(players);
  warung.scene.add(avatars.group);
  if (motion.particles && !vfx) void Promise.all([import('./scene/vfx'), assets.loadVfxAtlas()]).then(([m, tex]) => { vfx = m.createVfx(tex, mobileVfx, { ...vfxCfg, pool: { capMobile: Math.min(vfxCfg.pool.capMobile, q.particleCap), capDesktop: Math.min(vfxCfg.pool.capDesktop, q.particleCap) } } as never); warung.scene.add(vfx.group); });
  const reduced = motionName === 'reduced';
  void import('./hud/hud').then(m => { hud = m.createHud(document.body, send, { reduced, debug: m.parseHudDebug(params.get('hud')), onColorHover: i => playCue('colorHover', { player: i }) }); });
  if (camInput) { camInput.cam.setTuning(motion.freeCam); camInput.cam.reset(); }
  else if (!camLoading) {
    camLoading = true;
    void import('./scene/freeCamInput').then(m => { camInput = m.attachFreeCam(canvas, document.body, motion.freeCam, camLimits(), restView().view); });
  }
  void import('./hud/postgame').then(m => { post = m.createPostgame(document.body, { project: projectSeat, onNext: nextRound, onRematch: rematch, onMenu: leaveMatch }); });
}
// ---- Card select (M4-FX-03): the HUD owns the selection (strip, keyboard and this 3D pick all go through hud.pick);
// the fan only shows it. One raycaster and one vector, reused: a pointer move allocates nothing.
const lift = createHandLift(), NO_SELECTION: Selection = { hover: -1, selected: -1, hoverPlayable: false }, liveSel: Selection = { hover: -1, selected: -1, hoverPlayable: false };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ptr = { x: 0, y: 0, on: false };
/** The id of your card under canvas point (x, y), or −1. */
function pickId(v: OfflineView, x: number, y: number): number {
  ray.setFromCamera(ndc.set(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), warung.camera);
  const o = ray.ray.origin, d = ray.ray.direction, k = pickOwn(v, o.x, o.y, o.z, d.x, d.y, d.z);
  return k < 0 ? -1 : v.hand[k]!;
}
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { ptr.x = e.offsetX; ptr.y = e.offsetY; ptr.on = true; } }); // a touch has no hover
canvas.addEventListener('pointerleave', () => { ptr.on = false; });
canvas.addEventListener('click', e => { if (camInput?.dragged()) return; const v = anim.frame().layout; if (hud && v) hud.pick(pickId(v, e.offsetX, e.offsetY)); }); // tap / click: select, again: play, off the fan: cancel
const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pr = new THREE.Quaternion(), pe = new THREE.Euler(), pp = new THREE.Vector3(), ps = new THREE.Vector3();
/** Moves `at` by `share` of the drawn offset of `owner`'s held fan (avatars.ts `heldOffset`); −1 = not a held card. */
function heldAt(at: THREE.Vector3, owner: number, share: number, me: number): THREE.Vector3 {
  const o = owner < 0 ? null : avatars?.heldOffset(owner, me);
  if (o) { at.x += o.x * share; at.y += o.y * share; at.z += o.z * share; }
  return at;
}
function drawTable(): void {
  const tb = table;
  if (!tb) return;
  const f = anim.frame();
  if (hud && f.layout) hud.hover3d(ptr.on ? pickId(f.layout, ptr.x, ptr.y) : -1);
  lift.apply(f.poses, motion); // hover / focus / selected cards of your fan rise (handSelect.ts)
  // sx / sz are the landing squash (width / length). ponytail: Pose.opacity (reduced-motion fades) is not drawn —
  // the card layer has no per-instance alpha, so a reduced card appears in place, which §3 allows. Upgrade: an
  // instanced alpha attribute in cards.ts.
  const hm = (f.layout ?? f.view)?.me ?? 0; // a resting held fan is drawn with its holder's hand (M4-FX-05: zero offset while the arm reaches)
  f.poses.forEach((c, i) => tb.set(i, c.face, pm.compose(heldAt(pp.set(c.x, c.y, c.z), c.owner, c.held, hm), pq.setFromEuler(pe.set(c.pitch, c.yaw, 0, 'YXZ')).multiply(pr.setFromEuler(pe.set(0, c.spin, c.roll, 'YXZ'))), ps.set(c.scale * c.sx, c.scale, c.scale * c.sz))));
  tb.mesh.count = f.poses.length;
  const v = f.view;
  if (v) for (let p = 0; p < v.players.length; p++) { // seat-desaturate hook: eliminated seats grey toward mist
    const d = seatDesaturation(f, p);
    avatars?.setDesaturation(p, v.me, d);
    warung.setSeatDesaturation((p - v.me + v.players.length) % v.players.length, d);
  }
  const held = f.layout ?? v; // what the table is drawn from: an opponent shown with cards holds its fan (M4-FX-05)
  if (held) for (let p = 0; p < held.players.length; p++) avatars?.setHeld(p, held.me, p === held.me ? 0 : held.players[p]!.count);
  warung.camera.position.set(camView.position.x, camView.position.y, camView.position.z);
  warung.camera.lookAt(camView.target.x, camView.target.y, camView.target.z);
  if (qaCam) { warung.camera.position.set(qaCam[0]!, qaCam[1]!, qaCam[2]!); warung.camera.lookAt(qaCam[3]!, qaCam[4]!, qaCam[5]!); }
  hud?.update(f, busy || !anim.idle);
  { // AUDIO-CUES-01 mercyDanger: once, when the own hand enters the meter's danger zone
    const own = f.view && f.view.me >= 0 && f.view.config.mercyEnabled && !f.view.players[f.view.me]?.eliminated && anim.idle ? f.view.hand.length : null;
    if (own !== null && f.view && mercyDangerEdge(prevOwn, own, f.view.config.mercyLimit, cueCfg)) playCue('mercyDanger');
    prevOwn = own;
  }
  if (f.view) post?.frame(f.view, anim.idle && !busy, projectSeat);
}
const CVD: Record<string, string> = { // Machado 2009, severity 1.0
  protan: '0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0',
  deutan: '0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0',
};
const cvd = CVD[params.get('cvd') ?? ''];
if (cvd) {
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="cvd" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="${cvd}"/></filter></svg>`);
  canvas.style.filter = 'url(#cvd)';
}

const view = new THREE.Scene();
view.background = new THREE.Color('#000');
const camera = new THREE.PerspectiveCamera(40, W / H, 1, 2000);
camera.position.set(W / 2, 230, H / 2 + 220);
camera.lookAt(W / 2, 0, H / 2);
view.add(new THREE.HemisphereLight('#ffffff', '#223344', 1.2));
const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.position.set(W / 4, 300, H);
view.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: '#1b2233' }));
floor.rotation.x = -Math.PI / 2;
floor.position.set(W / 2, 0, H / 2);
view.add(floor);
const S = FIELD.size;
const player = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), new THREE.MeshStandardMaterial({ color: '#44ccff' }));
view.add(player);

const words = document.createElement('div');
words.style.cssText = `position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:0.4em;color:#fff;font:20px ${FONT};pointer-events:none;text-align:center`;
document.body.appendChild(words);
let shown = '';
function say(html: string): void { if (html !== shown) { words.innerHTML = html; shown = html; } } // only on change

function fit(): void { // fills the window at any size and pixel ratio
  renderer.setSize(innerWidth, innerHeight);
  canvas.style.marginTop = '0';
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  warung.resize(innerWidth, innerHeight, orient); // picks the §3 portrait/landscape preset
  const r = restView(); // the director eases around the new rest view
  director.setRest(r.view);
  camInput?.cam.setPreset(r.view); // the player's offsets carry over to the new preset
  director.setLens({ fovDeg: r.fov, aspect: innerWidth / innerHeight });
  if (cardsMode === 'gallery') { // top-down over the table so every face reads flat
    warung.camera.position.set(0, WARUNG_TUNING.table.height + 5.6, 0.001);
    warung.camera.lookAt(0, WARUNG_TUNING.table.height, 0);
  }
  if (scene) scenes[scene].draw(); // a page that draws only on change must draw again here
}

// ---- Input: keys by position (event.code), OS key repeat ignored ------------------------
const down = new Set<string>(), hit = new Set<string>();
const pressed = (code: string): boolean => hit.has(code); // true for one step after the key goes down
addEventListener('keydown', e => {
  startAudio();
  if (e.target instanceof Element && e.target.closest('.menu, .hud')) return; // menu and HUD controls own their keys (Enter/Space activate buttons, arrows walk the hand)
  if (!e.repeat) { down.add(e.code); hit.add(e.code); }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('pointerup', () => startAudio()); // a touch's pointerdown does not count as a gesture
addEventListener('blur', () => down.clear());

// ---- Particle VFX (M4-E2-S03, vfx-audio-cues.md §1/§2/§3): rides the animator's sound cue (no second event path).
// Lazy chunk, created only when the profile allows particles; reduced motion draws each effect's static equivalent instead.
const vfxCfg = loadVfx(vfxJson, vfxJson).vfx;
const mobileVfx = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
let vfx: import('./scene/vfx').Vfx | undefined;
function seatXZ(p: number, reach = 0.56): { x: number; z: number } {
  const n = latest?.players.length ?? 2, a = seatAnchors(n)[(p - (latest?.me ?? 0) + n) % n]!;
  return { x: a.x * reach, z: a.z * reach };
}
function vfxEffect(e: EffectName, player: number, total: number): void {
  if (motion.particles) { vfx?.play(e, e === 'confetti' || e === 'suddenDeath' ? { x: 0, z: 0 } : e === 'scatter' ? seatXZ(player) : { x: 0.3, z: -0.05 }, total); return; }
  const kind = vfxCfg.static[e];
  if (kind === 'label' || kind === 'spotlight') showStatic(document.body, kind, vfxCfg.static.hold, null);
}
function vfxCue(cue: Parameters<AudioLayer['cue']>[0], player: number, total: number): void {
  const e = CUE_EFFECT[cue];
  if (e) vfxEffect(e, player, total);
}
// ---- Sound: started on the first gesture, scheduled on the audio clock, mute on M --------
let audio: { ac: AudioContext; out: GainNode } | null = null, muted = false;
// M4-E2-S02 audio layer: a dynamic import after the first gesture (or the first cue, for its caption), so it stays out of the boot chunk.
type AudioLayer = import('./audio/audio').AudioLayer;
import cuesJson from '../../data/config/cues.json';
import { loadCueConfig, mercyDangerEdge } from './audio/cueSchedule';
const cueCfg = loadCueConfig(cuesJson);
let prevOwn: number | null = null;
let layer: AudioLayer | undefined, layerLoad: Promise<void> | undefined;
const pending: [Parameters<AudioLayer['cue']>[0], Parameters<AudioLayer['cue']>[1]][] = [];
function loadLayer(): void { layerLoad ??= import('./audio/audio').then(m => { layer = m.createAudioLayer(() => muted, () => audio?.ac ?? audioContext()); window.audioLog = layer.log; for (const c of pending.splice(0)) layer.cue(...c); }); }
function playCue(name: Parameters<AudioLayer['cue']>[0], who?: Parameters<AudioLayer['cue']>[1]): void {
  if (layer) layer.cue(name, who); else { if (pending.length < 8) pending.push([name, who]); loadLayer(); }
}
function startAudio(): void {
  if (!audio) {
    const ac = audioContext();
    const out = ac.createGain(); out.gain.value = muted ? 0 : config.volume.value;
    out.connect(ac.destination); audio = { ac, out };
  }
  if (audio.ac.state === 'suspended') void audio.ac.resume();
  loadLayer();
}
function setMuted(m: boolean): void { muted = m; if (audio) audio.out.gain.value = m ? 0 : config.volume.value; }
function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.3): void {
  if (!audio || muted) return;
  const t = audio.ac.currentTime, o = audio.ac.createOscillator(), g = audio.ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.out); o.start(t); o.stop(t + dur);
}

// ---- Scenes ---------------------------------------------------------------------------
type Scene = { update(dt: number): void; draw(): void };
let scene = '', state: State = newState(), rng = makeRng(seedFrom(config.seed));
function reset(): void {
  rng = makeRng(seedFrom(config.seed)); // every gameplay random call reads rng(), never Math.random
  state = newState();
}
let budgetLogged = false;
/** Last frame's renderer.info (M1-E4-S09 budget evidence), read by checks as window.renderInfo. */
const renderInfo = { calls: 0, triangles: 0 }, renderInfoMax = { calls: 0, triangles: 0 };
/** The beat on screen (animator step kind, '' at rest) and whether the table is idle: read by evidence captures as window.motionBeat. */
const motionBeat = { step: '', idle: true, phase: '' };
/**
 * Debug / QA door, like motionBeat (players never see it): window.avatarReact(seat, key) starts reaction `key` of
 * reactions.json ('emote_laugh', 'mercy_eliminated', 'timer_low', …) on the avatar at table seat `seat` (0 = you).
 * Returns false when the key is unknown, the seat has no avatar or the avatar is eliminated.
 */
const avatarReact = (seat: number, key: string): boolean => avatars?.playReaction(seat, 0, key) ?? false;
/** Debug / QA door: window.vfxPlay('puff'|'sparks'|'confetti'|'scatter'|'suddenDeath', seat, stackTotal) starts an effect (static equivalent in reduced motion); window.vfxStats() = live particles. */
const vfxPlay = (e: EffectName, player = 1, total = 6): void => vfxEffect(e, player, total);
const vfxStats = (): unknown => vfx?.stats ?? null;
/** Debug / QA door (M4-FX-03): window.handDebug() = the selection and, per card of your hand, the canvas point of its uncovered left edge (for evidence captures; allocates, never called by the game). */
/** Debug / QA door (M4-FX-05): window.holdDebug() = per opponent seat, the fan-holding arm's weight and its wrist-to-grip distance (allocates). */
const holdDebug = (): unknown => (avatars?.holdDebug() ?? []).map(h => ({ ...h, screen: h.world.map(w => { const v = new THREE.Vector3(w[0], w[1], w[2]).project(warung.camera); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; }) })); // screen = the fan centre, wrist, chest and head ball centres in canvas px
const handDebug = (): unknown => {
  const f = anim.frame(), v = f.layout, w = new THREE.Vector3(), inset = 0.42 * 0.36; // most of half a card width: left of where the next card covers it
  return { selection: { ...(hud?.selection() ?? NO_SELECTION) }, cards: !v ? [] : v.hand.map(id => {
    const q = f.poses.find(c => c.id === id);
    if (!q) return { id, x: -1, y: -1, lift: 0 };
    w.set(q.x - inset * Math.cos(q.spin), q.y, q.z + inset * Math.sin(q.spin) * Math.cos(q.pitch)).project(warung.camera);
    return { id, x: (w.x + 1) / 2 * canvas.clientWidth, y: (1 - w.y) / 2 * canvas.clientHeight, lift: lift.amount(id) };
  }) };
};
/** Debug / QA door (M4-FX-03): window.qaDraw(n) shows you drawing n cards nobody is seen holding (table and HUD only: the host's hand is untouched, so the match is not playable afterwards). For evidence captures of the draw tween. */
const qaDraw = (n = 1): void => {
  const v = latest, ids: number[] = [];
  if (!v || v.me < 0 || !anim.idle) return;
  for (let id = 0; id < v.cards.length && ids.length < n; id++) if (!v.hand.includes(id) && !v.discardPile.includes(id)) ids.push(id);
  latest = { ...v, seq: v.seq + 1, hand: [...v.hand, ...ids], drawCount: Math.max(0, v.drawCount - ids.length), players: v.players.map((p, i) => (i === v.me ? { ...p, count: p.count + ids.length } : p)) };
  anim.push({ view: latest, events: [{ type: 'CardsDrawn', player: v.me, count: ids.length, cards: ids }] });
};
/** Debug / QA door (M4-FX-04): window.camDebug() = the rendered camera, the director state and whether the free camera is loaded / moved (allocates; evidence captures only). */
const camDebug = (): unknown => ({ position: { ...camView.position }, target: { ...camView.target }, director: director.state, loaded: !!camInput, changed: camInput?.cam.changed ?? false });
/** Debug / QA door (M4-FX-06): window.qaOpp(seat, n) shows the opponent `seat` places to your left drawing n cards (n > 0) or being eliminated (n = 0). Table and HUD only, like qaDraw: the host is untouched, so the match is not playable afterwards. */
const qaOpp = (seat = 1, n = 1): void => {
  const v = latest;
  if (!v || v.me < 0 || !anim.idle) return;
  const who = (v.me + seat) % v.players.length;
  latest = { ...v, seq: v.seq + 1, drawCount: Math.max(0, v.drawCount - n), players: v.players.map((p, i) => (i === who ? { ...p, count: n > 0 ? p.count + n : 0, eliminated: n <= 0 } : p)) };
  anim.push({ view: latest, events: [n > 0 ? { type: 'CardsDrawn', player: who, count: n } : { type: 'PlayerEliminated', player: who }] });
};
Object.assign(window, { renderInfo, renderInfoMax, motionBeat, avatarReact, arenaState, vfxPlay, vfxStats, handDebug, holdDebug, qaDraw, qaOpp, camDebug }); // + the peak since boot
let lastDraw = clock.now();
function render(): void { // the field's x and y are three.js's x and z
  if (scene === 'title') { // the Warung Kopi table is the title backdrop (M1-E4-S01)
    drawTable();
    const now = clock.now();
    avatars?.update(Math.min(now - lastDraw, 0.25)); // throttled to 30 Hz inside
    if (motion.particles) vfx?.update(Math.min(now - lastDraw, 0.25)); // reduced motion: the pool is not even updated
    warung.update(Math.min(now - lastDraw, 0.25), motionName === 'reduced'); // ferris wheel etc.; static in reduced motion
    lastDraw = now;
    renderer.render(warung.scene, warung.camera);
    renderInfo.calls = renderer.info.render.calls; renderInfo.triangles = renderer.info.render.triangles;
    renderInfoMax.calls = Math.max(renderInfoMax.calls, renderInfo.calls); renderInfoMax.triangles = Math.max(renderInfoMax.triangles, renderInfo.triangles);
    if (table && !playLogged && anim.frame().view) {
      playLogged = true;
      console.log(`motion profile: ${motionName}`);
      console.log(`play render: ${renderer.info.render.calls} calls, ${renderer.info.render.triangles} tris, ${table.mesh.count} cards`);
    }
    if (!budgetLogged) { // perf budget check (≤100 calls / ≤150k tris total; arena ≤20 / ≤25k)
      budgetLogged = true;
      const { calls, triangles } = renderer.info.render;
      console.log(`${arenaState.id} render: ${calls} calls, ${triangles} tris`);
      if (cards) { // the card layer alone: render it once more by itself
        renderer.render(cards.mesh, warung.camera);
        console.log(`cards render: ${renderer.info.render.calls} calls, ${renderer.info.render.triangles} tris, ${cards.mesh.count} cards`);
        renderer.render(warung.scene, warung.camera);
      }
    }
    return;
  }
  player.position.set(state.x + S / 2, S / 2, state.y + S / 2);
  player.visible = true;
  renderer.render(view, camera);
}
const scenes: Record<string, Scene> = {
  title: {
    update() {
      if (playMode) { // the table match replaces the template's play scene
        autoWait = anim.idle && !busy ? autoWait + STEP : 0;
        if (pressed('Space') || (pressed('KeyS') && !anim.idle)) { if (anim.idle) humanAct(); else { anim.skip(); director.reset(); } }
        if (playMode === 'bots' && autoWait >= AUTO_DELAY) humanAct();
        return;
      }
      if ((!menu || manual) && (pressed('Enter') || pressed('Space'))) { reset(); tone(440, 0.1); scene = 'play'; }
    },
    draw() {
      if (playMode) { /* drawTable() writes the words */ } else if (cardsMode || menu) say(''); else say(`<div style="font-size:40px">${TITLE}</div>${CONTROLS.map(c => `<div>${c}</div>`).join('')}<div>Enter to start</div>`);
      render();
    },
  },
  play: {
    update(dt) {
      if (pressed('KeyP') || pressed('Escape')) { scene = 'pause'; return; }
      const dx = (down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0);
      const dy = (down.has('ArrowDown') ? 1 : 0) - (down.has('ArrowUp') ? 1 : 0);
      update(state, { dx, dy }, tuning, dt);
    },
    draw() {
      say(`<div style="position:fixed;left:12px;top:8px">${state.score}</div>`);
      render();
    },
  },
  pause: {
    update() { if (pressed('KeyP') || pressed('Escape')) scene = 'play'; },
    draw() { say('<div style="font-size:30px">Paused</div>'); render(); },
  },
};

// ---- Loop: three.js's animation loop and Timer, fixed step, frame time clamped ------------
function step(): void {
  if (pressed('KeyM')) setMuted(!muted);
  anim.tick(STEP);
  if (table) {
    const f = anim.frame(), s = hud?.selection() ?? NO_SELECTION;
    // while a step is on screen nothing hovers: a card in flight must not carry a hover nudge with it
    liveSel.selected = s.selected; liveSel.hover = f.step ? -1 : s.hover; liveSel.hoverPlayable = s.hoverPlayable;
    lift.tick(STEP, f.layout, liveSel, motion);
    canvas.style.cursor = liveSel.hover >= 0 && s.hoverPlayable && ptr.on ? 'pointer' : '';
    motionBeat.step = f.step ?? ''; motionBeat.idle = anim.idle && !busy; motionBeat.phase = latest?.phase ?? '';
    // The snapshot is on screen and the round goes on: hand the table back (a hold never outlasts its update).
    if (anim.idle && !wasIdle && latest?.phase === 'playing') director.release();
    wasIdle = anim.idle;
    if (camInput) {
      const cam = camInput.cam, tn = cam.tuning;
      if (camKeysFree()) {
        const k = (c: string): number => (down.has(c) ? 1 : 0);
        const az = k('ArrowRight') - k('ArrowLeft'), el = k('ArrowUp') - k('ArrowDown'), z = k('Minus') + k('NumpadSubtract') - k('Equal') - k('NumpadAdd');
        if (az || el) cam.orbit(-az * tn.keyOrbitDegPerSec * STEP, el * tn.keyOrbitDegPerSec * STEP);
        if (z) cam.zoom(Math.exp(Math.sign(z) * tn.keyZoomPerSec * STEP));
        if (pressed('KeyR')) cam.reset();
      }
      director.setRest(cam.step(STEP)); // the director rests on, and returns to, the player's view
      camInput.sync();
    }
    camView = director.step(STEP); // fixed step: the camera is as deterministic as the cards
  }
  scenes[scene].update(STEP);
  hit.clear();
}
const timer = new THREE.Timer(); // time comes from hook.ts's clock, so a check can inject one
timer.connect(document); // a hidden tab's time is skipped, not run all at once
let last = clock.now(), acc = 0;
function tick(): void {
  last = clock.now();
  timer.update(last * 1000);
  acc += Math.min(timer.getDelta(), 0.25); // a stall never fast-forwards the game
  while (acc >= STEP) { step(); acc -= STEP; }
  scenes[scene].draw();
}
// A headless browser on a time budget runs timers but almost no animation frames, so a
// screenshot after its wait would show the first frame. A timer ticks when no frame has come
// for 100 ms on a visible page; a hidden tab stays paused.
function fallback(): void { if (document.visibilityState === 'visible' && clock.now() - last > 0.1) tick(); }

// QA door ?perf=1 (M4-E3-S01): renderer counters and the active tier for tools/perf-measure.mjs. Not part of the game.
if (params.has('perf')) (window as unknown as { __perf: unknown }).__perf = {
  get tier() { return tier; }, get quality() { return q; }, get dpr() { return renderer.getPixelRatio(); }, get shadows() { return renderer.shadowMap.enabled; },
  get info() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }; },
  get vfxCap() { return vfx ? Math.min(q.particleCap, mobileVfx ? vfxCfg.pool.capMobile : vfxCfg.pool.capDesktop) : 0; },
  get phase() { return latest?.phase; },
};
let offline: OfflineClient | undefined;
install({
  get scene() { return scene; },
  get state() { return state; },
  press(code) { hit.add(code); },
  hold(code, on) { if (on) down.add(code); else down.delete(code); },
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) step(); if (draw) scenes[scene].draw(); },
  get offline() { return (offline ??= createOfflineClient()); }, // spawned on first use, not at boot
});

// ---- Menu (M1-E4-S05): mounted early, see above. ?play=offline|bots starts a match at load with the noMercy preset.
if (playMode) await startMatch({ ...noMercy, players: debugPlayers }, ['human', ...Array.from({ length: debugPlayers - 1 }, (_, i) => (['santai', 'lihai', 'kejam'] as const)[i % 3]!)], debugSeed ?? 1);

// Boot arena: ?arena= first, else the saved Setting (the title backdrop shows it too).
useArena(arenaParam ?? (menu?.settings ?? loadSettings()).arena);
reset();
const asked = params.get('scene');
scene = asked && asked in scenes ? asked : 'title';
addEventListener('resize', fit); fit();
if (manual) scenes[scene].draw(); // ?manual=1: no loop; only window.game.step() moves the game
else { timer.update(clock.now() * 1000); renderer.setAnimationLoop(tick); setInterval(fallback, 50); }

resolveReady();
// After the first paint: warm the table pack (card atlas, avatars) while the player reads the menu, then register the SW (its precache must not compete with first load).
void assets.loadTable().catch(() => { /* surfaces again in buildTable */ });
// readyState check: this line runs after awaits, so 'load' may already have fired.
const swLater = () => setTimeout(registerServiceWorker, 3000);
if (document.readyState === 'complete') swLater(); else addEventListener('load', swLater);
void fetchProfile(); // M3-E5-S02: caches the chosen avatar id for the local seat (no-op without accounts)
// M3-E1-S02: a `?magic=` token from the email link is verified once at boot, then a short status message is shown.
void (async () => consumeLoginParam() ?? await consumeMagicParam())().then(ok => {
  if (ok === null) return;
  const m = document.createElement('div');
  m.setAttribute('role', 'status'); m.dataset.testid = 'magic-toast';
  m.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:20;padding:10px 16px;border-radius:8px;background:#3B332C;color:#FAF3E7;font:16px sans-serif';
  m.textContent = t(ok ? 'magic.ok' : 'magic.fail');
  document.body.appendChild(m);
  setTimeout(() => m.remove(), 6000);
});
