/** Minimal DOM stubs so three.js geometry/texture code can run under node. */
const noop = () => {};
const gradient = { addColorStop: noop };

function fake2d() {
  return new Proxy({
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: noop, measureText: () => ({ width: 10 }),
  }, {
    get(t, p) { return p in t ? t[p] : noop; },
    set(t, p, v) { t[p] = v; return true; },
  });
}

export function installDomStub() {
  const makeEl = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    width: 512, height: 512,
    style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    children: [], hidden: false, textContent: '', innerHTML: '',
    getContext: (kind) => (kind === '2d' ? fake2d() : null),
    appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); },
    addEventListener: noop, removeEventListener: noop, setAttribute: noop,
    querySelector: () => null, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
  });
  globalThis.document = {
    createElement: makeEl,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop, body: makeEl('body'),
  };
  globalThis.window = {
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    addEventListener: noop, removeEventListener: noop, location: { reload: noop },
  };
  try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node' }, configurable: true }); } catch { /* read-only in node 22 */ }
  globalThis.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
  };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 16);
  globalThis.cancelAnimationFrame = clearTimeout;
  globalThis.self = globalThis;
}
