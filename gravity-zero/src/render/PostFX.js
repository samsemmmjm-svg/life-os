import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** Cinematic grade: teal shadows, warm highlights, gentle CA, vignette, grain. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.035 },
    uCA: { value: 0.0012 },
    uSaturation: { value: 1.06 },
    uLift: { value: new THREE.Color(0.006, 0.012, 0.028) },
    uGain: { value: new THREE.Color(1.03, 1.0, 0.975) },
    uFlash: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uCA, uSaturation, uFlash;
    uniform vec3 uLift, uGain;
    varying vec2 vUv;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      // chromatic aberration scales toward the edges
      vec2 off = c * uCA * (0.35 + r2 * 2.2);
      float rr = texture2D(tDiffuse, uv - off).r;
      float gg = texture2D(tDiffuse, uv).g;
      float bb = texture2D(tDiffuse, uv + off).b;
      vec3 col = vec3(rr, gg, bb);

      // lift / gain grade
      col = col * uGain + uLift;
      // saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // vignette
      float vig = smoothstep(0.95, 0.25, r2 * 1.45);
      col *= mix(1.0, vig, uVignette);

      // lightning bloom wash
      col += vec3(0.35, 0.45, 0.7) * uFlash * 0.25;

      // film grain (animated)
      float g = hash(uv * vec2(1920.0, 1080.0) + fract(uTime) * 91.0) - 0.5;
      col += g * uGrain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera, settings) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.settings = settings;
    this.enabled = false;
    this.composer = null;
    this.bloom = null;
    this.grade = null;
    this._size = new THREE.Vector2();
    this.build();
  }

  build() {
    this.dispose();
    const s = this.settings.values;
    if (!s.postFX && !s.bloom) { this.enabled = false; return; }

    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(size.x, size.y);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    if (s.bloom) {
      this.bloom = new UnrealBloomPass(
        new THREE.Vector2(size.x, size.y),
        s.bloomStrength, s.bloomRadius, 0.72
      );
      this.composer.addPass(this.bloom);
    }

    if (s.postFX) {
      this.grade = new ShaderPass(GradeShader);
      this.composer.addPass(this.grade);
    }

    this.composer.addPass(new OutputPass());
    this.enabled = true;
  }

  setSize(w, h, pixelRatio) {
    if (!this.composer) return;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloom?.setSize(w, h);
  }

  setFlash(v) {
    if (this.grade) this.grade.uniforms.uFlash.value = v;
  }

  render(dt, flash = 0) {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.grade) {
      this.grade.uniforms.uTime.value += dt;
      this.grade.uniforms.uFlash.value = flash;
    }
    this.composer.render(dt);
  }

  dispose() {
    this.composer?.dispose?.();
    this.composer = null; this.bloom = null; this.grade = null; this.enabled = false;
  }
}
