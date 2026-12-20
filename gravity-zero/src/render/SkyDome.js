import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mvp = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = mvp.xyww;            // push to far plane
}`;

const FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform float uFlash;
uniform vec3  uZenith;
uniform vec3  uHorizon;
uniform vec3  uCityGlow;
uniform vec3  uMoonDir;
uniform float uCloud;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);

  // base sky
  vec3 col = mix(uHorizon, uZenith, smoothstep(-0.06, 0.65, h));
  // city light pooling on the horizon, strongest below the skyline
  float band = exp(-pow((h - 0.02) * 5.5, 2.0));
  col += uCityGlow * band * 0.55;
  // under-horizon haze (we are above the city, so this reads as depth)
  col = mix(col, uHorizon * 0.35, smoothstep(0.0, -0.45, h));

  // moon
  float md = dot(d, normalize(uMoonDir));
  float disc = smoothstep(0.99935, 0.99965, md);
  float halo = pow(max(md, 0.0), 220.0) * 0.55 + pow(max(md, 0.0), 12.0) * 0.08;
  // clouds occlude the moon partially
  vec2 cuv = vec2(atan(d.z, d.x) * 0.6, d.y * 2.2);
  float cl = fbm(cuv * 1.6 + vec2(uTime * 0.008, uTime * 0.002));
  float cl2 = fbm(cuv * 3.4 - vec2(uTime * 0.014, 0.0));
  float cloudMask = clamp((cl * 0.7 + cl2 * 0.5 - 0.55) * 2.2, 0.0, 1.0) * uCloud;
  cloudMask *= smoothstep(-0.05, 0.35, h);

  float moonVis = disc * (1.0 - cloudMask * 0.85);
  col += vec3(0.86, 0.92, 1.0) * moonVis * 2.4;
  col += vec3(0.55, 0.68, 1.0) * halo * (1.0 - cloudMask * 0.7);

  // clouds lit from below by the city
  vec3 cloudCol = mix(vec3(0.03, 0.05, 0.09), uCityGlow * 0.85, smoothstep(0.0, 0.5, cloudMask));
  cloudCol += uCityGlow * band * 1.4;
  col = mix(col, cloudCol, cloudMask * 0.82);

  // lightning
  col += vec3(0.55, 0.68, 1.0) * uFlash * (0.35 + cloudMask * 1.1);

  // faint star field, only high and clear
  float stars = step(0.9975, hash(floor(d.xz * 780.0))) * smoothstep(0.25, 0.8, h);
  col += vec3(0.7, 0.8, 1.0) * stars * (1.0 - cloudMask) * 0.9;

  gl_FragColor = vec4(col, 1.0);
}`;

export class SkyDome {
  constructor(scene) {
    this.uniforms = {
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uZenith: { value: new THREE.Color(0x01030a) },
      uHorizon: { value: new THREE.Color(0x0a1830) },
      uCityGlow: { value: new THREE.Color(0x1e6f96) },
      uMoonDir: { value: new THREE.Vector3(0.42, 0.30, -0.85).normalize() },
      uCloud: { value: 1.0 },
    };
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
        side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      })
    );
    this.mesh.scale.setScalar(4500);
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(dt, camera, flash) {
    this.uniforms.uTime.value += dt;
    if (flash !== undefined) this.uniforms.uFlash.value = flash;
    this.mesh.position.copy(camera.position);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.parent?.remove(this.mesh);
  }
}
