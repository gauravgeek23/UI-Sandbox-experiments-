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
const nudgeLayer = document.getElementById('nudges') as HTMLDivElement;
const tabbarEl = document.querySelector('.tabbar') as HTMLElement;
const word = createExhaustWord(document.getElementById('word') as HTMLCanvasElement);
const BG = 0x08080a; // near-black stand: the silver engine and the burn carry the frame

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
scene.background = new THREE.Color(BG);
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
  color: 0x141417,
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
  if (viewShift > 0.5) camera.setViewOffset(W, H, 0, viewShift, W, H);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
const screenObserver = new ResizeObserver(resize);
screenObserver.observe(screenEl);
resize();

// ---------------------------------------------------------------- part nudges
// Shown only in the exploded view: a dot on each part with its name and a one-line brief.
const nudgeDefs: { part: string; name: string; brief: string; y: number; r: number; side: 1 | -1; axis?: [number, number]; lock?: boolean }[] = [
  { part: 'collar', name: 'Injector inlet', brief: 'Oxidiser enters here', y: 9.2, r: 0.47, side: 1 },
  { part: 'powerhead', name: 'Powerhead', brief: 'Splits and routes propellants', y: 8.0, r: 0.68, side: -1 },
  { part: 'gear', name: 'Gimbal ring', brief: 'Tilts the engine to steer', y: 6.35, r: 1.0, side: -1, lock: true }, // never flips onto the turbopump's label
  { part: 'chamber', name: 'Combustion chamber', brief: 'Burns fuel at ~3,300 °C', y: 5.3, r: 0.5, side: -1 },
  { part: 'turbopump', name: 'Turbopump', brief: 'Spins ~30,000 rpm to feed fuel', y: 6.9, r: 0.47, side: 1, axis: [1.28, 0.12] },
  { part: 'nozzle', name: 'Nozzle', brief: 'Turns hot gas into thrust', y: 2.0, r: 1.8, side: -1 },
];
const partGroups = new Map(engine.parts.map((p) => [p.name, p.group]));
const nudges = nudgeDefs.map((d) => {
  const el = document.createElement('div');
  el.className = 'nudge';
  el.innerHTML = `<span class="nudge-dot"></span><span class="nudge-line"></span><span class="nudge-chip"><strong>${d.name}</strong><span>${d.brief}</span></span>`;
  nudgeLayer.append(el);
  return { ...d, el, chip: el.querySelector<HTMLElement>('.nudge-chip')!, group: partGroups.get(d.part)! };
});
const np = new THREE.Vector3();
const camRight = new THREE.Vector3();
const EDGE = 10; // px kept clear at the screen edges
function placeNudges(visible: boolean) {
  // anchor each dot on the part's silhouette edge as seen from the camera, so it never hides behind
  camRight.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  for (const n of nudges) {
    const show = visible && (!ui.selected || ui.selected === n.part);
    n.el.classList.toggle('show', show);
    if (!show) continue;
    const [ax, az] = n.axis ?? [0, 0];
    np.set(ax, n.y, az).add(n.group.position).add(rig.position).addScaledVector(camRight, n.r * n.side);
    np.project(camera);
    const x = (np.x * 0.5 + 0.5) * W;
    const y = (-np.y * 0.5 + 0.5) * H;
    const chipW = n.chip.offsetWidth + 14;
    // prefer the planned side; flip if there is no room; finally slide the chip in from the edge
    let left = n.side < 0;
    if (n.lock) {
      /* keep the planned side; the chip slides in from the edge below */
    } else if (left && x - chipW < EDGE && x + chipW <= W - EDGE) left = false;
    else if (!left && x + chipW > W - EDGE && x - chipW >= EDGE) left = true;
    const overflow = left ? Math.min(0, x - chipW - EDGE) : Math.max(0, x + chipW - (W - EDGE));
    n.chip.style.translate = `${-overflow}px 0`;
    n.el.classList.toggle('left', left);
    n.el.style.transform = left ? `translate(${x}px, ${y}px) translate(-100%, -50%)` : `translate(${x}px, ${y}px) translateY(-50%)`;
  }
}

// ---------------------------------------------------------------- app state
type PartName = string;
const PARTS: { name: PartName; title: string; color: string; text: string }[] = [
  { name: 'collar', title: 'Injector inlet', color: '#e8e8ea', text: 'The top of the stack, where the main feed line bolts on and propellant enters the engine.' },
  { name: 'powerhead', title: 'Powerhead', color: '#8ab4ff', text: 'A manifold block that splits the incoming propellant and routes it to the injector and the pump. The octagonal flange is held by 20 studs.' },
  { name: 'turbopump', title: 'Turbopump', color: '#5fe0a0', text: 'A turbine drives pumps that raise propellant pressure so it can be forced into the chamber. Its discharge line sweeps down to the nozzle manifold.' },
  { name: 'gear', title: 'Gimbal ring', color: '#ffd166', text: 'A toothed ring around the injector cone. Actuators push on the mount to tilt the whole engine a few degrees and steer the vehicle.' },
  { name: 'chamber', title: 'Combustion chamber', color: '#ff8a4a', text: 'Propellants mix and burn here, then squeeze through the narrow throat, where the exhaust reaches the speed of sound.' },
  { name: 'nozzle', title: 'Nozzle', color: '#c39bff', text: 'The bell lets the exhaust expand and speed up, turning pressure into thrust. The ring at its top is the coolant manifold.' },
];
const briefs = new Map(nudgeDefs.map((d) => [d.part, d.brief]));

const state = { ignite: false, explode: false, rotate: true, throttle: 85 };
const anim = { ignite: 0, explode: 0, burnView: 0, focus: 0, shift: 0 };
const ui: { sheet: null | 'parts' | 'part' | 'info'; selected: PartName | null; fireStart: number } = { sheet: null, selected: null, fireStart: 0 };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = {
  ignite: $<HTMLButtonElement>('ignite'),
  explode: $<HTMLButtonElement>('explode'),
  rotate: $<HTMLButtonElement>('rotate'),
  partsTab: $<HTMLButtonElement>('partsTab'),
  infoTab: $<HTMLButtonElement>('infoTab'),
  reset: $<HTMLButtonElement>('reset'),
  status: $<HTMLElement>('status'),
  statusText: $<HTMLElement>('statusText'),
  throttle: $<HTMLElement>('throttle'),
  throttleInput: $<HTMLInputElement>('throttleInput'),
  throttleOut: $<HTMLOutputElement>('throttleOut'),
  sheet: $<HTMLElement>('sheet'),
  sheetBody: $<HTMLElement>('sheetBody'),
  sheetGrip: $<HTMLElement>('sheetGrip'),
  igniteLabel: $<HTMLElement>('igniteLabel'),
  telemetry: $<HTMLElement>('telemetry'),
  telClock: $<HTMLElement>('telClock'),
  telThrust: $<HTMLElement>('telThrust'),
  telPc: $<HTMLElement>('telPc'),
};

const haptic = (ms = 8) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};

// ---------------------------------------------------------------- actions
function setIgnite(on: boolean) {
  // the engine only fires assembled, so the plume always stays in frame
  if (on && state.explode) setExplode(false);
  state.ignite = on;
  if (on) ui.fireStart = timer.getElapsed();
  el.ignite.setAttribute('aria-pressed', String(on));
  el.ignite.setAttribute('aria-label', on ? 'Cutoff' : 'Ignite');
  el.igniteLabel.textContent = on ? 'Cutoff' : 'Ignite';
  el.throttle.classList.toggle('show', on);
  el.throttle.setAttribute('aria-hidden', String(!on));
  haptic(on ? 30 : 12);
}
function setExplode(on: boolean) {
  if (on && state.ignite) setIgnite(false);
  state.explode = on;
  el.explode.setAttribute('aria-pressed', String(on));
  if (!on && ui.selected) select(null);
  haptic();
}
function setRotate(on: boolean) {
  state.rotate = on;
  controls.autoRotate = on;
  el.rotate.setAttribute('aria-pressed', String(on));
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
    if (!state.explode) {
      state.explode = true;
      el.explode.setAttribute('aria-pressed', 'true');
    }
    setRotate(false);
    openSheet('part');
  }
}

// ---------------------------------------------------------------- sheet
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const chevron = '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>';

function renderSheet() {
  if (ui.sheet === 'parts') {
    el.sheetBody.innerHTML = `
      <h3 id="sheetTitle">Parts</h3>
      <p class="sub">Tap one to inspect it, or tap the model itself.</p>
      <ul class="part-list">${PARTS.map(
        (p) => `<li><button type="button" data-part="${p.name}"><span class="swatch" style="--c:${p.color}"></span><span><strong>${esc(p.title)}</strong><small>${esc(briefs.get(p.name) ?? '')}</small></span>${chevron}</button></li>`,
      ).join('')}</ul>`;
  } else if (ui.sheet === 'part' && ui.selected) {
    const i = PARTS.findIndex((p) => p.name === ui.selected);
    const p = PARTS[i];
    el.sheetBody.innerHTML = `
      <h3 id="sheetTitle">${esc(p.title)}</h3>
      <p class="sub">${esc(briefs.get(p.name) ?? '')}</p>
      <p>${esc(p.text)}</p>
      <div class="sheet-nav">
        <button type="button" class="pill-btn" data-step="-1" aria-label="Previous part">Prev</button>
        <span class="count">${i + 1} of ${PARTS.length}</span>
        <button type="button" class="pill-btn" data-step="1" aria-label="Next part">Next</button>
      </div>
      <button type="button" class="link-btn" data-back>All parts</button>`;
  } else if (ui.sheet === 'info') {
    el.sheetBody.innerHTML = `
      <h3 id="sheetTitle">About this model</h3>
      <p class="sub">Built entirely in code with three.js</p>
      <ul class="facts">
        <li><b>Orbit</b><span>Drag with one finger</span></li>
        <li><b>Zoom</b><span>Pinch, or scroll on desktop</span></li>
        <li><b>Inspect</b><span>Tap any part of the engine</span></li>
        <li><b>Fire</b><span>Tap Ignite, then set thrust</span></li>
        <li><b>Recentre</b><span>Tap the target at the top</span></li>
        <li><b>Telemetry</b><span>Illustrative, scaled from thrust</span></li>
      </ul>
      <label class="field" for="wordInput">Word under the engine
        <input id="wordInput" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(word.word)}" />
      </label>
      <p>Shapes follow a reference photo of a small, 3D-printed engine. Proportions and figures are approximate.</p>`;
  }
}
function openSheet(kind: 'parts' | 'part' | 'info') {
  ui.sheet = kind;
  renderSheet();
  el.sheet.classList.add('open');
  el.sheet.setAttribute('aria-hidden', 'false');
  el.partsTab.setAttribute('aria-expanded', String(kind !== 'info'));
  el.infoTab.setAttribute('aria-expanded', String(kind === 'info'));
  el.sheetBody.scrollTop = 0;
}
function closeSheet() {
  if (!ui.sheet) return;
  ui.sheet = null;
  el.sheet.classList.remove('open');
  el.sheet.setAttribute('aria-hidden', 'true');
  el.partsTab.setAttribute('aria-expanded', 'false');
  el.infoTab.setAttribute('aria-expanded', 'false');
  if (ui.selected) select(null);
}
function stepPart(dir: number) {
  const i = PARTS.findIndex((p) => p.name === ui.selected);
  select(PARTS[(i + dir + PARTS.length) % PARTS.length].name);
  haptic();
}

el.sheetBody.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const part = t.closest<HTMLElement>('[data-part]');
  if (part) return select(part.dataset.part!);
  const step = t.closest<HTMLElement>('[data-step]');
  if (step) return stepPart(Number(step.dataset.step));
  if (t.closest('[data-back]')) {
    select(null);
    openSheet('parts');
  }
});

el.sheetBody.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== 'wordInput') return;
  word.setWord(t.value);
  try {
    localStorage.setItem('rocket-engine:word', word.word);
  } catch {
    /* storage unavailable */
  }
});

// drag the grip down to dismiss
let dragY0 = -1;
let dragDy = 0;
el.sheetGrip.addEventListener('pointerdown', (e) => {
  dragY0 = e.clientY;
  dragDy = 0;
  el.sheet.classList.add('dragging');
  el.sheetGrip.setPointerCapture(e.pointerId);
});
el.sheetGrip.addEventListener('pointermove', (e) => {
  if (dragY0 < 0) return;
  dragDy = Math.max(0, e.clientY - dragY0);
  el.sheet.style.transform = `translateY(${dragDy}px)`;
});
const endDrag = () => {
  if (dragY0 < 0) return;
  dragY0 = -1;
  el.sheet.classList.remove('dragging');
  el.sheet.style.transform = '';
  if (dragDy > 70) closeSheet();
};
el.sheetGrip.addEventListener('pointerup', endDrag);
el.sheetGrip.addEventListener('pointercancel', endDrag);
el.sheetGrip.addEventListener('click', () => dragDy < 4 && closeSheet());

// ---------------------------------------------------------------- controls wiring
el.ignite.addEventListener('click', () => setIgnite(!state.ignite));
el.explode.addEventListener('click', () => setExplode(!state.explode));
el.rotate.addEventListener('click', () => setRotate(!state.rotate));
el.partsTab.addEventListener('click', () => (ui.sheet === 'parts' || ui.sheet === 'part' ? closeSheet() : openSheet('parts')));
el.infoTab.addEventListener('click', () => (ui.sheet === 'info' ? closeSheet() : (select(null), openSheet('info'))));
el.reset.addEventListener('click', () => {
  closeSheet();
  setExplode(false);
  camera.position.set(8.5, 7.5, 20.5);
  controls.target.set(0, 4.5, 0);
  setRotate(true);
});

function updateThrottle() {
  state.throttle = Number(el.throttleInput.value);
  el.throttleOut.textContent = `${state.throttle}%`;
  const fill = ((state.throttle - 40) / 60) * 100;
  el.throttleInput.style.setProperty('--fill', `${fill}%`);
}
el.throttleInput.addEventListener('input', updateThrottle);
updateThrottle();

{
  const params = new URLSearchParams(location.search);
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('rocket-engine:word');
  } catch {
    /* storage unavailable */
  }
  word.setWord(params.get('word') ?? saved ?? 'RISE');
  if (params.has('clean')) document.body.classList.add('clean');
}

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'i') setIgnite(!state.ignite);
  else if (k === 'e') setExplode(!state.explode);
  else if (k === 'r') setRotate(!state.rotate);
  else if (k === 'p') ui.sheet === 'parts' ? closeSheet() : (select(null), openSheet('parts'));
  else if (k === 'escape') closeSheet();
  else if (k === 'h') document.body.classList.toggle('clean');
  else if ((k === 'arrowright' || k === 'arrowleft') && ui.selected) stepPart(k === 'arrowright' ? 1 : -1);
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

// ---------------------------------------------------------------- tap to select a part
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
  } else if (!name && ui.sheet) closeSheet();
});

// ---------------------------------------------------------------- status line
let lastStatus = '';
let lastTel = '';
function updateStatus(t: number) {
  let mode = 'idle';
  let text = 'Standby';
  if (state.ignite) {
    mode = 'fire';
    text = anim.ignite < 0.6 ? 'Ignition' : 'Live';
  } else if (ui.selected) {
    mode = 'explode';
    text = PARTS.find((p) => p.name === ui.selected)!.title;
  } else if (state.explode) {
    mode = 'explode';
    text = 'Exploded view';
  }
  // telemetry strip while firing (figures are illustrative, scaled from thrust)
  if (state.ignite) {
    const s = Math.max(0, Math.floor(t - ui.fireStart));
    const clock = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const pc = Math.round(anim.ignite * (60 + 2.4 * state.throttle));
    const tel = `${clock}|${state.throttle}|${pc}`;
    if (tel !== lastTel) {
      lastTel = tel;
      el.telClock.textContent = `T+${clock}`;
      el.telThrust.textContent = `${state.throttle}%`;
      el.telPc.textContent = `${pc}`;
    }
  }
  el.telemetry.classList.toggle('show', state.ignite);
  const key = mode + text;
  if (key === lastStatus) return;
  lastStatus = key;
  el.status.dataset.mode = mode;
  el.statusText.textContent = text;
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
  const firing = ease(Math.min(1, Math.max(0, anim.burnView)));
  const zoom = (1 - 0.16 * ex) * (1 + 0.45 * ease(Math.min(1, anim.focus))) * (1 - 0.12 * firing); // room for the plume and the word
  if (Math.abs(camera.zoom - zoom) > 1e-4) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  // ignition: floor drops away so the plume has room, view eases down to follow it
  const view = ease(Math.min(1, Math.max(0, anim.burnView)));
  restTarget.set(0, 4.5 - view * 2.5 + ex * 1.3, 0); // exploded stack sits lower, clear of the title
  if (ui.selected) {
    const p = engine.parts.find((q) => q.name === ui.selected)!;
    focusPoint.copy(partCenters.get(p.name)!).add(p.group.position);
    controls.target.lerp(focusPoint, 1 - Math.exp(-5 * dt));
  } else {
    controls.target.lerp(restTarget, 1 - Math.exp(-4 * dt));
  }
  floorMat.opacity = 1 - view;
  floor.visible = floorMat.opacity > 0.01;

  // keep the subject centred above an open sheet
  const sheetH = ui.sheet ? el.sheet.offsetHeight - (el.sheet.offsetHeight - el.sheetBody.offsetHeight) * 0.5 : 0;
  anim.shift = approach(anim.shift, ui.sheet ? Math.min(sheetH, H * 0.5) * 0.45 : 0, 6, dt);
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

  // the word sits just under the nozzle and burns with the engine
  wordAnchor.set(0, engine.nozzle.position.y - 0.1, 0).add(rig.position).project(camera);
  const fs = Math.min(W * 0.13, 58);
  const wx = (wordAnchor.x * 0.5 + 0.5) * W;
  const floorY = H - tabbarEl.offsetHeight - fs * 1.4;
  const wy = Math.min((-wordAnchor.y * 0.5 + 0.5) * H + fs * 1.2, floorY);
  const heat = burn * thrust;
  word.draw(t, wx, wy, heat, 1 - ex);
  if (Math.abs(heat - lastHeat) > 0.01) {
    lastHeat = heat;
    document.body.style.setProperty('--heat', heat.toFixed(3));
  }

  placeNudges(anim.explode > 0.85);
  updateStatus(t);
  if (bloom.strength > 0.01) composer.render(dt);
  else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
