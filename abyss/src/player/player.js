import * as THREE from 'three';
import { clamp, damp, resolveMove } from '../core/mathx.js';

const EYE_STAND = 1.68;
const EYE_CROUCH = 1.06;
const RADIUS = 0.34;

const CONE_VERT = /* glsl */`
varying vec3 vPos;
varying vec3 vNormalW;
void main(){
  vPos = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CONE_FRAG = /* glsl */`
precision mediump float;
varying vec3 vPos;
varying vec3 vNormalW;
uniform vec3 uColor;
uniform float uIntensity;
void main(){
  // fade with distance from the lamp and with grazing angles
  float d = clamp((-vPos.z) / 9.0, 0.0, 1.0);
  float edge = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vec3(0.0, 0.0, -1.0)))), 1.4);
  float a = (1.0 - d) * (0.24 + edge * 0.5) * uIntensity;
  gl_FragColor = vec4(uColor, a);
}`;

export class Player {
  constructor({ camera, scene, walkables, blockers = [], settings, input }) {
    this.camera = camera;
    this.scene = scene;
    this.walkables = walkables;
    this.blockers = blockers;
    this.settings = settings;
    this.input = input;

    this.pos = new THREE.Vector3(0, 0, 3.2);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;          // facing -Z on spawn (toward the airlock)
    this.pitch = 0;
    this.eye = EYE_STAND;
    this.crouching = false;
    this.sprinting = false;
    this.stamina = 100;
    this.battery = 100;
    this.flashlight = true;
    this.bob = 0;
    this.speedSmoothed = 0;
    this.stepPhase = 0;
    this.onFootstep = null;
    this.frozen = false;
    this.noclip = false;

    camera.rotation.order = 'YXZ';

    // ── flashlight rig
    this.rig = new THREE.Group();
    camera.add(this.rig);
    scene.add(camera);

    this.light = new THREE.SpotLight(0xd8ecff, 46, 30, 0.44, 0.55, 1.4);
    this.light.position.set(0.12, -0.08, 0);
    this.light.castShadow = !!settings.get('flashlightShadow');
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.camera.near = 0.4;
    this.light.shadow.camera.far = 28;
    this.light.shadow.bias = -0.0022;
    this.light.shadow.normalBias = 0.03;
    this.rig.add(this.light);
    this.rig.add(this.light.target);
    this.light.target.position.set(0, 0, -6);

    // volumetric-looking cone
    this.coneMat = new THREE.ShaderMaterial({
      vertexShader: CONE_VERT, fragmentShader: CONE_FRAG,
      uniforms: { uColor: { value: new THREE.Color(0xbfe4ff) }, uIntensity: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const coneGeo = new THREE.ConeGeometry(2.6, 9, 22, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, -4.6);
    this.cone = new THREE.Mesh(coneGeo, this.coneMat);
    this.cone.renderOrder = 5;
    this.cone.frustumCulled = false;
    this.rig.add(this.cone);

    this._fwd = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
  }

  spawn(pos, yaw = Math.PI) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.stamina = 100;
    this.battery = 100;
    this.flashlight = true;
    this.syncCamera(0);
  }

  toggleFlashlight(force) {
    this.flashlight = force === undefined ? !this.flashlight : !!force;
    return this.flashlight;
  }

  look(dx, dy, sens = 0.0022) {
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.32, 1.32);
  }

  update(dt, axes, opts = {}) {
    this.frozen = !!opts.frozen;
    const alive = !opts.dead;
    const canMove = !this.frozen && alive;

    // ── look (mouse)
    this.look(this.input.mouse.dx, this.input.mouse.dy, 0.0022);

    // ── stamina & crouch
    const wantSprint = canMove && axes.sprint && !axes.crouch && axes.forward > 0 && this.stamina > 1;
    this.crouching = canMove && axes.crouch;
    this.sprinting = wantSprint;
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - 16 * dt);
    else this.stamina = Math.min(100, this.stamina + (this.crouching ? 6 : 11) * dt);

    // ── battery
    const on = this.flashlight && alive;
    if (on) this.battery = Math.max(0, this.battery - 0.85 * dt);
    else this.battery = Math.min(100, this.battery + 3.5 * dt);
    if (this.battery <= 0) this.flashlight = false;

    // ── movement
    const speedBase = this.crouching ? 1.5 : this.sprinting ? 4.7 : 2.75;
    const speed = this.frozen || !alive ? 0 : speedBase;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(fwd, axes.forward)
      .addScaledVector(right, axes.strafe);
    if (wish.lengthSq() > 1) wish.normalize();

    const target = wish.multiplyScalar(speed);
    this.vel.x = damp(this.vel.x, target.x, 11, dt);
    this.vel.z = damp(this.vel.z, target.z, 11, dt);

    const dx = this.vel.x * dt, dz = this.vel.z * dt;
    if (this.noclip) {
      this.pos.x += dx; this.pos.z += dz;
    } else {
      const active = this.walkables.filter((v) => v.active !== false);
      const r = resolveMove(this.pos.x, this.pos.z, dx, dz, active, RADIUS, this.blockers);
      this.pos.x = r.x; this.pos.z = r.z;
    }

    // ── head bob + footsteps
    const planar = Math.hypot(this.vel.x, this.vel.z);
    this.speedSmoothed = damp(this.speedSmoothed, planar, 8, dt);
    this.bob += dt * (2.2 + this.speedSmoothed * 2.3);
    if (planar > 0.4) {
      const prev = this.stepPhase;
      this.stepPhase += dt * (1.35 + this.speedSmoothed * 0.55);
      if (Math.floor(this.stepPhase) !== Math.floor(prev)) {
        this.onFootstep?.({ crouch: this.crouching, sprint: this.sprinting });
      }
    }

    const eyeTarget = this.crouching ? EYE_CROUCH : EYE_STAND;
    this.eye = damp(this.eye, eyeTarget, 9, dt);

    this.syncCamera(this.speedSmoothed);
    this.updateLight(dt, on);
  }

  syncCamera(speed) {
    const bobY = Math.sin(this.bob) * 0.022 * Math.min(1, speed / 2);
    const bobX = Math.cos(this.bob * 0.5) * 0.012 * Math.min(1, speed / 2);
    this.camera.position.set(this.pos.x + bobX, this.pos.y + this.eye + bobY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  updateLight(dt, on) {
    const flickerOn = this.battery > 0 && on;
    const lowBattery = this.battery < 18;
    const jitter = lowBattery ? (Math.random() > 0.92 ? 0.15 : 1) : 1;
    const target = flickerOn ? 46 * jitter : 0;
    this.light.intensity = damp(this.light.intensity, target, 14, dt);
    this.light.visible = this.light.intensity > 0.4;
    this.cone.visible = this.light.visible;
    this.coneMat.uniforms.uIntensity.value = damp(this.coneMat.uniforms.uIntensity.value, flickerOn ? 1 : 0, 12, dt);
  }

  /** Nearest interactable in front of the player, within arm's reach. */
  findTarget(list) {
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    let best = null, bestScore = -1;
    for (const it of list) {
      if (it.disabled) continue;
      const dx = it.pos[0] - this.pos.x;
      const dy = (it.pos[1] ?? 1) - (this.pos.y + 1.2);
      const dz = it.pos[2] - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.1) continue;
      const dot = (dx / (dist || 1)) * fwd.x + (dz / (dist || 1)) * fwd.z;
      if (dot < 0.35) continue;
      const score = dot * 2 - dist * 0.25 - Math.abs(dy) * 0.15;
      if (score > bestScore) { bestScore = score; best = it; }
    }
    return best;
  }

  get roomOf() {
    const p = this.pos;
    if (p.z > -8) return 'medical';
    if (p.z > -26) return 'corridor';
    if (p.z > -50 && p.x < 4.6) return 'tunnel';
    if (p.x >= 4.6) return 'generator';
    if (p.z > -62) return 'security';
    return 'pod';
  }

  dispose() {
    this.light.dispose?.();
    this.cone.geometry.dispose();
    this.coneMat.dispose();
  }
}
