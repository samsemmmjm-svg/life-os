import * as THREE from 'three';
import { clamp, damp } from './core/mathx.js';
import { Input } from './core/input.js';
import { Settings } from './core/settings.js';
import { Diagnostics, fail } from './core/diagnostics.js';
import { buildMaterials } from './render/materials.js';
import { setupEnvironment, buildOcean } from './render/env.js';
import { Post } from './render/post.js';
import { buildFacility, LAYOUT } from './world/rooms.js';
import { Eye } from './world/eye.js';
import { FX, makeLensDroplets } from './world/fx.js';
import { Player } from './player/player.js';
import { AudioEngine } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { TouchControls } from './core/touch.js';

const SPAWN = new THREE.Vector3(2.0, 0, 3.4);
const EYE_SEQUENCE = [
  // t (s), action
  [0.0, 'blackout'],
  [1.6, 'roar'],
  [3.6, 'emergency'],
  [5.2, 'eye-appear'],
  [8.6, 'eye-watch'],
  [14.6, 'eye-retreat'],
  [17.6, 'eye-strike'],
  [18.4, 'impact'],
  [22.0, 'eye-gone'],
  [23.5, 'settle'],
];

function makeCrackTexture() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const centres = [[0.42, 0.52], [0.62, 0.38], [0.5, 0.66]];
  for (const [cx, cy] of centres) {
    for (let i = 0; i < 26; i++) {
      let a = Math.random() * Math.PI * 2;
      let x = cx * S, y = cy * S;
      const steps = 14 + Math.random() * 26;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < steps; k++) {
        a += (Math.random() - 0.5) * 0.55;
        const len = 6 + Math.random() * 22;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        g.lineTo(x, y);
      }
      g.strokeStyle = `rgba(200,240,255,${0.16 + Math.random() * 0.5})`;
      g.lineWidth = 0.6 + Math.random() * 2.2;
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.2})`;
      g.lineWidth = 0.4;
      g.stroke();
    }
    for (let r = 12; r < 190; r += 12 + Math.random() * 24) {
      g.beginPath();
      g.arc(cx * S, cy * S, r, 0, Math.PI * 2);
      g.strokeStyle = `rgba(190,235,255,${0.05 + Math.random() * 0.1})`;
      g.lineWidth = 0.8;
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const IS_TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export class Game {
  constructor({ canvas }) {
    this.canvas = canvas;
    this.isTouch = IS_TOUCH;
    this.settings = new Settings();
    this.input = new Input();
    this.audio = new AudioEngine();
    this.clock = new THREE.Clock();
    this.state = {
      phase: 'boot', time: 0, cards: 0, logRead: false, bypass: false, power: false,
      valves: 0, eyeDone: false, eyePhase: 'idle', countdown: -1, dead: false, won: false,
    };
    this.shake = 0;
    this.flash = 0;
    this.power = 1;
    this.emergency = 0;
    this.lights = [];
    this.doors = [];
    this.cards = [];
    this.widgets = [];
    this._seq = null;
    this._fpsAcc = 0; this._fpsFrames = 0; this._fps = 0;
    this._sparkT = 3.5;
    this._promptTarget = null;
  }

  /* ───────────────────────── boot ───────────────────────── */
  async init() {
    const S = this.settings;
    this.ui = new UI({
      settings: S,
      callbacks: {
        onStart: () => this.start(),
        onResume: () => this.resume(),
        onQuit: () => this.toMenu(),
        onRetry: () => this.restart(),
        onMenu: () => this.toMenu(),
        onSettingsChanged: (k) => this.onSettingsChanged(k),
      },
    });
    this.ui.setBoot(0.04, 'SPINNING UP REACTOR');
    if (this.isTouch) {
      document.body.classList.add('touch');
      this.touch = new TouchControls({ input: this.input, onPause: () => this.togglePause() });
    }

    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: !!S.get('antialias'), powerPreference: 'high-performance',
      stencil: false, alpha: false,
    });
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is required.');
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, S.get('maxPixelRatio') || 1.5));
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.ui.setBoot(0.16, 'FLOODING THE HULL');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(S.get('fov') || 72, innerWidth / innerHeight, 0.05, 140);

    this.diag = new Diagnostics({ renderer, scene: this.scene, camera: this.camera, settings: S, input: this.input });
    this.ui.setBoot(0.3, 'COMPILING SURFACE SHADERS');
    const env = setupEnvironment(renderer, this.scene, S);
    this.env = env;
    this.ui.setBoot(0.44, 'CASTING CONCRETE');

    this.M = buildMaterials(env.envMap, S);
    this.facility = buildFacility(this.scene, this.M, { shadows: S.get('shadowCasters') !== false });
    this.walkables = this.facility.walkables;
    this.blockers = this.facility.blockers;
    this.doors = this.facility.doors;
    this.interactables = this.facility.interactables;
    this.widgets = this.facility.widgets;
    this.ui.setBoot(0.6, 'PRESSURISING SECTORS');

    this.scene.add(new THREE.HemisphereLight(0x24465a, 0x05090c, 0.28));
    this.buildLights();
    this.ocean = buildOcean(this.scene, { eyeAnchor: this.facility.eyeAnchor, settings: S });
    this.eye = new Eye({ scene: this.scene, anchor: this.facility.eyeAnchor });
    this.ui.setBoot(0.72, 'LISTENING TO THE WATER');

    this.fx = new FX({
      scene: this.scene, settings: S,
      vents: [[-5.6, 0.6, -65], [5.6, 0.6, -65], [-5.6, 0.6, -75], [5.6, 0.6, -75], [0, 0.2, -70]],
      roomBounds: { x0: -8, x1: 18, z0: -78, z1: 8, y: 5.4 },
    });
    this.buildCards();
    this.buildGlass();
    this.buildFlood();

    this.player = new Player({
      camera: this.camera, scene: this.scene, walkables: this.walkables, blockers: this.blockers, settings: S, input: this.input,
    });
    this.player.onFootstep = (info) => {
      this.audio.footstep(info);
    };
    this.player.spawn(SPAWN, 0);

    this.lens = makeLensDroplets();
    this.camera.add(this.lens);
    this.lens.position.set(0, 0, -0.12);
    this.lens.scale.set(0.32, 0.2, 1);

    this.post = new Post(renderer, this.scene, this.camera, S);
    this.ui.setBoot(0.88, 'CALIBRATING INSTRUMENTS');

    addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerlockchange', () => {
      if (this.isTouch) return;
      if (!document.pointerLockElement && this.state.phase === 'playing' && !this._suppressPause) this.pause();
    });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.state.phase === 'playing') { this._suppressPause = true; this.pause(); setTimeout(() => (this._suppressPause = false), 120); }
        else if (this.state.phase === 'paused') this.resume();
      }
    });
    this.canvas.addEventListener('click', () => {
      if (this.isTouch) return;
      if (this.state.phase === 'playing' && !document.pointerLockElement) this.input.lock(this.canvas);
    });

    this.ui.setBoot(1, 'READY');
    this.ui.hideBoot();
    this.ui.showMenu();
    this.state.phase = 'menu';
    this.loop();
    return this;
  }

  buildLights() {
    const S = this.settings;
    for (const rec of this.facility.lights) {
      let light;
      if (rec.type === 'spot') {
        light = new THREE.SpotLight(rec.color, rec.intensity, rec.distance, rec.angle, rec.penumbra, 1.6);
        light.position.set(...rec.pos);
        light.target.position.set(...rec.target);
        this.scene.add(light.target);
      } else {
        light = new THREE.PointLight(rec.color, rec.intensity, rec.distance, 1.7);
        light.position.set(...rec.pos);
      }
      if (rec.shadow && S.get('shadowCasters') !== false) {
        light.castShadow = true;
        light.shadow.mapSize.set(S.get('shadowMapSize') || 1024, S.get('shadowMapSize') || 1024);
        light.shadow.bias = -0.0016;
        light.shadow.camera.far = 26;
      }
      light.userData = { base: rec.intensity, color: new THREE.Color(rec.color), flicker: !!rec.flicker, pulse: !!rec.pulse, spot: rec.type === 'spot' };
      this.scene.add(light);
      this.lights.push(light);
    }
    // emergency reds (off until the event)
    this.emergencyLights = [];
    for (const pos of [[0, 2.7, -16], [0, 3.0, -36], [0, 3.1, -56], [0, 4.4, -70]]) {
      const l = new THREE.PointLight(0xff2a1e, 0, 14, 1.8);
      l.position.set(...pos);
      this.scene.add(l);
      this.emergencyLights.push(l);
    }
  }

  buildCards() {
    this.cardMeshes = [];
    for (const it of this.interactables.filter((i) => i.type === 'card')) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x123243, metalness: 0.8, roughness: 0.3, emissive: 0x0a3c4c, emissiveIntensity: 1.4 }));
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, 0.04),
        new THREE.MeshBasicMaterial({ color: 0x7ff0ff, toneMapped: false }));
      chip.position.x = 0.045;
      g.add(body, chip);
      g.position.set(...it.pos);
      g.rotation.y = Math.random();
      this.scene.add(g);
      this.cardMeshes.push({ id: it.id, mesh: g });
    }
  }

  buildGlass() {
    // crack overlay just inside the observation glass
    const tex = makeCrackTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LAYOUT.tunnel.z1 - LAYOUT.tunnel.z0, LAYOUT.tunnel.y1 - 0.1), mat);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(LAYOUT.tunnel.x0 + 0.05, (LAYOUT.tunnel.y1 - 0.1) / 2 + 0.05, (LAYOUT.tunnel.z0 + LAYOUT.tunnel.z1) / 2);
    mesh.renderOrder = 4;
    this.scene.add(mesh);
    this.cracks = mesh;
  }

  buildFlood() {
    const geo = new THREE.PlaneGeometry(LAYOUT.tunnel.x1 - LAYOUT.tunnel.x0 - 0.6, LAYOUT.tunnel.z1 - LAYOUT.tunnel.z0 - 0.6, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0a2634, roughness: 0.08, metalness: 0.92, transparent: true, opacity: 0.9,
      envMap: this.env.envMap, envMapIntensity: 1.3,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((LAYOUT.tunnel.x0 + LAYOUT.tunnel.x1) / 2, 0.03, (LAYOUT.tunnel.z0 + LAYOUT.tunnel.z1) / 2);
    mesh.visible = false;
    this.scene.add(mesh);
    this.flood = mesh;
  }

  _feetPos() {
    return new THREE.Vector3(this.player.pos.x, 0.06, this.player.pos.z);
  }

  /* ───────────────────────── lifecycle ───────────────────────── */
  start() {
    this.audio.start();
    this.ui.hideMenu();
    this.ui.showHud();
    this.ui.setObjective(this.objectiveText());
    this.state.phase = 'playing';
    this.state.time = 0;
    if (this.isTouch) { this.touch?.show(); this.goFullscreen(); }
    else this.input.lock(this.canvas);
    this.audio.setHum(0.02);
    setTimeout(() => this.ui.subtitle('You are awake. The station is not.', 5200), 1200);
  }

  pause() {
    if (this.state.phase !== 'playing') return;
    this.state.phase = 'paused';
    this.ui.showPause();
    this.touch?.hide();
    this.input.unlock();
  }

  resume() {
    if (this.state.phase !== 'paused') return;
    this.ui.hidePause();
    this.state.phase = 'playing';
    if (this.isTouch) this.touch?.show();
    else this.input.lock(this.canvas);
  }

  togglePause() {
    if (this.state.phase === 'playing') this.pause();
    else if (this.state.phase === 'paused') this.resume();
  }

  async goFullscreen() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* browser refused — the game still runs */ }
  }

  toMenu() {
    this.state.phase = 'menu';
    this.ui.closeDrawer();
    this.ui.hidePause();
    this.ui.hideOver();
    this.ui.hideHud();
    this.ui.showMenu();
    this.touch?.hide();
    this.input.unlock();
    this.restart(true);
    this.audio.alarm(false);
    this.audio.leak(false);
  }

  restart(silent = false) {
    const s = this.state;
    s.cards = 0; s.logRead = false; s.bypass = false; s.power = false; s.valves = 0;
    s.eyeDone = false; s.eyePhase = 'idle'; s.countdown = -1; s.dead = false; s.won = false; s.time = 0;
    this.power = 1; this.emergency = 0; this._seq = null; this.shake = 0; this.flash = 0; this.targetPower = 1;
    for (const d of this.doors) { d.locked = d.defaultLocked; }
    for (const d of this.doors) { d.open = false; d.t = 0; d.mesh.position.set(0, 0, 0); d.volume.active = false; }
    for (const w of this.widgets) { w.spin = 0; }
    for (const c of this.cardMeshes) c.mesh.visible = true;
    for (const it of this.interactables) { it.disabled = false; it.taken = false; }
    this.cracks.material.opacity = 0;
    this.flood.visible = false;
    this.flood.position.y = 0.03;
    this.eye.setVisible(false);
    this.eye.opacity = 0;
    this.fx.setLeakOpacity(0);
    this.audio.alarm(false);
    this.audio.leak(false);
    for (const l of this.lights) l.intensity = l.userData.base;
    for (const l of this.emergencyLights) l.intensity = 0;
    this.player.spawn(SPAWN, 0);
    this.player.toggleFlashlight(true);
    this.ui.setCards(0, 3);
    this.ui.hideOver();
    if (!silent) {
      this.audio.start();
      this.ui.hideMenu();
      this.ui.showHud();
      this.ui.setObjective(this.objectiveText());
      this.state.phase = 'playing';
      if (this.isTouch) this.touch?.show();
      else this.input.lock(this.canvas);
    }
  }

  onSettingsChanged(key) {
    const S = this.settings;
    if (['fov', 'renderScale', 'bloomStrength', 'grain', 'ca', 'postFX', 'bloom', 'ssao'].includes(key) || true) {
      this.camera.fov = S.get('fov');
      this.camera.updateProjectionMatrix();
      this.onResize();
      this.post.build();
      this.post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, S.get('maxPixelRatio') || 1.5));
      for (const l of this.lights) {
        const want = !!this.settings.get('shadowCasters') && l.userData.spot;
        if (l.castShadow !== want && l.userData.spot) {
          l.castShadow = want;
        }
      }
      this.player.light.castShadow = !!S.get('flashlightShadow');
    }
    if (key === 'showFps') this.diag.toggle(!!S.get('showFps'));
    if (key === 'volume' || key === 'muted') this.audio.setVolume(S.get('volume')), this.audio.setMuted(!!S.get('muted'));
    this.ui.setPreset(S.presetName);
  }

  onResize() {
    const w = innerWidth, h = innerHeight;
    const S = this.settings;
    const pr = Math.min(devicePixelRatio || 1, S.get('maxPixelRatio') || 1.5) * (S.get('renderScale') || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post?.setSize(w, h, pr);
  }

  /* ───────────────────────── objectives & interaction ───────────────────────── */
  objectiveText() {
    const s = this.state;
    if (s.won) return 'ESCAPED';
    if (s.countdown >= 0) return `HULL BREACH — EVACUATE (${this.fmtTime(s.countdown)})`;
    if (!s.logRead) return 'READ THE MEDICAL LOG';
    if (!s.bypass) return 'RESTORE BULKHEAD PRESSURE';
    if (!s.eyeDone) return 'REACH THE OBSERVATION TUNNEL';
    if (!s.power) return 'RESTORE POWER IN THE GENERATOR HALL';
    if (s.cards < 3) return 'COLLECT ALL ACCESS CARDS';
    return 'LAUNCH THE ESCAPE POD';
  }

  fmtTime(t) {
    const tt = Math.max(0, Math.ceil(t));
    return `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`;
  }

  interact() {
    const target = this.player.findTarget(this.interactables);
    if (!target) return;
    const s = this.state;
    switch (target.type) {
      case 'door': {
        const door = this.doors.find((d) => d.id === target.id);
        if (!door) return;
        if (door.locked) { this.audio.deny(); this.ui.toast('BULKHEAD SEALED — POWER REQUIRED'); return; }
        door.open = !door.open;
        this.audio.door();
        this.ui.toast(door.open ? 'BULKHEAD OPEN' : 'BULKHEAD SEALED', 1600);
        break;
      }
      case 'terminal': this.useTerminal(target); break;
      case 'valve': this.turnValve(target); break;
      case 'card': {
        if (target.taken) return;
        target.taken = true;
        target.disabled = true;
        const cm = this.cardMeshes.find((c) => c.id === target.id);
        if (cm) cm.mesh.visible = false;
        s.cards = Math.min(3, s.cards + 1);
        this.ui.setCards(s.cards, 3);
        this.audio.pickup();
        this.ui.toast('ACCESS CARD ACQUIRED');
        this.ui.setObjective(this.objectiveText());
        break;
      }
      case 'hatch': {
        if (s.cards < 3) { this.audio.deny(); this.ui.toast(`POD ARMED — ${s.cards}/3 CARDS`); return; }
        this.win();
        break;
      }
    }
  }

  useTerminal(t) {
    const s = this.state;
    if (t.id === 'med_terminal') {
      if (s.logRead) { this.ui.toast('LOG ALREADY READ'); return; }
      s.logRead = true;
      this.audio.pickup();
      this.ui.toast('LOG 04 — "IT IS NOT BIOLUMINESCENT. IT IS REFLECTING US."');
      this.ui.subtitle('"We stopped counting the eyes on day nine."', 5200);
      this.doors.find((d) => d.id === 'med_door').open = true;
      this.doors.find((d) => d.id === 'med_door').locked = false;
      this.audio.door();
      this.ui.setObjective(this.objectiveText());
    } else if (t.id === 'gen_console') {
      if (this.power) { this.ui.toast('PUMPS ALREADY PRIMED'); return; }
      this.ui.toast(`PRIMING PUMPS — ${this.state.valves}/3 VALVES OPEN`);
      if (this.state.valves >= 3) this.restorePower();
    } else if (t.id === 'sec_terminal') {
      if (s.cards < 2) { this.audio.deny(); this.ui.toast('SECURITY CARD REQUIRED'); return; }
      const d = this.doors.find((x) => x.id === 'sec_door_s');
      d.locked = false;
      d.open = true;
      this.audio.door();
      this.ui.toast('POD BAY UNSEALED');
      this.ui.subtitle('"Pod three is still pressurised. Go."', 4600);
      this.ui.setObjective(this.objectiveText());
    }
  }

  turnValve(t) {
    if (t.type !== 'valve') return;
    const s = this.state;
    if (t.id === 'cor_valve') {
      if (s.bypass) return;
      s.bypass = true;
      t.disabled = true;
      this.audio.door();
      this.ui.toast('BULKHEAD BYPASS ENGAGED');
      this.doors.find((d) => d.id === 'cor_door_n').locked = false;
      this.doors.find((d) => d.id === 'cor_door_n').open = true;
      this.ui.setObjective(this.objectiveText());
      return;
    }
    if (t.done) return;
    t.done = true;
    t.spin = 0.001;
    this.audio.click();
    s.valves++;
    this.ui.toast(`VALVE OPEN — ${s.valves}/3`);
    this.fx.burst({ x: t.pos[0], y: t.pos[1], z: t.pos[2] }, 10);
    if (s.valves >= 3) this.ui.subtitle('Pumps pressurising. Use the console.', 4600);
  }

  restorePower() {
    const s = this.state;
    if (s.power) return;
    s.power = true;
    this.ui.toast('MAIN POWER RESTORED');
    this.audio.setHum(0.06);
    this.audio.pickup();
    this.power = 1;
    for (const d of this.doors) if (d.id === 'tun_door_s') { d.locked = false; d.open = true; }
    this.ui.setObjective(this.objectiveText());
  }

  /* ───────────────────────── the eye ───────────────────────── */
  startEyeSequence() {
    if (this._seq || this.state.eyeDone) return;
    this._seq = { t: 0, step: 0 };
    this.state.eyePhase = 'idle';
    this.ui.subtitle('The lights are going out.', 3200);
  }

  updateSequence(dt) {
    const seq = this._seq;
    if (!seq) return;
    seq.t += dt;
    while (seq.step < EYE_SEQUENCE.length && seq.t >= EYE_SEQUENCE[seq.step][0]) {
      this.runSequenceStep(EYE_SEQUENCE[seq.step][1]);
      seq.step++;
    }
    if (seq.step >= EYE_SEQUENCE.length) {
      this._seq = null;
      this.state.eyeDone = true;
      this.ui.setObjective(this.objectiveText());
    }
  }

  runSequenceStep(step) {
    switch (step) {
      case 'blackout':
        this.targetPower = 0.0;
        this.audio.setHum(0);
        this.audio.breath(1.2);
        this.ui.setVignette(0.85);
        { const d = this.doors.find((x) => x.id === 'med_door'); if (d) d.open = true; }
        break;
      case 'roar':
        this.audio.roar();
        this.shake = 0.055;
        this.ui.subtitle('Something enormous just moved past the hull.', 4200);
        break;
      case 'emergency':
        this.targetPower = 0.42;
        this.emergency = 1;
        this.audio.alarm(true);
        break;
      case 'eye-appear':
        this.state.eyePhase = 'appear';
        break;
      case 'eye-watch':
        this.state.eyePhase = 'watch';
        this.audio.breath(1.6);
        this.ui.subtitle('It is looking at you.', 3600);
        break;
      case 'eye-retreat':
        this.state.eyePhase = 'retreat';
        this.ui.subtitle('It is leaving. Do not move.', 2600);
        break;
      case 'eye-strike':
        this.state.eyePhase = 'strike';
        this.flash = 0.55;
        break;
      case 'impact':
        this.audio.impact();
        this.audio.roar();
        this.shake = 0.24;
        this.flash = 1.0;
        this.cracks.material.opacity = 0.95;
        this.flood.visible = true;
        this.fx.enableLeak([
          [-4.3, 2.6, -34], [-4.3, 1.4, -40], [-4.3, 3.0, -44], [-4.3, 0.9, -30], [-4.3, 2.0, -46],
        ]);
        this.fx.setLeakOpacity(1);
        this.audio.leak(true, 1);
        this.state.countdown = 240;
        this.ui.subtitle('HULL BREACH. GET TO THE POD BAY.', 5200);
        this.ui.setObjective(this.objectiveText());
        break;
      case 'eye-gone':
        this.state.eyePhase = 'gone';
        break;
      case 'settle':
        this.targetPower = 0.5;
        { const d = this.doors.find((x) => x.id === 'tun_door_e'); if (d) { d.locked = false; } }
        this.ui.setVignette(0.45);
        break;
    }
  }

  win() {
    if (this.state.won || this.state.dead) return;
    this.state.won = true;
    this.state.phase = 'won';
    this.audio.alarm(false);
    this.touch?.hide();
    this.input.unlock();
    this.ui.showOver({
      win: true, time: this.fmtTime(this.state.time), cards: this.state.cards,
      text: 'The pod seals. Through the port, the station folds inward like a lung. Then there is only water.',
    });
  }

  die(reason) {
    if (this.state.dead || this.state.won) return;
    this.state.dead = true;
    this.state.phase = 'dead';
    this.audio.alarm(false);
    this.touch?.hide();
    this.input.unlock();
    this.ui.showOver({
      win: false, time: this.fmtTime(this.state.time), cards: this.state.cards,
      text: reason || 'The pressure found the seams before you found the pod.',
    });
  }

  /* ───────────────────────── frame ───────────────────────── */
  loop = () => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    try {
      this.frame(dt);
    } catch (err) {
      fail(err);
      this.state.phase = 'fatal';
    }
  };

  frame(dt) {
    const s = this.state;
    const S = this.settings;
    const playing = s.phase === 'playing' || s.phase === 'dead' || s.phase === 'won';
    if (s.phase === 'menu') {
      const t = performance.now() * 0.00013;
      this.camera.position.set(1.9 + Math.sin(t) * 1.5, 1.72 + Math.sin(t * 1.7) * 0.14, 3.0 - Math.cos(t) * 0.9);
      this.camera.rotation.set(-0.02 + Math.sin(t * 0.9) * 0.03, -0.32 + Math.sin(t * 0.8) * 0.42, 0);
      this.player.rig && this.player.rig.updateMatrixWorld();
    }
    const live = s.phase === 'playing';

    if (live) { s.time += dt; this.updateSequence(dt); }

    // ── power / emergency lighting
    this.power = damp(this.power, this.targetPower ?? 1, 1.6, dt);
    this.emergency = damp(this.emergency, this._seq ? 1 : (s.eyeDone ? 0.55 : 0), 0.8, dt);
    const t = performance.now() / 1000;
    for (const l of this.lights) {
      const u = l.userData;
      let k = this.power;
      if (u.flicker) k *= 0.55 + 0.45 * (Math.sin(t * 13 + l.position.z) > -0.55 ? 1 : 0.12) * (0.7 + 0.3 * Math.sin(t * 2.1));
      if (u.pulse) k *= 0.55 + 0.45 * Math.sin(t * 2.4);
      l.intensity = u.base * clamp(k, 0, 1.4);
      l.color.copy(u.color);
    }
    for (let i = 0; i < this.emergencyLights.length; i++) {
      const l = this.emergencyLights[i];
      l.intensity = 9 * this.emergency * (0.55 + 0.45 * Math.sin(t * 3.1 + i));
    }

    // ── doors
    for (const d of this.doors) {
      const target = d.open ? 1 : 0;
      if (Math.abs(d.t - target) > 0.001) {
        d.t = damp(d.t, target, 4.5, dt);
        if (d.axis === 'z') { d.mesh.position.x = d.t * d.w; d.mesh.position.z = d.closedAt.z * 0; }
        else { d.mesh.position.z = d.t * d.w; }
        d.strip.material = d.open ? this.M.ledCyan : this.M.ledRed;
      }
      d.volume.active = d.t > 0.72;
    }

    // ── valves spin
    for (const w of this.widgets) {
      if (w.spin > 0) {
        w.spin = Math.min(1, w.spin + dt * 0.5);
        const mesh = w.meshRef;
        if (mesh) mesh.rotation.x = w.spin * Math.PI * 2;
        if (w.spin >= 1) w.spin = 0;
      }
    }

    // valve meshes for spin: attach by position lookup once
    if (!this._valveBound) this._bindValves();

    // ── player
    if (playing) {
      const axes = live ? this.input.axes() : { forward: 0, strafe: 0, sprint: false, crouch: false };
      this.player.update(dt, axes, { dead: s.phase === 'dead', frozen: s.phase === 'won' });
      if (live) {
        if (this.input.pressed('interact')) this.interact();
        if (this.input.pressed('torch')) {
          this.player.toggleFlashlight();
          this.audio.click();
          this.ui.toast(this.player.flashlight ? 'LAMP ON' : 'LAMP OFF', 1200);
        }
        this.handleDevKeys();
        this.updatePrompt();
        this.ui.setVitals(this.player.stamina, this.player.battery);
        if (this.player.roomOf === 'tunnel' && !s.eyeDone && !this._seq) {
          this.startEyeSequence();
        }
        if (s.countdown >= 0) {
          s.countdown -= dt;
          this.ui.setObjective(this.objectiveText());
          if (s.countdown <= 0) this.die('The hull gave way 40 metres above you.');
        }
      }
    }

    // ── camera shake
    if (this.shake > 0.0005) {
      this.shake *= Math.exp(-dt * 3.4);
      const k = this.shake;
      this.camera.rotation.x += (Math.random() - 0.5) * k * 2;
      this.camera.rotation.y += (Math.random() - 0.5) * k * 2;
      this.camera.position.x += (Math.random() - 0.5) * k * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * k * 0.6;
    }

    // ── ambient electrical failure
    if (playing) {
      this._sparkT -= dt;
      if (this._sparkT <= 0) {
        this._sparkT = 4 + Math.random() * 7;
        const room = this.player.roomOf;
        const spots = {
          generator: [[15.4, 1.6, -41], [6.2, 2.0, -35], [12, 3.6, -38]],
          security: [[7.1, 1.8, -58], [-7.4, 2.2, -52], [0, 3.3, -60]],
          corridor: [[2.1, 2.2, -14], [-2.0, 2.3, -22]],
          pod: [[6.2, 2.4, -66], [-4.4, 1.2, -72]],
          tunnel: [[4.0, 2.6, -34]],
          medical: [[5.4, 2.4, 0], [-5.4, 2.6, 4]],
        }[room];
        if (spots) {
          const p = spots[(Math.random() * spots.length) | 0];
          this.fx.burst({ x: p[0], y: p[1], z: p[2] }, 12 + (Math.random() * 10) | 0);
          if (Math.random() > 0.55) this.audio.click();
        }
      }
    }

    // ── eye
    this.eye.update(dt, s.eyePhase, this.player.pos);

    // ── fx / ocean / flooding
    this.fx.update(dt, this.camera);
    this.ocean.update(dt);
    if (this.facility.caustics) {
      this.facility.caustics.material.map.offset.x += dt * 0.012;
      this.facility.caustics.material.map.offset.y += dt * 0.006;
    }
    if (this.flood.visible) {
      const target = s.countdown >= 0 ? 0.06 + (240 - Math.max(0, s.countdown)) * 0.0018 : 0.06;
      this.flood.position.y = damp(this.flood.position.y, Math.min(0.62, target), 0.35, dt);
    }
    this.flash = Math.max(0, this.flash - dt * 1.6);

    // ── post + render
    this.post.render(dt, this.flash);
    this.input.endFrame();

    // ── fps
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc > 0.5) {
      this._fps = this._fpsFrames / this._fpsAcc;
      this._fpsAcc = 0; this._fpsFrames = 0;
      this.ui.setFps(this._fps);
      if (this.diag) { this.diag.extra = { room: this.player.roomOf, preset: S.presetName }; this.diag.tick(dt); }
    }
  }

  _bindValves() {
    this._valveBound = true;
    // find the valve wheel meshes in the merged geometry is impossible; spin a proxy instead
    for (const w of this.widgets) {
      if (w.meshRef) continue;
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 18), this.M.rust);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.03), this.M.metal);
      ring.rotation.y = Math.PI / 2;
      bar.rotation.y = Math.PI / 2;
      g.add(ring, bar);
      g.position.set(w.pos[0], w.pos[1], w.pos[2]);
      this.scene.add(g);
      w.meshRef = g;
    }
  }

  updatePrompt() {
    const target = this.player.findTarget(this.interactables);
    this._promptTarget = target;
    if (!target) { this.ui.prompt(null); return; }
    let label = target.label;
    if (target.type === 'card' && target.taken) label = null;
    if (target.type === 'door') {
      const d = this.doors.find((x) => x.id === target.id);
      if (d?.locked) label = `${target.label} — LOCKED`;
    }
    this.ui.prompt(label);
  }

  handleDevKeys() {
    const I = this.input;
    if (I.pressed('dev.stats')) this.diag?.toggleStats?.();
    if (I.pressed('dev.noclip')) {
      this.player.noclip = !this.player.noclip;
      this.ui.toast(`NOCLIP ${this.player.noclip ? 'ON' : 'OFF'}`, 1400);
    }
    if (I.pressed('dev.wire')) {
      this.M.concrete.wireframe = !this.M.concrete.wireframe;
      this.M.wallLower.wireframe = !this.M.wallLower.wireframe;
      this.M.floor.wireframe = !this.M.floor.wireframe;
    }
    if (I.pressed('dev.colliders')) this.diag?.toggleColliders?.(this.walkables);
    if (I.pressed('dev.post')) {
      const on = !this.post.enabled;
      if (on) this.post.build(); else this.post.dispose();
      this.ui.toast(`POST FX ${on ? 'ON' : 'OFF'}`, 1400);
    }
    if (I.pressed('dev.lights')) {
      this.targetPower = (this.targetPower ?? 1) > 0.5 ? 0.12 : 1;
      this.ui.toast('LIGHT POWER TOGGLED', 1200);
    }
    if (I.pressed('dev.shot')) this.diag?.screenshot();
    if (I.pressed('dev.bar')) this.diag?.toggleBar?.();
  }
}
