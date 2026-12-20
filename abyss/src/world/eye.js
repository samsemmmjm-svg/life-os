import * as THREE from 'three';

/**
 * THE THING OUTSIDE THE GLASS.
 *
 * One shader draws sclera + bloodshot veins + iris fibres + a pupil that
 * dilates and follows the player. The pupil is offset in the tangent plane,
 * so tracking is a uniform update — no geometry, no CPU cost.
 */

const EYE_VERT = /* glsl */`
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vPos = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const EYE_FRAG = /* glsl */`
precision highp float;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vWorld;

uniform float uTime;
uniform float uOpacity;
uniform float uDilate;
uniform float uIrisR;
uniform vec2  uPupil;
uniform vec3  uLightDir;
uniform vec3  uIrisCore;
uniform vec3  uIrisEdge;
uniform float uGlow;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.55;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

void main() {
  vec3 n = normalize(vPos);

  // pupil offset in the tangent plane (how it looks at you)
  vec3 tangent = normalize(vec3(1.0, 0.0, 0.0));
  vec3 bitan   = normalize(vec3(0.0, 1.0, 0.0));
  vec3 look = normalize(n - (tangent * uPupil.x + bitan * uPupil.y) * 0.42);
  float d = clamp(dot(look, vec3(0.0, 0.0, 1.0)), -1.0, 1.0);
  float r = acos(d);                       // 0 at the optical axis
  float ang = atan(n.y, n.x);

  float irisR = uIrisR;
  float pupilR = 0.16 * uDilate;

  // ── sclera: wet, bloodshot, faintly translucent
  float flesh = fbm(vec2(ang * 2.2, r * 7.0) + uTime * 0.015);
  vec3 sclera = mix(vec3(0.42, 0.40, 0.36), vec3(0.70, 0.68, 0.62), flesh);
  float veinPat = fbm(vec2(ang * 5.5, r * 13.0) + 4.2);
  float veins = smoothstep(0.58, 0.86, veinPat) * smoothstep(irisR * 0.95, irisR * 1.5, r);
  sclera = mix(sclera, vec3(0.34, 0.045, 0.055), veins * 0.85);
  float cap = smoothstep(2.6, 1.2, r);     // fades into the dark at the rim
  sclera *= mix(0.12, 1.0, cap);

  // ── iris: radial fibres + concentric rings + inner fire
  float fibre = fbm(vec2(ang * 26.0, r * 5.0 + uTime * 0.03));
  float rings = 0.5 + 0.5 * sin(r * 118.0 + fibre * 6.0);
  float t = clamp(r / irisR, 0.0, 1.0);
  vec3 iris = mix(uIrisCore, uIrisEdge, pow(t, 0.65));
  iris *= 0.55 + 0.75 * fibre;
  iris += uIrisEdge * rings * 0.18;
  iris *= 1.0 + uGlow * 0.6 * (1.0 - t);
  float irisMask = smoothstep(irisR, irisR - 0.035, r);

  // ── pupil: absolute void with a soft wet rim
  float pupilMask = smoothstep(pupilR, pupilR - 0.012, r);
  vec3 pupilCol = vec3(0.004, 0.004, 0.006);

  vec3 col = mix(sclera, iris, irisMask);
  col = mix(col, pupilCol, pupilMask);

  // wet specular
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 H = normalize(V + normalize(uLightDir));
  float spec = pow(max(dot(normalize(vNormalW), H), 0.0), 90.0);
  col += vec3(0.75, 0.86, 0.95) * spec * 1.7;

  // rim glow where the eye meets the black water
  float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.6);
  col += vec3(0.10, 0.26, 0.34) * fres * 0.8;

  gl_FragColor = vec4(col, uOpacity);
}`;

const MASS_FRAG = /* glsl */`
precision highp float;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vWorld;
uniform float uTime;
uniform float uOpacity;

float hash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.1; a*=0.5; } return v; }

void main(){
  vec3 n = normalize(vPos);
  float ang = atan(n.z, n.x);
  float bands = fbm(vec2(ang * 3.0, n.y * 6.0 + uTime * 0.02));
  vec3 base = mix(vec3(0.008, 0.016, 0.024), vec3(0.030, 0.062, 0.075), bands);
  // faint bioluminescent veins
  float vine = smoothstep(0.72, 0.95, fbm(vec2(ang * 7.0, n.y * 9.0) + 2.0));
  base += vec3(0.05, 0.22, 0.26) * vine * 0.5;
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 3.0);
  base += vec3(0.04, 0.12, 0.16) * fres;
  gl_FragColor = vec4(base, uOpacity);
}`;

const VERT_MASS = EYE_VERT;

export class Eye {
  constructor({ scene, anchor, lightDir = new THREE.Vector3(1, 0.4, 0.2).normalize() }) {
    this.group = new THREE.Group();
    this.group.position.copy(anchor);
    this.group.rotation.y = Math.PI / 2;      // sphere +Z faces the station (+X)
    this.group.visible = false;
    scene.add(this.group);

    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uDilate: { value: 1.0 },
      uIrisR: { value: 0.62 },
      uPupil: { value: new THREE.Vector2(0, 0) },
      uLightDir: { value: lightDir.clone() },
      uIrisCore: { value: new THREE.Color(0xffd27a) },
      uIrisEdge: { value: new THREE.Color(0x2fd0b0) },
      uGlow: { value: 0.6 },
    };
    this.massUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };

    this.eye = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 72, 54),
      new THREE.ShaderMaterial({
        vertexShader: EYE_VERT, fragmentShader: EYE_FRAG, uniforms: this.uniforms,
        transparent: true, depthWrite: true, fog: true,
      })
    );
    this.group.add(this.eye);

    this.mass = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 40, 30),
      new THREE.ShaderMaterial({
        vertexShader: VERT_MASS, fragmentShader: MASS_FRAG, uniforms: this.massUniforms,
        transparent: true, depthWrite: false, fog: true,
      })
    );
    this.mass.position.z = -2.1;
    this.group.add(this.mass);

    // pressure haze in front of the eye, so it reads as *behind* water
    this.haze = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 16),
      new THREE.MeshBasicMaterial({
        color: 0x0a2230, transparent: true, opacity: 0.32, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      })
    );
    this.haze.position.set(anchor.x + 6.4, anchor.y, anchor.z);
    this.haze.rotation.y = Math.PI / 2;
    this.haze.visible = false;
    scene.add(this.haze);

    this.anchor = anchor.clone();
    this.opacity = 0;
    this.targetOpacity = 0;
    this.scale = 1;
    this.targetScale = 1;
    this.track = new THREE.Vector2();
    this.strikeT = 0;
  }

  setVisible(v) {
    this.group.visible = v;
    this.haze.visible = v;
  }

  /** phase: 'idle' | 'appear' | 'watch' | 'retreat' | 'strike' | 'gone' */
  update(dt, phase, playerPos) {
    const u = this.uniforms;
    u.uTime.value += dt;
    this.massUniforms.uTime.value = u.uTime.value;

    let targetOp = 0, targetScale = 1, dilate = 1.0;
    switch (phase) {
      case 'appear': targetOp = 1; targetScale = 1; break;
      case 'watch': targetOp = 1; targetScale = 1.02; dilate = 0.72 + Math.sin(u.uTime.value * 0.7) * 0.12; break;
      case 'retreat': targetOp = 0; targetScale = 0.86; break;
      case 'strike':
        targetOp = 1; targetScale = 2.15; dilate = 0.3;
        break;
      case 'gone': targetOp = 0; targetScale = 1; break;
      default: targetOp = 0;
    }
    this.setVisible(phase !== 'idle' && phase !== 'gone');

    this.opacity += (targetOp - this.opacity) * Math.min(1, dt * (phase === 'strike' ? 8 : 1.6));
    this.scale += (targetScale - this.scale) * Math.min(1, dt * (phase === 'strike' ? 9 : 1.1));

    u.uOpacity.value = this.opacity;
    this.massUniforms.uOpacity.value = this.opacity * 0.9;
    u.uDilate.value += (dilate - u.uDilate.value) * Math.min(1, dt * 2.5);
    u.uGlow.value = 0.45 + Math.sin(u.uTime.value * 1.4) * 0.12;

    // ── pupil tracking: project the player into the eye's tangent plane
    if (playerPos) {
      const local = this.group.worldToLocal(playerPos.clone());
      const yaw = Math.atan2(local.x, local.z);       // horizontal offset
      const pitch = Math.atan2(local.y, local.z);     // vertical offset
      const k = 1.9;
      const tx = Math.max(-0.55, Math.min(0.55, Math.sin(yaw) * k * 0.5));
      const ty = Math.max(-0.45, Math.min(0.45, Math.sin(pitch) * k * 0.5));
      this.track.x += (tx - this.track.x) * Math.min(1, dt * 2.2);
      this.track.y += (ty - this.track.y) * Math.min(1, dt * 2.2);
      u.uPupil.value.set(this.track.x, this.track.y);
    }

    this.group.scale.setScalar(this.scale);
    this.haze.material.opacity = this.opacity * 0.3;
    this.eye.visible = this.opacity > 0.01;
    this.mass.visible = this.opacity > 0.01;
  }

  dispose() {
    this.eye.geometry.dispose(); this.eye.material.dispose();
    this.mass.geometry.dispose(); this.mass.material.dispose();
    this.haze.geometry.dispose(); this.haze.material.dispose();
    this.group.parent?.remove(this.group);
  }
}
