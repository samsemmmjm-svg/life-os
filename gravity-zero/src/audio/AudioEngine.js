import { clamp, damp } from '../core/mathx.js';

/**
 * Fully procedural audio — no sample files, nothing to download. Graph is built
 * on the first user gesture (browser autoplay rules), then driven by telemetry.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.volume = 0.75;
    this._lastThunder = 0;
  }

  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);

    // ---- noise source shared by wind / rain / impacts
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;

    const noise = () => {
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true;
      return src;
    };

    // ---- engine: two detuned saws + sub
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 900;
    this.engineFilter.Q.value = 6;
    this.engineGain.connect(this.engineFilter);
    this.engineFilter.connect(this.master);

    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth'; this.oscA.frequency.value = 90;
    this.oscB = ctx.createOscillator(); this.oscB.type = 'sawtooth'; this.oscB.frequency.value = 133;
    this.oscC = ctx.createOscillator(); this.oscC.type = 'sine'; this.oscC.frequency.value = 45;
    const gA = ctx.createGain(); gA.gain.value = 0.34;
    const gB = ctx.createGain(); gB.gain.value = 0.22;
    const gC = ctx.createGain(); gC.gain.value = 0.42;
    this.oscA.connect(gA).connect(this.engineGain);
    this.oscB.connect(gB).connect(this.engineGain);
    this.oscC.connect(gC).connect(this.engineGain);
    this.oscA.start(); this.oscB.start(); this.oscC.start();

    // ---- wind
    this.windSrc = noise();
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.0;
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.windSrc.start();

    // ---- rain bed
    this.rainSrc = noise();
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass'; rainFilter.frequency.value = 2400;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0.05;
    this.rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);
    this.rainSrc.start();

    this.ready = true;
  }

  _env(node, peak, attack, decay) {
    const t = this.ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  thunder(intensity = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 2.4);
    const g = ctx.createGain();
    this._env(g, 0.55 * intensity, 0.08, 2.6);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 3);
  }

  impact(strength = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 1400; bp.Q.value = 1.2;
    const g = ctx.createGain(); this._env(g, 0.5 * strength, 0.005, 0.28);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.4);

    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.3);
    const og = ctx.createGain(); this._env(og, 0.5 * strength, 0.01, 0.34);
    osc.connect(og).connect(this.master);
    osc.start(t); osc.stop(t + 0.5);
  }

  boost() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.5);
    bp.Q.value = 2.4;
    const g = ctx.createGain(); this._env(g, 0.34, 0.04, 0.55);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.7);
  }

  pickup() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.16, t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.22);
      o.connect(g).connect(this.master);
      o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.3);
    });
  }

  ui(kind = 'click') {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = kind === 'confirm' ? 620 : 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.2);
  }

  update(dt, { speed = 0, throttle = 0, boosting = false, paused = false } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const ratio = clamp(speed / 108, 0, 1.3);

    const targetGain = paused ? 0.02 : 0.10 + ratio * 0.16 + (boosting ? 0.10 : 0);
    this.engineGain.gain.setTargetAtTime(targetGain, t, 0.12);
    this.engineFilter.frequency.setTargetAtTime(520 + ratio * 2400 + throttle * 380 + (boosting ? 700 : 0), t, 0.1);

    const base = 62 + ratio * 78 + (boosting ? 26 : 0);
    this.oscA.frequency.setTargetAtTime(base, t, 0.08);
    this.oscB.frequency.setTargetAtTime(base * 1.497, t, 0.08);
    this.oscC.frequency.setTargetAtTime(base * 0.5, t, 0.1);

    this.windGain.gain.setTargetAtTime(paused ? 0 : clamp(ratio * 0.16, 0, 0.18), t, 0.2);
    this.windFilter.frequency.setTargetAtTime(500 + ratio * 2200, t, 0.2);
    this.rainGain.gain.setTargetAtTime(paused ? 0.012 : 0.055, t, 0.6);
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.1);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.08);
  }

  suspend() { this.ctx?.suspend?.(); }
  resume() { this.ctx?.resume?.(); }
}
