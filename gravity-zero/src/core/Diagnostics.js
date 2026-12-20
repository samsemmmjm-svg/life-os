/**
 * Everything the developer (a human who can see the screen) needs to report back
 * to an agent that cannot: live perf numbers, renderer string, toggles, and a
 * hard failure surface that never leaves a silent black screen.
 */
export class Diagnostics {
  constructor() {
    this.el = document.getElementById('perf');
    this.devbar = document.getElementById('devbar');
    this.fatal = document.getElementById('fatal');
    this.toastEl = document.getElementById('toast');
    this.visible = false;
    this.samples = [];
    this.actions = new Map();
    this._acc = 0;
  }

  setRendererInfo(renderer) {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    this.info = {
      gpu,
      webgl: gl instanceof WebGL2RenderingContext ? 'WebGL2' : 'WebGL1',
      three: (window.THREE_VERSION || '').toString(),
    };
  }

  registerDevActions(actions) {
    if (!this.devbar) return;
    this.devbar.innerHTML = '';
    for (const [label, fn] of actions) {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => { fn(); this.flash(label); });
      this.devbar.appendChild(b);
      this.actions.set(label, b);
    }
  }

  toggleDevbar(force) {
    const on = force !== undefined ? force : this.devbar.hidden;
    this.devbar.hidden = !on;
  }

  toggle(force) {
    this.visible = force !== undefined ? force : !this.visible;
    this.el.hidden = !this.visible;
  }

  /** Called every frame with renderer.info + timing. */
  update(dt, info, renderer, extra = {}) {
    this.samples.push(dt);
    if (this.samples.length > 45) this.samples.shift();
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this._acc += dt;
    if (!this.visible || this._acc < 0.12) return;
    this._acc = 0;
    const fps = avg > 0 ? 1 / avg : 0;
    this.el.innerHTML =
      `<b>${fps.toFixed(1)}</b> FPS   <b>${(avg * 1000).toFixed(2)}</b> ms\n` +
      `<b>${info.calls}</b> calls  <b>${(info.triangles / 1000).toFixed(1)}k</b> tris\n` +
      `<b>${info.geometries}</b> geo  <b>${info.textures}</b> tex\n` +
      `buffer <b>${renderer.domElement.width}×${renderer.domElement.height}</b>\n` +
      `preset <b>${extra.preset || '—'}</b>  scale <b>${(extra.scale ?? 1).toFixed(2)}</b>\n` +
      `mode <b>${extra.mode || 'menu'}</b>\n` +
      `post <b>${extra.post ? 'ON' : 'OFF'}</b>  bloom <b>${extra.bloom ? 'ON' : 'OFF'}</b>\n` +
      `shadows <b>${extra.shadows ? 'ON' : 'OFF'}</b>  fog <b>${extra.fog ? 'ON' : 'OFF'}</b>\n` +
      `speed <b>${extra.speed ? extra.speed.toFixed(0) : 0}</b> km/h\n` +
      `pos <b>${extra.pos || '0, 0, 0'}</b>\n` +
      `gpu <b>${this.info ? this.info.gpu : '?'}</b>`;
  }

  /** Non-fatal, auto-dismissing banner ("SHADERS RECOMPILED", "PRESET: HIGH"...). */
  flash(text, ms = 1600) {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { this.toastEl.hidden = true; }, ms);
  }

  async screenshot(renderer, name = 'gz-shot') {
    try {
      const canvas = renderer.domElement;
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) throw new Error('canvas returned no data (preserveDrawingBuffer may be off)');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.flash('SCREENSHOT SAVED');
    } catch (e) {
      this.flash('SCREENSHOT FAILED — ' + e.message, 3200);
    }
  }

  fail(error) {
    console.error(error);
    if (!this.fatal) return;
    document.getElementById('boot')?.classList.add('done');
    this.fatal.hidden = false;
    const msg = error && error.message ? error.message : String(error);
    document.getElementById('fatalMsg').textContent = msg;
    document.getElementById('fatalStack').textContent = (error && error.stack) || '';
    document.getElementById('fatalReload').onclick = () => location.reload();
  }
}
