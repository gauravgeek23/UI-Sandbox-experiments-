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

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const BG = 0x3a3b40; // mid grey so the black engine separates from the backdrop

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
  color: 0x2e2f33,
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

const plume = createPlume(engine.bellExitRadius);
engine.nozzle.add(plume.group);

// ---------------------------------------------------------------- post
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.0, 0.55, 2.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  // keep the whole engine in frame on tall phone screens
  camera.fov = w / h < 0.8 ? 46 : 32;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- state & UI
const state = { ignite: false, explode: false, rotate: true };
const anim = { ignite: 0, explode: 0, burnView: 0 };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const buttons = {
  ignite: document.getElementById('ignite') as HTMLButtonElement,
  explode: document.getElementById('explode') as HTMLButtonElement,
  rotate: document.getElementById('rotate') as HTMLButtonElement,
};

function toggle(name: keyof typeof state) {
  state[name] = !state[name];
  buttons[name].setAttribute('aria-pressed', String(state[name]));
  if (name === 'rotate') controls.autoRotate = state.rotate;
}
for (const name of Object.keys(buttons) as (keyof typeof state)[]) {
  buttons[name].addEventListener('click', () => toggle(name));
}
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const map: Record<string, keyof typeof state> = { i: 'ignite', e: 'explode', r: 'rotate' };
  const name = map[e.key.toLowerCase()];
  if (name) toggle(name);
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

// ---------------------------------------------------------------- loop
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const approach = (v: number, target: number, rate: number, dt: number) => v + (target - v) * (1 - Math.exp(-rate * dt));
const timer = new THREE.Timer();
timer.connect(document);
function frame(now: number) {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  anim.ignite = approach(anim.ignite, state.ignite ? 1 : 0, state.ignite ? 3.2 : 4.5, dt);
  anim.explode = approach(anim.explode, state.explode ? 1 : 0, 3, dt);
  anim.burnView = approach(anim.burnView, state.ignite ? 1 : 0, 2.2, dt);

  // exploded view
  const ex = ease(Math.min(1, Math.max(0, anim.explode)));
  for (const p of engine.parts) p.group.position.copy(p.explode).multiplyScalar(ex);

  // ignition: floor drops away so the plume has room, view eases down to follow it
  const view = ease(Math.min(1, Math.max(0, anim.burnView)));
  controls.target.y = 4.5 - view * 3.2;
  floorMat.opacity = 1 - view;
  floor.visible = floorMat.opacity > 0.01;

  const burn = anim.ignite;
  plume.update(t, burn);
  const flick = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 13.3);
  burnLight.intensity = burn * 45 * flick;
  burnLight.position.y = -2.2;
  engine.nozzleInner.emissiveIntensity = burn * 2.2 * flick;
  bloom.strength = burn * 1.4;
  // studio lights dim so the burn lights the scene
  const studio = 1 - 0.85 * burn;
  key.intensity = 520 * studio;
  floorPool.intensity = 70 * studio;
  rim.intensity = 2.2 * studio;
  scene.environmentIntensity = 0.32 * (1 - 0.5 * burn);

  if (!reduceMotion && burn > 0.05) {
    const s = 0.012 * burn;
    rig.position.x = (Math.random() - 0.5) * s;
    rig.position.z = (Math.random() - 0.5) * s;
  } else {
    rig.position.x = rig.position.z = 0;
  }

  controls.update(dt);
  if (bloom.strength > 0.01) composer.render(dt);
  else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
