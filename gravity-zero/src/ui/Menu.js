import { PRESETS } from '../core/Settings.js';

const CONTROLS = [
  ['W / ↑', 'Accelerate'], ['S / ↓', 'Brake / reverse'], ['A D / ← →', 'Steer'],
  ['SHIFT', 'Plasma boost'], ['SPACE', 'Drift'], ['C', 'Cycle camera'],
  ['R', 'Reset vehicle'], ['P', 'Photo mode'], ['ESC', 'Pause'],
  ['F1', 'Performance overlay'], ['F3', 'Wireframe'], ['F8', 'Screenshot'],
];

const SLIDERS = [
  ['renderScale', 'Render scale', 0.4, 1, 0.01],
  ['bloomStrength', 'Bloom', 0, 1.4, 0.01],
  ['rain', 'Rain density', 200, 8000, 100],
  ['traffic', 'Traffic density', 2, 24, 1],
  ['cityDetail', 'City detail', 0.3, 1.4, 0.05],
  ['fog', 'Atmosphere', 0.2, 1.6, 0.05],
];

export class Menu {
  constructor({ settings, onPlay, onPreset, onSet, audio }) {
    this.settings = settings;
    this.audio = audio;
    this.menuEl = document.getElementById('menu');
    this.pauseEl = document.getElementById('pause');
    this.overEl = document.getElementById('gameover');
    this.drawer = document.getElementById('drawer');
    this.drawerTitle = document.getElementById('drawerTitle');
    this.drawerBody = document.getElementById('drawerBody');
    this.presetLabel = document.getElementById('menuPreset');

    document.getElementById('btnPlay').addEventListener('click', () => {
      audio?.ui('confirm'); onPlay();
    });
    document.getElementById('btnResume')?.addEventListener('click', () => { audio?.ui(); this.onResume?.(); });
    document.getElementById('btnQuit')?.addEventListener('click', () => { audio?.ui(); this.onQuit?.(); });
    document.getElementById('btnRetry')?.addEventListener('click', () => { audio?.ui('confirm'); this.onRetry?.(); });
    document.getElementById('btnMenu')?.addEventListener('click', () => { audio?.ui(); this.onMenu?.(); });

    document.querySelectorAll('[data-panel]').forEach((btn) => {
      btn.addEventListener('click', () => { audio?.ui(); this.openPanel(btn.dataset.panel); });
    });
    document.getElementById('drawerClose').addEventListener('click', () => { audio?.ui(); this.closeDrawer(); });

    this._onPreset = onPreset;
    this._onSet = onSet;
    this.renderPresetLabel();
  }

  renderPresetLabel() {
    if (this.presetLabel) this.presetLabel.textContent = 'PRESET · ' + this.settings.preset.toUpperCase();
  }

  showMenu(on) {
    this.menuEl.hidden = !on;
    this.renderPresetLabel();
  }
  showPause(on) { this.pauseEl.hidden = !on; }
  showGameOver(on) { this.overEl.hidden = !on; }

  setFps(fps) {
    const el = document.getElementById('menuFps');
    if (el) el.textContent = fps.toFixed(0) + ' FPS';
  }

  openPanel(which) {
    this.drawer.hidden = false;
    this.drawerTitle.textContent = which === 'controls' ? 'CONTROLS' : which === 'credits' ? 'ABOUT' : 'GRAPHICS';
    this.drawerBody.innerHTML = '';

    if (which === 'graphics') this._buildGraphics();
    else if (which === 'controls') this._buildControls();
    else this._buildAbout();
  }

  closeDrawer() { this.drawer.hidden = true; }

  _row(label, node) {
    const row = document.createElement('div');
    row.className = 'row';
    const l = document.createElement('label'); l.textContent = label;
    row.append(l, node);
    return row;
  }

  _buildGraphics() {
    const presetRow = document.createElement('div');
    presetRow.className = 'row';
    const lbl = document.createElement('label'); lbl.textContent = 'Quality preset';
    const seg = document.createElement('div'); seg.className = 'seg';
    for (const name of Object.keys(PRESETS)) {
      const b = document.createElement('button');
      b.textContent = name.toUpperCase();
      if (this.settings.preset === name) b.classList.add('on');
      b.addEventListener('click', () => {
        this.audio?.ui();
        this._onPreset(name);
        seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        this.renderPresetLabel();
      });
      seg.appendChild(b);
    }
    presetRow.append(lbl, seg);
    this.drawerBody.appendChild(presetRow);

    for (const [key, label, min, max, step] of SLIDERS) {
      const input = document.createElement('input');
      input.type = 'range';
      input.min = min; input.max = max; input.step = step;
      input.value = this.settings.get(key);
      const val = document.createElement('div');
      val.className = 'val';
      val.textContent = Number(this.settings.get(key)).toFixed(key === 'traffic' ? 0 : 2);
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        val.textContent = v.toFixed(key === 'traffic' ? 0 : 2);
        this._onSet(key, v);
        this.renderPresetLabel();
      });
      const wrap = document.createElement('div');
      wrap.style.display = 'flex'; wrap.style.alignItems = 'center'; wrap.style.gap = '10px';
      wrap.append(input, val);
      this.drawerBody.appendChild(this._row(label, wrap));
    }

    for (const [key, label] of [['bloom', 'Bloom pass'], ['postFX', 'Colour grade'], ['shadows', 'Shadows']]) {
      const b = document.createElement('button');
      const on = () => !!this.settings.get(key);
      b.textContent = on() ? 'ON' : 'OFF';
      b.className = 'seg-btn';
      b.style.cssText = 'padding:7px 14px;font-size:9.5px;letter-spacing:.18em;border:1px solid rgba(255,255,255,.12);border-radius:1px;' + (on() ? 'color:#04121b;background:var(--cyan);' : 'color:#6b7a92;');
      b.addEventListener('click', () => {
        this.audio?.ui();
        const v = !on();
        this._onSet(key, v);
        b.textContent = v ? 'ON' : 'OFF';
        b.style.color = v ? '#04121b' : '#6b7a92';
        b.style.background = v ? 'var(--cyan)' : '';
      });
      this.drawerBody.appendChild(this._row(label, b));
    }

    const note = document.createElement('p');
    note.className = 'help';
    note.style.marginTop = '18px';
    note.textContent = 'Render scale is the biggest lever on weak GPUs. If the framerate drops, lower it first.';
    this.drawerBody.appendChild(note);
  }

  _buildControls() {
    const wrap = document.createElement('div');
    wrap.className = 'help';
    for (const [k, v] of CONTROLS) {
      const line = document.createElement('div');
      line.innerHTML = `<kbd>${k}</kbd>${v}`;
      wrap.appendChild(line);
    }
    this.drawerBody.appendChild(wrap);
  }

  _buildAbout() {
    const wrap = document.createElement('div');
    wrap.className = 'help';
    wrap.innerHTML = `
      <p style="margin-bottom:14px">GRAVITY ZERO — NEON DESCENT<br><span style="color:#5d6c85">Vertical slice · milestone 1</span></p>
      <p>Procedural megacity, wet elevated highway and a hand-built anti-gravity racer.
      Geometry, textures and audio are generated at runtime — the only shipped binaries
      are three.js and this game.</p>
      <p style="margin-top:14px">Renderer: three.js · WebGL2 · ACES · selective bloom</p>`;
    this.drawerBody.appendChild(wrap);
  }
}
