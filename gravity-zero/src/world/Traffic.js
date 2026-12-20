import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RNG } from '../core/mathx.js';

/**
 * Pooled civilian traffic. Two InstancedMeshes total (bodies + lights), recycled
 * forever — no allocation during play.
 */
export class Traffic {
  constructor({ scene, envMap, count = 14, shadows = true, seed = 555 }) {
    this.count = count;
    this.rng = new RNG(seed);
    this.cars = [];
    this.scene = scene;

    const bodyParts = [
      new THREE.BoxGeometry(2.0, 0.62, 4.6).translate(0, 0.42, 0),
      new THREE.BoxGeometry(1.62, 0.5, 2.1).translate(0, 0.86, -0.2),
      new THREE.BoxGeometry(2.14, 0.16, 3.2).translate(0, 0.16, 0),
      new THREE.BoxGeometry(0.5, 0.34, 1.1).translate(0.86, 0.7, 1.5),
      new THREE.BoxGeometry(0.5, 0.34, 1.1).translate(-0.86, 0.7, 1.5),
    ];
    this.bodyGeo = mergeGeometries(bodyParts, false);

    const lightParts = [
      new THREE.BoxGeometry(0.44, 0.13, 0.08).translate(0.66, 0.6, 2.32),
      new THREE.BoxGeometry(0.44, 0.13, 0.08).translate(-0.66, 0.6, 2.32),
    ];
    this.lightGeo = mergeGeometries(lightParts, false);

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1b222c, metalness: 0.86, roughness: 0.34, envMap, envMapIntensity: 1.0,
    });
    this.lightMat = new THREE.MeshBasicMaterial({ color: 0xff3a4e, toneMapped: false });

    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, count);
    this.lightMesh = new THREE.InstancedMesh(this.lightGeo, this.lightMat, count);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lightMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.frustumCulled = false;
    this.lightMesh.frustumCulled = false;
    if (shadows) { this.bodyMesh.castShadow = true; }
    scene.add(this.bodyMesh, this.lightMesh);

    for (let i = 0; i < count; i++) this.cars.push(this._spawn(i, true));

    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._p = new THREE.Vector3();
  }

  _spawn(i, initial = false) {
    const rng = this.rng;
    const lane = rng.pick([-9.4, -6.4, -1.9, 1.9, 6.4, 9.4]);
    const oncoming = lane < 0;
    return {
      i,
      lane,
      x: lane + rng.sym(0.25),
      z: initial ? rng.range(-680, 180) : rng.range(-760, -420),
      speed: (oncoming ? 1 : 1) * rng.range(16, 34) * (oncoming ? 1.35 : 1),
      yaw: oncoming ? Math.PI : 0,
      oncoming,
      alive: true,
      scale: rng.range(0.92, 1.14),
    };
  }

  update(dt, cameraZ) {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      // oncoming traffic drives toward +Z, same-direction toward -Z
      c.z += (c.oncoming ? 1 : -1) * c.speed * dt;

      if (!c.oncoming && c.z > cameraZ + 120) { Object.assign(c, this._spawn(i)); c.z = cameraZ - this.rng.range(420, 820); }
      if (c.oncoming && c.z > cameraZ + 140) { Object.assign(c, this._spawn(i)); c.z = cameraZ - this.rng.range(420, 820); }
      if (c.z < cameraZ - 900) { Object.assign(c, this._spawn(i)); c.z = cameraZ - this.rng.range(300, 500); }

      this._p.set(c.x, 0, c.z);
      this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw);
      this._s.set(c.scale, c.scale, c.scale);
      this._m.compose(this._p, this._q, this._s);
      this.bodyMesh.setMatrixAt(i, this._m);
      this.lightMesh.setMatrixAt(i, this._m);
    }
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.lightMesh.instanceMatrix.needsUpdate = true;
  }

  /** AABB overlap test against the player capsule. */
  collide(px, pz, halfW = 1.15, halfL = 2.4) {
    for (const c of this.cars) {
      if (Math.abs(c.x - px) < halfW + 1.1 && Math.abs(c.z - pz) < halfL + 2.35) {
        return c;
      }
    }
    return null;
  }

  /** Closest pass that was not a collision, for near-miss scoring. */
  nearest(px, pz, maxDist = 6.5) {
    let best = null, bestD = Infinity;
    for (const c of this.cars) {
      const dx = Math.abs(c.x - px), dz = Math.abs(c.z - pz);
      const d = Math.hypot(dx, dz);
      if (d < maxDist && d < bestD) { bestD = d; best = c; }
    }
    return best ? { car: best, dist: bestD } : null;
  }

  setDensity(n) {
    const capped = Math.min(n, this.count);
    this.bodyMesh.count = capped;
    this.lightMesh.count = capped;
  }

  dispose() {
    this.scene.remove(this.bodyMesh, this.lightMesh);
    this.bodyGeo.dispose(); this.lightGeo.dispose();
    this.bodyMat.dispose(); this.lightMat.dispose();
  }
}
