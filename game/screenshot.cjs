// Render real screenshots headlessly with @napi-rs/canvas.
// Run: node screenshot.cjs   (needs: npm i @napi-rs/canvas)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas, Image } = require('/tmp/node_modules/@napi-rs/canvas');

const W = 640, H = 360;
const canvas = createCanvas(W, H);
const realCtx = canvas.getContext('2d');
// napi-rs ctx lacks ellipse in older versions; polyfill
if (!realCtx.ellipse) {
  realCtx.ellipse = function (x, y, rx, ry, rot, a0, a1) {
    this.save(); this.translate(x, y); this.scale(1, ry / rx);
    this.arc(0, 0, rx, a0, a1); this.restore();
  };
}
const ctxProxy = new Proxy(realCtx, {
  get(t, p) {
    if (p === 'canvas') return t.canvas;
    const v = t[p];
    return typeof v === 'function' ? v.bind(t) : v;
  },
  set(t, p, v) { t[p] = v; return true; },
});

// wrap drawImage so that pending images are treated the same as the browser
const origDrawImage = ctxProxy.drawImage;

const listeners = {};
const documentStub = {
  getElementById: id => (id === 'game' ? { width: W, height: H, style: {}, getContext: () => ctxProxy } : { style: {}, addEventListener() {} }),
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, appendChild() {}, remove() {} }),
  body: { appendChild() {}, style: {} },
  addEventListener() {},
};

class ImageStub {
  constructor() {
    this.complete = false;
    this.width = 64; this.height = 88;
    this._buf = null; this.onload = null; this.onerror = null;
  }
  set src(v) {
    this._src = v;
    const p = path.join(__dirname, v);
    try {
      const buf = fs.readFileSync(p);
      this._buf = buf;
      this.img = new Image();
      this.img.onload = () => {
        this.naturalWidth = this.img.width;
        this.width = this.img.width;
        this.height = this.img.height;
        this.complete = true;
        if (this.onload) this.onload();
      };
      this.img.onerror = () => { this.complete = true; if (this.onerror) this.onerror(); };
      this.img.src = buf;
    } catch (e) {
      this.complete = true;
      if (this.onerror) this.onerror();
    }
  }
  get src() { return this._src; }
  addEventListener() {}
}

const sandbox = {
  console, Math, Date, JSON, Object, Array, String, Number, Boolean, Promise, Set, Map,
  Uint8ClampedArray, Float32Array,
  requestAnimationFrame: () => 1,
  setTimeout: global.setTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
  clearTimeout: global.clearTimeout,
  addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
  innerWidth: 640, innerHeight: 360,
  document: documentStub,
  Image: ImageStub,
  performance: { now: () => Date.now() },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const f of ['js/assets_manifest.js', 'js/font.js', 'js/audio.js', 'js/fighter.js', 'js/engine.js', 'js/main.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), sandbox, { filename: f });
}

// override getImage-drawImage bridge: engine draws ImageStub; napi ctx needs real Image
vm.runInContext(`
  __origGetImage = getImage;
  getImage = function(name) {
    const im = __origGetImage(name);
    return im;
  };
`, sandbox);

// patch: give ctx a drawImage that resolves our stub wrappers
ctxProxy.drawImage = function (img, ...rest) {
  if (!img) return;
  if (img instanceof ImageStub) {
    if (!img.img) return;
    return origDrawImage.call(realCtx, img.img, ...rest);
  }
  return origDrawImage.call(realCtx, img, ...rest);
};

function key(k, down = true) {
  (listeners[down ? 'keydown' : 'keyup'] || []).forEach(fn => fn({ key: k, preventDefault() {} }));
}
function press(k) { key(k, true); key(k, false); }
function ev(expr) { try { return vm.runInContext(expr, sandbox); } catch (e) { return undefined; } }
function run(n, cb) {
  for (let i = 0; i < n; i++) {
    vm.runInContext('tick(); render();', sandbox);
    if (cb) cb(i);
  }
}
function shot(name) {
  fs.writeFileSync(path.join(__dirname, '..', 'preview', name), canvas.toBuffer('image/png'));
  console.log('shot', name);
}

(async () => {
  (listeners['load'] || []).forEach(fn => fn());
  await new Promise(r => setTimeout(r, 300));

  run(40);
  shot('g_title.png');

  press('Enter'); run(4);
  run(20);
  shot('g_menu.png');

  press('Enter'); run(30);
  shot('g_select.png');

  press('Enter'); run(150);       // enter fight, let the announce pass
  shot('g_fight.png');

  // punch + kick
  press('j'); run(3);
  shot('g_punch.png');
  run(20);
  press('k'); run(4);
  shot('g_kick.png');
  run(30);

  // ki blast
  press('l'); run(6);
  shot('g_ki.png');
  run(20);

  // transform
  ev('P1.ki = 100');
  press('i'); run(20);
  shot('g_ssj.png');

  // special charge (kamehameha)
  ev('P1.ki = 100; P1.attackCooldown = 0; P1.setState("idle", true); P2.x = 520; P2.setState("idle", true); P2.hitStun = 0; P1.hp = 900; P2.hp = 900; CPU.think = 9999; P2.x = 520;');
  ev('P1.state = "idle"; P1.hitStun = 0; P1.attackCooldown = 0; P1.setSpecialSafe = 0;');
  press('u');
  console.log('POST-U:', JSON.stringify(ev('({state:P1.state, ki:P1.ki, cd:P1.attackCooldown, phase:P1.specialPhase})')));
  run(5);
  console.log('AFTER5:', JSON.stringify(ev('({state:P1.state, st:P1.specialTimer, beams:BEAMS.length, p2hp:P2.hp})')));
  run(9);
  shot('g_kame_charge.png');
  run(10); shot('g_kame_f0.png');
  console.log('DBG beams:', JSON.stringify(ev('BEAMS.map(b=>({t:b.t,x:b.x,dir:b.dir,y:b.y,hit:b.hit}))')), 'state', ev('P1.state'), 'st', ev('P1.specialTimer'), 'p1x', ev('P1.x'));
  run(10); shot('g_kame_f1.png');
  run(6);  shot('g_kame_fire.png');
  run(6);  shot('g_kame_f3.png');
  run(45);

  // vegeta galick gun for comparison
  ev('P1.char = "vegeta"; P1.ssj = true; P1.ki = 100; P1.attackCooldown = 0; P1.setState("idle", true); P1.hp = 800;');
  ev('P2.hp = 900');
  press('u'); run(14);
  shot('g_galick_charge.png');
  run(24);
  shot('g_galick_fire.png');

  run(120);
  shot('g_after.png');

  // pause overlay
  press('Escape'); run(4);
  shot('g_pause.png');
  press('Escape'); run(4);

  // force a KO -> result screen
  ev('P2.takeHit(99999, 1, "special")');
  run(100);
  shot('g_ko.png');
  run(80);
  shot('g_result.png');

  process.exit(0);
})();
