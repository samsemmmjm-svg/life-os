import * as THREE from 'three';
import { RNG } from '../core/mathx.js';

const cache = new Map();
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const toTex = (c, { srgb = true, repeat = [1, 1] } = {}) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
};
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

/* ─────────────────────────── surfaces ─────────────────────────── */

export const concrete = () => memo('concrete', () => {
  const S = 512; const [c, g] = cv(S); const r = new RNG(11);
  g.fillStyle = '#20262c'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 24000; i++) {
    const v = 24 + r.next() * 34;
    g.fillStyle = `rgba(${v},${v + 3},${v + 6},${0.15 + r.next() * 0.35})`;
    g.fillRect(r.next() * S, r.next() * S, 1.6, 1.6);
  }
  for (let i = 0; i < 14; i++) {           // damp patches
    const x = r.next() * S, y = r.next() * S, rad = r.range(30, 130);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(8,14,20,0.55)');
    grd.addColorStop(1, 'rgba(20,26,32,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  for (let i = 0; i < 9; i++) {            // hairline cracks
    g.strokeStyle = 'rgba(6,9,13,.75)'; g.lineWidth = r.range(0.6, 1.8);
    g.beginPath();
    let x = r.next() * S, y = r.next() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += r.sym(46); y += r.range(14, 52);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return toTex(c, { repeat: [2, 2] });
});

export const panel = () => memo('panel', () => {
  const S = 512; const [c, g] = cv(S); const r = new RNG(23);
  g.fillStyle = '#2b333b'; g.fillRect(0, 0, S, S);
  const cols = 4, rows = 4, w = S / cols, h = S / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const v = 34 + r.next() * 16;
    g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    g.fillRect(i * w + 1.5, j * h + 1.5, w - 3, h - 3);
    g.strokeStyle = 'rgba(8,11,15,.85)'; g.lineWidth = 2.4;
    g.strokeRect(i * w + 1.5, j * h + 1.5, w - 3, h - 3);
    // rivets
    g.fillStyle = 'rgba(120,140,158,.5)';
    for (const [rx, ry] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) {
      g.beginPath(); g.arc(i * w + rx, j * h + ry, 2.1, 0, 7); g.fill();
    }
    // grime
    g.fillStyle = `rgba(10,14,18,${r.range(0.02, 0.16)})`;
    g.fillRect(i * w + 3, j * h + 3, w - 6, h - 6);
  }
  for (let i = 0; i < 40; i++) {           // rust streaks
    const x = r.next() * S;
    const grd = g.createLinearGradient(x, 0, x + r.sym(8), S);
    grd.addColorStop(0, 'rgba(96,52,24,.22)');
    grd.addColorStop(1, 'rgba(96,52,24,0)');
    g.fillStyle = grd; g.fillRect(x, r.range(0, S * 0.6), r.range(2, 9), S);
  }
  return toTex(c, { repeat: [1, 1] });
});

export const grate = () => memo('grate', () => {
  const S = 256; const [c, g] = cv(S);
  g.fillStyle = '#0a0f14'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#3b464f';
  const bar = 22;
  for (let y = 0; y < S; y += 42) g.fillRect(0, y, S, bar);
  g.fillStyle = '#333d45';
  for (let x = 0; x < S; x += 84) g.fillRect(x, 0, 12, S);
  return toTex(c, { repeat: [3, 3] });
});

export const hazard = () => memo('hazard', () => {
  const S = 256; const [c, g] = cv(S);
  g.fillStyle = '#1a1d20'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(226,168,46,.82)'; g.lineWidth = 26;
  for (let i = -S; i < S * 2; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
  }
  g.fillStyle = 'rgba(10,12,14,.45)'; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: [4, 1] });
});

export const frosted = () => memo('frosted', () => {
  const S = 512; const [c, g] = cv(S); const r = new RNG(5);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {          // smudges + mineral streaks on glass
    const x = r.next() * S, y = r.next() * S, rad = r.range(1, 16);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(190,225,245,${r.range(0.02, 0.10)})`);
    grd.addColorStop(1, 'rgba(190,225,245,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  for (let i = 0; i < 26; i++) {           // condensation runs
    const x = r.next() * S;
    g.strokeStyle = `rgba(200,235,255,${r.range(0.03, 0.10)})`;
    g.lineWidth = r.range(1, 4);
    g.beginPath(); g.moveTo(x, r.next() * S * 0.4); g.lineTo(x + r.sym(10), S); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
});

export const screen = (seed = 3) => memo('screen' + seed, () => {
  const W = 256, H = 256; const [c, g] = cv(W, H); const r = new RNG(seed * 31);
  g.fillStyle = '#04121a'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(120,235,255,.14)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  for (let i = 0; i < 22; i++) {
    g.fillStyle = r.chance(0.3) ? 'rgba(255,180,90,.5)' : 'rgba(120,225,255,.55)';
    const w = r.range(20, 150);
    g.fillRect(14, 16 + i * 10, w, 3);
  }
  g.strokeStyle = 'rgba(120,230,255,.45)'; g.lineWidth = 1.5;
  g.beginPath();
  for (let x = 0; x < W; x += 4) g.lineTo(x, H * 0.72 + Math.sin(x * 0.09 + seed) * 12 + r.sym(3));
  g.stroke();
  return toTex(c);
});

export const caustics = () => memo('caustics', () => {
  const S = 512; const [c, g] = cv(S);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * S, y = Math.random() * S, rad = 20 + Math.random() * 90;
    const grd = g.createRadialGradient(x, y, rad * 0.55, x, y, rad);
    grd.addColorStop(0, 'rgba(90,200,255,0)');
    grd.addColorStop(0.75, 'rgba(120,220,255,.16)');
    grd.addColorStop(1, 'rgba(90,200,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  return toTex(c, { repeat: [1, 1] });
});

/* ─────────────────────────── material set ─────────────────────────── */

export function buildMaterials(envMap, settings) {
  const std = (params) => new THREE.MeshStandardMaterial({ envMap, ...params });
  const M = {
    concrete: std({ map: concrete(), color: 0x8892a0, roughness: 0.92, metalness: 0.05, envMapIntensity: 0.35 }),
    wallLower: std({ map: panel(), color: 0x7e8b98, roughness: 0.62, metalness: 0.55, envMapIntensity: 0.75 }),
    floor: std({
      map: panel(), color: 0x8a97a4, roughness: 0.34, metalness: 0.72,
      envMapIntensity: 1.15, roughnessMap: null,
    }),
    metal: std({ color: 0x9aa8b6, roughness: 0.42, metalness: 0.9, envMapIntensity: 1.0 }),
    darkMetal: std({ color: 0x39424c, roughness: 0.55, metalness: 0.85, envMapIntensity: 0.8 }),
    rubber: std({ color: 0x11151a, roughness: 0.95, metalness: 0.05 }),
    grating: std({ map: grate(), color: 0x7a8794, roughness: 0.55, metalness: 0.8, envMapIntensity: 0.7 }),
    hazard: std({ map: hazard(), color: 0xb9c0c8, roughness: 0.6, metalness: 0.4 }),
    rust: std({ color: 0x6b4a33, roughness: 0.85, metalness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x9fd4e8, metalness: 0.0, roughness: 0.06, transparent: true, opacity: 0.16,
      envMap, envMapIntensity: 1.6, transmission: 0, side: THREE.DoubleSide,
      depthWrite: false,
    }),
    glassSmudge: new THREE.MeshBasicMaterial({
      map: frosted(), transparent: true, opacity: 0.3, depthWrite: false,
      blending: THREE.AdditiveBlending, color: 0x9dc8e0,
    }),
    water: new THREE.MeshStandardMaterial({
      color: 0x0b2b3a, roughness: 0.06, metalness: 0.9, transparent: true, opacity: 0.82,
      envMap, envMapIntensity: 1.4,
    }),
    screen: new THREE.MeshBasicMaterial({ map: screen(3), toneMapped: false }),
    screen2: new THREE.MeshBasicMaterial({ map: screen(7), toneMapped: false }),
    ledCyan: new THREE.MeshBasicMaterial({ color: 0x6fe6ff, toneMapped: false }),
    ledRed: new THREE.MeshBasicMaterial({ color: 0xff3344, toneMapped: false }),
    ledAmber: new THREE.MeshBasicMaterial({ color: 0xffb057, toneMapped: false }),
    ledGreen: new THREE.MeshBasicMaterial({ color: 0x5cffa8, toneMapped: false }),
    lampCold: new THREE.MeshBasicMaterial({ color: 0xd8f0ff, toneMapped: false }),
    caustics: new THREE.MeshBasicMaterial({
      map: caustics(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, color: 0x8fd8ff,
    }),
    cable: std({ color: 0x0d1116, roughness: 0.8, metalness: 0.3 }),
  };
  M.glass.renderOrder = 2;
  return M;
}
