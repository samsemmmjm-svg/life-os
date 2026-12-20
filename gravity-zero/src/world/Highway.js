import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asphaltTexture, asphaltRoughness, streakTexture } from '../render/Materials.js';
import { RNG } from '../core/mathx.js';

export const ROAD = {
  width: 26,
  lanes: 4,
  half: 13,
  segmentLength: 220,
  segments: 7,
  startZ: 120,
};

const _tmpM = new THREE.Matrix4();
const _tmpQ = new THREE.Quaternion();
const _tmpV = new THREE.Vector3();

function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

/**
 * Elevated highway made of recycled segments. Each segment is a handful of
 * merged draw calls, so the whole road costs ~7×5 draws no matter how far you drive.
 */
export class Highway {
  constructor({ scene, envMap, shadows, seed = 2024, quality = 1 }) {
    this.scene = scene;
    this.segments = [];
    this.quality = quality;
    this.rng = new RNG(seed);

    this.materials = {
      asphalt: new THREE.MeshStandardMaterial({
        map: asphaltTexture(),
        roughnessMap: asphaltRoughness(),
        color: 0x8a939f,
        metalness: 0.62,
        roughness: 0.42,
        envMap, envMapIntensity: 1.25,
      }),
      concrete: new THREE.MeshStandardMaterial({
        color: 0x1b2028, metalness: 0.25, roughness: 0.78, envMap, envMapIntensity: 0.4,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: 0x12171f, metalness: 0.85, roughness: 0.36, envMap, envMapIntensity: 0.9,
      }),
      line: new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.55 }),
      edgeGlow: new THREE.MeshBasicMaterial({ color: 0x3fd8ff }),
      amberGlow: new THREE.MeshBasicMaterial({ color: 0xffa03c }),
      gateGlow: new THREE.MeshBasicMaterial({ color: 0x7ce8ff }),
      streak: new THREE.MeshBasicMaterial({
        map: streakTexture(), transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false, color: 0x66ccff,
      }),
    };

    this._buildBaseGeometry();
    this._buildSegments(shadows);

    // texture repeat must follow the road size, not the object scale
    this.materials.asphalt.map.repeat.set(3, ROAD.segmentLength / 9);
    this.materials.asphalt.roughnessMap.repeat.set(3, ROAD.segmentLength / 9);
  }

  _buildBaseGeometry() {
    const W = ROAD.width, L = ROAD.segmentLength;

    // road surface (slightly cambered so it catches light)
    this.roadGeo = new THREE.PlaneGeometry(W, L, 1, 1);
    this.roadGeo.rotateX(-Math.PI / 2);

    // deck underside + side skirts
    this.deckGeo = mergeGeometries([
      box(W + 4, 1.2, L, 0, -0.72, 0),
      box(0.9, 2.6, L, -(W / 2 + 2.0), -1.2, 0),
      box(0.9, 2.6, L, (W / 2 + 2.0), -1.2, 0),
    ]);

    // barriers + light strips + kerbs
    const barrierParts = [];
    for (const side of [-1, 1]) {
      const x = side * (W / 2 + 0.35);
      barrierParts.push(box(0.45, 0.9, L, x, 0.45, 0));
      barrierParts.push(box(0.62, 0.12, L, x, 0.94, 0));
    }
    this.barrierGeo = mergeGeometries(barrierParts);

    const glowParts = [];
    for (const side of [-1, 1]) {
      const x = side * (W / 2 + 0.18);
      glowParts.push(box(0.10, 0.06, L, x, 0.72, 0));
      glowParts.push(box(0.06, 0.04, L, x - side * 0.5, 0.05, 0));
    }
    this.edgeGlowGeo = mergeGeometries(glowParts);

    // lane markings: dashes (left edge, two inner, right edge)
    const dashParts = [];
    const dashLen = 6, gap = 9;
    for (const x of [-8.6, -3.0, 3.0, 8.6]) {
      for (let z = -L / 2; z < L / 2; z += dashLen + gap) {
        dashParts.push(box(x === -8.6 || x === 8.6 ? 0.22 : 0.14, 0.02, dashLen, x, 0.015, z + dashLen / 2));
      }
    }
    this.laneGeo = mergeGeometries(dashParts);

    // expansion joints
    const jointParts = [];
    for (let z = -L / 2 + 12; z < L / 2; z += 44) {
      jointParts.push(box(W + 1, 0.05, 0.5, 0, 0.02, z));
    }
    this.jointGeo = mergeGeometries(jointParts);

    // light poles every 44 m, alternating sides
    const poleParts = [], lampParts = [];
    let flip = 1;
    for (let z = -L / 2 + 18; z < L / 2; z += 44) {
      const x = flip * (W / 2 + 2.4);
      poleParts.push(box(0.26, 9.5, 0.26, x, 4.75, z));
      poleParts.push(box(3.6, 0.18, 0.18, x - flip * 1.8, 9.4, z));
      lampParts.push(box(1.3, 0.12, 0.42, x - flip * 3.4, 9.3, z));
      flip *= -1;
    }
    this.poleGeo = mergeGeometries(poleParts);
    this.lampGeo = mergeGeometries(lampParts);
  }

  _buildSegments(shadows) {
    const L = ROAD.segmentLength;
    const M = this.materials;

    for (let i = 0; i < ROAD.segments; i++) {
      const group = new THREE.Group();
      group.position.z = ROAD.startZ - i * L;

      const road = new THREE.Mesh(this.roadGeo, M.asphalt);
      road.receiveShadow = shadows;
      group.add(road);

      const deck = new THREE.Mesh(this.deckGeo, M.concrete);
      deck.receiveShadow = false;
      group.add(deck);

      const barrier = new THREE.Mesh(this.barrierGeo, M.metal);
      barrier.castShadow = shadows;
      barrier.receiveShadow = shadows;
      group.add(barrier);

      group.add(new THREE.Mesh(this.edgeGlowGeo, M.edgeGlow));
      group.add(new THREE.Mesh(this.laneGeo, M.line));
      group.add(new THREE.Mesh(this.jointGeo, M.concrete));
      group.add(new THREE.Mesh(this.poleGeo, M.metal));
      group.add(new THREE.Mesh(this.lampGeo, M.amberGlow));

      // a neon gate roughly every other segment
      if (i % 2 === 0) group.add(this._makeGate(L * 0.35));
      // acceleration pad
      if (i % 3 === 1) group.add(this._makePad(L * 0.6));
      // wet reflection smear under the gate
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), M.streak);
      streak.rotation.x = -Math.PI / 2;
      streak.position.set(0, 0.03, L * 0.35);
      group.add(streak);

      this.scene.add(group);
      this.segments.push({ group, index: i });
    }
  }

  _makeGate(z) {
    const g = new THREE.Group();
    const W = ROAD.width;
    const parts = [
      box(1.1, 12, 1.1, -(W / 2 + 1.8), 6, 0),
      box(1.1, 12, 1.1, (W / 2 + 1.8), 6, 0),
      box(W + 5.4, 1.3, 1.3, 0, 12.4, 0),
    ];
    const frame = new THREE.Mesh(mergeGeometries(parts), this.materials.metal);
    frame.castShadow = true;
    g.add(frame);

    const neonParts = [
      box(0.5, 10.6, 0.16, -(W / 2 + 1.8), 6, 0.62),
      box(0.5, 10.6, 0.16, (W / 2 + 1.8), 6, 0.62),
      box(W + 0.2, 0.42, 0.16, 0, 11.5, 0.62),
    ];
    g.add(new THREE.Mesh(mergeGeometries(neonParts), this.materials.gateGlow));
    g.position.z = z;
    g.name = 'gate';
    return g;
  }

  _makePad(z) {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(7.5, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x2ee6a6, transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const pad = new THREE.Mesh(geo, mat);
    pad.position.set(0, 0.04, 0);
    g.add(pad);
    // chevrons
    for (let i = 0; i < 3; i++) {
      const chev = new THREE.Mesh(
        new THREE.PlaneGeometry(6, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x7cffd0, transparent: true, opacity: 0.8 })
      );
      chev.rotation.x = -Math.PI / 2;
      chev.position.set(0, 0.05, -5 + i * 5);
      g.add(chev);
    }
    g.position.z = z;
    g.name = 'pad';
    return g;
  }

  /** Recycle segments behind the camera back to the front of the road. */
  update(cameraZ) {
    const L = ROAD.segmentLength;
    const span = ROAD.segments * L;
    for (const seg of this.segments) {
      if (seg.group.position.z > cameraZ + 2 * L) {
        seg.group.position.z -= span;
      }
    }
  }

  /** World-space z positions of active pads/gates for gameplay queries. */
  activeProps(cameraZ, range = 400) {
    const out = [];
    for (const seg of this.segments) {
      const z = seg.group.position.z;
      for (const child of seg.group.children) {
        if (child.name === 'pad' || child.name === 'gate') {
          const wz = z + child.position.z;
          if (wz < cameraZ + 40 && wz > cameraZ - range) out.push({ type: child.name, z: wz, child });
        }
      }
    }
    return out;
  }

  dispose() {
    for (const seg of this.segments) this.scene.remove(seg.group);
    this.segments.length = 0;
    for (const m of Object.values(this.materials)) m.dispose?.();
  }
}
