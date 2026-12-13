// Headless smoke-test: stubs DOM + canvas, runs every scene and a full fight.
// Run: node test_harness.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const errors = [];
const ctx2d = new Proxy({}, {
  get(t, p) {
    if (p === 'canvas') return { width: 640, height: 360 };
    if (p === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (p === 'measureText') return () => ({ width: 20 });
    if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    if (p in t) return t[p];
    return () => {};
  },
  set(t, p, v) { t[p] = v; return true; },
});

const listeners = {};
const canvasEl = {
  width: 640, height: 360, style: {},
  getContext: () => ctx2d,
  addEventListener: () => {},
};

const documentStub = {
  getElementById: id => (id === 'game' ? canvasEl : { style: {}, addEventListener() {} }),
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, appendChild() {}, remove() {} }),
  body: { appendChild() {}, style: {} },
  addEventListener() {},
};

class ImageStub {
  constructor() { this.complete = true; this.naturalWidth = 64; this.width = 64; this.height = 88; }
  set src(v) { this._src = v; }
  get src() { return this._src; }
  addEventListener() {}
}

const sandbox = {
  console,
  Math, Date, JSON, Object, Array, String, Number, Boolean, Promise, Set, Map,
  Uint8ClampedArray, Float32Array,
  requestAnimationFrame: fn => { sandbox.__raf = fn; return 1; },
  setTimeout: global.setTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
  clearTimeout: global.clearTimeout,
  addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
  innerWidth: 1280, innerHeight: 720,
  document: documentStub,
  Image: ImageStub,
  AudioContext: undefined,
  performance: { now: () => Date.now() },
  __timers: [],
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);

const files = ['js/assets_manifest.js', 'js/font.js', 'js/audio.js', 'js/fighter.js', 'js/engine.js', 'js/main.js'];
for (const f of files) {
  const code = fs.readFileSync(path.join(__dirname, f), 'utf8');
  try {
    vm.runInContext(code, sandbox, { filename: f });
  } catch (e) {
    errors.push(`LOAD ${f}: ${e.stack}`);
  }
}

// const/let declarations live in the context's global lexical env, not on the
// sandbox object, so pull the names we need out explicitly.
try {
  vm.runInContext(`Object.assign(globalThis, { G, tick, render, go, launchMode, startFight,
     PARTICLES, PROJECTILES, BEAMS, ATTACKS, P1, P2, KEYS, spawnExplosion, createAI, clearPressed });`, sandbox);
} catch (e) { errors.push('EXPORT: ' + e.stack); }

function key(k, down = true) {
  const evs = listeners[down ? 'keydown' : 'keyup'] || [];
  evs.forEach(fn => fn({ key: k, preventDefault() {} }));
}

function press(k) {
  key(k, true);
  key(k, false);
}

// boot
async function main() {
const loadFns = listeners['load'] || [];
loadFns.forEach(fn => fn());
await new Promise(r => setTimeout(r, 60));   // wait for asset promises

const G = () => sandbox.G;

function runTicks(n, cb) {
  for (let i = 0; i < n; i++) {
    try {
      sandbox.tick();
      sandbox.render();
    } catch (e) {
      errors.push(`TICK ${i}: ${e.stack}`);
      return;
    }
    if (cb) cb(i);
  }
}

function ev(expr) { try { return vm.runInContext(expr, sandbox); } catch (e) { return undefined; } }

function step(label, fn) {
  try { fn(); } catch (e) { errors.push(`${label}: ${e.stack}`); }
}

// ---- title ----
runTicks(5);
if (G().scene !== 'title') errors.push('expected title, got ' + G().scene);
press('Enter');
runTicks(3);
if (G().scene !== 'menu') errors.push('expected menu, got ' + G().scene);

// ---- walk the menu ----
['ArrowDown', 'ArrowUp'].forEach(k => { press(k); runTicks(1); });
press('Enter');            // arcade
runTicks(3);
if (G().scene !== 'select') errors.push('select expected, got ' + G().scene);

// ---- pick goku ----
press('Enter');
runTicks(6);
if (G().scene !== 'fight') errors.push('fight expected, got ' + G().scene);

// ---- simulate a fight: mash attacks, transform, special ----
let sawBeam = false, sawSSJ = false, sawProj = false;
runTicks(900, i => {
  if (i === 20) press('i');            // transform
  if (i === 60) { press('u'); }
  if (i % 90 === 0) press('j');
  if (i % 130 === 0) press('k');
  if (i % 200 === 0) press('l');
  if (i % 60 === 0) { key('d', true); } else if (i % 60 === 20) { key('d', false); }
  if (ev('BEAMS.length')) sawBeam = true;
  if (ev('PROJECTILES.length')) sawProj = true;
  if (ev('P1 && P1.ssj')) sawSSJ = true;
  if (i === 400) press('Escape');      // pause
  if (i === 420) press('Escape');      // resume
});

console.log('dbg: ki at 60 =', ev('P1.ki'), 'state', ev('P1.state'), 'cooldown', ev('P1.attackCooldown'),
  'beams', ev('BEAMS.length'), 'specials', ev('P1.state') );
console.log('scene after fight:', G().scene);
console.log('beams fired:', sawBeam, 'projectiles:', sawProj, 'transformed:', sawSSJ);
console.log('P1 hp:', ev('P1 && Math.round(P1.hp)'), 'P2 hp:', ev('P2 && Math.round(P2.hp)'),
  'P1 state:', ev('P1 && P1.state'));
console.log('result:', JSON.stringify(G().result && { t: G().result.text, w: G().result.who }));

// ---- from result to next stage ----
if (G().scene === 'result') {
  press('Enter');
  runTicks(10);
  console.log('after enter scene:', G().scene);
}

// ---- every other mode boots ----
['versus', 'survival', 'training', 'boss'].forEach(mode => {
  step('mode ' + mode, () => {
    sandbox.G.mode = mode;
    sandbox.G.picks = ['goku', 'vegeta'];
    sandbox.G.selectIndex = 0;
    sandbox.G.selectStep = 0;
    sandbox.launchMode();
    runTicks(240);
    console.log(mode, '-> scene', sandbox.G.scene, 'p1', ev('P1 && P1.char'), 'p2', ev('P2 && P2.char'));
  });
});

// ---- title / credit screens render ----
step('credit', () => { sandbox.go('credit'); runTicks(60); });
step('title2', () => { sandbox.go('title'); runTicks(60); });

console.log(errors.length ? '\n=== ERRORS ===\n' + errors.slice(0, 6).join('\n\n') : '\nNo runtime errors.');
process.exit(errors.length ? 1 : 0);
}

main();
