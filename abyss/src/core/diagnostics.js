import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

/** On-screen proof that the thing is running: fps, draw calls, room, position, GPU. */
export class Diagnostics {
  constructor() {
    this.el = $('perf');
    this.devbar = $('devbar');
    this.fatal = $('fatal');
    this.toastEl = $('toast');
    this.visible = false;
    this.samples = [];
    this._acc = 0;
    this._toastTimer = 0;
    this.info = { gpu: '?' };
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.settings = null;
    this._colliders = null;
    this._colliderObjs = [];
    this.fps = 0;
  }

  attach({ renderer, scene, camera, settings }) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.settings = settings;
    this.setRenderer(renderer);
    this.registerDevActions([
      ['STATS (F1)', () => this.toggleStats()],
      ['NOCLIP (F2)', () => window.__abyss?.player && (window.__abyss.player.noclip = !window.__abyss.player.noclip)],
      ['SHOT (F8)', () => this.screenshot()],
      ['BAR (F10)', () => this.toggleBar()],
    ]);
  }

  setRenderer(r) {
    try {
      const gl = r.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.info.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).slice(0, 46) : 'masked';
    } catch { this.info.gpu = 'unavailable'; }
  }

  registerDevActions(list) {
    if (!this.devbar) return;
    this.devbar.innerHTML = '';
    for (const [label, fn] of list) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { fn(); this.flash(label); };
      this.devbar.appendChild(b);
    }
  }

  toggleDevbar(on) { if (this.devbar) this.devbar.hidden = on === undefined ? !this.devbar.hidden : !on; }
  toggleBar() { this.toggleDevbar(); }
  toggleStats(on) { this.toggle(on); }
  toggle(on) { this.visible = on === undefined ? !this.visible : on; if (this.el) this.el.hidden = !this.visible; }

  /** Called once per frame with the frame time. */
  tick(dt) {
    this.fps = 1 / Math.max(dt, 1e-4);
    if (!this.renderer) return;
    const info = this.renderer.info.render;
    this.update(dt, {
      calls: info.calls, triangles: info.triangles,
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
    });
  }

  update(dt, info, extra = {}) {
    this.samples.push(dt);
    if (this.samples.length > 60) this.samples.shift();
    this._acc += dt;
    if (!this.visible || this._acc < 0.15 || !this.el) return;
    this._acc = 0;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    const p = this.camera?.position;
    this.el.innerHTML =
      `<b>${(1 / avg).toFixed(1)}</b> fps  <b>${(avg * 1000).toFixed(2)}</b> ms\n` +
      `<b>${info.calls ?? 0}</b> calls  <b>${((info.triangles ?? 0) / 1000).toFixed(1)}</b>k tris\n` +
      `<b>${info.geometries ?? 0}</b> geo  <b>${info.textures ?? 0}</b> tex\n` +
      `preset <b>${extra.preset || this.settings?.presetName || '—'}</b>  scale <b>${(extra.scale ?? this.settings?.get('renderScale') ?? 1).toFixed(2)}</b>\n` +
      `room <b>${extra.room || '—'}</b>\n` +
      `pos <b>${p ? `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}` : ''}</b>\n` +
      `gpu <b>${this.info.gpu}</b>`;
  }

  toggleColliders(volumes) {
    if (!this.scene) return;
    if (this._colliderObjs.length) {
      for (const o of this._colliderObjs) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
      this._colliderObjs.length = 0;
      return;
    }
    for (const v of volumes || []) {
      const g = new THREE.BoxGeometry(v.x1 - v.x0, 3, v.z1 - v.z0);
      g.translate((v.x0 + v.x1) / 2, 1.5, (v.z0 + v.z1) / 2);
      const m = new THREE.MeshBasicMaterial({
        color: v.active === false ? 0xff4444 : 0x44ffcc, transparent: true,
        opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(g, m);
      this.scene.add(mesh);
      this._colliderObjs.push(mesh);
    }
  }

  flash(text, ms = 1700) {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { this.toastEl.hidden = true; }, ms);
  }

  async screenshot() {
    if (!this.renderer) { this.flash('NO RENDERER'); return; }
    const r = this.renderer;
    const prev = r.preserveDrawingBuffer;
    try {
      // re-render synchronously so the buffer is readable even with preserveDrawingBuffer=false
      r.render(this.scene, this.camera);
      const url = r.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = `abyss-${Date.now()}.png`; a.click();
      this.flash('CAPTURE SAVED');
    } catch (e) { this.flash('CAPTURE FAILED: ' + e.message, 3000); }
    r.preserveDrawingBuffer = prev;
  }

  fail(err) { fail(err); }
}

export function fail(err) {
  console.error(err);
  const fatal = $('fatal');
  const boot = $('boot');
  if (boot) boot.classList.add('done');
  if (!fatal) return;
  fatal.hidden = false;
  const msg = $('fatalMsg'), st = $('fatalStack');
  if (msg) msg.textContent = err?.message || String(err);
  if (st) st.textContent = err?.stack || '';
  const btn = $('fatalReload');
  if (btn) btn.onclick = () => location.reload();
}
