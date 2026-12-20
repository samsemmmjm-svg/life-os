import * as THREE from 'three';

/**
 * Lofted hull from superellipse cross-sections. Gives a sculpted, bevelled body
 * instead of stacked primitives: width/height/offset vary per station, and the
 * exponent controls how "boxy" vs "rounded" each section is.
 *
 * stations: [{ z, w, h, y? , expo? }] ordered nose -> tail
 */
export function loftHull(stations, { radial = 30, close = true } = {}) {
  const rings = [];
  for (const s of stations) {
    const pts = [];
    const e = s.expo ?? 3.2;
    const yo = s.y ?? 0;
    for (let i = 0; i < radial; i++) {
      const t = (i / radial) * Math.PI * 2;
      const ct = Math.cos(t), st = Math.sin(t);
      const x = s.w * Math.sign(ct) * Math.pow(Math.abs(ct), 2 / e);
      const y = yo + s.h * Math.sign(st) * Math.pow(Math.abs(st), 2 / e);
      pts.push(new THREE.Vector3(x, y, s.z));
    }
    rings.push(pts);
  }

  const pos = [];
  const idx = [];
  for (const ring of rings) for (const p of ring) pos.push(p.x, p.y, p.z);

  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < radial; i++) {
      const a = r * radial + i;
      const b = r * radial + (i + 1) % radial;
      const c = (r + 1) * radial + i;
      const d = (r + 1) * radial + (i + 1) % radial;
      idx.push(a, c, b, b, c, d);
    }
  }

  if (close) {
    // nose cap
    const noseIdx = pos.length / 3;
    pos.push(0, stations[0].y ?? 0, stations[0].z);
    for (let i = 0; i < radial; i++) idx.push(noseIdx, (i + 1) % radial, i);
    // tail cap
    const tailBase = (rings.length - 1) * radial;
    const tailIdx = pos.length / 3;
    const last = stations[stations.length - 1];
    pos.push(0, last.y ?? 0, last.z);
    for (let i = 0; i < radial; i++) idx.push(tailIdx, tailBase + i, tailBase + (i + 1) % radial);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  ensureOutward(geo);
  return geo;
}

/** Extrude a 2D profile (z,y pairs) along X — used for angled wings and fins. */
export function extrudeProfileX(profile, x0, x1, thicknessTaper = 1) {
  const n = profile.length;
  const pos = [];
  const idx = [];
  // two side faces plus a rim
  for (let i = 0; i < n; i++) {
    const [z, y] = profile[i];
    pos.push(x0, y, z);
  }
  for (let i = 0; i < n; i++) {
    const [z, y] = profile[i];
    const t = x1 - x0;
    pos.push(x0 + t * thicknessTaper, y, z);
  }
  // side quads (rim)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(i, j, n + i, j, n + j, n + i);
  }
  // caps: fan triangulation around centroid (profiles are convex-ish)
  const cz = profile.reduce((a, p) => a + p[0], 0) / n;
  const cy = profile.reduce((a, p) => a + p[1], 0) / n;
  const c0 = pos.length / 3; pos.push(x0, cy, cz);
  const c1 = pos.length / 3; pos.push(x0 + (x1 - x0) * thicknessTaper, cy, cz);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(c0, j, i);
    idx.push(c1, n + i, n + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  ensureOutward(geo);
  return geo;
}

/** Signed volume of a closed triangle mesh (positive = outward-facing winding). */
export function signedVolume(geo) {
  const p = geo.attributes.position.array;
  const index = geo.index ? geo.index.array : null;
  const count = index ? index.length : p.length / 3;
  let vol = 0;
  const ax = new THREE.Vector3(), bx = new THREE.Vector3(), cx = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    const i0 = index ? index[i] : i;
    const i1 = index ? index[i + 1] : i + 1;
    const i2 = index ? index[i + 2] : i + 2;
    ax.fromArray(p, i0 * 3); bx.fromArray(p, i1 * 3); cx.fromArray(p, i2 * 3);
    vol += ax.dot(bx.clone().cross(cx)) / 6;
  }
  return vol;
}

/** Flip winding if the mesh is inside-out. Cheap insurance against invisible parts. */
export function ensureOutward(geo) {
  if (signedVolume(geo) < 0) {
    const index = geo.index;
    if (!index) return geo;
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t;
    }
    index.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

/** Structural validation used by the node test-suite (no WebGL needed). */
export function validateGeometry(geo, name = 'geo') {
  const p = geo.attributes.position.array;
  const problems = [];
  for (let i = 0; i < p.length; i++) {
    if (!Number.isFinite(p[i])) { problems.push(`${name}: non-finite vertex at ${i}`); break; }
  }
  if (geo.index) {
    const arr = geo.index.array;
    const maxVert = p.length / 3;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] < 0 || arr[i] >= maxVert) { problems.push(`${name}: index out of range at ${i}`); break; }
    }
    if (arr.length % 3 !== 0) problems.push(`${name}: index length not divisible by 3`);
  }
  const nrm = geo.attributes.normal?.array;
  if (!nrm) problems.push(`${name}: missing normals`);
  else {
    for (let i = 0; i < nrm.length; i++) {
      if (!Number.isFinite(nrm[i])) { problems.push(`${name}: non-finite normal at ${i}`); break; }
    }
  }
  const vol = signedVolume(geo);
  if (vol <= 0) problems.push(`${name}: winding looks inverted (volume ${vol.toFixed(4)})`);
  geo.computeBoundingBox();
  const size = new THREE.Vector3();
  geo.boundingBox.getSize(size);
  return {
    name, ok: problems.length === 0, problems,
    tris: (geo.index ? geo.index.count : p.length / 3) / 3,
    size: { x: +size.x.toFixed(3), y: +size.y.toFixed(3), z: +size.z.toFixed(3) },
    volume: +vol.toFixed(4),
  };
}
