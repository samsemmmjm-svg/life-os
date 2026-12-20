// Small, dependency-free math helpers + deterministic RNG.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smoothstep = (t) => t * t * (3 - 2 * t);
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;

/** Frame-rate independent exponential smoothing. k = "how fast", higher = snappier. */
export const damp = (current, target, k, dt) => lerp(current, target, 1 - Math.exp(-k * dt));

/** mulberry32 — deterministic seeded PRNG. Same seed => same city, always. */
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
  constructor(seed = 1337) { this._r = mulberry32(seed); }
  next() { return this._r(); }
  range(a, b) { return a + this._r() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this._r() * arr.length) % arr.length]; }
  chance(p) { return this._r() < p; }
  /** signed value in [-s, s] */
  sym(s) { return (this._r() * 2 - 1) * s; }
}

/** Deterministic value noise in 1D, used for curve/slope shaping. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n) => {
    let t = Math.imul((n ^ seed) + 0x9e3779b9, 0x85ebca6b);
    t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  return lerp(h(i), h(i + 1), smoothstep(f)) * 2 - 1;
}
