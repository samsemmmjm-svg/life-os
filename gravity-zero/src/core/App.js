import * as THREE from 'three';
import { Settings } from './Settings.js';
import { Input } from './Input.js';
import { Diagnostics } from './Diagnostics.js';
import { World } from '../world/World.js';
import { Vehicle } from '../vehicle/Vehicle.js';
import { VehiclePhysics } from '../vehicle/physics.js';
import { ChaseCamera } from '../camera/ChaseCamera.js';
import { PostFX } from '../render/PostFX.js';
import { HUD } from '../ui/HUD.js';
import { Menu } from '../ui/Menu.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { clamp, damp } from './mathx.js';

const MAX_PIXELS = 2_600_000;

export class App {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = new Settings();
    this.diag = new Diagnostics();
    this.state = 'menu';
    this.photo = false;
    this._fpsAcc = 0; this._fpsFrames = 0;
    this._elapsed = 0;
    this.run = { score: 0, distance: 0, integrity: 100, multiplier: 1, nearMiss: 0 };
    this._debug = { wire: false, collide: false, lighting: false };
  }

  async init() {
    // first run on a phone/tablet: start on LOW so the opening frame is not a slideshow
    try {
      const coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
      if (coarse && !localStorage.getItem('gz.settings.v1')) this.settings.applyPreset('low');
    } catch { /* matchMedia unavailable */ }

    const bootMsg = document.getElementById('bootMsg');
    const bootBar = document.getElementById('bootBar');
    const step = (pct, msg) => {
      if (bootBar) bootBar.style.width = pct + '%';
      if (bootMsg && msg) bootMsg.textContent = msg;
    };

    step(8, 'CREATING WEBGL2 CONTEXT');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !!this.settings.get('antialias'),
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: true,     // required for the F8 screenshot path
    });
    if (!this.renderer.capabilities.isWebGL2) {
      console.warn('[GZ] WebGL1 fallback — some effects may look different.');
    }
    this.renderer.setClearColor(0x05070d, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = this.settings.get('shadows') > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.diag.setRendererInfo(this.renderer);

    step(24, 'BUILDING ENVIRONMENT');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 6000);

    this.world = new World({ scene: this.scene, renderer: this.renderer, settings: this.settings });
    this.world.onLightning = () => this.audio?.thunder(0.7 + Math.random() * 0.5);

    step(58, 'FORGING VEHICLE');
    this.vehicle = new Vehicle({ envMap: this.world.envMap, shadows: this.settings.get('shadows') > 0 });
    this.scene.add(this.vehicle.group);
    this.physics = new VehiclePhysics();
    this.chase = new ChaseCamera(this.camera);
    this.chase.snap(this.physics);

    step(76, 'COMPILING POST PIPELINE');
    this.postfx = new PostFX(this.renderer, this.scene, this.camera, this.settings);

    step(88, 'INITIALISING SYSTEMS');
    this.hud = new HUD();
    this.audio = new AudioEngine();
    this.input = new Input(window);

    this.menu = new Menu({
      settings: this.settings,
      audio: this.audio,
      onPlay: () => this.startRun(),
      onPreset: (name) => { this.settings.applyPreset(name); this.applySettings(); },
      onSet: (k, v) => { this.settings.set(k, v); this.applySettings(); },
    });
    this.menu.onResume = () => this.resume();
    this.menu.onQuit = () => this.toMenu();
    this.menu.onRetry = () => this.startRun();
    this.menu.onMenu = () => this.toMenu();

    this._buildDebugTools();
    this._bindEvents();
    this._bindTouch();
    this.applySettings();
    if (location.search.includes('debug')) {
      this.diag.toggle(true);
      this.diag.toggleDevbar(true);
    }
    this._onResize();

    step(100, 'READY');
    await new Promise((r) => setTimeout(r, 180));
    document.getElementById('boot')?.classList.add('done');
    this.menu.showMenu(true);
    this.clock = new THREE.Clock();
    this._loop();
  }

  // ------------------------------------------------------------------ state
  startRun() {
    this.audio.start().catch(() => {});
    this.audio.ui('confirm');
    this.physics.reset();
    this.run = { score: 0, distance: 0, integrity: 100, multiplier: 1, nearMiss: 0 };
    this.chase.snap(this.physics);
    this.chase.mode = 'chase';
    this.state = 'play';
    this.menu.showMenu(false);
    this.menu.showPause(false);
    this.menu.showGameOver(false);
    this.menu.closeDrawer();
    this.hud.show(true);
    this.hud.toast('DESCENT INITIATED', 'cyan');
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.menu.showPause(true);
    this.audio.ui();
  }

  resume() {
    if (this.state !== 'pause') return;
    this.state = 'play';
    this.menu.showPause(false);
    this.audio.ui();
  }

  toMenu() {
    this.state = 'menu';
    this.menu.showPause(false);
    this.menu.showGameOver(false);
    this.menu.showMenu(true);
    this.hud.show(false);
    this.physics.reset();
  }

  gameOver() {
    this.state = 'over';
    this.hud.show(false);
    const best = Math.max(this.run.score, Number(localStorage.getItem('gz.best') || 0));
    try { localStorage.setItem('gz.best', String(Math.floor(best))); } catch { /* ignore */ }
    document.getElementById('goScore').textContent = Math.floor(this.run.score).toLocaleString('en-US');
    document.getElementById('goDist').textContent = Math.floor(this.run.distance).toLocaleString('en-US') + ' m';
    document.getElementById('goBest').textContent = Math.floor(best).toLocaleString('en-US');
    this.menu.showGameOver(true);
    this.audio.impact(1);
  }

  // ------------------------------------------------------------------ settings
  applySettings() {
    const s = this.settings.values;
    this.renderer.shadowMap.enabled = s.shadows > 0;
    if (this.world) {
      this.world.moon.castShadow = s.shadows > 0;
      if (s.shadows > 0 && this.world.moon.shadow.mapSize.x !== s.shadowMapSize) {
        this.world.moon.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
        this.world.moon.shadow.map?.dispose();
        this.world.moon.shadow.map = null;
      }
      this.world.rain.setDensity(s.rain);
      this.world.traffic.setDensity(s.traffic);
      this.scene.fog.density = 0.0042 * (s.fog ?? 1);
    }
    if (this.postfx) {
      this.postfx.settings = this.settings;
      this.postfx.build();
    }
    this._onResize();
  }

  _onResize() {
    const w = innerWidth, h = innerHeight;
    const s = this.settings.values;
    let dpr = Math.min(devicePixelRatio || 1, s.maxPixelRatio) * (s.renderScale ?? 1);
    const maxDpr = Math.sqrt(MAX_PIXELS / (w * h));
    dpr = Math.max(0.4, Math.min(dpr, maxDpr));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.postfx?.setSize(w, h, dpr);
    this._dpr = dpr;
  }

  // ------------------------------------------------------------------ debug
  _buildDebugTools() {
    const d = this.diag;
    d.registerDevActions([
      ['F1 PERF', () => d.toggle()],
      ['F2 FREE CAM', () => this.togglePhoto()],
      ['F3 WIRE', () => this.toggleWire()],
      ['F4 COLLIDE', () => this.toggleCollide()],
      ['F6 POST', () => this.togglePost()],
      ['F7 LIGHTS', () => this.toggleLighting()],
      ['F8 SHOT', () => d.screenshot(this.renderer, 'gravity-zero')],
      ['H HUD', () => this.toggleHud()],
      ['RESET', () => { this.physics.reset(); this.chase.snap(this.physics); }],
    ]);
  }

  toggleWire() {
    this._debug.wire = !this._debug.wire;
    this.vehicle.setWireframe(this._debug.wire);
    this.world.setWireframe(this._debug.wire);
    this.diag.flash('WIREFRAME ' + (this._debug.wire ? 'ON' : 'OFF'));
  }

  toggleCollide() {
    this._debug.collide = !this._debug.collide;
    this.world.traffic.bodyMat.wireframe = this._debug.collide;
    this.world.traffic.bodyMat.color.setHex(this._debug.collide ? 0xff3366 : 0x1b222c);
    if (!this._collideBox) {
      const g = new THREE.BoxGeometry(2.3, 1.4, 4.8);
      const m = new THREE.MeshBasicMaterial({ color: 0x39e0ff, wireframe: true });
      this._collideBox = new THREE.Mesh(g, m);
      this.vehicle.group.add(this._collideBox);
      this._collideBox.position.y = 0.6;
    }
    this._collideBox.visible = this._debug.collide;
    this.diag.flash('COLLISION VIEW ' + (this._debug.collide ? 'ON' : 'OFF'));
  }

  togglePost() {
    if (!this.postfx.composer) { this.diag.flash('POST FX UNAVAILABLE IN THIS PRESET', 2400); return; }
    this.postfx.enabled = !this.postfx.enabled;
    this.diag.flash('POST ' + (this.postfx.enabled ? 'ON' : 'OFF'));
  }

  toggleLighting() {
    this._debug.lighting = !this._debug.lighting;
    const w = this.world;
    if (this._debug.lighting) {
      w.hemi.intensity = 2.2; w.moon.intensity = 0.15;
    } else {
      w.hemi.intensity = 0.55; w.moon.intensity = 1.55;
    }
    this.diag.flash('LIGHTING ' + (this._debug.lighting ? 'FLAT / AMBIENT' : 'CINEMATIC'));
  }

  toggleHud() {
    const el = document.getElementById('hud');
    el.style.opacity = el.style.opacity === '0' ? '1' : '0';
  }

  togglePhoto() {
    this.photo = !this.photo;
    this.chase.freeCam = this.photo;
    document.getElementById('photo').hidden = !this.photo;
    if (this.photo) {
      this._photo = { az: 0.7, el: 0.25, dist: 9, tx: this.physics.pos.x, ty: 1.2, tz: this.physics.pos.z };
      this.diag.flash('PHOTO MODE — DRAG TO ORBIT, F9 TO EXIT', 2600);
    }
    const el = document.getElementById('hud');
    if (this.photo) el.style.opacity = '0';
    else el.style.opacity = '1';
  }

  // ------------------------------------------------------------------ events
  _bindTouch() {
    const pad = document.getElementById('touch');
    const touchDevice = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (!pad || !touchDevice) return;
    pad.hidden = false;
    document.body.classList.add('touch');
    for (const btn of pad.querySelectorAll('.tbtn')) {
      const act = btn.dataset.act;
      const on = (e) => { e.preventDefault(); btn.classList.add('on'); this.input.setVirtual(act, true); };
      const off = (e) => { e.preventDefault(); btn.classList.remove('on'); this.input.setVirtual(act, false); };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('pointerleave', off);
    }
  }

  _bindEvents() {
    addEventListener('resize', () => this._onResize());
    addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 120));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'play') this.pause();
    });
  }

  _handleKeys() {
    const inp = this.input;
    if (inp.pressed('pause')) {
      if (this.state === 'play') this.pause();
      else if (this.state === 'pause') this.resume();
    }
    if (inp.pressed('camera') && this.state === 'play') {
      const m = this.chase.cycle();
      this.diag.flash('CAMERA · ' + m.toUpperCase());
    }
    if (inp.pressed('photo')) this.togglePhoto();
    if (inp.pressed('debug.exitphoto') && this.photo) this.togglePhoto();
    if (inp.pressed('debug.stats')) this.diag.toggle();
    if (inp.pressed('debug.freecam')) this.togglePhoto();
    if (inp.pressed('debug.wire')) this.toggleWire();
    if (inp.pressed('debug.collide')) this.toggleCollide();
    if (inp.pressed('debug.post')) this.togglePost();
    if (inp.pressed('debug.lighting')) this.toggleLighting();
    if (inp.pressed('debug.shot')) this.diag.screenshot(this.renderer, 'gravity-zero');
    if (inp.pressed('hidehud')) this.toggleHud();
    if (inp.pressed('reset') && this.state === 'play') {
      this.physics.reset();
      this.chase.snap(this.physics);
      this.hud.toast('VEHICLE RESET');
    }
    if (inp.pressed('debug.devbar')) this.diag.toggleDevbar();
  }

  // ------------------------------------------------------------------ loop
  _loop = () => {
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this._elapsed += dt;
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc > 0.5) {
      this.menu.setFps(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0; this._fpsFrames = 0;
    }

    this._handleKeys();

    let flash = 0;
    if (this.state === 'play') flash = this._updatePlay(dt);
    else if (this.state === 'menu') flash = this._updateMenu(dt);
    else flash = this.world.update(dt * 0.35, this.camera, this.physics.pos) || 0;

    this.renderer.info.reset?.();
    this.postfx.render(dt, flash);
    this.diag.update(dt, this.renderer.info.render, this.renderer, {
      preset: this.settings.preset.toUpperCase(),
      scale: this._dpr,
      mode: this.state,
      post: this.postfx.enabled,
      bloom: !!this.settings.get('bloom'),
      shadows: this.settings.get('shadows') > 0,
      fog: true,
      speed: this.physics.kmh,
      pos: `${this.physics.pos.x.toFixed(0)}, ${this.physics.pos.y.toFixed(1)}, ${this.physics.pos.z.toFixed(0)}`,
    });

    this.input.endFrame();
  };

  _updateMenu(dt) {
    this.physics.step(dt, { throttle: 0, brake: 0, steer: 0, boost: 0, drift: 0 });
    this.vehicle.update(dt, this.physics, { throttle: 0.15, boosting: false });
    this.chase.update(dt, this.physics, { menu: true });
    const flash = this.world.update(dt, this.camera, this.physics.pos);
    this.audio.update(dt, { speed: 0, throttle: 0, boosting: false });
    return flash;
  }

  _updatePlay(dt) {
    const axes = this.input.axes();
    const p = this.physics;
    p.step(dt, axes);

    // ---- boost audio cue
    if (p.boosting && !this._wasBoosting) this.audio.boost();
    this._wasBoosting = p.boosting;

    // ---- collision
    const hit = this.world.traffic.collide(p.pos.x, p.pos.z);
    if (hit && this._hitCooldown !== true) {
      this._hitCooldown = true;
      setTimeout(() => { this._hitCooldown = false; }, 700);
      this.run.integrity = Math.max(0, this.run.integrity - 16);
      this.run.multiplier = 1;
      p.speed *= 0.42;
      this.chase.shake(1.0);
      this.audio.impact(1);
      this.hud.toast('IMPACT — HULL ' + Math.round(this.run.integrity) + '%', 'red');
      if (this.run.integrity <= 0) { this.gameOver(); return 0; }
    }

    // ---- near miss
    const nm = this.world.traffic.nearest(p.pos.x, p.pos.z, 6.2);
    if (nm && p.speed > 30 && !nm.car._scored) {
      nm.car._scored = true;
      this.run.nearMiss++;
      this.run.multiplier = Math.min(9.9, this.run.multiplier + 0.25);
      this.run.score += 120 * this.run.multiplier;
      this.hud.toast('NEAR MISS +' + Math.round(120 * this.run.multiplier), 'cyan');
      this.audio.pickup();
    }
    for (const c of this.world.traffic.cars) {
      if (c._scored && Math.abs(c.z - p.pos.z) > 30) c._scored = false;
    }

    // ---- boost pads
    for (const prop of this.world.highway.activeProps(p.pos.z, 60)) {
      if (prop.type === 'pad' && Math.abs(prop.z - p.pos.z) < 7 && Math.abs(p.pos.x) < 4.5 && !prop._used) {
        prop._used = true;
        p.addBoost(38);
        p.addSpeed(22);
        this.hud.toast('PLASMA PAD', 'cyan');
        this.audio.pickup();
        setTimeout(() => { prop._used = false; }, 900);
      }
    }

    // ---- progression
    this.run.distance = Math.max(this.run.distance, -p.pos.z);
    this.run.score += p.speed * dt * 0.9 * this.run.multiplier;
    const difficulty = clamp(this.run.distance / 2500, 0, 1);
    this.run.multiplier = damp(this.run.multiplier, 1 + difficulty * 0.6, 0.35, dt);

    // keep the car inside the barriers
    const limit = 12.0;
    if (Math.abs(p.pos.x) > limit) {
      p.pos.x = clamp(p.pos.x, -limit, limit);
      p.speed *= 0.985;
      this.chase.shake(0.25);
    }

    this.vehicle.update(dt, p, { throttle: axes.throttle, boosting: p.boosting });
    if (!this.photo) this.chase.update(dt, p, { boosting: p.boosting });
    else this._updatePhotoCamera(dt);

    const flash = this.world.update(dt, this.camera, p.pos);

    this.hud.update({
      speed: p.speed, boost: p.boost, integrity: this.run.integrity,
      score: this.run.score, distance: this.run.distance,
      multiplier: this.run.multiplier, navX: p.pos.x / 14,
    });
    this.audio.update(dt, { speed: p.speed, throttle: axes.throttle, boosting: p.boosting });
    return flash;
  }

  _updatePhotoCamera(dt) {
    const ph = this._photo;
    if (!ph) return;
    ph.az -= this.input.pointer.dx * 0.005;
    ph.el = clamp(ph.el + this.input.pointer.dy * 0.004, -0.25, 1.2);
    const r = ph.dist;
    this.camera.position.set(
      this.physics.pos.x + Math.sin(ph.az) * Math.cos(ph.el) * r,
      this.physics.pos.y + Math.sin(ph.el) * r + 0.8,
      this.physics.pos.z + Math.cos(ph.az) * Math.cos(ph.el) * r
    );
    this.camera.lookAt(this.physics.pos.x, this.physics.pos.y + 0.7, this.physics.pos.z);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this.world?.dispose();
    this.vehicle?.dispose();
    this.postfx?.dispose();
  }
}
