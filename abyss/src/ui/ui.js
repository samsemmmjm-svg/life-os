const $ = (id) => document.getElementById(id);

export class UI {
  constructor({ settings, callbacks = {} }) {
    this.settings = settings;
    this.cb = callbacks;
    this.el = {
      boot: $('boot'), bootBar: $('bootBar'), bootMsg: $('bootMsg'),
      menu: $('menu'), hud: $('hud'), pause: $('pause'), over: $('over'),
      objective: $('objective'), stamina: $('staminaBar'), battery: $('batteryBar'),
      cards: $('cards'), prompt: $('prompt'), promptText: $('promptText'),
      toasts: $('toasts'), subtitles: $('subtitles'), vignette: $('vignette'),
      drawer: $('drawer'), drawerTitle: $('drawerTitle'), drawerBody: $('drawerBody'),
      overTitle: $('overTitle'), overText: $('overText'), overTime: $('overTime'), overCards: $('overCards'),
      menuPreset: $('menuPreset'), menuFps: $('menuFps'), toast: $('toast'), crosshair: $('crosshair'),
      btnStart: $('btnStart'), btnRetry: $('btnRetry'), btnMenu: $('btnMenu'),
      btnResume: $('btnResume'), btnQuit: $('btnQuit'), drawerClose: $('drawerClose'),
      fatalReload: $('fatalReload'),
    };

    this.el.btnStart?.addEventListener('click', () => this.cb.onStart?.());
    this.el.btnRetry?.addEventListener('click', () => this.cb.onRetry?.());
    this.el.btnMenu?.addEventListener('click', () => this.cb.onMenu?.());
    this.el.btnResume?.addEventListener('click', () => this.cb.onResume?.());
    this.el.btnQuit?.addEventListener('click', () => this.cb.onQuit?.());
    this.el.drawerClose?.addEventListener('click', () => this.closeDrawer());
    this.el.fatalReload?.addEventListener('click', () => location.reload());

    document.querySelectorAll('[data-panel]').forEach((b) => {
      b.addEventListener('click', () => this.openPanel(b.dataset.panel));
    });

    this._toastTimer = 0;
    this._subTimer = 0;
    this.setPreset(settings.presetName);
    this._refreshBars(100, 100);
    this.setCards(0, 3);
  }

  /* ── boot ── */
  setBoot(p, msg) {
    if (this.el.bootBar) this.el.bootBar.style.width = `${Math.round(p * 100)}%`;
    if (msg && this.el.bootMsg) this.el.bootMsg.textContent = msg;
  }
  hideBoot() { this._hide(this.el.boot); }
  showBoot() { this._show(this.el.boot); }

  _show(el) { if (el) el.hidden = false; }
  _hide(el) { if (el) el.hidden = true; }

  showMenu() {
    this._show(this.el.menu); this._hide(this.el.hud); this._hide(this.el.pause); this._hide(this.el.over);
    this.setPreset(this.settings.presetName);
  }
  hideMenu() { this._hide(this.el.menu); }
  showHud() { this._show(this.el.hud); this._show(this.el.crosshair); }
  hideHud() { this._hide(this.el.hud); this._hide(this.el.crosshair); }
  showPause() { this._show(this.el.pause); this._hide(this.el.crosshair); }
  hidePause() { this._hide(this.el.pause); this._show(this.el.crosshair); }

  showOver({ win, time, cards, total = 3, text }) {
    this._hide(this.el.hud); this._hide(this.el.pause); this._hide(this.el.crosshair);
    this._show(this.el.over);
    this.el.overTitle.textContent = win ? 'PRESSURE RESTORED' : 'SIGNAL LOST';
    this.el.overTitle.dataset.win = win ? '1' : '0';
    this.el.overText.textContent = text || '';
    this.el.overTime.textContent = time;
    this.el.overCards.textContent = `${cards}/${total}`;
  }
  hideOver() { this._hide(this.el.over); }

  /* ── hud ── */
  setObjective(text) {
    if (!this.el.objective) return;
    if (this.el.objective.textContent !== text) {
      this.el.objective.textContent = text;
      this.el.objective.classList.remove('pop');
      void this.el.objective.offsetWidth;
      this.el.objective.classList.add('pop');
    }
  }
  setVitals(stamina, battery) { this._refreshBars(stamina, battery); }
  _refreshBars(s, b) {
    if (this.el.stamina) this.el.stamina.style.width = `${Math.max(0, Math.min(100, s))}%`;
    if (this.el.battery) {
      this.el.battery.style.width = `${Math.max(0, Math.min(100, b))}%`;
      this.el.battery.style.background = b < 20 ? '#ff4a3a' : '';
    }
  }
  setCards(n, total = 3) {
    if (!this.el.cards) return;
    this.el.cards.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const d = document.createElement('i');
      d.className = 'card' + (i < n ? ' got' : '');
      this.el.cards.appendChild(d);
    }
  }
  prompt(text) {
    if (!this.el.prompt) return;
    if (!text) { this.el.prompt.hidden = true; return; }
    this.el.prompt.hidden = false;
    this.el.promptText.textContent = text;
  }
  toast(msg, ms = 2600) {
    if (!this.el.toasts) return;
    const d = document.createElement('div');
    d.className = 'toast-item';
    d.textContent = msg;
    this.el.toasts.appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 420); }, ms);
  }
  subtitle(text, ms = 4200) {
    if (!this.el.subtitles) return;
    this.el.subtitles.textContent = text;
    this.el.subtitles.classList.add('on');
    clearTimeout(this._subTimer);
    this._subTimer = setTimeout(() => this.el.subtitles.classList.remove('on'), ms);
  }
  setPreset(name) { if (this.el.menuPreset) this.el.menuPreset.textContent = `PRESET · ${String(name).toUpperCase()}`; }
  setFps(v) {
    const t = `${Math.round(v)} FPS`;
    if (this.el.menuFps && this.el.menuFps.textContent !== t) this.el.menuFps.textContent = t;
  }
  setVignette(v) { if (this.el.vignette) this.el.vignette.style.opacity = String(Math.max(0, Math.min(1, v))); }

  /* ── drawer / settings ── */
  openPanel(which) {
    if (which === 'settings') this.buildSettings();
    else if (which === 'controls') this.buildControls();
    else this.buildAbout();
    this._show(this.el.drawer);
  }
  openDrawer(title, node) {
    this.el.drawerTitle.textContent = title;
    this.el.drawerBody.innerHTML = '';
    this.el.drawerBody.appendChild(node);
    this._show(this.el.drawer);
  }
  closeDrawer() { this._hide(this.el.drawer); }

  buildSettings() {
    const s = this.settings;
    const wrap = document.createElement('div');
    wrap.className = 'settings';

    const presets = document.createElement('div');
    presets.className = 'row preset-row';
    for (const name of Object.keys(s.presets)) {
      const b = document.createElement('button');
      b.textContent = name;
      b.className = 'chip' + (s.presetName === name ? ' on' : '');
      b.onclick = () => {
        s.applyPreset(name);
        this.setPreset(name);
        this.buildSettings();
        this.cb.onSettingsChanged?.(name);
      };
      presets.appendChild(b);
    }

    const slider = (label, key, min, max, step, fmt = (v) => v.toFixed(2)) => {
      const row = document.createElement('label');
      row.className = 'row';
      const val = document.createElement('b');
      val.textContent = fmt(s.get(key));
      const input = document.createElement('input');
      input.type = 'range'; input.min = min; input.max = max; input.step = step;
      input.value = s.get(key);
      input.oninput = () => {
        const v = parseFloat(input.value);
        s.set(key, v);
        val.textContent = fmt(v);
        this.cb.onSettingsChanged?.(key);
      };
      const head = document.createElement('span');
      head.textContent = label;
      row.append(head, input, val);
      return row;
    };

    const toggle = (label, key) => {
      const row = document.createElement('label');
      row.className = 'row toggle';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.checked = !!s.get(key);
      input.onchange = () => { s.set(key, input.checked); this.cb.onSettingsChanged?.(key); };
      const head = document.createElement('span');
      head.textContent = label;
      row.append(head, input);
      return row;
    };

    wrap.append(
      this._h('QUALITY PRESET'), presets,
      this._h('DISPLAY'),
      slider('Field of view', 'fov', 62, 100, 1, (v) => `${v.toFixed(0)}°`),
      slider('Render scale', 'renderScale', 0.5, 1, 0.05),
      slider('Mouse sensitivity', 'sensitivity', 0.4, 2.5, 0.05),
      this._h('IMAGE'),
      slider('Bloom', 'bloomStrength', 0, 1.6, 0.05),
      slider('Film grain', 'grain', 0, 0.14, 0.005, (v) => v.toFixed(3)),
      slider('Chromatic aberration', 'ca', 0, 0.004, 0.0002, (v) => (v * 1000).toFixed(2)),
      toggle('Post processing', 'postFX'),
      toggle('Screen-space AO', 'ssao'),
      this._h('PERFORMANCE'),
      toggle('Flashlight shadows', 'flashlightShadow'),
      toggle('Show FPS', 'showFps'),
      this._h('AUDIO'),
      slider('Volume', 'volume', 0, 1, 0.05),
      toggle('Mute', 'muted'),
    );
    this.openDrawer('SETTINGS', wrap);
  }

  _h(text) { const h = document.createElement('h3'); h.textContent = text; return h; }

  buildControls() {
    const wrap = document.createElement('div');
    wrap.className = 'settings help';
    const touchUI = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const rows = touchUI ? [
      ['LEFT THUMB', 'Move — drag anywhere on the left'],
      ['RIGHT THUMB', 'Look — drag anywhere on the right'],
      ['USE', 'Interact'], ['LAMP', 'Flashlight'],
      ['RUN', 'Hold to sprint'], ['DUCK', 'Toggle crouch'],
      ['II', 'Pause'], ['LANDSCAPE', 'Recommended'],
    ] : [
      ['W A S D', 'Move'], ['MOUSE', 'Look'], ['SHIFT', 'Sprint (uses stamina)'],
      ['CTRL / C', 'Crouch'], ['E', 'Interact'], ['F', 'Flashlight'],
      ['ESC', 'Pause'], ['F1', 'Performance stats'], ['F2', 'Noclip (debug)'],
      ['F3', 'Wireframe'], ['F4', 'Collision volumes'], ['F6', 'Toggle post FX'],
      ['F8', 'Screenshot'], ['F10', 'Diagnostics bar'],
    ];
    for (const [k, v] of rows) {
      const r = document.createElement('div');
      r.className = 'keyrow';
      r.innerHTML = `<kbd>${k}</kbd><span>${v}</span>`;
      wrap.appendChild(r);
    }
    this.openDrawer('CONTROLS', wrap);
  }

  buildAbout() {
    const wrap = document.createElement('div');
    wrap.className = 'settings help';
    wrap.innerHTML = `
      <p><b>PROJECT ABYSS</b> — a first-person descent into Deep Station K-11.</p>
      <p>Everything you see is generated at runtime: geometry, textures, the ocean outside,
      and the thing behind the glass. There are no image or audio files in this build.</p>
      <p>Station depth: 11,000 m. Crew: unknown. Hull integrity: falling.</p>
      <p class="dim">WebGL2 · Three.js · procedural audio · no external CDN.</p>`;
    this.openDrawer('ABOUT', wrap);
  }
}
