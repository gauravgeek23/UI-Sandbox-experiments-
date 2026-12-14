import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/*
  A procedural model of an electric coupe-SUV in the BE 6 idiom, built to the
  published package: 4371 L x 1907 W x 1627 H mm, 2775 mm wheelbase, 207 mm
  ground clearance, 245/55 R19 tyres. Units are metres; +x is the nose, y is
  up, z is width.

  What makes it read as a BE 6: a tall, blunt nose with a near-flat bonnet;
  a very raked windscreen that starts far forward; a long, high roof falling
  into a fastback; a window line that kicks up to a point under a white
  C-pillar blade; heavy angular black arch and sill cladding whose top edge
  rises toward the rear; a light blade across the nose with L-shaped corners;
  a C-shaped tail lamp; twin roof-end spoilers; silver skid plates.
*/

const LENGTH = 4.371;
const FX_END = LENGTH / 2; // nose
const RX_END = -LENGTH / 2; // tail
const WHEELBASE = 2.775;
const WR = 0.376; // 245/55 R19
const FRONT_X = WHEELBASE / 2;
const REAR_X = -WHEELBASE / 2;
const BODY_W = 1.88;
const ARCH = 0.47;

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
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * f(p.getX(i), p.getY(i)));
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** chamfered corners in plan: the BE 6 is boxy, with cut front and rear corners */
const planTaper = (x: number) =>
  1 -
  0.13 * Math.pow(clamp01((x - 1.7) / (FX_END - 1.7)), 1.5) -
  0.08 * Math.pow(clamp01((-1.75 - x) / (-1.75 - RX_END)), 1.4);

const bodyF = (x: number, y: number) => planTaper(x) * (1 - 0.06 * clamp01((y - 0.95) / 0.25));
const GH_W = 1.6;
const ghF = (x: number, y: number) => planTaper(x) * (1 - 0.26 * clamp01((y - 1.04) / 0.6));
/** half-width of the outer body skin at (x, y), bevel included */
const skin = (x: number, y: number) => ((BODY_W - 0.08) / 2) * bodyF(x, y) + 0.04;

function bodyShape() {
  const s = new THREE.Shape();
  s.moveTo(2.13, 0.33);
  s.lineTo(2.19, 0.6);
  s.lineTo(FX_END, 0.9); // tall, upright face
  s.lineTo(2.13, 0.97); // blunt nose edge
  s.lineTo(1.6, 1.02); // near-flat bonnet
  s.lineTo(1.0, 1.06); // cowl
  s.lineTo(-1.12, 1.13); // beltline
  s.lineTo(-1.95, 1.18);
  s.lineTo(RX_END, 1.13); // tail top
  s.lineTo(RX_END - 0.01, 0.62);
  s.lineTo(-2.12, 0.33);
  s.lineTo(REAR_X - ARCH, 0.33);
  s.absarc(REAR_X, WR, ARCH, Math.PI, 0, true);
  s.lineTo(FRONT_X - ARCH, 0.31);
  s.absarc(FRONT_X, WR, ARCH, Math.PI, 0, true);
  s.lineTo(2.13, 0.33);
  return s;
}

function greenhouseShape() {
  const s = new THREE.Shape();
  s.moveTo(1.02, 1.04);
  s.lineTo(0.02, 1.57); // very raked screen, starting far forward
  s.quadraticCurveTo(-0.6, 1.645, -1.25, 1.55); // long, high roof
  s.lineTo(-1.86, 1.3); // fastback
  s.lineTo(-2.06, 1.2);
  s.lineTo(-2.06, 1.1);
  s.lineTo(1.02, 1.04);
  return s;
}

function bladeShape() {
  // the white C-pillar: the window line kicks up to a point beneath it
  const s = new THREE.Shape();
  s.moveTo(-1.12, 1.1);
  s.lineTo(-1.12, 1.14);
  s.lineTo(-1.52, 1.45);
  s.lineTo(-1.86, 1.3);
  s.lineTo(-2.06, 1.2);
  s.lineTo(-2.06, 1.1);
  s.lineTo(-1.12, 1.1);
  return s;
}

function archShape(cx: number, top: number) {
  // angular, almost hexagonal flare with a squared top
  const s = new THREE.Shape();
  s.moveTo(cx - 0.66, 0.28);
  s.lineTo(cx - 0.64, top - 0.3);
  s.lineTo(cx - 0.38, top);
  s.lineTo(cx + 0.44, top);
  s.lineTo(cx + 0.68, top - 0.32);
  s.lineTo(cx + 0.7, 0.28);
  s.lineTo(cx + ARCH, 0.28);
  s.absarc(cx, WR, ARCH, 0, Math.PI, false);
  s.lineTo(cx - 0.66, 0.28);
  return s;
}

function poly(pts: [number, number][]) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.lineTo(pts[0][0], pts[0][1]);
  return s;
}

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
}

function wheel(mats: Record<string, THREE.Material>) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, 0.245, 48, 1), mats.tyre);
  tyre.rotation.x = Math.PI / 2;
  g.add(tyre);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.25, 48, 1), mats.rimSilver);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  // five broad, swept aero blades in black over the silver disc
  const face = new THREE.Group();
  face.position.z = 0.127;
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.012), mats.rimBlack);
    blade.position.y = 0.12;
    blade.rotation.z = 0.38;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 5) * Math.PI * 2;
    arm.add(blade);
    face.add(arm);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 24), mats.rimBlack);
  hub.rotation.x = Math.PI / 2;
  face.add(hub);
  g.add(face);
  return g;
}

export function buildCar() {
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xf1f2f3, metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0d0e10, metalness: 0.1, roughness: 0.7 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x08090b, metalness: 0.4, roughness: 0.18, clearcoat: 1 }),
    glass: new THREE.MeshLambertMaterial({ color: 0x0a0c10 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xb9bdc3, metalness: 0.85, roughness: 0.25 }),
    seam: new THREE.MeshBasicMaterial({ color: 0x9a9da2 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.92 }),
    rimSilver: new THREE.MeshStandardMaterial({ color: 0xcfd2d6, metalness: 0.8, roughness: 0.25 }),
    rimBlack: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.3, roughness: 0.45 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4, toneMapped: false }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd0100a, emissive: 0xff1208, emissiveIntensity: 1.1, toneMapped: false }),
    port: new THREE.MeshStandardMaterial({ color: 0x7cffb2, emissive: 0x4dff98, emissiveIntensity: 2.5 }),
  };
  const car = new THREE.Group();

  // shell
  car.add(new THREE.Mesh(sculpt(extrude(bodyShape(), BODY_W - 0.08, 0.04, 3), bodyF), mats.paint));
  car.add(new THREE.Mesh(sculpt(extrude(greenhouseShape(), GH_W, 0.025), ghF), mats.glass));

  // white C-pillar blades, sitting just proud of the glass on each side
  for (const side of [-1, 1]) {
    const g = extrude(bladeShape(), 0.03, 0.008, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const edge = (GH_W / 2) * ghF(p.getX(i), p.getY(i));
      p.setZ(i, side * (edge + 0.016) + p.getZ(i));
    }
    g.computeVertexNormals();
    car.add(new THREE.Mesh(g, mats.paint));
  }

  // cladding: arches, a sill whose top edge rises to the rear, bumpers
  const clad = BODY_W + 0.02;
  car.add(new THREE.Mesh(extrude(archShape(FRONT_X, 0.94), clad, 0.02, 1), mats.black));
  car.add(new THREE.Mesh(extrude(archShape(REAR_X, 1.02), clad, 0.02, 1), mats.black));
  car.add(
    new THREE.Mesh(
      extrude(poly([[FRONT_X - 0.6, 0.27], [FRONT_X - 0.6, 0.5], [REAR_X + 0.6, 0.62], [REAR_X + 0.6, 0.27]]), clad - 0.02, 0.02, 1),
      mats.black,
    ),
  );
  car.add(new THREE.Mesh(sculpt(extrude(poly([[1.95, 0.3], [2.17, 0.3], [2.24, 0.6], [2.25, 0.87], [1.95, 0.87]]), BODY_W - 0.1, 0.02, 1), planTaper), mats.gloss));
  car.add(new THREE.Mesh(sculpt(extrude(poly([[-1.95, 0.29], [-2.16, 0.29], [-2.24, 0.62], [-1.95, 0.62]]), BODY_W - 0.1, 0.02, 1), planTaper), mats.black));

  // front: light blade across the nose, L-shaped corners, white corner fangs, skid
  const noseW = 2 * skin(FX_END, 0.9) - 0.1;
  car.add(box(0.03, 0.075, noseW + 0.04, mats.gloss, FX_END + 0.045, 0.9, 0)); // black band behind the blade
  car.add(box(0.03, 0.026, noseW, mats.drl, FX_END + 0.06, 0.9, 0));
  for (const side of [-1, 1]) {
    car.add(box(0.03, 0.2, 0.026, mats.drl, FX_END + 0.07, 0.78, side * (noseW / 2 - 0.013)));
    const fang = box(0.05, 0.2, 0.2, mats.paint, 2.18, 0.44, side * (noseW / 2 - 0.12));
    fang.rotation.x = side * 0.5;
    car.add(fang);
  }
  car.add(box(0.05, 0.045, 0.9, mats.silver, 2.21, 0.35, 0));

  // rear: C-shaped tail lamp (top bar, verticals, inward hooks), skids
  const tailW = 2 * skin(RX_END, 1.0) - 0.06;
  car.add(box(0.03, 0.032, tailW, mats.tail, RX_END - 0.055, 1.08, 0));
  for (const side of [-1, 1]) {
    car.add(box(0.03, 0.42, 0.03, mats.tail, RX_END - 0.055, 0.87, side * (tailW / 2 - 0.015)));
    car.add(box(0.03, 0.03, 0.16, mats.tail, RX_END - 0.055, 0.67, side * (tailW / 2 - 0.08)));
    car.add(box(0.04, 0.07, 0.5, mats.silver, -2.255, 0.38, side * 0.42));
  }

  // twin spoilers at the end of the roof
  for (const side of [-1, 1]) {
    const sp = box(0.5, 0.045, 0.6, mats.gloss, -1.95, 1.33, side * 0.37);
    sp.rotation.z = -0.32;
    car.add(sp);
  }

  // mirrors, door shut lines, flush handles
  for (const side of [-1, 1]) {
    const mz = side * (skin(0.8, 1.12) + 0.1);
    car.add(box(0.14, 0.1, 0.2, mats.gloss, 0.8, 1.16, mz));
    car.add(box(0.08, 0.04, 0.1, mats.gloss, 0.84, 1.11, side * (skin(0.84, 1.1) + 0.03)));
    for (const x of [0.02, -1.02]) car.add(box(0.006, 0.5, 0.004, mats.seam, x, 0.86, side * (skin(x, 0.86) + 0.002)));
    for (const x of [0.3, -0.72]) car.add(box(0.16, 0.018, 0.006, mats.seam, x, 1.0, side * (skin(x, 1.0) + 0.002)));
  }

  // charge port, rear-left quarter
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.01), mats.port);
  port.position.set(-1.72, 0.99, skin(-1.72, 0.99) + 0.004);
  car.add(port);

  // wheels
  for (const x of [FRONT_X, REAR_X])
    for (const side of [-1, 1]) {
      const w = wheel(mats);
      w.position.set(x, WR, side * (BODY_W / 2 - 0.16));
      if (side < 0) w.rotation.y = Math.PI;
      car.add(w);
    }

  return { car, port: mats.port };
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
