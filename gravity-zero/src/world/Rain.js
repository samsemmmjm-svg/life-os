import * as THREE from 'three';

const VERT = /* glsl */`
attribute float aSpeed;
attribute float aEnd;
uniform float uTime;
uniform vec3 uCam;
uniform float uHeight;
uniform float uHalf;
uniform vec2 uWind;
varying float vFade;
varying float vEnd;

void main() {
  vec3 p = position;
  // fall + wrap inside a box that travels with the camera
  float fall = mod(p.y - uTime * aSpeed, uHeight);
  p.y = fall;
  p.x += fall * uWind.x + uTime * uWind.x * 2.0;
  p.z += fall * uWind.y;
  // wrap horizontally around the camera
  p.x = mod(p.x + uHalf, uHalf * 2.0) - uHalf;
  p.z = mod(p.z + uHalf, uHalf * 2.0) - uHalf;

  vec3 world = vec3(p.x + uCam.x, p.y + uCam.y - uHeight * 0.35, p.z + uCam.z);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float dist = -mv.z;
  vFade = smoothstep(140.0, 24.0, dist) * smoothstep(0.0, 6.0, dist);
  vEnd = aEnd;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
precision mediump float;
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
varying float vEnd;
void main() {
  float a = vFade * uOpacity * mix(0.55, 1.0, vEnd);
  gl_FragColor = vec4(uColor, a);
}`;

export class Rain {
  constructor({ scene, count = 4200, height = 90, half = 70 }) {
    this.height = height;
    this.half = half;

    const positions = new Float32Array(count * 2 * 3);
    const speeds = new Float32Array(count * 2);
    const ends = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() * 2 - 1) * half;
      const y = Math.random() * height;
      const z = (Math.random() * 2 - 1) * half;
      const len = 1.4 + Math.random() * 2.6;
      const speed = 26 + Math.random() * 22;
      const o = i * 6;
      positions[o + 0] = x; positions[o + 1] = y; positions[o + 2] = z;
      positions[o + 3] = x; positions[o + 4] = y + len; positions[o + 5] = z;
      speeds[i * 2 + 0] = speed; speeds[i * 2 + 1] = speed;
      ends[i * 2 + 0] = 1.0; ends[i * 2 + 1] = 0.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), half * 2);

    this.uniforms = {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uHeight: { value: height },
      uHalf: { value: half },
      uWind: { value: new THREE.Vector2(0.12, 0.03) },
      uColor: { value: new THREE.Color(0xa9d8ff) },
      uOpacity: { value: 0.5 },
    };

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });

    this.mesh = new THREE.LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // ---- wet-road sparkle (cheap stand-in for splash particles)
    const sparkCount = Math.floor(count * 0.09);
    const sp = new Float32Array(sparkCount * 3);
    const phase = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      sp[i * 3 + 0] = (Math.random() * 2 - 1) * 30;
      sp[i * 3 + 1] = 0.06 + Math.random() * 0.12;
      sp[i * 3 + 2] = -Math.random() * 120;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.sparkUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.75 } };
    this.sparkMat = new THREE.ShaderMaterial({
      uniforms: { ...this.sparkUniforms, uColor: { value: new THREE.Color(0x8fd7ff) } },
      vertexShader: /* glsl */`
        attribute float aPhase;
        uniform float uTime;
        varying float vA;
        void main(){
          vec3 p = position;
          float blink = fract(uTime * 1.8 + aPhase);
          vA = smoothstep(0.0, 0.15, blink) * smoothstep(0.45, 0.2, blink);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = 9.0 * (1.0 - clamp((-mv.z) / 90.0, 0.0, 0.9));
          gl_Position = projectionMatrix * mv;
          if (p.z > 8.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        }`,
      fragmentShader: /* glsl */`
        precision mediump float;
        uniform vec3 uColor; uniform float uOpacity;
        varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.05, length(d)) * vA * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.sparks = new THREE.Points(sg, this.sparkMat);
    this.sparks.frustumCulled = false;
    scene.add(this.sparks);
  }

  update(dt, camera) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCam.value.copy(camera.position);
    if (this.sparkMat) this.sparkMat.uniforms.uTime.value += dt;
    this.sparks.position.z = camera.position.z;
    this.sparks.position.x = camera.position.x;
  }

  setDensity(n) {
    const total = this.mesh.geometry.attributes.position.count / 2;
    this.mesh.geometry.setDrawRange(0, Math.min(n, total) * 2);
  }

  dispose() {
    this.mesh.geometry.dispose(); this.material.dispose();
    this.sparks.geometry.dispose(); this.sparkMat.dispose();
  }
}
