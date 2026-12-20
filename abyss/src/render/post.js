import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 },
    uVignette: { value: 0.55 }, uGrain: { value: 0.06 }, uCA: { value: 0.0015 },
    uSaturation: { value: 0.88 }, uCool: { value: 0.06 }, uFlash: { value: 0 },
    uLift: { value: new THREE.Color(0.004, 0.008, 0.014) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uCA, uSaturation, uCool, uFlash;
    uniform vec3 uLift;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * uCA * (0.4 + r2 * 2.4);
      vec3 col = vec3(
        texture2D(tDiffuse, uv - off).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv + off).b
      );
      col += uLift;
      float luma = dot(col, vec3(0.2126,0.7152,0.0722));
      col = mix(vec3(luma), col, uSaturation);
      // cool shadows, warm highlights
      col.b += (1.0 - smoothstep(0.0, 0.6, luma)) * uCool;
      float vig = smoothstep(1.05, 0.28, r2 * 1.5);
      col *= mix(1.0, vig, uVignette);
      col += vec3(0.55,0.68,0.8) * uFlash;
      col += (hash(uv * vec2(1600.0, 900.0) + fract(uTime) * 77.0) - 0.5) * uGrain;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, settings) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.settings = settings;
    this.enabled = false;
    this.build();
  }
  build() {
    this.dispose();
    const s = this.settings.values;
    if (!s.postFX && !s.bloom) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(size.x, size.y);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (s.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), s.bloomStrength, s.bloomRadius, 0.62);
      this.composer.addPass(this.bloom);
    }
    if (s.postFX) {
      this.grade = new ShaderPass(GradeShader);
      this.grade.uniforms.uGrain.value = s.grain;
      this.grade.uniforms.uCA.value = s.ca;
      this.composer.addPass(this.grade);
    }
    this.composer.addPass(new OutputPass());
    this.enabled = true;
  }
  setSize(w, h, pr) {
    if (!this.composer) return;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom?.setSize(w, h);
  }
  render(dt, flash = 0) {
    if (!this.enabled || !this.composer) { this.renderer.render(this.scene, this.camera); return; }
    if (this.grade) {
      this.grade.uniforms.uTime.value += dt;
      this.grade.uniforms.uFlash.value = flash;
    }
    this.composer.render(dt);
  }
  dispose() { this.composer?.dispose?.(); this.composer = null; this.bloom = null; this.grade = null; this.enabled = false; }
}
