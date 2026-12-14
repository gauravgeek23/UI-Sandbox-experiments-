import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildEngine } from './engine.ts';
import { createPlume } from './plume.ts';
import { createExhaustWord } from './word.ts';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const screenEl = document.getElementById('screen') as HTMLDivElement;
const calloutLayer = document.getElementById('callouts') as HTMLDivElement;
const deckEl = document.getElementById('deck') as HTMLElement;
const topbarEl = document.querySelector('.topbar') as HTMLElement;
const word = createExhaustWord(document.getElementById('word') as HTMLCanvasElement);
const BG = 0x141416; // charcoal, matches the app surface so the 3D view and the UI read as one

// ---------------------------------------------------------------- renderer
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  document.getElementById('fallback')!.hidden = false;
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const bgPlain = new THREE.Color(BG);
// The glow pass tone-maps the background a second time; this linear value comes out as the same charcoal.
const bgToned = new THREE.Color().setRGB(0.01955, 0.01955, 0.02131);
scene.background = bgPlain;
scene.fog = new THREE.Fog(BG, 16, 34);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(8.5, 7.5, 20.5);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 4.5, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 6;
controls.maxDistance = 32;
controls.enablePan = false;
controls.autoRotateSpeed = 0.6;
controls.autoRotate = true;
// Turntable: dragging only spins the engine around its upright axis; the viewing tilt stays fixed.
const TILT = controls.getPolarAngle();
controls.minPolarAngle = TILT;
controls.maxPolarAngle = TILT;

// ---------------------------------------------------------------- lights
const key = new THREE.SpotLight(0xffffff, 520, 40, 0.34, 0.8, 1.6);
key.position.set(-3, 15, 7);
key.target.position.set(0, 5, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key, key.target);

const rim = new THREE.DirectionalLight(0xc9d6ff, 2.2);
rim.position.set(4, 7, -9);
scene.add(rim);

const rim2 = new THREE.DirectionalLight(0xffffff, 1.1);
rim2.position.set(-7, 4, -5);
scene.add(rim2);

const floorPool = new THREE.SpotLight(0xffffff, 70, 30, 0.32, 1, 1.5);
floorPool.position.set(0, 12, 2);
floorPool.target.position.set(0, 0, 0);
scene.add(floorPool, floorPool.target);

const burnLight = new THREE.PointLight(0xff8a4a, 0, 18, 1.6);
burnLight.position.set(0, -0.6, 0);
scene.add(burnLight);

// ---------------------------------------------------------------- floor
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x1c1c1f,
  roughness: 0.72,
  metalness: 0.2,
  transparent: true,
  depthWrite: false, // never hide the plume as the floor fades out
});
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 96), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ---------------------------------------------------------------- engine
const engine = buildEngine();
const rig = new THREE.Group(); // engine + plume, shaken during a burn
rig.add(engine.root);
scene.add(rig);

// Measure each part at rest (before the plume is attached) so the camera can focus on it later.
const partCenters = new Map(
  engine.parts.map((p) => [p.name, new THREE.Box3().setFromObject(p.group).getCenter(new THREE.Vector3())]),
);

// the assembled engine's height, for fitting it on screen
const restBox = new THREE.Box3().setFromObject(engine.root);

const plume = createPlume(engine.bellExitRadius);
plume.group.traverse((o) => o.layers.set(1)); // rendered, but never hit by taps
camera.layers.enable(1);
engine.nozzle.add(plume.group);

// Each part gets its own copy of its materials so it can fade on its own when another is selected.
const partMaterials = new Map<string, THREE.Material[]>();
for (const p of engine.parts) {
  const clones = new Map<THREE.Material, THREE.Material>();
  p.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.material as THREE.Material).type === 'ShaderMaterial') return;
    const orig = mesh.material as THREE.Material;
    if (!clones.has(orig)) {
      const c = orig.clone();
      c.userData.baseOpacity = c.opacity;
      c.userData.baseTransparent = c.transparent;
      clones.set(orig, c);
      if (orig === engine.nozzleInner) engine.nozzleInner = c as THREE.MeshStandardMaterial;
    }
    mesh.material = clones.get(orig)!;
  });
  partMaterials.set(p.name, [...clones.values()]);
}

// ---------------------------------------------------------------- post
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.0, 0.55, 2.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let W = 1;
let H = 1;
function resize() {
  W = screenEl.clientWidth;
  H = screenEl.clientHeight;
  renderer.setSize(W, H, false);
  composer.setSize(W, H);
  camera.aspect = W / H;
  // keep the whole engine in frame on tall phone screens
  camera.fov = W / H < 0.8 ? 46 : 32;
  applyViewOffset();
  word.resize(W, H, Math.min(window.devicePixelRatio, 2));
}
// Shift the rendered view up while a sheet covers the bottom, so the engine stays centred in what's visible.
let viewShift = 0;
function applyViewOffset() {
  if (Math.abs(viewShift) > 0.5) camera.setViewOffset(W, H, 0, viewShift, W, H);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
const screenObserver = new ResizeObserver(resize);
screenObserver.observe(screenEl);
resize();

// ---------------------------------------------------------------- parts
type PartName = string;
const PARTS: { name: PartName; title: string; brief: string; text: string; y: number; r: number; side: 1 | -1; axis?: [number, number]; lock?: boolean }[] = [
  { name: 'collar', title: 'Injector inlet', brief: 'Where propellant enters', text: 'The top of the stack, where the main feed line bolts on and propellant enters the engine.', y: 9.2, r: 0.47, side: 1 },
  { name: 'powerhead', title: 'Powerhead', brief: 'Splits and routes propellant', text: 'A manifold block that splits the incoming propellant between the injector and the pump. Twenty studs hold its flange.', y: 8.0, r: 0.68, side: -1 },
  { name: 'turbopump', title: 'Turbopump', brief: 'Pushes propellant in', text: 'A turbine drives pumps that raise propellant pressure so it can be forced into the chamber.', y: 6.9, r: 0.47, side: 1, axis: [1.28, 0.12] },
  { name: 'gear', title: 'Gimbal ring', brief: 'Tilts the engine to steer', text: 'Actuators push on this ring to tilt the whole engine a few degrees and steer the vehicle.', y: 6.35, r: 1.0, side: -1, lock: true },
  { name: 'chamber', title: 'Combustion chamber', brief: 'Where it all burns', text: 'Propellants mix and burn here, then squeeze through the narrow throat at the speed of sound.', y: 5.3, r: 0.5, side: -1 },
  { name: 'nozzle', title: 'Nozzle', brief: 'Turns pressure into thrust', text: 'The bell lets the exhaust expand and speed up, turning pressure into thrust.', y: 2.0, r: 1.8, side: -1 },
];

// callouts: a dot on each part's silhouette with a glass name tag, shown in the exploded view
const partGroups = new Map(engine.parts.map((p) => [p.name, p.group]));
const callouts = PARTS.map((d) => {
  const el = document.createElement('div');
  el.className = 'callout';
  el.innerHTML = `<span class="co-dot"></span><span class="co-line"></span><span class="co-tag">${d.title}</span>`;
  calloutLayer.append(el);
  return { ...d, el, chip: el.querySelector<HTMLElement>('.co-tag')!, group: partGroups.get(d.name)! };
});
const np = new THREE.Vector3();
const camRight = new THREE.Vector3();
const EDGE = 12; // px kept clear at the screen edges
function placeCallouts(visible: boolean) {
  camRight.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  for (const n of callouts) {
    const show = visible && (!ui.selected || ui.selected === n.name);
    n.el.classList.toggle('show', show);
    if (!show) continue;
    const [ax, az] = n.axis ?? [0, 0];
    np.set(ax, n.y, az).add(n.group.position).add(rig.position).addScaledVector(camRight, n.r * n.side);
    np.project(camera);
    const x = (np.x * 0.5 + 0.5) * W;
    const y = (-np.y * 0.5 + 0.5) * H;
    const chipW = n.chip.offsetWidth + 14;
    let left = n.side < 0;
    if (n.lock) {
      /* keep the planned side; the tag slides in from the edge below */
    } else if (left && x - chipW < EDGE && x + chipW <= W - EDGE) left = false;
    else if (!left && x + chipW > W - EDGE && x - chipW >= EDGE) left = true;
    const overflow = left ? Math.min(0, x - chipW - EDGE) : Math.max(0, x + chipW - (W - EDGE));
    n.chip.style.translate = `${-overflow}px 0`;
    n.el.classList.toggle('left', left);
    n.el.style.transform = left ? `translate(${x}px, ${y}px) translate(-100%, -50%)` : `translate(${x}px, ${y}px) translateY(-50%)`;
  }
}

// ---------------------------------------------------------------- app state
// Three pages, like a short story: fire it, take it apart, leave a word under it.
type Page = 0 | 1 | 2;
const state = { ignite: false, explode: false, rotate: true, throttle: 85 };
const anim = { ignite: 0, explode: 0, burnView: 0, focus: 0, shift: 0 };
const ui: { page: Page; selected: PartName | null; fireStart: number } = { page: 0, selected: null, fireStart: 0 };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = {
  deckText: $<HTMLElement>('deckText'),
  headline: $<HTMLElement>('headline'),
  sub: $<HTMLElement>('sub'),
  dots: $<HTMLElement>('dots'),
  primary: $<HTMLButtonElement>('primary'),
  primaryLabel: $<HTMLElement>('primaryLabel'),
  done: $<HTMLButtonElement>('done'),
  throttle: $<HTMLElement>('throttle'),
  throttleInput: $<HTMLInputElement>('throttleInput'),
  throttleOut: $<HTMLOutputElement>('throttleOut'),
  wordField: $<HTMLElement>('wordField'),
  wordInput: $<HTMLInputElement>('wordInput'),
};

const haptic = (ms = 8) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};

// ---------------------------------------------------------------- deck
type Action = 'hold' | 'cutoff' | 'inspect' | 'next' | 'fire-word';
let action: Action = 'hold';
let lastDeckKey = '';
const clockText = (t: number) => {
  const s = Math.max(0, Math.floor(t - ui.fireStart));
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function renderDeck() {
  let headline: string;
  let sub: string;
  let label: string;
  let dots: { count: number; at: number };
  if (ui.selected) {
    const i = PARTS.findIndex((p) => p.name === ui.selected);
    const p = PARTS[i];
    headline = p.title;
    sub = p.text;
    action = 'next';
    label = 'Next part';
    dots = { count: PARTS.length, at: i };
  } else if (ui.page === 0 && state.ignite) {
    headline = 'Engine firing';
    sub = `<b id="clock">${clockText(timer.getElapsed())}</b> &middot; drag the slider to throttle`;
    action = 'cutoff';
    label = 'Cut off';
    dots = { count: 3, at: 0 };
  } else if (ui.page === 0) {
    headline = 'Hold to fire the engine';
    sub = 'A small rocket engine, modelled in code. Drag to turn it.';
    action = 'hold';
    label = 'Hold to ignite';
    dots = { count: 3, at: 0 };
  } else if (ui.page === 1) {
    headline = 'Six parts, one engine';
    sub = 'Tap any part to see what it does.';
    action = 'inspect';
    label = 'Start with the top';
    dots = { count: 3, at: 1 };
  } else {
    headline = 'Leave a word under the engine';
    sub = 'It ripples in the exhaust when the engine fires.';
    action = 'fire-word';
    label = 'Fire with this word';
    dots = { count: 3, at: 2 };
  }

  const key = `${headline}|${action}|${dots.count}:${dots.at}`;
  if (key !== lastDeckKey) {
    // replay the entrance only when the copy itself changes
    if (headline !== el.headline.textContent) {
      el.deckText.classList.remove('swap');
      void el.deckText.offsetWidth;
      el.deckText.classList.add('swap');
    }
    lastDeckKey = key;
  }
  el.headline.textContent = headline;
  el.sub.innerHTML = sub;
  el.primaryLabel.textContent = label;
  el.primary.dataset.action = action;
  el.throttle.hidden = !(ui.page === 0 && state.ignite && !ui.selected);
  el.wordField.hidden = !(ui.page === 2 && !ui.selected);
  el.done.hidden = !ui.selected;

  const kind = ui.selected ? 'part' : 'page';
  el.dots.innerHTML = Array.from({ length: dots.count }, (_, i) => {
    const name = ui.selected ? PARTS[i].title : ['Fire', 'Parts', 'Word'][i];
    return `<button type="button" data-${kind}="${i}" aria-label="${name}" aria-current="${i === dots.at}"></button>`;
  }).join('');
}

// ---------------------------------------------------------------- actions
function setIgnite(on: boolean) {
  if (on === state.ignite) return;
  // the engine only fires assembled, on the first page, so the plume always stays in frame
  if (on) {
    if (ui.selected) select(null);
    if (ui.page !== 0) setPage(0);
    ui.fireStart = timer.getElapsed();
  }
  state.ignite = on;
  haptic(on ? 30 : 12);
  renderDeck();
}
function setExplode(on: boolean) {
  state.explode = on;
}
function setRotate(on: boolean) {
  state.rotate = on;
  controls.autoRotate = on;
}
function setPage(p: Page) {
  if (ui.selected) select(null);
  if (p !== 0 && state.ignite) setIgnite(false);
  ui.page = p;
  setExplode(p === 1);
  if (p === 2) el.wordInput.value = word.word;
  renderDeck();
  haptic();
}
function select(name: PartName | null) {
  ui.selected = name;
  for (const [part, mats] of partMaterials) {
    const dim = name !== null && part !== name;
    for (const m of mats) {
      m.transparent = dim || m.userData.baseTransparent;
      m.opacity = dim ? 0.14 : m.userData.baseOpacity;
      m.depthWrite = !dim;
      m.needsUpdate = true;
    }
  }
  if (name) {
    if (state.ignite) setIgnite(false);
    ui.page = 1;
    setExplode(true);
    setRotate(false);
  } else {
    setRotate(true);
  }
  renderDeck();
}
function stepPart(dir: number) {
  const i = PARTS.findIndex((p) => p.name === ui.selected);
  select(PARTS[(i + dir + PARTS.length) % PARTS.length].name);
  haptic();
}

// ---------------------------------------------------------------- hold to ignite
// A deliberate press: the button fills over 0.7 s and the engine lights when it is full.
const HOLD_MS = 700;
let holdStart = -1;
let swallowClick = false;
function holdFrame(now: number) {
  if (holdStart < 0) return;
  const p = Math.min(1, (now - holdStart) / HOLD_MS);
  el.primary.style.setProperty('--p', p.toFixed(3));
  if (p >= 1) {
    holdStart = -1;
    swallowClick = true;
    releaseFill();
    setIgnite(true);
    return;
  }
  requestAnimationFrame(holdFrame);
}
function releaseFill() {
  el.primary.classList.add('release');
  el.primary.style.setProperty('--p', '0');
  setTimeout(() => el.primary.classList.remove('release'), 360);
}
el.primary.addEventListener('pointerdown', (e) => {
  if (action !== 'hold' || e.button !== 0) return;
  el.primary.classList.remove('release');
  holdStart = performance.now();
  haptic(6);
  requestAnimationFrame(holdFrame);
});
const cancelHold = () => {
  if (holdStart < 0) return;
  holdStart = -1;
  releaseFill();
};
el.primary.addEventListener('pointerup', cancelHold);
el.primary.addEventListener('pointerleave', cancelHold);
el.primary.addEventListener('pointercancel', cancelHold);
el.primary.addEventListener('contextmenu', (e) => e.preventDefault());
el.primary.addEventListener('click', (e) => {
  if (swallowClick) {
    swallowClick = false;
    return;
  }
  if (action === 'hold') {
    if (e.detail === 0) setIgnite(true); // keyboard: Enter or Space fires straight away
  } else if (action === 'cutoff') setIgnite(false);
  else if (action === 'inspect') select(PARTS[0].name);
  else if (action === 'next') stepPart(1);
  else if (action === 'fire-word') setIgnite(true);
});

el.dots.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  if (b.dataset.part) select(PARTS[Number(b.dataset.part)].name);
  else if (b.dataset.page) setPage(Number(b.dataset.page) as Page);
});
el.done.addEventListener('click', () => select(null));

// swipe the deck sideways to change page (or part)
{
  const deck = document.getElementById('deck')!;
  let sx = -1;
  let sy = 0;
  deck.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    sx = t.closest('input, .primary') ? -1 : e.clientX;
    sy = e.clientY;
  });
  deck.addEventListener('pointerup', (e) => {
    if (sx < 0) return;
    const dx = e.clientX - sx;
    sx = -1;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(e.clientY - sy)) return;
    const dir = dx < 0 ? 1 : -1;
    if (ui.selected) stepPart(dir);
    else setPage(Math.min(2, Math.max(0, ui.page + dir)) as Page);
  });
}

function updateThrottle() {
  state.throttle = Number(el.throttleInput.value);
  el.throttleOut.textContent = `${state.throttle}%`;
  el.throttleInput.style.setProperty('--fill', `${((state.throttle - 40) / 60) * 100}%`);
}
el.throttleInput.addEventListener('input', updateThrottle);
updateThrottle();

el.wordInput.addEventListener('input', () => {
  word.setWord(el.wordInput.value);
  try {
    localStorage.setItem('rocket-engine:word', word.word);
  } catch {
    /* storage unavailable */
  }
});

{
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('rocket-engine:word');
  } catch {
    /* storage unavailable */
  }
  word.setWord(new URLSearchParams(location.search).get('word') ?? saved ?? 'RISE');
}
renderDeck();

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'i') setIgnite(!state.ignite);
  else if (k === 'e') setPage(ui.page === 1 ? 0 : 1);
  else if (k === 'r') setRotate(!state.rotate);
  else if (k === 'escape') select(null);
  else if (k === 'arrowright' || k === 'arrowleft') {
    const dir = k === 'arrowright' ? 1 : -1;
    if (ui.selected) stepPart(dir);
    else setPage(Math.min(2, Math.max(0, ui.page + dir)) as Page);
  }
});

// Pause auto-rotate while the user is dragging, resume a moment later.
let resumeTimer = 0;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  clearTimeout(resumeTimer);
});
controls.addEventListener('end', () => {
  resumeTimer = window.setTimeout(() => (controls.autoRotate = state.rotate), 2500);
});

// ---------------------------------------------------------------- tap to select a part, double-tap to recentre
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groupToPart = new Map(engine.parts.map((p) => [p.group, p.name]));
let down: { x: number; y: number; t: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }));
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 400;
  down = null;
  if (moved > 8 || !quick) return;
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(engine.root, true)[0];
  let o: THREE.Object3D | null = hit?.object ?? null;
  while (o && !groupToPart.has(o as THREE.Group)) o = o.parent;
  const name = o ? groupToPart.get(o as THREE.Group)! : null;
  if (name && name !== ui.selected) {
    select(name);
    haptic(12);
  } else if (!name && ui.selected) select(null);
});
canvas.addEventListener('dblclick', () => {
  camera.position.set(8.5, 7.5, 20.5);
  controls.target.set(0, 4.5, 0);
});

// live clock while firing
let lastClock = '';
function updateLive(t: number) {
  if (!state.ignite || ui.selected) return;
  const c = clockText(t);
  if (c === lastClock) return;
  lastClock = c;
  const clock = document.getElementById('clock');
  if (clock) clock.textContent = c;
}

// ---------------------------------------------------------------- loop
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const approach = (v: number, target: number, rate: number, dt: number) => v + (target - v) * (1 - Math.exp(-rate * dt));
const timer = new THREE.Timer();
timer.connect(document);
const focusPoint = new THREE.Vector3();
const wordAnchor = new THREE.Vector3();
let lastHeat = -1;
const restTarget = new THREE.Vector3();

// Fit the engine into the space between the top bar and the deck, leaving room for the word under it.
// Measured from last frame's projection and eased, so it settles in a few frames and follows the explode.
const fit = { zoom: 1, shift: 0 };
const probe = new THREE.Vector3();
const projY = (y: number) => (-probe.set(0, y, 0).add(rig.position).project(camera).y * 0.5 + 0.5) * H;
// the camera looks slightly down, so the lowest thing on screen is the bell's front lip, not its centre
const toCam = new THREE.Vector3();
const lip = new THREE.Vector3();
function bellLip() {
  toCam.subVectors(camera.position, controls.target).setY(0).normalize().multiplyScalar(engine.bellExitRadius);
  return lip.set(toCam.x, restBox.min.y + partGroups.get('nozzle')!.position.y, toCam.z).add(rig.position);
}
function fitToScreen(ex: number, dt: number) {
  const deckH = deckEl.offsetHeight;
  if (ui.selected) {
    fit.shift = Math.min(deckH, H * 0.5) * 0.42; // the focused part sits centred above the deck
    return;
  }
  const fs = Math.min(W * 0.13, 58);
  const topLimit = topbarEl.offsetHeight + 4;
  const botLimit = H - deckH + 40 - fs * 2.7 * (1 - ex);
  const yTop = projY(restBox.max.y + partGroups.get('collar')!.position.y);
  const yBot = (-bellLip().project(camera).y * 0.5 + 0.5) * H;
  const span = Math.max(1, yBot - yTop);
  const room = botLimit - topLimit;
  fit.zoom = approach(fit.zoom, Math.min(1, Math.max(0.5, (camera.zoom * room) / span)), 4, dt);
  fit.shift = Math.min(H * 0.45, Math.max(-H * 0.2, (yTop + yBot) / 2 + viewShift - (topLimit + botLimit) / 2));
}
function frame(now: number) {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  anim.ignite = approach(anim.ignite, state.ignite ? 1 : 0, state.ignite ? 3.2 : 4.5, dt);
  anim.explode = approach(anim.explode, state.explode ? 1 : 0, 3, dt);
  anim.burnView = approach(anim.burnView, state.ignite ? 1 : 0, 2.2, dt);
  anim.focus = approach(anim.focus, ui.selected ? 1 : 0, 4, dt);

  // exploded view
  const ex = ease(Math.min(1, Math.max(0, anim.explode)));
  for (const p of engine.parts) p.group.position.copy(p.explode).multiplyScalar(ex);
  // pull back while exploded so every part and its label fits on a phone screen; lean in on a selected part
  const zoom = fit.zoom * (1 + 0.45 * ease(Math.min(1, anim.focus)));
  if (Math.abs(camera.zoom - zoom) > 1e-4) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  // ignition: floor drops away so the plume has room, view eases down to follow it
  const view = ease(Math.min(1, Math.max(0, anim.burnView)));
  restTarget.set(0, 4.5 - view * 1.5 + ex * 1.3, 0); // exploded stack sits lower, clear of the title
  if (ui.selected) {
    const p = engine.parts.find((q) => q.name === ui.selected)!;
    focusPoint.copy(partCenters.get(p.name)!).add(p.group.position);
    controls.target.lerp(focusPoint, 1 - Math.exp(-5 * dt));
  } else {
    controls.target.lerp(restTarget, 1 - Math.exp(-4 * dt));
  }
  floorMat.opacity = 1 - view;
  floor.visible = floorMat.opacity > 0.01;

  // keep the subject centred in the space above the deck
  anim.shift = approach(anim.shift, fit.shift, 6, dt);
  if (Math.abs(anim.shift - viewShift) > 0.25) {
    viewShift = anim.shift;
    applyViewOffset();
  }

  const burn = anim.ignite;
  const thrust = state.throttle / 100;
  plume.update(t, burn * thrust);
  const flick = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 13.3);
  burnLight.intensity = burn * thrust * 45 * flick;
  burnLight.position.y = -2.2;
  engine.nozzleInner.emissiveIntensity = burn * (0.6 + 1.6 * thrust) * flick;
  bloom.strength = burn * (0.5 + 0.9 * thrust);
  // studio lights dim so the burn lights the scene
  const studio = 1 - 0.85 * burn;
  key.intensity = 520 * studio;
  floorPool.intensity = 70 * studio;
  rim.intensity = 2.2 * studio;
  scene.environmentIntensity = 0.32 * (1 - 0.5 * burn);

  if (!reduceMotion && burn > 0.05) {
    const s = 0.012 * burn * thrust;
    rig.position.x = (Math.random() - 0.5) * s;
    rig.position.z = (Math.random() - 0.5) * s;
  } else {
    rig.position.x = rig.position.z = 0;
  }

  controls.update(dt);

  // the word sits just under the bell and ripples in the exhaust
  wordAnchor.copy(bellLip()).project(camera); // front lip of the bell
  const fs = Math.min(W * 0.13, 58);
  const wx = (wordAnchor.x * 0.5 + 0.5) * W;
  const floorY = H - deckEl.offsetHeight + 40 - fs * 1.4;
  const wy = Math.min((-wordAnchor.y * 0.5 + 0.5) * H + fs * 0.85, floorY);
  const heat = burn * thrust;
  word.draw(t, wx, wy, heat, 1 - ex);
  if (Math.abs(heat - lastHeat) > 0.01) {
    lastHeat = heat;
    document.body.style.setProperty('--heat', heat.toFixed(3));
  }

  fitToScreen(ex, dt);
  placeCallouts(anim.explode > 0.85);
  updateLive(t);
  const glow = bloom.strength > 0.01;
  scene.background = glow ? bgToned : bgPlain;
  if (glow) composer.render(dt);
  else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
