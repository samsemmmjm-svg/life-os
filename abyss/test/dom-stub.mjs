/* Minimal DOM/WebGL-free environment so the world-building code can be exercised in Node. */

function makeCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    canvas: null, globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic', shadowBlur: 0, shadowColor: '#000',
    lineCap: 'butt', lineJoin: 'miter', filter: 'none',
    fillRect: noop, clearRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, arcTo: noop, ellipse: noop, rect: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, fill: noop, stroke: noop, clip: noop,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, setTransform: noop,
    setLineDash: noop, fillText: noop, strokeText: noop, drawImage: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    createPattern: () => null, measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    putImageData: noop, createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
  };
  return ctx;
}

export function makeCanvas() {
  const c = {
    width: 256, height: 256, style: {},
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,',
    addEventListener: () => {}, removeEventListener: () => {},
  };
  const ctx = makeCtx();
  ctx.canvas = c;
  return c;
}

function makeEl(id = '') {
  const el = {
    id, hidden: false, textContent: '', innerHTML: '', value: '', checked: false, dataset: {},
    style: new Proxy({}, { get: (t, k) => t[k] ?? '', set: (t, k, v) => { t[k] = v; return true; } }),
    classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    children: [], appendChild(c) { this.children.push(c); return c; }, append: () => {},
    removeChild: () => {}, remove: () => {}, insertBefore: () => {}, setAttribute: () => {},
    getAttribute: () => null, addEventListener: () => {}, removeEventListener: () => {},
    querySelector: () => null, querySelectorAll: () => [], focus: () => {}, click: () => {},
    getBoundingClientRect: () => ({ width: 1280, height: 720, left: 0, top: 0 }),
    get offsetWidth() { return 1280; }, width: 1280, height: 720,
  };
  return el;
}

export function installDom() {
  const els = new Map();
  const doc = {
    readyState: 'complete',
    documentElement: makeEl('html'),
    body: makeEl('body'),
    createElement(tag) { return tag === 'canvas' ? makeCanvas() : makeEl(tag); },
    createElementNS(ns, tag) { return this.createElement(tag); },
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener: () => {}, removeEventListener: () => {},
    pointerLockElement: null,
    exitPointerLock: () => {},
  };
  const store = new Map();
  const g = globalThis;
  g.document = doc;
  g.window = g;
  g.devicePixelRatio = 1;
  g.innerWidth = 1280;
  g.innerHeight = 720;
  g.addEventListener = () => {};
  g.removeEventListener = () => {};
  g.requestAnimationFrame = () => 0;
  g.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  g.performance = g.performance || { now: () => Date.now() };
  return { doc, els };
}
