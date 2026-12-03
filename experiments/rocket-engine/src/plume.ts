import * as THREE from 'three';

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPower;
  uniform float uDiamonds;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    float s = 1.0 - vUv.y;                       // 0 at nozzle exit, 1 at tail
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float body = pow(facing, uPower);            // bright along the axis, soft at the edges
    float fade = smoothstep(1.0, 0.15, s) * smoothstep(0.0, 0.04, s);
    float diamonds = mix(1.0, 0.55 + 0.45 * pow(0.5 + 0.5 * cos(s * 17.0 + 0.6), 3.0), uDiamonds);
    float turb = noise(vec2(vUv.x * 10.0, s * 7.0 - uTime * 9.0));
    float flicker = 0.75 + 0.25 * turb;
    float a = body * fade * diamonds * flicker * uIntensity;
    vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.9, s));
    gl_FragColor = vec4(col * a, a);
  }
`;

function layer(
  rTop: number,
  rBottom: number,
  length: number,
  colorA: number,
  colorB: number,
  power: number,
  diamonds: number,
) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, length, 64, 1, true);
  geo.translate(0, -length / 2, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uPower: { value: power },
      uDiamonds: { value: diamonds },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

/** Methalox-style exhaust: pale blue-violet core with shock diamonds, warm outer sheath. */
export function createPlume(exitRadius: number) {
  const group = new THREE.Group();
  const outer = layer(exitRadius * 0.97, exitRadius * 1.45, 11, 0x4456d8, 0xb8542a, 1.8, 0.2);
  const core = layer(exitRadius * 0.62, exitRadius * 0.12, 7, 0xdcd6ff, 0x7f8cff, 3.0, 1.0);
  group.add(outer, core);
  group.renderOrder = 2;
  const layers = [
    { mesh: outer, gain: 0.9 },
    { mesh: core, gain: 1.9 },
  ];

  return {
    group,
    update(time: number, level: number) {
      group.visible = level > 0.001;
      group.scale.set(1, 0.35 + 0.65 * level, 1);
      for (const { mesh, gain } of layers) {
        const u = (mesh.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = time;
        u.uIntensity.value = level * gain * (0.92 + 0.08 * Math.sin(time * 61.0));
      }
    },
  };
}
