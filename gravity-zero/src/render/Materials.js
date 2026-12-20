import * as THREE from 'three';
import { RNG } from '../core/mathx.js';

const cache = new Map();

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  return [c, c.getContext('2d')];
}

function tex(c, { repeat = 1, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Wet asphalt: dark base, grain, patches, faint tyre polish. */
export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const S = 512;
  const [c, g] = canvas(S);
  const rng = new RNG(9001);
  g.fillStyle = '#0b0d12'; g.fillRect(0, 0, S, S);
  // grain
  for (let i = 0; i < 22000; i++) {
    const v = 12 + rng.next() * 26;
    g.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + rng.next() * 0.5})`;
    g.fillRect(rng.next() * S, rng.next() * S, 1.4, 1.4);
  }
  // wet patches (slightly bluish, glossy)
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * S, y = rng.next() * S, r = rng.range(18, 90);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(24,36,58,0.55)');
    grd.addColorStop(1, 'rgba(10,12,18,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // tar seams
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = 'rgba(4,6,10,0.8)'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(rng.next() * S, 0);
    g.bezierCurveTo(rng.next() * S, S * 0.33, rng.next() * S, S * 0.66, rng.next() * S, S);
    g.stroke();
  }
  const t = tex(c, { repeat: 1 });
  cache.set('asphalt', t);
  return t;
}

/** Roughness map for asphalt: puddles are smooth (dark), asphalt is rough (light). */
export function asphaltRoughness() {
  if (cache.has('asphaltR')) return cache.get('asphaltR');
  const S = 512;
  const [c, g] = canvas(S);
  const rng = new RNG(4242);
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 30; i++) {
    const x = rng.next() * S, y = rng.next() * S, r = rng.range(20, 110);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(18,18,18,0.95)');
    grd.addColorStop(1, 'rgba(180,180,180,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = tex(c, { repeat: 1, srgb: false });
  cache.set('asphaltR', t);
  return t;
}

/** Building facade: dark panels + a grid of lit windows with varied temperature. */
export function facadeTexture(seed = 7, cols = 8, rows = 22) {
  const key = `facade-${seed}-${cols}-${rows}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const [c, g] = canvas(S);
  const rng = new RNG(seed);
  g.fillStyle = '#080b12'; g.fillRect(0, 0, S, S);
  // structural grid
  g.strokeStyle = 'rgba(120,150,190,0.07)'; g.lineWidth = 1;
  const cw = S / cols, ch = S / rows;
  for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, S); g.stroke(); }
  for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * ch); g.lineTo(S, j * ch); g.stroke(); }
  // windows
  const warm = ['#ffb066', '#ffd39a', '#ff8f4a'];
  const cool = ['#9fe6ff', '#6fc6ff', '#cfe9ff', '#8fb8ff'];
  for (let j = 0; j < rows; j++) {
    const floorLit = rng.chance(0.62);
    for (let i = 0; i < cols; i++) {
      if (!floorLit && rng.chance(0.55)) continue;
      if (rng.chance(0.26)) continue;
      const palette = rng.chance(0.28) ? warm : cool;
      const col = palette[Math.floor(rng.next() * palette.length)];
      const a = 0.25 + rng.next() * 0.75;
      g.fillStyle = col;
      g.globalAlpha = a * 0.5;
      g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.22, cw * 0.64, ch * 0.5);
      g.globalAlpha = a;
      g.fillRect(i * cw + cw * 0.26, j * ch + ch * 0.3, cw * 0.48, ch * 0.32);
    }
  }
  g.globalAlpha = 1;
  const t = tex(c, { repeat: 1 });
  cache.set(key, t);
  return t;
}

/** Emissive-only version of a facade (pure black except lit windows) for bloom control. */
export function facadeEmissive(seed = 7, cols = 8, rows = 22) {
  const key = `facadeE-${seed}-${cols}-${rows}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const [c, g] = canvas(S);
  const rng = new RNG(seed);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const cw = S / cols, ch = S / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (rng.chance(0.62)) continue;
      const warm = rng.chance(0.3);
      g.fillStyle = warm ? 'rgba(255,170,90,1)' : 'rgba(140,215,255,1)';
      g.globalAlpha = 0.35 + rng.next() * 0.65;
      g.fillRect(i * cw + cw * 0.26, j * ch + ch * 0.3, cw * 0.48, ch * 0.32);
    }
  }
  g.globalAlpha = 1;
  const t = tex(c, { repeat: 1 });
  cache.set(key, t);
  return t;
}

/** Neon billboard art — abstract, no external fonts required. */
export function billboardTexture(seed = 3) {
  const key = `bill-${seed}`;
  if (cache.has(key)) return cache.get(key);
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rng = new RNG(seed * 97);
  g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H);

  const hue = rng.pick([[57, 224, 255], [255, 62, 165], [164, 92, 255], [255, 155, 61]]);
  const c1 = `rgba(${hue[0]},${hue[1]},${hue[2]},1)`;

  // scanlines
  for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(0, y, W, 1); }
  // graphic mark
  g.strokeStyle = c1; g.lineWidth = 3; g.globalAlpha = 0.9;
  const kind = Math.floor(rng.next() * 3);
  if (kind === 0) {
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.arc(W * 0.28, H * 0.5, 20 + i * 16, 0.6 + i * 0.4, 3.2 + i * 0.4); g.stroke();
    }
  } else if (kind === 1) {
    for (let i = 0; i < 7; i++) {
      const w = 18 + rng.next() * 40;
      g.fillStyle = `rgba(${hue[0]},${hue[1]},${hue[2]},${0.2 + rng.next() * 0.6})`;
      g.fillRect(W * 0.08 + i * 26, H * 0.28 + rng.next() * 40, w * 0.5, H * 0.44);
    }
  } else {
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = W * 0.08 + (i / 24) * W * 0.38;
      const y = H * 0.5 + Math.sin(i * 0.9) * 34 * rng.range(0.6, 1.2);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  // type block (drawn as bars — no font dependency, still reads as signage)
  g.globalAlpha = 1;
  const tx = W * 0.56;
  for (let row = 0; row < 3; row++) {
    const words = 2 + Math.floor(rng.next() * 2);
    for (let wI = 0; wI < words; wI++) {
      const w = 26 + rng.next() * 58;
      const h = 12 + rng.next() * 8;
      g.fillStyle = row === 0 ? c1 : 'rgba(220,235,255,0.82)';
      g.fillRect(tx + wI * 74, H * 0.32 + row * 42, w, h);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Radial glow sprite used for sparks, aviation lights, engine haze. */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const key = `glow-${inner}-${outer}`;
  if (cache.has(key)) return cache.get(key);
  const S = 128;
  const [c, g] = canvas(S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, inner.replace(/,1\)$/, ',0.55)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Carbon-fibre-ish micro pattern for body panels. */
export function carbonTexture() {
  if (cache.has('carbon')) return cache.get('carbon');
  const S = 256;
  const [c, g] = canvas(S);
  const step = 8;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const on = ((x / step + y / step) % 2) === 0;
      g.fillStyle = on ? '#14171d' : '#0c0e13';
      g.fillRect(x, y, step, step);
      g.fillStyle = 'rgba(255,255,255,0.035)';
      g.fillRect(x, y, step, 1);
    }
  }
  const t = tex(c, { repeat: 3, srgb: true });
  cache.set('carbon', t);
  return t;
}

/** Soft additive streak used to fake neon reflections on the wet road. */
export function streakTexture() {
  if (cache.has('streak')) return cache.get('streak');
  const W = 32, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, 'rgba(255,255,255,0.0)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0.0)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // horizontal falloff
  const side = g.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.5, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = side; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('streak', t);
  return t;
}
