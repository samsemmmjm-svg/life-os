export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => t * t * (3 - 2 * t);
export const damp = (cur, target, k, dt) => lerp(cur, target, 1 - Math.exp(-k * dt));
export const rad = (d) => (d * Math.PI) / 180;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed = 7) { this._r = mulberry32(seed); }
  next() { return this._r(); }
  range(a, b) { return a + this._r() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this._r() * arr.length) % arr.length]; }
  chance(p) { return this._r() < p; }
  sym(s) { return (this._r() * 2 - 1) * s; }
}

/** Axis-aligned box test in 2D (x/z) used by the walkable-volume collision. */
export function insideXZ(x, z, box, pad = 0) {
  return x >= box.x0 + pad && x <= box.x1 - pad && z >= box.z0 + pad && z <= box.z1 - pad;
}

/**
 * Slide-aware movement resolution against a set of walkable rectangles.
 * The player may only stand inside the union; each axis is tried separately so
 * walls produce a clean slide instead of a hard stop.
 */
export function resolveMove(x, z, dx, dz, volumes, radius, blockers = []) {
  const walkable = (px, pz) => volumes.some((v) => insideXZ(px, pz, v, radius));
  const blocked = (px, pz) => blockers.some((b) => !insideXZ(x, z, b, radius) && insideXZ(px, pz, b, -radius));
  const free = (px, pz) => walkable(px, pz) && !blocked(px, pz);
  let nx = x, nz = z;
  if (free(x + dx, z)) nx = x + dx;
  if (free(nx, z + dz)) nz = z + dz;
  return { x: nx, z: nz };
}
