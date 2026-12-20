import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupEnvironment(renderer, scene, settings) {
  scene.fog = new THREE.FogExp2(0x04121a, settings.get('fog') ?? 0.032);
  scene.background = new THREE.Color(0x02080c);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new RoomEnvironment();
  const rt = pmrem.fromScene(env, 0.04);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.42;
  env.dispose?.();
  pmrem.dispose();
  return { envMap: rt.texture, dispose: () => rt.dispose() };
}

const OCEAN_VERT = /* glsl */`
varying vec3 vWorld;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const OCEAN_FRAG = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec2 vUv;
uniform float uTime;
uniform vec3  uDeep;
uniform vec3  uShallow;
uniform float uOpacity;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
void main(){
  // vertical falloff + slow volumetric banding + faint light shafts
  float depth = clamp((vWorld.y + 24.0) / 40.0, 0.0, 1.0);
  float band = noise(vec2(vWorld.x * 0.06 + uTime * 0.02, vWorld.y * 0.12 - uTime * 0.035));
  float shaft = pow(noise(vec2(vWorld.z * 0.12, vWorld.y * 0.05 + uTime * 0.01)), 3.0);
  vec3 col = mix(uDeep, uShallow, depth * 0.65 + band * 0.16);
  col += uShallow * shaft * 0.35;
  float a = uOpacity * (0.55 + band * 0.45);
  gl_FragColor = vec4(col, a);
}`;

/** The water volume + the black beyond, seen through the observation glass. */
export function buildOcean(scene, { eyeAnchor, settings }) {
  const g = new THREE.Group();

  const deep = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG,
    uniforms: {
      uTime: { value: 0 }, uOpacity: { value: 0.92 },
      uDeep: { value: new THREE.Color(0x000a10) },
      uShallow: { value: new THREE.Color(0x0a3d4c) },
    },
    transparent: true, depthWrite: false, side: THREE.BackSide,
  });
  // big box around the outside of the tunnel (west of the glass)
  const box = new THREE.Mesh(new THREE.BoxGeometry(60, 46, 90), deep);
  box.position.set(-34, 12, -38);
  g.add(box);

  // suspended marine snow outside
  const N = Math.round(1400 * (settings.get('particles') ?? 1));
  const p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    p[i * 3] = -46 + Math.random() * 40;
    p[i * 3 + 1] = Math.random() * 26 - 2;
    p[i * 3 + 2] = -62 + Math.random() * 52;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const motes = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.09, color: 0x9fd8e8, transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  motes.frustumCulled = false;
  g.add(motes);

  scene.add(g);
  return { group: g, material: deep, motes, update: (dt) => { deep.uniforms.uTime.value += dt; } };
}
