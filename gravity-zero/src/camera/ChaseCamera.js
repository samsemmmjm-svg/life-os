import * as THREE from 'three';
import { clamp, damp, rad } from '../core/mathx.js';

const MODES = {
  chase: { dist: 9.6, height: 3.1, look: 16, fov: 62 },
  close: { dist: 6.4, height: 2.2, look: 13, fov: 66 },
  far: { dist: 14.5, height: 4.6, look: 22, fov: 58 },
  low: { dist: 8.2, height: 1.25, look: 20, fov: 64 },
};
const ORDER = ['chase', 'close', 'far', 'low'];

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase';
    this.pos = new THREE.Vector3(0, 4, 16);
    this.look = new THREE.Vector3(0, 1.5, 0);
    this.roll = 0;
    this.fov = 62;
    this.shakeAmt = 0;
    this.freeCam = false;
    this.orbit = { yaw: 0, pitch: 0.2, dist: 12 };
    this._tmp = new THREE.Vector3();
    this._lookTmp = new THREE.Vector3();
  }

  cycle() {
    const i = ORDER.indexOf(this.mode);
    this.mode = ORDER[(i + 1) % ORDER.length];
    return this.mode;
  }

  shake(amount) { this.shakeAmt = Math.min(1.4, this.shakeAmt + amount); }

  snap(phys) {
    const m = MODES[this.mode];
    this.pos.set(phys.pos.x, phys.pos.y + m.height, phys.pos.z + m.dist);
  }

  update(dt, phys, { boosting = false, menu = false, portrait = false } = {}) {
    const m = MODES[this.mode] || MODES.chase;

    if (menu) {
      // slow cinematic orbit for the main menu showcase
      const t = performance.now() * 0.00013;
      const r = 11.5 + Math.sin(t * 0.7) * 1.6;
      const target = this._tmp.set(
        phys.pos.x + Math.sin(t) * r,
        phys.pos.y + 2.4 + Math.sin(t * 0.9) * 0.7,
        phys.pos.z + Math.cos(t) * r
      );
      this.pos.lerp(target, 1 - Math.exp(-3.5 * dt));
      this.look.lerp(this._lookTmp.set(phys.pos.x, phys.pos.y + 0.8, phys.pos.z), 1 - Math.exp(-6 * dt));
      this.camera.position.copy(this.pos);
      this.camera.lookAt(this.look);
      this.camera.rotation.z = damp(this.camera.rotation.z, 0, 4, dt);
      this.fov = damp(this.fov, 46, 3, dt);
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.freeCam) return; // photo mode drives the camera directly

    // ---- spring follow
    const yaw = phys.yaw;
    const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const lateralLead = clamp(phys.lateral * 0.18, -1.6, 1.6);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    const speedRatio = clamp(phys.speed / 108, 0, 1.35);
    const dist = m.dist + speedRatio * (m.dist * 0.20) + (boosting ? 1.7 : 0);
    const height = m.height + speedRatio * 0.55;

    this._tmp.copy(phys.pos)
      .addScaledVector(back, dist)
      .addScaledVector(right, -lateralLead * 1.4);
    this._tmp.y = phys.pos.y + height;

    const stiffness = boosting ? 7.5 : 6.2;
    this.pos.x = damp(this.pos.x, this._tmp.x, stiffness, dt);
    this.pos.y = damp(this.pos.y, this._tmp.y, stiffness * 0.8, dt);
    this.pos.z = damp(this.pos.z, this._tmp.z, stiffness, dt);

    // ---- look target leads into the corner
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    this._lookTmp.copy(phys.pos)
      .addScaledVector(fwd, m.look)
      .addScaledVector(right, phys.lateral * 0.35);
    this._lookTmp.y = phys.pos.y + 1.15;
    this.look.lerp(this._lookTmp, 1 - Math.exp(-9 * dt));

    // ---- impact shake
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8);
    const sh = this.shakeAmt * this.shakeAmt;
    const jitterX = (Math.random() - 0.5) * sh * 0.9;
    const jitterY = (Math.random() - 0.5) * sh * 0.7;

    this.camera.position.set(this.pos.x + jitterX, this.pos.y + jitterY, this.pos.z);
    this.camera.lookAt(this.look);

    // banking roll follows the vehicle, gently
    this.roll = damp(this.roll, -phys.roll * 0.30, 3.5, dt);
    this.camera.rotateZ(this.roll);

    // ---- dynamic FOV
    const targetFov = m.fov + speedRatio * 14 + (boosting ? 7 : 0) + (portrait ? 8 : 0);
    this.fov = damp(this.fov, targetFov, 3.2, dt);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }
}
