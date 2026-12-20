import * as THREE from 'three';
import { loftHull, extrudeProfileX } from './hull.js';
import { carbonTexture } from '../render/Materials.js';
import { clamp, damp } from '../core/mathx.js';

/**
 * The hero vehicle. Everything is generated geometry (no external model), built
 * from lofted hulls + extruded plates so the silhouette is sculpted rather than
 * blocky. Forward is -Z; the chase camera sits at +Z behind it.
 */
export class Vehicle {
  constructor({ envMap, shadows = true } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'hero-vehicle';
    this.body = new THREE.Group();          // gets pitch/roll; group carries yaw+pos
    this.group.add(this.body);

    this.materials = {};
    this.engines = [];
    this._build(envMap, shadows);
    this._t = 0;
  }

  _mat(key, params) {
    const m = new THREE.MeshStandardMaterial(params);
    this.materials[key] = m;
    return m;
  }

  _build(envMap, shadows) {
    const env = envMap || null;
    const bodyMat = this._mat('body', {
      // deliberately mid-grey steel: pure black chrome disappears at night
      color: 0x3b4553, metalness: 0.88, roughness: 0.26,
      envMap: env, envMapIntensity: 1.65,
    });
    const plateMat = this._mat('plate', {
      color: 0x4c5766, metalness: 0.82, roughness: 0.30,
      envMap: env, envMapIntensity: 1.35,
    });
    const carbonMat = this._mat('carbon', {
      color: 0x1a1f27, metalness: 0.55, roughness: 0.62,
      map: carbonTexture(), envMap: env, envMapIntensity: 0.55,
    });
    const darkMat = this._mat('dark', {
      color: 0x05070a, metalness: 0.7, roughness: 0.5, envMap: env, envMapIntensity: 0.6,
    });
    const glassMat = this._mat('glass', {
      color: 0x050a12, metalness: 1.0, roughness: 0.06, envMap: env,
      envMapIntensity: 2.1, transparent: true, opacity: 0.82,
    });
    this.glowMat = this._mat('glow', {
      color: 0x0a2b3a, emissive: 0x53e6ff, emissiveIntensity: 3.4,
      metalness: 0.2, roughness: 0.4,
    });
    this.tailMat = this._mat('tail', {
      color: 0x220006, emissive: 0xff2b55, emissiveIntensity: 2.6,
      metalness: 0.3, roughness: 0.5,
    });
    this.emitMat = this._mat('emitter', {
      color: 0x120a1e, emissive: 0x9a4dff, emissiveIntensity: 2.2,
      metalness: 0.4, roughness: 0.35,
    });

    const add = (geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true } = {}) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = shadow && shadows;
      mesh.receiveShadow = false;
      this.body.add(mesh);
      return mesh;
    };

    // ---- main hull ------------------------------------------------------
    const hull = loftHull([
      { z: -3.10, w: 0.06, h: 0.04, y: 0.02, expo: 2.4 },
      { z: -2.82, w: 0.34, h: 0.11, y: 0.02, expo: 2.6 },
      { z: -2.30, w: 0.60, h: 0.17, y: 0.03, expo: 2.9 },
      { z: -1.70, w: 0.80, h: 0.23, y: 0.02, expo: 3.1 },
      { z: -1.00, w: 0.92, h: 0.28, y: 0.00, expo: 3.4 },
      { z: -0.30, w: 0.98, h: 0.31, y: -0.01, expo: 3.6 },
      { z: 0.45, w: 1.00, h: 0.33, y: -0.01, expo: 3.6 },
      { z: 1.15, w: 0.95, h: 0.33, y: 0.01, expo: 3.4 },
      { z: 1.80, w: 0.82, h: 0.29, y: 0.04, expo: 3.2 },
      { z: 2.30, w: 0.60, h: 0.21, y: 0.05, expo: 3.0 },
      { z: 2.55, w: 0.34, h: 0.13, y: 0.05, expo: 2.8 },
    ], { radial: 34 });
    add(hull, bodyMat);

    // ---- upper fairing / spine -----------------------------------------
    const spine = loftHull([
      { z: -1.55, w: 0.30, h: 0.05, y: 0.20, expo: 2.6 },
      { z: -0.70, w: 0.44, h: 0.07, y: 0.23, expo: 3.0 },
      { z: 0.35, w: 0.42, h: 0.07, y: 0.25, expo: 3.0 },
      { z: 1.30, w: 0.30, h: 0.05, y: 0.24, expo: 2.6 },
    ], { radial: 22 });
    add(spine, plateMat);

    // ---- canopy --------------------------------------------------------
    const canopy = loftHull([
      { z: -1.15, w: 0.18, h: 0.04, y: 0.26, expo: 2.2 },
      { z: -0.70, w: 0.34, h: 0.13, y: 0.30, expo: 2.4 },
      { z: -0.10, w: 0.40, h: 0.17, y: 0.31, expo: 2.4 },
      { z: 0.45, w: 0.33, h: 0.12, y: 0.29, expo: 2.3 },
      { z: 0.80, w: 0.16, h: 0.04, y: 0.26, expo: 2.2 },
    ], { radial: 26 });
    add(canopy, glassMat, { shadow: false });

    // ---- side wing blades (sharp, layered) ------------------------------
    const wingProfile = [
      [0.55, 0.10], [0.10, 0.16], [-0.75, 0.15], [-1.35, 0.09],
      [-1.30, 0.045], [-0.60, 0.055], [0.20, 0.02], [0.62, 0.02],
    ];
    for (const side of [-1, 1]) {
      const geo = extrudeProfileX(wingProfile, side * 0.72, side * 1.44, 1);
      add(side === 1 ? geo : geo.clone().scale(-1, 1, 1), plateMat, { y: -0.02 });
      // lower canard
      const canard = extrudeProfileX([
        [-0.98, -0.02], [-1.35, 0.02], [-1.45, -0.01], [-1.10, -0.07],
      ], side * 0.66, side * 1.05, 1);
      add(side === 1 ? canard : canard.clone().scale(-1, 1, 1), carbonMat);
    }

    // ---- rear fins -----------------------------------------------------
    for (const side of [-1, 1]) {
      const fin = extrudeProfileX([
        [1.30, 0.10], [2.15, 0.62], [2.30, 0.60], [1.75, 0.10],
      ], side * 0.34, side * 0.44, 1);
      add(side === 1 ? fin : fin.clone().scale(-1, 1, 1), carbonMat);
    }

    // ---- engine nacelles ----------------------------------------------
    const nacelleGeo = new THREE.CylinderGeometry(0.235, 0.30, 1.75, 22, 1, true);
    nacelleGeo.rotateX(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.265, 0.035, 10, 30);
    const coreGeo = new THREE.CircleGeometry(0.20, 26);
    const coneGeo = new THREE.ConeGeometry(0.19, 1.9, 18, 1, true);
    coneGeo.rotateX(-Math.PI / 2);

    for (const side of [-1, 1]) {
      const x = side * 0.60, y = 0.03, z = 1.85;
      add(nacelleGeo, plateMat, { x, y, z });
      // intake lip
      const lip = new THREE.Mesh(ringGeo, darkMat);
      lip.position.set(x, y, z - 0.88); lip.castShadow = false;
      this.body.add(lip);
      // glowing rings
      for (const zz of [z + 0.72, z + 0.50]) {
        const ring = new THREE.Mesh(ringGeo, this.glowMat);
        ring.position.set(x, y, zz); ring.castShadow = false;
        this.engines.push(ring);
        this.body.add(ring);
      }
      // exhaust core (faces +Z)
      const core = new THREE.Mesh(coreGeo, this.glowMat);
      core.position.set(x, y, z + 0.86);
      this.engines.push(core);
      this.body.add(core);
      // plasma cone (additive, scaled at runtime)
      const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({
        color: 0x63dcff, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      cone.position.set(x, y, z + 1.6);
      cone.rotation.x = Math.PI;           // point backwards
      this.body.add(cone);
      (this.cones ||= []).push(cone);
    }

    // ---- belly anti-grav emitters --------------------------------------
    for (const side of [-1, 1]) {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.028, 8, 26), this.emitMat);
      torus.rotation.x = Math.PI / 2;
      torus.position.set(side * 0.42, -0.31, 0.25);
      this.body.add(torus);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.27, 26), new THREE.MeshBasicMaterial({
        color: 0x8a4dff, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(side * 0.42, -0.325, 0.25);
      this.body.add(disc);
    }

    // ---- lights --------------------------------------------------------
    // headlight slits
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 0.05), new THREE.MeshBasicMaterial({ color: 0xbfe9ff }));
      hl.position.set(side * 0.36, 0.075, -2.28);
      hl.rotation.z = side * 0.16;
      this.body.add(hl);
    }
    // brake bar
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.06), this.tailMat);
    brake.position.set(0, 0.12, 2.48);
    this.body.add(brake);
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.045, 0.05), this.tailMat);
      b.position.set(side * 0.62, 0.10, 2.36);
      this.body.add(b);
    }

    // ---- panel lines / vents (mechanical detail) -----------------------
    const ventGeo = new THREE.BoxGeometry(0.18, 0.022, 0.05);
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const v = new THREE.Mesh(ventGeo, darkMat);
        v.position.set(side * 0.58, 0.12 + i * 0.045, 0.55 + i * 0.16);
        v.rotation.y = side * 0.1;
        this.body.add(v);
      }
    }
    // ---- identity light strips (keeps the silhouette readable in the dark)
    const accentMat = new THREE.MeshBasicMaterial({ color: 0x4fe4ff, toneMapped: false });
    this.materials.accent = accentMat;
    for (const side of [-1, 1]) {
      for (const [yy, zz, len] of [[0.17, -0.55, 2.4], [0.02, 1.05, 1.5]]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.022, len), accentMat);
        strip.position.set(side * 0.965, yy, zz);
        strip.rotation.y = side * 0.04;
        this.body.add(strip);
      }
      // canopy edge trim
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 1.25), accentMat);
      trim.position.set(side * 0.40, 0.36, -0.15);
      this.body.add(trim);
    }

    const stripGeo = new THREE.BoxGeometry(0.012, 0.30, 1.9);
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(stripGeo, carbonMat);
      s.position.set(side * 0.985, 0.02, 0.1);
      s.rotation.z = side * 0.03;
      this.body.add(s);
    }
  }

  /** Visual update: pose from physics + engine animation. */
  update(dt, phys, { throttle = 0, boosting = false } = {}) {
    this._t += dt;
    this.group.position.set(phys.pos.x, phys.pos.y, phys.pos.z);
    this.group.rotation.y = phys.yaw;
    this.body.rotation.z = phys.roll;
    this.body.rotation.x = phys.pitch;

    const load = clamp(0.35 + throttle * 0.65 + (boosting ? 1.0 : 0), 0.35, 2.2);
    const flicker = 0.92 + Math.sin(this._t * 37) * 0.05 + Math.sin(this._t * 61.7) * 0.03;
    if (this.glowMat) this.glowMat.emissiveIntensity = damp(this.glowMat.emissiveIntensity, 2.2 * load * flicker, 8, dt);
    if (this.emitMat) this.emitMat.emissiveIntensity = 1.6 + Math.sin(this._t * 5.5) * 0.35;
    if (this.tailMat) this.tailMat.emissiveIntensity = 1.4 + (phys.speed < 1 ? 1.8 : 0);

    for (const cone of this.cones || []) {
      const s = 0.55 + load * 0.75 + Math.sin(this._t * 24) * 0.05;
      cone.scale.set(1, 1, s);
      cone.material.opacity = clamp(0.22 + load * 0.30, 0.15, 0.75);
    }
  }

  setWireframe(on) {
    this.body.traverse((o) => { if (o.isMesh && o.material && 'wireframe' in o.material) o.material.wireframe = on; });
  }

  dispose() {
    this.body.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); });
    for (const m of Object.values(this.materials)) m.dispose?.();
  }
}
