import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildEngine } from './engine.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const screenEl = $<HTMLDivElement>('screen');
const canvas = $<HTMLCanvasElement>('scene');
const sheet = $<HTMLElement>('sheet');
const handle = $<HTMLButtonElement>('handle');
const hint = $<HTMLDivElement>('hint');
const angleEl = $<HTMLSpanElement>('angle');
const hotspotLayer = $<HTMLDivElement>('hotspots');
const appbar = document.querySelector<HTMLElement>('.appbar')!;
const explodeBtn = $<HTMLButtonElement>('explode');
const BG = 0x050506;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- renderer
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  $('fallback').hidden = false;
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 18, 36);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const HOME = new THREE.Vector3(5.5, 7.2, 18);
camera.position.copy(HOME);

const TARGET_Y = 4.7;
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, TARGET_Y, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 8;
controls.maxDistance = 28;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI / 2 + 0.05; // don't go under the floor
controls.rotateSpeed = 0.8;
controls.autoRotate = !reduceMotion;
controls.autoRotateSpeed = 0.9;

// ---------------------------------------------------------------- lights (studio look from the reference photo)
const key = new THREE.SpotLight(0xffffff, 520, 40, 0.34, 0.8, 1.6);
key.position.set(-3, 15, 7);
key.target.position.set(0, 5, 0);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key, key.target);

const rim = new THREE.DirectionalLight(0xc9d6ff, 2.2);
rim.position.set(4, 7, -9);
const rim2 = new THREE.DirectionalLight(0xffffff, 1.1);
rim2.position.set(-7, 4, -5);
scene.add(rim, rim2);

const pool = new THREE.SpotLight(0xffffff, 70, 30, 0.32, 1, 1.5);
pool.position.set(0, 12, 2);
scene.add(pool, pool.target);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(40, 96),
  new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.72, metalness: 0.2 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ---------------------------------------------------------------- engine
const engine = buildEngine();
scene.add(engine.root);
const partByName = Object.fromEntries(engine.parts.map((p) => [p.name, p]));

// ---------------------------------------------------------------- hotspots
interface Hotspot {
  part: string;
  label: string;
  blurb: string;
  local: THREE.Vector3; // position in the part's own space
  normal: THREE.Vector3; // outward direction, used to hide spots facing away
  el?: HTMLButtonElement;
}
const hotspots: Hotspot[] = [
  { part: 'collar', label: 'Injector inlet', blurb: 'Oxidiser enters the engine here, above the injector plate.', local: new THREE.Vector3(0, 9.42, 0), normal: new THREE.Vector3(0, 1, 0.4) },
  { part: 'powerhead', label: 'Powerhead', blurb: 'Manifolds and igniter ports that split and route the propellants.', local: new THREE.Vector3(-0.48, 8.0, 0.46), normal: new THREE.Vector3(-0.7, 0, 0.7) },
  { part: 'turbopump', label: 'Turbopump', blurb: 'Spins at ~30,000 rpm to force propellant into the chamber.', local: new THREE.Vector3(1.78, 6.9, 0.25), normal: new THREE.Vector3(1, 0, 0.3) },
  { part: 'gear', label: 'Gimbal ring', blurb: 'Lets the engine tilt a few degrees to steer the booster.', local: new THREE.Vector3(-0.92, 6.35, 0.35), normal: new THREE.Vector3(-0.9, 0, 0.4) },
  { part: 'chamber', label: 'Combustion chamber', blurb: 'Printed as one piece with cooling channels built into the wall.', local: new THREE.Vector3(-0.5, 5.25, 0.18), normal: new THREE.Vector3(-0.9, 0, 0.3) },
  { part: 'nozzle', label: 'Nozzle bell', blurb: 'Expands the hot gas to supersonic speed to make thrust.', local: new THREE.Vector3(-0.62, 2.0, 1.69), normal: new THREE.Vector3(-0.35, 0.2, 1) },
];

let activeSpot: Hotspot | null = null;
const tip = document.createElement('div');
tip.className = 'tip';
tip.setAttribute('role', 'status');
hotspotLayer.append(tip);

function selectSpot(s: Hotspot | null) {
  activeSpot = s === activeSpot ? null : s;
  for (const h of hotspots) h.el!.classList.toggle('active', h === activeSpot);
  for (const li of partsList.children) li.classList.toggle('active', (li as HTMLElement).dataset.part === activeSpot?.part);
  tip.classList.toggle('show', !!activeSpot);
  if (activeSpot) tip.innerHTML = `<strong>${activeSpot.label}</strong><span>${activeSpot.blurb}</span>`;
  interacted();
}

hotspots.forEach((h, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'spot';
  b.setAttribute('aria-label', h.label);
  b.textContent = String(i + 1);
  b.addEventListener('click', () => selectSpot(h));
  hotspotLayer.append(b);
  h.el = b;
});

// parts tab mirrors the hotspots
const partsList = document.querySelector<HTMLUListElement>('.parts')!;
hotspots.forEach((h, i) => {
  const li = document.createElement('li');
  li.dataset.part = h.part;
  li.innerHTML = `<button type="button"><span class="num">${i + 1}</span><span><strong>${h.label}</strong><small>${h.blurb}</small></span></button>`;
  li.querySelector('button')!.addEventListener('click', () => {
    setSheet(false);
    selectSpot(h);
  });
  partsList.append(li);
});

const v = new THREE.Vector3();
const n = new THREE.Vector3();
const toCam = new THREE.Vector3();
function placeHotspots(w: number, h: number, show: boolean) {
  let tipPlaced = false;
  for (const s of hotspots) {
    const group = partByName[s.part].group;
    v.copy(s.local).add(group.position);
    n.copy(s.normal).normalize();
    toCam.subVectors(camera.position, v).normalize();
    const facing = n.dot(toCam) > 0.05;
    v.project(camera);
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    s.el!.style.transform = `translate(${x}px, ${y}px)`;
    s.el!.classList.toggle('hidden', !show || !facing);
    if (s === activeSpot) {
      tip.style.transform = `translate(${Math.min(Math.max(x, 120), w - 120)}px, ${y}px)`;
      tipPlaced = facing && show;
    }
  }
  if (activeSpot && !tipPlaced) tip.classList.remove('show');
  else if (activeSpot) tip.classList.add('show');
}

// ---------------------------------------------------------------- bottom sheet
let expanded = false;
let sheetOffset = 0; // px the sheet is pushed down from fully open
function sheetHeight() {
  return sheet.getBoundingClientRect().height;
}
const tabBar = sheet.querySelector<HTMLElement>('.tabs')!;
function collapsedOffset() {
  // collapsed: everything down to the tab bar stays visible
  const peek = tabBar.offsetTop + tabBar.offsetHeight + 14;
  return Math.max(0, sheetHeight() - peek);
}
function applySheet(offset: number, animate: boolean) {
  sheetOffset = offset;
  sheet.style.transition = animate ? '' : 'none';
  sheet.style.transform = `translateY(${offset}px)`;
}
function setSheet(open: boolean) {
  expanded = open;
  handle.setAttribute('aria-expanded', String(open));
  handle.setAttribute('aria-label', open ? 'Collapse details' : 'Expand details');
  sheet.classList.toggle('open', open);
  applySheet(open ? 0 : collapsedOffset(), true);
}

let drag: { y: number; start: number; t: number; moved: boolean } | null = null;
const dragZone = sheet.querySelector<HTMLElement>('.sheet-head')!;
for (const el of [handle, dragZone]) {
  el.addEventListener('pointerdown', (e) => {
    drag = { y: e.clientY, start: sheetOffset, t: performance.now(), moved: false };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 4) drag.moved = true;
    const max = collapsedOffset();
    let off = drag.start + dy;
    if (off < 0) off = off * 0.25; // rubber band past fully open
    if (off > max) off = max + (off - max) * 0.25;
    applySheet(off, false);
  });
  const end = (e: PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    const vel = dy / Math.max(1, performance.now() - drag.t);
    if (!drag.moved) {
      if (el === handle) setSheet(!expanded);
      else applySheet(sheetOffset, true);
    } else if (Math.abs(vel) > 0.5) setSheet(vel < 0);
    else setSheet(sheetOffset < collapsedOffset() / 2);
    drag = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
handle.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    setSheet(!expanded);
  }
});

// tabs
const tabs = [...sheet.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const pill = sheet.querySelector<HTMLElement>('.tabs-pill')!;
function movePill(btn: HTMLButtonElement) {
  pill.style.width = `${btn.offsetWidth}px`;
  pill.style.transform = `translateX(${btn.offsetLeft}px)`;
}
function selectTab(btn: HTMLButtonElement) {
  for (const t of tabs) t.setAttribute('aria-selected', String(t === btn));
  for (const p of sheet.querySelectorAll<HTMLElement>('[data-panel]')) p.hidden = p.dataset.panel !== btn.dataset.tab;
  movePill(btn);
  if (btn.dataset.tab !== 'overview' && !expanded) setSheet(true);
  else setSheet(expanded);
}
tabs.forEach((t) => t.addEventListener('click', () => selectTab(t)));

// buttons
let exploded = false;
explodeBtn.addEventListener('click', () => {
  exploded = !exploded;
  explodeBtn.setAttribute('aria-pressed', String(exploded));
  explodeBtn.textContent = exploded ? 'Assemble' : 'Explode parts';
  interacted();
});

let resetting = false;
$('reset').addEventListener('click', () => {
  resetting = true;
  selectSpot(null);
});

const save = $<HTMLButtonElement>('save');
save.addEventListener('click', () => save.setAttribute('aria-pressed', String(save.getAttribute('aria-pressed') !== 'true')));

// ---------------------------------------------------------------- interaction state
let hintGone = false;
function interacted() {
  if (!hintGone) {
    hintGone = true;
    hint.classList.add('gone');
  }
}
let resumeTimer = 0;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  resetting = false;
  clearTimeout(resumeTimer);
  interacted();
  screenEl.classList.add('dragging');
});
controls.addEventListener('end', () => {
  screenEl.classList.remove('dragging');
  resumeTimer = window.setTimeout(() => (controls.autoRotate = !reduceMotion), 4000);
});

// ---------------------------------------------------------------- layout
let W = 1;
let H = 1;
function resize() {
  const r = screenEl.getBoundingClientRect();
  W = r.width;
  H = r.height;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (!drag) applySheet(expanded ? 0 : collapsedOffset(), false);
  const sel = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
  if (sel) movePill(sel);
}
const ro = new ResizeObserver(resize);
ro.observe(screenEl);
ro.observe(sheet);
resize();
requestAnimationFrame(() => sheet.classList.add('ready'));

// ---------------------------------------------------------------- loop
const approach = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const anim = { explode: 0, lift: 0 };
let firstFrame = true;
const homeDir = HOME.clone().sub(new THREE.Vector3(0, TARGET_Y, 0));
const HOME_DIST = homeDir.length();
const tmp = new THREE.Vector3();
const timer = new THREE.Timer();
timer.connect(document);

function frame(now: number) {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);

  // exploded view
  anim.explode = approach(anim.explode, exploded ? 1 : 0, reduceMotion ? 20 : 3, dt);
  const ex = ease(Math.min(1, Math.max(0, anim.explode)));
  for (const p of engine.parts) p.group.position.copy(p.explode).multiplyScalar(ex);

  // keep the engine centred in the space above the sheet
  const visibleSheet = sheetHeight() - sheetOffset;
  const topBar = appbar.getBoundingClientRect().bottom - screenEl.getBoundingClientRect().top + 8;
  const free = Math.max(120, H - visibleSheet - topBar);
  const lift = (visibleSheet - topBar) / 2;
  anim.lift = firstFrame ? lift : approach(anim.lift, lift, 10, dt); // start in place, then ease
  camera.setViewOffset(W, H, 0, anim.lift, W, H);
  // fit the whole engine (plus margin) into the free area at the home distance;
  // pinch/scroll still dollies the camera on top of this
  const worldAtHome = 2 * HOME_DIST * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = (free / H) * (worldAtHome / (exploded ? 14.5 : 10.8));
  const zoom = THREE.MathUtils.clamp(fit, 0.3, 1.4);
  camera.zoom = firstFrame ? zoom : approach(camera.zoom, zoom, 8, dt);
  firstFrame = false;
  camera.updateProjectionMatrix();

  if (resetting) {
    tmp.copy(controls.target).add(homeDir);
    camera.position.lerp(tmp, 1 - Math.exp(-5 * dt));
    if (camera.position.distanceTo(tmp) < 0.02) resetting = false;
  }

  controls.update(dt);

  // compass dial shows the current azimuth
  const az = THREE.MathUtils.radToDeg(controls.getAzimuthalAngle());
  angleEl.textContent = `${Math.round((az + 360) % 360)}°`;

  renderer.render(scene, camera);
  placeHotspots(W, H, !drag && free > 200);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
