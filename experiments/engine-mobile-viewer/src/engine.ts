import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';

/**
 * Procedural rocket engine modelled after the reference photo:
 * 3D-printed black body, silver machined parts, side-mounted turbopump.
 * Units: roughly 1 unit ≈ 20 cm, engine stands ~9.5 units tall on y=0.
 */

export interface EnginePart {
  name: string;
  group: THREE.Group;
  /** Offset applied when the engine is fully exploded. */
  explode: THREE.Vector3;
}

export interface Engine {
  root: THREE.Group;
  parts: EnginePart[];
  nozzle: THREE.Group;
  nozzleInner: THREE.MeshStandardMaterial;
  bellExitRadius: number;
}

type RY = [r: number, y: number];

// ---------------------------------------------------------------- materials

function grainTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 60;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // faint horizontal print layers
  ctx.globalAlpha = 0.18;
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 ? '#000' : '#fff';
    ctx.fillRect(0, y, size, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 6);
  return t;
}

function makeMaterials() {
  const grain = grainTexture();
  return {
    black: new THREE.MeshPhysicalMaterial({
      color: 0x1b1b1d,
      roughness: 0.62,
      metalness: 0.3,
      bumpMap: grain,
      bumpScale: 0.6,
      clearcoat: 0.08,
      clearcoatRoughness: 0.6,
    }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b2b2f, roughness: 0.38, metalness: 0.75 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xc4c6ca, roughness: 0.4, metalness: 1 }),
    brushed: new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.42, metalness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.55, metalness: 0.15 }),
    recess: new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.9, metalness: 0.1 }),
  };
}
type Mats = ReturnType<typeof makeMaterials>;

// ---------------------------------------------------------------- helpers

const SEG = 96;

function shadowed<T extends THREE.Mesh | THREE.InstancedMesh>(m: T): T {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function lathe(points: RY[], mat: THREE.Material, segments = SEG) {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  return shadowed(new THREE.Mesh(new THREE.LatheGeometry(pts, segments), mat));
}

/** Smooth profile through control points, sampled densely. */
function smoothProfile(points: RY[], samples = 48): RY[] {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return curve.getPoints(samples).map((p) => [p.x, p.y]);
}

function cyl(r: number, y0: number, y1: number, mat: THREE.Material, radialSegments = SEG, rTop = r) {
  const m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, y1 - y0, radialSegments), mat));
  m.position.y = (y0 + y1) / 2;
  return m;
}

function torus(R: number, tube: number, y: number, mat: THREE.Material) {
  const m = shadowed(new THREE.Mesh(new THREE.TorusGeometry(R, tube, 24, SEG), mat));
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
}

function pipe(points: [number, number, number][], radius: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return shadowed(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 20, false), mat));
}

/** Ring of bolts standing upright on a horizontal flange. */
function boltRing(count: number, radius: number, y: number, mat: THREE.Material, r = 0.035, h = 0.12) {
  const geo = new THREE.CylinderGeometry(r, r, h, 6);
  const mesh = shadowed(new THREE.InstancedMesh(geo, mat, count));
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * radius, y + h / 2, Math.sin(a) * radius);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/** Flat circular flange facing +Z (rotate the returned group to aim it), with a bolt circle. */
function faceFlange(radius: number, depth: number, bolts: number, faceMat: THREE.Material, boltMat: THREE.Material) {
  const g = new THREE.Group();
  const disc = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 48), faceMat));
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const hub = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.5, depth * 1.6, 32), faceMat));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  const boltGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.07, 6);
  const inst = shadowed(new THREE.InstancedMesh(boltGeo, boltMat, bolts));
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const m = new THREE.Matrix4();
  for (let i = 0; i < bolts; i++) {
    const a = (i / bolts) * Math.PI * 2;
    m.compose(
      new THREE.Vector3(Math.cos(a) * radius * 0.78, Math.sin(a) * radius * 0.78, depth / 2 + 0.03),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    inst.setMatrixAt(i, m);
  }
  g.add(inst);
  return g;
}

function part(name: string, explode: [number, number, number], ...children: THREE.Object3D[]): EnginePart {
  const group = new THREE.Group();
  group.name = name;
  group.add(...children);
  return { name, group, explode: new THREE.Vector3(...explode) };
}

// ---------------------------------------------------------------- parts

const BELL: RY[] = [
  [2.0, 0],
  [1.985, 0.5],
  [1.93, 1.2],
  [1.8, 2.0],
  [1.6, 2.8],
  [1.35, 3.55],
  [1.1, 4.1],
  [0.92, 4.42],
];
const WALL = 0.05;

function numberDecal(target: THREE.Mesh, profile: RY[]): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f2f2';
  ctx.font = 'bold 330px "Courier New", Courier, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', 128, 205);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const y = 2.55;
  const i = profile.findIndex(([, py]) => py >= y);
  const [r1, y1] = profile[i - 1];
  const [r2, y2] = profile[i];
  const r = r1 + ((y - y1) / (y2 - y1)) * (r2 - r1);
  const slope = (r1 - r2) / (y2 - y1); // radius shrink per unit height
  const theta = 0.42; // toward +x from camera-front
  const normal = new THREE.Vector3(Math.sin(theta), slope, Math.cos(theta)).normalize();
  const pos = new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r);

  const helper = new THREE.Object3D();
  helper.position.copy(pos);
  helper.lookAt(pos.clone().add(normal));
  target.updateMatrixWorld(true);
  const geo = new DecalGeometry(target, pos, helper.rotation, new THREE.Vector3(0.36, 0.54, 0.3));
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function buildNozzle(M: Mats) {
  const outerProfile = smoothProfile(BELL, 64);
  const outer = lathe(outerProfile, M.black, 128);

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x121214,
    roughness: 0.7,
    metalness: 0.4,
    side: THREE.BackSide,
    emissive: new THREE.Color(0xff6a2a),
    emissiveIntensity: 0,
  });
  const inner = lathe(
    outerProfile.map(([r, y]) => [r - WALL, y]),
    innerMat,
    128,
  );
  const lip = shadowed(new THREE.Mesh(new THREE.RingGeometry(BELL[0][0] - WALL, BELL[0][0], 128), M.black));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.001;

  // Fabrication seam running up the front of the bell
  const seamTheta = 0.05;
  const seam = pipe(
    outerProfile
      .filter((_, i) => i % 2 === 0)
      .map(([r, y]) => [Math.sin(seamTheta) * (r + 0.002), y, Math.cos(seamTheta) * (r + 0.002)]),
    0.007,
    M.darkMetal,
  );

  const decal = numberDecal(outer, outerProfile);

  // Manifold ring where the bell meets the chamber
  const manifold = torus(0.98, 0.11, 4.43, M.black);

  return { group: [outer, inner, lip, seam, decal, manifold], innerMat };
}

function buildChamber(M: Mats) {
  const body = lathe(
    smoothProfile(
      [
        [0.92, 4.42],
        [0.78, 4.58],
        [0.62, 4.82],
        [0.55, 5.02],
        [0.5, 5.2],
        [0.46, 5.38],
        [0.56, 5.56],
        [0.68, 5.72],
        [0.72, 5.86],
        [0.64, 5.96],
        [0.74, 6.06],
        [0.82, 6.2],
        [0.78, 6.32],
        [0.88, 6.42],
        [0.92, 6.5],
      ],
      80,
    ),
    M.black,
  );
  const throatRing = torus(0.6, 0.13, 5.06, M.black);

  // Wide injector-head flange with machined reliefs
  const flange = cyl(1.12, 6.48, 6.9, M.black, 96);
  const flangeLip = torus(1.1, 0.03, 6.9, M.black);
  const reliefs = new THREE.Group();
  for (const [a, w] of [
    [-0.55, 0.42],
    [-0.12, 0.3],
    [0.25, 0.36],
    [2.6, 0.5],
    [3.6, 0.4],
  ] as const) {
    const box = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.06), M.darkMetal));
    box.position.set(Math.sin(a) * 1.13, 6.6 + (a > 0 ? 0.12 : 0), Math.cos(a) * 1.13);
    box.rotation.y = a;
    reliefs.add(box);
    const box2 = box.clone();
    box2.position.y -= 0.13;
    box2.scale.x = 0.7;
    reliefs.add(box2);
  }
  return [body, throatRing, flange, flangeLip, reliefs];
}

function buildGearAndCone(M: Mats) {
  const ring = cyl(0.97, 6.9, 7.1, M.silver, 96);
  const teethCount = 72;
  const teeth = shadowed(new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.18, 0.07), M.silver, teethCount));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < teethCount; i++) {
    const a = (i / teethCount) * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m.compose(new THREE.Vector3(Math.cos(a) * 1.0, 7.0, Math.sin(a) * 1.0), q, new THREE.Vector3(1, 1, 1));
    teeth.setMatrixAt(i, m);
  }
  const cone = lathe(
    [
      [0.94, 7.1],
      [0.88, 7.18],
      [0.76, 7.36],
      [0.64, 7.52],
      [0.6, 7.62],
    ],
    M.silver,
  );
  // small machined windows on the cone
  const windows = new THREE.Group();
  for (const a of [-0.2, 0.9, 2.4]) {
    const w = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.08, 4, 12), M.brushed));
    w.position.set(Math.sin(a) * 0.8, 7.32, Math.cos(a) * 0.8);
    w.rotation.set(-0.6 * Math.cos(a), 0, 0.6 * Math.sin(a));
    windows.add(w);
  }
  return [ring, teeth, cone, windows];
}

function buildPowerhead(M: Mats) {
  const block = lathe(
    [
      [0.6, 7.62],
      [0.66, 7.72],
      [0.68, 8.0],
      [0.64, 8.1],
      [0.66, 8.2],
      [0.62, 8.26],
    ],
    M.black,
  );
  const band = cyl(0.69, 8.0, 8.08, M.white);

  const ports = new THREE.Group();
  for (const a of [-0.25, 0.35, -1.6, 1.7]) {
    const port = new THREE.Group();
    const boss = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.14, 32), M.black));
    boss.rotation.x = Math.PI / 2;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 24), M.recess);
    hole.rotation.x = Math.PI / 2;
    hole.position.z = 0.01;
    port.add(boss, hole);
    port.position.set(Math.sin(a) * 0.66, 7.86, Math.cos(a) * 0.66);
    port.rotation.y = a;
    ports.add(port);
  }

  const topFlange = cyl(0.9, 8.26, 8.46, M.black, 8);
  topFlange.rotation.y = Math.PI / 8;
  const bolts = boltRing(20, 0.78, 8.46, M.black, 0.04, 0.16);
  return [block, band, ports, topFlange, bolts];
}

function buildTopCollar(M: Mats) {
  const base = cyl(0.5, 8.46, 8.6, M.black);
  const collar = cyl(0.47, 8.6, 9.02, M.white);
  const grooves = [8.72, 8.88].map((y) => torus(0.47, 0.012, y, M.brushed));
  const tube = lathe(
    [
      [0.3, 9.36],
      [0.44, 9.36],
      [0.45, 9.32],
      [0.45, 9.02],
      [0.0, 9.02],
    ],
    M.black,
  );
  // inner bore so the top reads as an open pipe
  const bore = lathe(
    [
      [0.3, 9.36],
      [0.3, 9.1],
      [0.0, 9.1],
    ],
    M.recess,
  );
  return [base, collar, ...grooves, tube, bore];
}

function buildTurbopump(M: Mats) {
  const X = 1.28;
  const Z = 0.12;
  const pump = new THREE.Group();
  pump.position.set(X, 0, Z);

  pump.add(
    lathe(
      smoothProfile([
        [0.01, 5.5],
        [0.3, 5.56],
        [0.42, 5.72],
        [0.45, 6.0],
        [0.38, 6.3],
        [0.46, 6.62],
        [0.47, 7.3],
        [0.43, 7.5],
        [0.01, 7.52],
      ]),
      M.black,
    ),
    cyl(0.52, 7.5, 7.62, M.black),
    boltRing(14, 0.47, 7.62, M.black, 0.035, 0.12),
    cyl(0.26, 7.62, 7.96, M.black),
    cyl(0.32, 7.9, 8.0, M.black),
  );

  // Side volute with bolt circle facing outward
  const volute = faceFlange(0.3, 0.16, 12, M.black, M.silver);
  volute.position.set(0.45, 7.18, 0.15);
  volute.rotation.y = Math.PI / 2 - 0.2;
  pump.add(volute);
  const voluteBody = torus(0.22, 0.1, 0, M.black);
  voluteBody.rotation.set(0, Math.PI / 2 - 0.2, 0);
  voluteBody.position.set(0.36, 7.18, 0.13);
  pump.add(voluteBody);

  // Silver valve flange facing the viewer
  const valve = faceFlange(0.22, 0.12, 10, M.silver, M.brushed);
  valve.position.set(-0.32, 7.14, 0.5);
  valve.rotation.y = 0.25;
  pump.add(valve);

  // Valve/actuator blocks (silver cluster between chamber and pump)
  const blocks: [number, number, number, number, number, number][] = [
    [-0.62, 7.22, 0.45, 0.2, 0.22, 0.18],
    [-0.62, 7.0, 0.5, 0.18, 0.16, 0.14],
    [-0.42, 7.4, 0.42, 0.14, 0.12, 0.14],
    [-0.78, 7.38, 0.36, 0.12, 0.14, 0.12],
  ];
  for (const [x, y, z, w, h, d] of blocks) {
    const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.brushed));
    b.position.set(x, y, z);
    b.rotation.y = 0.3;
    pump.add(b);
  }

  const world = (p: [number, number, number]): [number, number, number] => [p[0] - X, p[1], p[2] - Z];

  // Silver hot-gas line from powerhead over to the pump
  pump.add(
    pipe(
      [
        [0.62, 8.06, 0.2],
        [0.85, 8.12, 0.22],
        [1.02, 8.04, 0.28],
        [1.06, 7.8, 0.34],
        [1.0, 7.5, 0.42],
      ].map((p) => world(p as [number, number, number])),
      0.065,
      M.silver,
    ),
  );

  // Large discharge pipe sweeping down to the nozzle manifold
  pump.add(
    pipe(
      [
        [1.86, 7.05, 0.3],
        [2.0, 6.5, 0.4],
        [1.9, 5.8, 0.5],
        [1.55, 5.1, 0.58],
        [1.15, 4.72, 0.6],
        [0.92, 4.5, 0.5],
      ].map((p) => world(p as [number, number, number])),
      0.105,
      M.black,
    ),
  );

  // Thin feed lines
  pump.add(
    pipe(
      [
        [1.05, 5.62, 0.42],
        [0.98, 5.1, 0.5],
        [0.85, 4.7, 0.55],
        [0.78, 4.5, 0.48],
      ].map((p) => world(p as [number, number, number])),
      0.04,
      M.black,
    ),
    pipe(
      [
        [1.45, 5.6, -0.1],
        [1.3, 5.0, 0.0],
        [1.05, 4.62, 0.1],
        [0.95, 4.46, 0.05],
      ].map((p) => world(p as [number, number, number])),
      0.045,
      M.black,
    ),
  );
  return pump;
}

// ---------------------------------------------------------------- assembly

export function buildEngine(): Engine {
  const M = makeMaterials();
  const nozzleBits = buildNozzle(M);

  const parts: EnginePart[] = [
    part('nozzle', [0, -2.6, 0], ...nozzleBits.group),
    part('chamber', [0, 0, 0], ...buildChamber(M)),
    part('gear', [0, 0.9, 0], ...buildGearAndCone(M)),
    part('powerhead', [0, 1.9, 0], ...buildPowerhead(M)),
    part('collar', [0, 3.0, 0], ...buildTopCollar(M)),
    part('turbopump', [2.0, 0.5, 0.6], buildTurbopump(M)),
  ];

  const root = new THREE.Group();
  for (const p of parts) root.add(p.group);

  return {
    root,
    parts,
    nozzle: parts[0].group,
    nozzleInner: nozzleBits.innerMat,
    bellExitRadius: BELL[0][0],
  };
}
