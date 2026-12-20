import * as THREE from 'three';

const DUST_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime;
uniform float uSize;
varying float vA;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.13 + aSeed * 6.28) * 0.42;
  p.y += sin(uTime * 0.09 + aSeed * 11.7) * 0.30;
  p.z += cos(uTime * 0.11 + aSeed * 4.13) * 0.38;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (1.0 - clamp((-mv.z) / 26.0, 0.0, 0.92)) * (0.6 + 0.8 * fract(aSeed * 7.0));
  gl_Position = projectionMatrix * mv;
  vA = smoothstep(26.0, 3.0, -mv.z) * (0.25 + 0.55 * fract(aSeed * 13.0));
}`;
const DUST_FRAG = /* glsl */`
precision mediump float;
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(d)) * vA;
  gl_FragColor = vec4(uColor, a * 0.55);
}`;

const STEAM_VERT = /* glsl */`
attribute float aPhase;
attribute float aSeed;
uniform float uTime;
uniform float uSize;
varying float vA;
void main(){
  float life = fract(uTime * 0.18 + aPhase);
  vec3 p = position;
  p.y += life * 2.6;
  p.x += sin(life * 6.0 + aSeed * 9.0) * 0.35 * life;
  p.z += cos(life * 5.0 + aSeed * 3.0) * 0.35 * life;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.35 + life * 2.2) * (18.0 / max(-mv.z, 1.0));
  gl_Position = projectionMatrix * mv;
  vA = sin(life * 3.1415) * 0.55;
}`;

const SPIKE_FRAG = /* glsl */`
precision mediump float;
uniform vec3 uColor; uniform float uOpacity;
void main(){ gl_FragColor = vec4(uColor, uOpacity); }`;

export class FX {
  constructor({ scene, settings, vents = [], roomBounds }) {
    this.settings = settings;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;

    // ── dust
    const dustCount = Math.round(2600 * (settings.get('particles') ?? 1));
    const dp = new Float32Array(dustCount * 3);
    const ds = new Float32Array(dustCount);
    const B = roomBounds || { x0: -20, x1: 18, z0: -78, z1: 8, y: 5 };
    for (let i = 0; i < dustCount; i++) {
      dp[i * 3] = B.x0 + Math.random() * (B.x1 - B.x0);
      dp[i * 3 + 1] = Math.random() * B.y;
      dp[i * 3 + 2] = B.z0 + Math.random() * (B.z1 - B.z0);
      ds[i] = Math.random();
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dg.setAttribute('aSeed', new THREE.BufferAttribute(ds, 1));
    this.dustU = { uTime: { value: 0 }, uSize: { value: 2.6 }, uColor: { value: new THREE.Color(0xbfe0f0) } };
    this.dust = new THREE.Points(dg, new THREE.ShaderMaterial({
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: this.dustU,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.dust.frustumCulled = false;
    this.group.add(this.dust);

    // ── steam vents
    const puffCount = Math.max(40, Math.round(vents.length * 26 * (settings.get('particles') ?? 1)));
    const sp = new Float32Array(puffCount * 3);
    const ph = new Float32Array(puffCount);
    const sd = new Float32Array(puffCount);
    for (let i = 0; i < puffCount; i++) {
      const v = vents[i % Math.max(1, vents.length)] || [0, 0, 0];
      sp[i * 3] = v[0] + (Math.random() - 0.5) * 0.5;
      sp[i * 3 + 1] = v[1];
      sp[i * 3 + 2] = v[2] + (Math.random() - 0.5) * 0.5;
      ph[i] = Math.random();
      sd[i] = Math.random();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    sg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    this.steamU = { uTime: { value: 0 }, uSize: { value: 46 }, uColor: { value: new THREE.Color(0x9fc7d8) } };
    this.steam = new THREE.Points(sg, new THREE.ShaderMaterial({
      vertexShader: STEAM_VERT, fragmentShader: /* glsl */`
        precision mediump float; uniform vec3 uColor; varying float vA;
        void main(){ vec2 d=gl_PointCoord-0.5; float a=smoothstep(0.5,0.0,length(d))*vA;
        gl_FragColor=vec4(uColor, a*0.22); }`,
      uniforms: this.steamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.steam.frustumCulled = false;
    this.group.add(this.steam);

    // ── sparks (fixed pool, activated in bursts)
    this.sparkCount = 90;
    const spos = new Float32Array(this.sparkCount * 7 * 2 * 3);
    const sg2 = new THREE.BufferGeometry();
    sg2.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    this.sparkU = { uColor: { value: new THREE.Color(0xffd08a) }, uOpacity: { value: 1 } };
    this.sparks = new THREE.LineSegments(sg2, new THREE.ShaderMaterial({
      vertexShader: /* glsl */`void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: SPIKE_FRAG, uniforms: this.sparkU, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;
    this.group.add(this.sparks);
    this.sparkParts = [];

    // ── water leak jets (enabled by the horror event)
    this.leak = null;
  }

  burst(pos, count = 18) {
    const N = Math.min(count, this.sparkCount);
    const arr = this.sparks.geometry.attributes.position.array;
    this.sparkParts.length = 0;
    for (let i = 0; i < N; i++) {
      this.sparkParts.push({
        p: new THREE.Vector3(pos.x, pos.y, pos.z),
        v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4.6 + 0.6, (Math.random() - 0.5) * 4),
        life: 0.5 + Math.random() * 0.7,
      });
    }
    this.sparks.visible = true;
    this._sparkArr = arr;
  }

  enableLeak(points) {
    const n = points.length * 40;
    const pos = new Float32Array(n * 2 * 3);
    const phase = new Float32Array(n * 2);
    const len = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = points[i % points.length];
      for (let k = 0; k < 2; k++) {
        pos[(i * 2 + k) * 3] = p[0];
        pos[(i * 2 + k) * 3 + 1] = p[1];
        pos[(i * 2 + k) * 3 + 2] = p[2];
        phase[i * 2 + k] = Math.random();
        len[i * 2 + k] = k;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aLen', new THREE.BufferAttribute(len, 1));
    this.leakU = {
      uTime: { value: 0 }, uColor: { value: new THREE.Color(0x9fdcff) }, uOpacity: { value: 0 },
    };
    this.leak = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: this.leakU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aPhase; attribute float aLen;
        uniform float uTime; varying float vA;
        void main(){
          float t = fract(uTime * 0.9 + aPhase);
          vec3 p = position;
          p.y -= t * 2.2;
          p.y += aLen * 0.35;
          p.x += aLen * 0.06;
          vA = (1.0 - t) * 0.9;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        precision mediump float; uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){ gl_FragColor = vec4(uColor, vA * uOpacity); }`,
    }));
    this.leak.frustumCulled = false;
    this.group.add(this.leak);
  }

  setLeakOpacity(v) { if (this.leakU) this.leakU.uOpacity.value = v; }

  update(dt, camera) {
    this.time += dt;
    this.dustU.uTime.value = this.time;
    this.steamU.uTime.value = this.time;
    if (this.leakU) this.leakU.uTime.value = this.time;

    if (this.sparkParts.length) {
      const arr = this._sparkArr;
      for (let i = 0; i < this.sparkParts.length; i++) {
        const s = this.sparkParts[i];
        s.life -= dt;
        s.v.y -= 9.5 * dt;
        s.p.addScaledVector(s.v, dt);
        const k = i * 6;
        arr[k] = s.p.x; arr[k + 1] = s.p.y; arr[k + 2] = s.p.z;
        arr[k + 3] = s.p.x - s.v.x * 0.02; arr[k + 4] = s.p.y - s.v.y * 0.02; arr[k + 5] = s.p.z - s.v.z * 0.02;
      }
      this.sparks.geometry.attributes.position.needsUpdate = true;
      this.sparkParts = this.sparkParts.filter((s) => s.life > 0);
      if (!this.sparkParts.length) this.sparks.visible = false;
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.dust.geometry.dispose(); this.dust.material.dispose();
    this.steam.geometry.dispose(); this.steam.material.dispose();
  }
}

/** Rain-on-lens overlay: a camera-locked plane, fake refraction via additive specks. */
export function makeLensDroplets() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const r = 1 + Math.random() * 7;
    const grd = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    grd.addColorStop(0, 'rgba(210,240,255,0.5)');
    grd.addColorStop(0.7, 'rgba(120,190,230,0.18)');
    grd.addColorStop(1, 'rgba(90,170,220,0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(x, y, r, r * (1 + Math.random() * 0.7), 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.MeshBasicMaterial({
    map: t, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 999;
  mesh.position.z = -0.1;
  return mesh;
}
