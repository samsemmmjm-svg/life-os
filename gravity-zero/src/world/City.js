import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facadeTexture, facadeEmissive, billboardTexture } from '../render/Materials.js';
import { RNG, clamp } from '../core/mathx.js';

const SEG_LEN = 220;
const SEG_COUNT = 7;
const SEG_START = 120;

function boxG(w, h, d, x, y, z, uvScale = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale !== 1) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
  }
  g.translate(x, y, z);
  return g;
}

/**
 * Procedural megacity: four architectural archetypes, each assembled from
 * merged boxes so a whole city block is one draw call. Windows are baked into
 * a shared facade texture + emissive map, so bloom reacts to them for free.
 */
export class City {
  constructor({ scene, envMap, shadows, seed = 77, detail = 1 }) {
    this.scene = scene;
    this.detail = detail;
    this.segments = [];
    this.billboards = [];
    this.holos = [];
    this.aviationMats = [];
    this._t = 0;

    const cols = 8, rows = 26;
    const facadeMap = facadeTexture(seed, cols, rows);
    const facadeGlow = facadeEmissive(seed, cols, rows);

    this.materials = {
      shell: new THREE.MeshStandardMaterial({
        color: 0x2b3442,
        map: facadeMap,
        emissive: 0xffffff,
        emissiveMap: facadeGlow,
        emissiveIntensity: 1.15,
        metalness: 0.72,
        roughness: 0.52,
        envMap, envMapIntensity: 0.75,
      }),
      structure: new THREE.MeshStandardMaterial({
        color: 0x101620, metalness: 0.8, roughness: 0.45, envMap, envMapIntensity: 0.9,
      }),
      aviation: new THREE.MeshBasicMaterial({ color: 0xff2a3c }),
      cable: new THREE.LineBasicMaterial({ color: 0x0b1018, transparent: true, opacity: 0.75 }),
      holo: new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0.30, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    };

    this._buildDistantSkyline();
    for (let i = 0; i < SEG_COUNT; i++) this._buildSegment(i, shadows, seed + i * 131);
  }

  /** Very far, unlit silhouettes — pure atmosphere, follows the camera so it never ends. */
  _buildDistantSkyline() {
    const rng = new RNG(999);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0a1220, fog: true });
    const count = 220;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng.range(-0.02, 0.02);
      const r = rng.range(760, 1900);
      const h = rng.range(60, 460) * (r / 1900 + 0.45);
      p.set(Math.cos(a) * r, -40, Math.sin(a) * r);
      s.set(rng.range(40, 120), h, rng.range(40, 120));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(0, 1.5));
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.skyline = mesh;
    this.scene.add(mesh);
  }

  _archetype(kind, w, h, d, rng) {
    const parts = [];
    const uv = (v) => clamp(v, 0.5, 3.2);

    if (kind === 0) {
      // stepped tower: three setbacks with ledges
      const h1 = h * 0.46, h2 = h * 0.32, h3 = h * 0.22;
      parts.push(boxG(w, h1, d, 0, h1 / 2, 0, 1));
      parts.push(boxG(w * 1.04, 1.6, d * 1.04, 0, h1, 0, 0.4));
      parts.push(boxG(w * 0.74, h2, d * 0.74, 0, h1 + h2 / 2, 0, 0.85));
      parts.push(boxG(w * 0.78, 1.4, d * 0.78, 0, h1 + h2, 0, 0.35));
      parts.push(boxG(w * 0.48, h3, d * 0.48, 0, h1 + h2 + h3 / 2, 0, 0.7));
      // mast
      parts.push(boxG(0.9, h * 0.22, 0.9, 0, h + h * 0.11, 0, 0.2));
    } else if (kind === 1) {
      // finned slab — vertical ribs give it scale and shadow
      parts.push(boxG(w, h, d, 0, h / 2, 0, 1));
      const fins = Math.max(3, Math.floor(w / 5));
      for (let i = 0; i < fins; i++) {
        const x = -w / 2 + (i + 0.5) * (w / fins);
        parts.push(boxG(0.7, h * 0.96, 1.5, x, h / 2, d / 2 + 0.7, 0.2));
      }
      parts.push(boxG(w * 1.06, 2.2, d * 1.06, 0, h, 0, 0.3));
    } else if (kind === 2) {
      // crowned cylinder
      const r = Math.min(w, d) * 0.5;
      const cyl = new THREE.CylinderGeometry(r, r * 0.96, h, 20, 1);
      cyl.translate(0, h / 2, 0);
      parts.push(cyl);
      const crown = new THREE.TorusGeometry(r * 1.02, 0.9, 6, 22);
      crown.rotateX(Math.PI / 2);
      crown.translate(0, h - 1.2, 0);
      parts.push(crown);
      parts.push(boxG(r * 0.5, h * 0.35, r * 0.5, 0, h + h * 0.17, 0, 0.3));
    } else {
      // industrial block with rooftop plant
      parts.push(boxG(w, h, d, 0, h / 2, 0, 1.2));
      const tanks = 2 + Math.floor(rng.next() * 3);
      for (let i = 0; i < tanks; i++) {
        const t = new THREE.CylinderGeometry(1.6, 1.6, 4.5, 10);
        t.translate(rng.range(-w * 0.3, w * 0.3), h + 2.2, rng.range(-d * 0.3, d * 0.3));
        parts.push(t);
      }
      for (let i = 0; i < 3; i++) {
        parts.push(boxG(w * 0.9, 0.6, 0.8, 0, h * (0.3 + i * 0.22), d / 2 + 0.5, 0.25));
      }
      parts.push(boxG(0.7, h * 0.3, 0.7, w * 0.35, h + h * 0.15, d * 0.3, 0.15));
    }
    return parts;
  }

  _buildSegment(index, shadows, seed) {
    const rng = new RNG(seed);
    const group = new THREE.Group();
    group.position.z = SEG_START - index * SEG_LEN;

    const shellParts = [];
    const structureParts = [];
    const lightPositions = [];
    const detail = this.detail;

    for (const side of [-1, 1]) {
      // three depth bands per side: close, mid, far
      const bands = [
        { xMin: 26, xMax: 62, hMin: 26, hMax: 92, n: Math.round(4 * detail) },
        { xMin: 70, xMax: 150, hMin: 60, hMax: 190, n: Math.round(4 * detail) },
        { xMin: 165, xMax: 330, hMin: 90, hMax: 300, n: Math.round(3 * detail) },
      ];
      for (const band of bands) {
        for (let i = 0; i < Math.max(1, band.n); i++) {
          const w = rng.range(12, 30);
          const d = rng.range(12, 30);
          const h = rng.range(band.hMin, band.hMax);
          const x = side * rng.range(band.xMin, band.xMax);
          const z = rng.range(-SEG_LEN / 2 + 10, SEG_LEN / 2 - 10);
          const kind = Math.floor(rng.next() * 4);
          const parts = this._archetype(kind, w, h, d, rng);
          const rot = rng.chance(0.35) ? rng.range(-0.35, 0.35) : 0;
          for (const g of parts) {
            if (rot) g.rotateY(rot);
            g.translate(x, 0, z);
            (g.attributes.uv ? shellParts : structureParts).push(g);
          }
          // aviation light on the tallest edge
          lightPositions.push([x, h + (kind === 3 ? 8 : 3), z]);
        }
      }
      // suspended infrastructure: sky bridges spanning toward the road
      if (rng.chance(0.8)) {
        const z = rng.range(-SEG_LEN / 2, SEG_LEN / 2);
        const y = rng.range(30, 80);
        const len = rng.range(30, 60);
        structureParts.push(boxG(len, 2.4, 5, side * (30 + len / 2), y, z, 1));
        structureParts.push(boxG(2, 8, 2, side * 30, y - 5, z, 0.4));
      }
    }

    const shell = new THREE.Mesh(mergeGeometries(shellParts, false), this.materials.shell);
    if (shadows) { shell.castShadow = true; shell.receiveShadow = true; }
    group.add(shell);

    if (structureParts.length) {
      const st = new THREE.Mesh(mergeGeometries(structureParts, false), this.materials.structure);
      if (shadows) st.castShadow = true;
      group.add(st);
    }

    // aviation lights (one merged mesh, blinking via material opacity)
    const lightGeo = new THREE.SphereGeometry(0.55, 6, 5);
    const lights = new THREE.InstancedMesh(lightGeo, this.materials.aviation, lightPositions.length);
    const m = new THREE.Matrix4();
    lightPositions.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      lights.setMatrixAt(i, m);
    });
    lights.instanceMatrix.needsUpdate = true;
    group.add(lights);

    // neon billboards facing the highway
    const nBill = 2 + Math.floor(rng.next() * 2);
    for (let i = 0; i < nBill; i++) {
      const side = rng.chance(0.5) ? 1 : -1;
      const w = rng.range(10, 20);
      const h = w * 0.5;
      const mat = new THREE.MeshBasicMaterial({
        map: billboardTexture(Math.floor(rng.next() * 9) + 1),
        transparent: true, opacity: 0.95, side: THREE.DoubleSide,
        toneMapped: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(side * rng.range(24, 46), rng.range(18, 62), rng.range(-SEG_LEN / 2, SEG_LEN / 2));
      plane.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(plane);
      this.billboards.push({ mesh: plane, speed: rng.range(0.01, 0.05) });
    }

    // large holographic volume floating over the road side
    if (rng.chance(0.55)) {
      const size = rng.range(14, 26);
      const mat = this.materials.holo.clone();
      mat.map = billboardTexture(Math.floor(rng.next() * 9) + 1);
      mat.color = new THREE.Color(rng.chance(0.5) ? 0x7fd9ff : 0xc07bff);
      const holo = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size), mat);
      holo.position.set(rng.chance(0.5) ? 1 : -1 * rng.range(20, 50), rng.range(35, 70), rng.range(-60, 60));
      group.add(holo);
      this.holos.push({ mesh: holo, spin: rng.range(0.05, 0.16), bob: rng.range(0.2, 0.6) });
    }

    this.scene.add(group);
    this.segments.push({ group, index });
  }

  update(dt, cameraZ, cameraX = 0) {
    this._t += dt;
    const span = SEG_COUNT * SEG_LEN;
    for (const seg of this.segments) {
      if (seg.group.position.z > cameraZ + 2 * SEG_LEN) seg.group.position.z -= span;
    }
    for (const b of this.billboards) {
      if (b.mesh.material.map) {
        b.mesh.material.map.offset.x += b.speed * dt * 0.06;
      }
    }
    for (const h of this.holos) {
      h.mesh.rotation.y += h.spin * dt;
      h.mesh.position.y += Math.sin(this._t * 0.6 + h.spin * 20) * h.bob * dt;
    }
    // aviation strobe
    const blink = Math.sin(this._t * 2.4) > 0.75 ? 1 : 0.12;
    this.materials.aviation.color.setRGB(1 * blink, 0.16 * blink, 0.22 * blink);

    if (this.skyline) {
      this.skyline.position.set(cameraX, 0, cameraZ);
    }
  }

  dispose() {
    for (const seg of this.segments) this.scene.remove(seg.group);
    this.segments.length = 0;
    if (this.skyline) { this.scene.remove(this.skyline); this.skyline.geometry.dispose(); }
    for (const m of Object.values(this.materials)) m.dispose?.();
  }
}
