import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Accumulates static geometry per material and merges it into one draw call each. */
export class Builder {
  constructor(materials) {
    this.M = materials;
    this.buckets = new Map();
  }
  add(key, geo) {
    if (!geo) return;
    if (!this.buckets.has(key)) this.buckets.set(key, []);
    this.buckets.get(key).push(geo);
  }
  box(key, w, h, d, x, y, z, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.add(key, g);
    return g;
  }
  /** Box drawn in world-space bounds (y0..y1 etc). */
  span(key, x0, x1, y0, y1, z0, z1) {
    return this.box(key, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }
  cyl(key, rTop, rBot, h, x, y, z, seg = 12, rotX = 0, rotZ = 0) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    if (rotX) g.rotateX(rotX);
    if (rotZ) g.rotateZ(rotZ);
    g.translate(x, y, z);
    this.add(key, g);
    return g;
  }
  build(parent, { shadows = true } = {}) {
    const out = new THREE.Group();
    for (const [key, list] of this.buckets) {
      const mat = this.M[key];
      if (!mat) { console.warn('[abyss] missing material', key); continue; }
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!geo) { console.warn('[abyss] merge failed for', key); continue; }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = shadows && !mat.transparent;
      mesh.receiveShadow = shadows;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      out.add(mesh);
    }
    parent.add(out);
    return out;
  }
}

/* ─────────────────────────── reusable machinery ─────────────────────────── */

export function pipeRun(b, key, from, to, radius = 0.09, curve = 0.0, seg = 12) {
  const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to);
  const mid = a.clone().lerp(c, 0.5);
  mid.y -= curve;
  const path = new THREE.CatmullRomCurve3([a, mid, c]);
  const g = new THREE.TubeGeometry(path, seg, radius, 8, false);
  b.add(key, g);
  // flanges
  const n = Math.max(2, Math.round(a.distanceTo(c) / 2.4));
  for (let i = 1; i < n; i++) {
    const p = path.getPoint(i / n);
    const ring = new THREE.TorusGeometry(radius * 1.5, radius * 0.34, 6, 12);
    ring.lookAt(path.getTangent(i / n));
    ring.translate(p.x, p.y, p.z);
    b.add('darkMetal', ring);
  }
}

export function cable(b, from, to, sag = 0.7, radius = 0.028) {
  const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to);
  const mid = a.clone().lerp(c, 0.5); mid.y -= sag;
  const path = new THREE.CatmullRomCurve3([a, mid, c]);
  b.add('cable', new THREE.TubeGeometry(path, 16, radius, 5, false));
}

export function bolts(b, x, y, z, radius = 0.12, count = 8, key = 'darkMetal') {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    b.cyl(key, 0.022, 0.022, 0.03, x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, 6, Math.PI / 2);
  }
}

export function ventGrille(b, x, y, z, w = 1.0, h = 0.55, facing = 'z') {
  const depth = 0.08;
  if (facing === 'z') {
    b.box('darkMetal', w, h, depth, x, y, z);
    for (let i = 0; i < 6; i++) {
      const yy = y - h / 2 + 0.08 + i * (h - 0.16) / 5;
      b.box('metal', w * 0.86, 0.022, depth * 1.4, x, yy, z + 0.02);
    }
  } else {
    b.box('darkMetal', depth, h, w, x, y, z);
    for (let i = 0; i < 6; i++) {
      const yy = y - h / 2 + 0.08 + i * (h - 0.16) / 5;
      b.box('metal', depth * 1.4, 0.022, w * 0.86, x + 0.02, yy, z);
    }
  }
}

export function valveWheel(b, x, y, z, radius = 0.3, axis = 'x') {
  const torus = new THREE.TorusGeometry(radius, 0.035, 6, 18);
  if (axis === 'x') torus.rotateY(Math.PI / 2);
  if (axis === 'z') torus.rotateX(Math.PI / 2);
  torus.translate(x, y, z);
  b.add('rust', torus);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const bar = new THREE.BoxGeometry(radius * 2, 0.03, 0.03);
    if (axis === 'z') bar.rotateY(a); else bar.rotateX(a);
    if (axis === 'x') bar.rotateY(Math.PI / 2);
    bar.translate(x, y, z);
    b.add('metal', bar);
  }
  b.cyl('metal', 0.05, 0.05, 0.16, x, y, z, 8, axis === 'x' ? 0 : Math.PI / 2, 0);
}

export function locker(b, x, z, ry = 0, count = 3) {
  for (let i = 0; i < count; i++) {
    const ox = Math.cos(ry) * (i * 0.62), oz = -Math.sin(ry) * (i * 0.62);
    b.box('wallLower', 0.58, 1.9, 0.5, x + ox, 0.95, z + oz, ry);
    b.box('darkMetal', 0.5, 0.03, 0.02, x + ox, 1.35, z + oz + 0.26 * Math.cos(ry), ry);
    b.box('ledGreen', 0.035, 0.035, 0.02, x + ox + 0.2 * Math.cos(ry), 1.55, z + oz + 0.26 * Math.cos(ry), ry);
  }
}

export function crateStack(b, x, z, r = 0) {
  const sizes = [[0.9, 0.7, 0.9], [0.8, 0.6, 0.8], [0.6, 0.5, 0.6]];
  let y = 0;
  for (const [w, h, d] of sizes) {
    b.box('darkMetal', w, h, d, x + r * 0.1, y + h / 2, z, r);
    b.box('hazard', w * 1.01, 0.06, d * 1.01, x + r * 0.1, y + h * 0.62, z, r);
    y += h;
  }
}

export function barrel(b, x, z, key = 'rust') {
  b.cyl(key, 0.28, 0.28, 0.92, x, 0.46, z, 14);
  b.cyl('darkMetal', 0.29, 0.29, 0.06, x, 0.72, z, 14);
  b.cyl('darkMetal', 0.29, 0.29, 0.06, x, 0.24, z, 14);
}

export function ceilingLamp(b, x, y, z, len = 1.6, key = 'lampCold') {
  b.box('darkMetal', len + 0.16, 0.09, 0.22, x, y + 0.05, z);
  b.box(key, len, 0.035, 0.15, x, y, z);
  b.box('darkMetal', 0.05, 0.14, 0.05, x - len / 2 + 0.1, y + 0.13, z);
  b.box('darkMetal', 0.05, 0.14, 0.05, x + len / 2 - 0.1, y + 0.13, z);
}

export function monitor(b, x, y, z, w = 0.9, h = 0.55, ry = 0, key = 'screen') {
  b.box('darkMetal', w + 0.07, h + 0.07, 0.06, x, y, z, ry);
  b.box(key, w, h, 0.012, x + Math.sin(ry) * 0.04, y, z + Math.cos(ry) * 0.04, ry);
  b.box('darkMetal', 0.05, 0.16, 0.05, x, y - h / 2 - 0.08, z, ry);
}

export function desk(b, x, z, w = 1.6, d = 0.7, ry = 0) {
  b.box('darkMetal', w, 0.06, d, x, 0.76, z, ry);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box('metal', 0.05, 0.76, 0.05, x + sx * (w / 2 - 0.08), 0.38, z + sz * (d / 2 - 0.08), ry);
  }
}

export function ladder(b, x, z, y0, y1) {
  for (const sx of [-0.22, 0.22]) b.box('metal', 0.04, y1 - y0, 0.04, x + sx, (y0 + y1) / 2, z);
  for (let y = y0 + 0.3; y < y1; y += 0.34) b.box('metal', 0.44, 0.03, 0.03, x, y, z);
}

export function railing(b, x0, x1, y, z) {
  b.box('metal', x1 - x0, 0.045, 0.045, (x0 + x1) / 2, y + 0.95, z);
  b.box('metal', x1 - x0, 0.03, 0.03, (x0 + x1) / 2, y + 0.5, z);
  const n = Math.max(2, Math.round((x1 - x0) / 1.4));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * (x1 - x0);
    b.box('metal', 0.045, 1.0, 0.045, x, y + 0.5, z);
  }
}

/** Wall-mounted industrial detail: pipes, conduit, junction boxes. */
export function wallServices(b, x, z, dir = 'z', length = 6, y = 2.4) {
  const horiz = dir === 'z';
  const p = (t, dy) => horiz ? [x + dy, y + t * 0, z + t] : [x + t, y, z + dy];
  if (horiz) {
    pipeRun(b, 'metal', [x + 0.16, y, z], [x + 0.16, y, z + length], 0.08, 0.05, 8);
    pipeRun(b, 'rust', [x + 0.30, y - 0.22, z], [x + 0.30, y - 0.22, z + length], 0.05, 0.03, 8);
    pipeRun(b, 'darkMetal', [x + 0.08, y - 0.5, z], [x + 0.08, y - 0.5, z + length], 0.035, 0.0, 8);
    for (let i = 0.6; i < length; i += 1.8) {
      b.box('darkMetal', 0.34, 0.4, 0.14, x + 0.18, y + 0.34, z + i);
    }
  } else {
    pipeRun(b, 'metal', [x, y, z + 0.16], [x + length, y, z + 0.16], 0.08, 0.05, 8);
    pipeRun(b, 'rust', [x, y - 0.22, z + 0.30], [x + length, y - 0.22, z + 0.30], 0.05, 0.03, 8);
    for (let i = 0.6; i < length; i += 1.8) {
      b.box('darkMetal', 0.14, 0.4, 0.34, x + i, y + 0.34, z + 0.18);
    }
  }
}
