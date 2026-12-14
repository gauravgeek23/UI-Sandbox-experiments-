import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/*
  A procedural, stylised model of an electric coupe-SUV in the BE 6 idiom:
  white body, black roof + glass, angular black arch cladding, a thin light
  blade across the nose, a C-shaped tail lamp, twin rear spoiler and aero
  wheels. Units are metres; +x is the nose, y is up, z is width.
*/

const WHEELBASE = 2.775;
const WR = 0.385; // wheel radius
const FRONT_X = WHEELBASE / 2;
const REAR_X = -WHEELBASE / 2;
const BODY_W = 1.86;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function extrude(shape: THREE.Shape, depth: number, bevel = 0.03, segs = 2) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
    curveSegments: 28,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** narrow the geometry in z as a function of (x, y): tumblehome + plan taper */
function sculpt(g: THREE.BufferGeometry, f: (x: number, y: number) => number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, p.getZ(i) * f(x, y));
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

const planTaper = (x: number) =>
  1 -
  0.17 * Math.pow(clamp01((x - 1.45) / 0.8), 1.6) -
  0.07 * Math.pow(clamp01((-1.55 - x) / 0.7), 1.4);

function bodyShape() {
  const s = new THREE.Shape();
  s.moveTo(2.2, 0.34);
  s.lineTo(2.24, 0.62);
  s.lineTo(2.17, 0.79); // sharp nose edge where the light blade sits
  s.lineTo(1.45, 0.93); // short, flat bonnet
  s.lineTo(0.78, 1.0); // cowl
  s.lineTo(-0.6, 1.05); // beltline rising to the rear
  s.lineTo(-1.55, 1.1);
  s.lineTo(-2.06, 1.14); // ducktail
  s.lineTo(-2.22, 1.06);
  s.lineTo(-2.24, 0.56);
  s.lineTo(-2.13, 0.32);
  s.lineTo(REAR_X - 0.5, 0.32);
  s.absarc(REAR_X, WR, 0.5, Math.PI, 0, true);
  s.lineTo(FRONT_X - 0.5, 0.3);
  s.absarc(FRONT_X, WR, 0.5, Math.PI, 0, true);
  s.lineTo(2.2, 0.34);
  return s;
}

function greenhouseShape() {
  const s = new THREE.Shape();
  s.moveTo(0.9, 0.98);
  s.lineTo(0.0, 1.5); // raked windscreen
  s.quadraticCurveTo(-0.45, 1.6, -0.95, 1.53); // roof
  s.lineTo(-1.62, 1.31); // long fastback
  s.lineTo(-2.0, 1.16);
  s.lineTo(-2.0, 1.06);
  s.lineTo(0.9, 0.98);
  return s;
}

function quarterShape() {
  // the white C-pillar blade that breaks the black glasshouse
  const s = new THREE.Shape();
  s.moveTo(-1.08, 1.04);
  s.lineTo(-1.08, 1.47);
  s.lineTo(-1.62, 1.31);
  s.lineTo(-2.0, 1.16);
  s.lineTo(-2.0, 1.08);
  s.lineTo(-1.08, 1.04);
  return s;
}

function archShape(cx: number, top = 0.98) {
  // BE 6 cladding: an angular, almost hexagonal flare, not a round lip
  const r = 0.5;
  const s = new THREE.Shape();
  s.moveTo(cx - 0.64, 0.3);
  s.lineTo(cx - 0.64, top - 0.3);
  s.lineTo(cx - 0.38, top);
  s.lineTo(cx + 0.42, top);
  s.lineTo(cx + 0.68, top - 0.32);
  s.lineTo(cx + 0.68, 0.3);
  s.lineTo(cx + r, 0.3);
  s.absarc(cx, WR, r, 0, Math.PI, false);
  s.lineTo(cx - 0.64, 0.3);
  return s;
}

function rect(x0: number, y0: number, x1: number, y1: number) {
  const s = new THREE.Shape();
  s.moveTo(x0, y0);
  s.lineTo(x1, y0);
  s.lineTo(x1, y1);
  s.lineTo(x0, y1);
  s.lineTo(x0, y0);
  return s;
}

function wheel(mats: Record<string, THREE.Material>) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, 0.25, 40, 1), mats.tyre);
  tyre.rotation.x = Math.PI / 2;
  g.add(tyre);
  const rimGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.255, 40, 1);
  const rim = new THREE.Mesh(rimGeo, mats.rimDark);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  // five angular aero spokes, outer face only
  const face = new THREE.Group();
  face.position.z = 0.13;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.02), mats.rim);
    spoke.position.y = 0.12;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 5) * Math.PI * 2;
    spoke.rotation.z = 0.32; // swept, like the real aero blades
    arm.add(spoke);
    face.add(arm);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), mats.rim);
  hub.rotation.x = Math.PI / 2;
  face.add(hub);
  g.add(face);
  return { group: g, face };
}

export function buildCar() {
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xf2f3f4, metalness: 0.1, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, metalness: 0.2, roughness: 0.55 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0.5, roughness: 0.12, clearcoat: 1 }),
    glass: new THREE.MeshLambertMaterial({ color: 0x0a0c10 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.9 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.75, roughness: 0.28 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.3, roughness: 0.45 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4, toneMapped: false }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd0100a, emissive: 0xff1208, emissiveIntensity: 1.1, toneMapped: false }),
    port: new THREE.MeshStandardMaterial({ color: 0x7cffb2, emissive: 0x4dff98, emissiveIntensity: 2.5 }),
  };

  const car = new THREE.Group();

  // body
  const body = new THREE.Mesh(
    sculpt(extrude(bodyShape(), BODY_W - 0.08, 0.04, 3), (x, y) => planTaper(x) * (1 - 0.07 * clamp01((y - 0.8) / 0.34))),
    mats.paint,
  );
  car.add(body);

  // glasshouse + black roof
  const ghW = 1.58;
  const gh = new THREE.Mesh(
    sculpt(extrude(greenhouseShape(), ghW, 0.025), (x, y) => planTaper(x) * (1 - 0.24 * clamp01((y - 1.0) / 0.6))),
    mats.glass,
  );
  car.add(gh);

  // white C-pillar blades, one each side, sitting just proud of the glass
  for (const side of [-1, 1]) {
    const q = new THREE.Mesh(extrude(quarterShape(), 0.03, 0.01, 1), mats.paint);
    sculpt(q.geometry, () => 1);
    const g = q.geometry as THREE.BufferGeometry;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const zEdge = (ghW / 2) * planTaper(p.getX(i)) * (1 - 0.24 * clamp01((y - 1.0) / 0.6));
      p.setZ(i, side * (zEdge + 0.012) + p.getZ(i));
    }
    g.computeVertexNormals();
    car.add(q);
  }

  // arch cladding + sills + bumpers, a hair wider than the body
  const clad = BODY_W + 0.02;
  for (const [cx, top] of [[FRONT_X, 0.86], [REAR_X, 0.98]]) car.add(new THREE.Mesh(extrude(archShape(cx, top), clad, 0.02, 1), mats.black));
  car.add(new THREE.Mesh(extrude(rect(REAR_X + 0.6, 0.3, FRONT_X - 0.6, 0.6), clad - 0.02, 0.02, 1), mats.black));
  car.add(new THREE.Mesh(sculpt(extrude(rect(FRONT_X + 0.6, 0.32, 2.25, 0.7), clad - 0.12, 0.03, 1), (x) => planTaper(x)), mats.gloss));
  car.add(new THREE.Mesh(sculpt(extrude(rect(-2.25, 0.3, REAR_X - 0.6, 0.66), clad - 0.1, 0.03, 1), (x) => planTaper(x)), mats.black));

  // nose light blade + vertical C corners
  const noseW = BODY_W * planTaper(2.18) - 0.06;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, noseW), mats.drl);
  blade.position.set(2.19, 0.775, 0);
  car.add(blade);
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.022), mats.drl);
    c.position.set(2.215, 0.67, side * (noseW / 2 - 0.02));
    car.add(c);
  }

  // C-shaped tail lamp
  const tailW = BODY_W * planTaper(-2.2) - 0.04;
  const tbar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, tailW), mats.tail);
  tbar.position.set(-2.235, 1.0, 0);
  car.add(tbar);
  for (const side of [-1, 1]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.03), mats.tail);
    v.position.set(-2.235, 0.83, side * (tailW / 2 - 0.015));
    car.add(v);
  }

  // twin spoiler
  for (const side of [-1, 1]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.58), mats.gloss);
    sp.position.set(-1.86, 1.27, side * 0.36);
    sp.rotation.z = -0.22;
    car.add(sp);
  }

  // charge port, rear-left quarter
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.01), mats.port);
  port.position.set(-1.72, 0.96, BODY_W / 2 * planTaper(-1.72) - 0.02);
  car.add(port);

  // wheels
  const faces: THREE.Object3D[] = [];
  for (const x of [FRONT_X, REAR_X])
    for (const side of [-1, 1]) {
      const w = wheel(mats);
      w.group.position.set(x, WR, side * (BODY_W / 2 - 0.15));
      if (side < 0) w.group.rotation.y = Math.PI;
      faces.push(w.face);
      car.add(w.group);
    }

  return { car, port: mats.port, faces };
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(124,255,178,0.42)');
  g.addColorStop(0.5, 'rgba(60,220,140,0.14)');
  g.addColorStop(1, 'rgba(40,200,120,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function mountCar(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fffd0, 2.6);
  rim.position.set(-3, 4, -5);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(20, 2, 0.1, 50);
  camera.position.set(0, 2.1, 11.2);
  camera.lookAt(0, 0.68, 0);

  const { car, port } = buildCar();
  const turntable = new THREE.Group();
  turntable.add(car);
  scene.add(turntable);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.6),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  turntable.add(shadow);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(3, window.devicePixelRatio || 1) * 1.5);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  // a 3/4 front hero angle, then a slow turntable
  const HERO = -0.62;
  let angle = HERO;
  let active = false;
  let raf = 0;
  let last = 0;
  let enteredAt = 0;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const since = (now - enteredAt) / 1000;
    // swing in toward the hero angle on entry (ease-out), then a slow drift
    const swing = Math.max(0, 1 - since / 1.3);
    angle += dt * 0.28;
    turntable.rotation.y = angle + 1.1 * Math.pow(swing, 3);
    port.emissiveIntensity = 1.6 + Math.sin(now / 260) * 1.0;
    renderer.render(scene, camera);
    if (active) raf = requestAnimationFrame(frame);
  }

  return {
    setActive(on: boolean) {
      if (on === active) return;
      active = on;
      cancelAnimationFrame(raf);
      if (on) {
        resize();
        angle = HERO;
        enteredAt = last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    renderAt(a: number) {
      resize();
      turntable.rotation.y = a;
      renderer.render(scene, camera);
    },
    renderStill() {
      resize();
      turntable.rotation.y = HERO;
      renderer.render(scene, camera);
    },
  };
}
