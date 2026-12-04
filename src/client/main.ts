// The page: screen, input, sound, scenes and the loop, drawn with three.js. The rules are in
// game/rules.ts; what the checks drive is in hook.ts. three.js draws the field in 3D; the
// words sit in a plain HTML layer over the canvas.

import * as THREE from 'three';
import config from '../../data/config.json';
import { FIELD, STEP, makeRng, newState, update, type State, type Tuning } from './game/rules';
import { audioContext, clock, install, manual, params, seedFrom } from './hook';
import { createOfflineClient, type OfflineClient } from './offline/client';
import { createCardLayer, layoutDemo } from './scene/cards';
import { seatAnchors, WARUNG_TUNING } from './scene/layout';
import { createWarungScene } from './scene/warung';

// ---- Values: data/config.json holds every tuning value ----------------------------------
const tuning: Tuning = { speed: config.speed.value };
const W = FIELD.w, H = FIELD.h;
const FONT = 'sans-serif';
const TITLE = document.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); // shown as HTML below
const CONTROLS = ['Arrows: move', 'P: pause', 'M: mute'];

// ---- Screen: a 3D view of the field, and an HTML layer for the words ---------------------
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, WARUNG_TUNING.camera.maxPixelRatio)); // DPR cap 1.5 (table-arenas §3)

// ---- The table: Warung Kopi arena (M1-E4-S01), shown on the title scene ------------------
// ?orient=portrait|landscape forces a camera preset (screenshots); otherwise the window decides.
const orientParam = params.get('orient');
const orient = orientParam === 'portrait' || orientParam === 'landscape' ? orientParam : undefined;
const warung = createWarungScene();

// ---- Cards (M1-E4-S02): one InstancedMesh from the procedural atlas. Debug views for evidence:
// ?cards=gallery (every face top-down) | ?cards=table (piles + hand fan); ?cvd=protan|deutan
// views the page through a Machado-2009 colour-vision simulation (art-bible §3 CVD check).
const cardsParam = params.get('cards');
const cardsMode = cardsParam === 'gallery' || cardsParam === 'table' ? cardsParam : undefined;
const cards = cardsMode ? createCardLayer(160, renderer.capabilities.getMaxAnisotropy()) : undefined;
if (cards && cardsMode) {
  layoutDemo(cards, cardsMode, seatAnchors(6), WARUNG_TUNING.table.height);
  warung.scene.add(cards.mesh);
  // Gallery: cards only (lights kept), so the awning and props never cover a face.
  if (cardsMode === 'gallery') warung.scene.traverse(o => { if (o instanceof THREE.Mesh && o !== cards.mesh) o.visible = false; });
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
  if (!e.repeat) { down.add(e.code); hit.add(e.code); }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('pointerup', () => startAudio()); // a touch's pointerdown does not count as a gesture
addEventListener('blur', () => down.clear());

// ---- Sound: started on the first gesture, scheduled on the audio clock, mute on M --------
let audio: { ac: AudioContext; out: GainNode } | null = null, muted = false;
function startAudio(): void {
  if (!audio) {
    const ac = audioContext();
    const out = ac.createGain(); out.gain.value = muted ? 0 : config.volume.value;
    out.connect(ac.destination); audio = { ac, out };
  }
  if (audio.ac.state === 'suspended') void audio.ac.resume();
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
function render(): void { // the field's x and y are three.js's x and z
  if (scene === 'title') { // the Warung Kopi table is the title backdrop (M1-E4-S01)
    renderer.render(warung.scene, warung.camera);
    if (!budgetLogged) { // perf budget check (≤100 calls / ≤150k tris total; arena ≤20 / ≤25k)
      budgetLogged = true;
      const { calls, triangles } = renderer.info.render;
      console.log(`warung render: ${calls} calls, ${triangles} tris`);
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
    update() { if (pressed('Enter') || pressed('Space')) { reset(); tone(440, 0.1); scene = 'play'; } },
    draw() {
      if (cardsMode) say(''); else say(`<div style="font-size:40px">${TITLE}</div>${CONTROLS.map(c => `<div>${c}</div>`).join('')}<div>Enter to start</div>`);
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

let offline: OfflineClient | undefined;
install({
  get scene() { return scene; },
  get state() { return state; },
  press(code) { hit.add(code); },
  hold(code, on) { if (on) down.add(code); else down.delete(code); },
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) step(); if (draw) scenes[scene].draw(); },
  get offline() { return (offline ??= createOfflineClient()); }, // spawned on first use, not at boot
});

reset();
const asked = params.get('scene');
scene = asked && asked in scenes ? asked : 'title';
addEventListener('resize', fit); fit();
if (manual) scenes[scene].draw(); // ?manual=1: no loop; only window.game.step() moves the game
else { timer.update(clock.now() * 1000); renderer.setAnimationLoop(tick); setInterval(fallback, 50); }
