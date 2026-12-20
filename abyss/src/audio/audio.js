import { clamp } from '../core/mathx.js';

/** Fully procedural sound: no files, nothing to download. */
export class AudioEngine {
  constructor() { this.ready = false; this.volume = 0.8; this.muted = false; }
  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; };

    // ── deep ocean bed
    this.bedGain = ctx.createGain(); this.bedGain.gain.value = 0.16;
    const bedLp = ctx.createBiquadFilter(); bedLp.type = 'lowpass'; bedLp.frequency.value = 220;
    this.bedGain.connect(bedLp).connect(this.master);
    this.bed = noise(); this.bed.connect(this.bedGain); this.bed.start();

    // slow hull groan LFO
    this.groanOsc = ctx.createOscillator(); this.groanOsc.type = 'sine'; this.groanOsc.frequency.value = 41;
    this.groanGain = ctx.createGain(); this.groanGain.gain.value = 0.05;
    this.groanOsc.connect(this.groanGain).connect(this.master); this.groanOsc.start();

    // ── electrical hum
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0.0;
    this.hum = ctx.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 58;
    const humLp = ctx.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = 340;
    this.hum.connect(this.humGain).connect(humLp).connect(this.master); this.hum.start();

    // ── breathing
    this.breathGain = ctx.createGain(); this.breathGain.gain.value = 0.0;
    const bLp = ctx.createBiquadFilter(); bLp.type = 'bandpass'; bLp.frequency.value = 520; bLp.Q.value = 0.7;
    this.breathGain.connect(bLp).connect(this.master);
    this.breathSrc = noise(); this.breathSrc.connect(this.breathGain); this.breathSrc.start();

    // ── alarm (two-tone, gated)
    this.alarmGain = ctx.createGain(); this.alarmGain.gain.value = 0;
    this.alarmOsc = ctx.createOscillator(); this.alarmOsc.type = 'square'; this.alarmOsc.frequency.value = 620;
    const aLp = ctx.createBiquadFilter(); aLp.type = 'lowpass'; aLp.frequency.value = 1600;
    this.alarmOsc.connect(this.alarmGain).connect(aLp).connect(this.master);
    this.alarmOsc.start();
    this.alarmOn = false;

    // ── water leak hiss
    this.leakGain = ctx.createGain(); this.leakGain.gain.value = 0;
    const lHp = ctx.createBiquadFilter(); lHp.type = 'highpass'; lHp.frequency.value = 1800;
    this.leakSrc = noise(); this.leakSrc.connect(lHp).connect(this.leakGain).connect(this.master);
    this.leakSrc.start();

    this.ready = true;
    this._scheduleDrips();
  }

  _env(node, peak, a, d) {
    const t = this.ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _noiseBurst({ freq = 900, q = 1.2, type = 'bandpass', peak = 0.3, attack = 0.005, decay = 0.25, sweep = null, pan = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay); }
    const g = ctx.createGain(); this._env(g, peak, attack, decay);
    const p = ctx.createStereoPanner?.(); 
    s.connect(f).connect(g);
    if (p) { p.pan.value = pan; g.connect(p).connect(this.master); } else g.connect(this.master);
    s.start(t); s.stop(t + attack + decay + 0.1);
  }

  _scheduleDrips() {
    const drip = () => {
      if (!this.ready) return;
      this._noiseBurst({ freq: 1500 + Math.random() * 2200, q: 9, peak: 0.08 + Math.random() * 0.08, decay: 0.09 });
      setTimeout(drip, 1400 + Math.random() * 4200);
    };
    setTimeout(drip, 1800);
  }

  footstep({ crouch = false, sprint = false } = {}) {
    if (!this.ready) return;
    const k = crouch ? 0.35 : sprint ? 1.25 : 0.85;
    this._noiseBurst({ freq: 220 + Math.random() * 90, q: 2.2, peak: 0.22 * k, decay: 0.14 });
    this._noiseBurst({ freq: 2600 + Math.random() * 900, q: 3.5, peak: 0.06 * k, decay: 0.09, pan: (Math.random() - 0.5) * 0.6 });
  }

  click() { this._noiseBurst({ freq: 900, q: 3, peak: 0.16, decay: 0.07 }); }
  deny() { this._noiseBurst({ freq: 320, q: 2, peak: 0.2, decay: 0.22, sweep: 180 }); }
  pickup() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [660, 990].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.3);
      o.connect(g).connect(this.master); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.35);
    });
  }
  door() {
    if (!this.ready) return;
    this._noiseBurst({ freq: 180, q: 1.2, peak: 0.25, decay: 0.6, sweep: 90 });
    setTimeout(() => this._noiseBurst({ freq: 320, q: 1.4, peak: 0.18, decay: 0.35 }), 320);
  }
  alarm(on) {
    this.alarmOn = on;
    if (!this.ready) return;
    this.alarmGain.gain.setTargetAtTime(on ? 0.045 : 0, this.ctx.currentTime, 0.3);
  }
  leak(on, level = 1) {
    if (!this.ready) return;
    this.leakGain.gain.setTargetAtTime(on ? 0.05 * level : 0, this.ctx.currentTime, 0.6);
  }
  roar() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(58, t);
    o.frequency.exponentialRampToValueAtTime(27, t + 3.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
    const dist = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 4); }
    dist.curve = curve;
    o.connect(dist).connect(g).connect(this.master);
    o.start(t); o.stop(t + 3.6);
    this._noiseBurst({ freq: 300, q: 0.8, peak: 0.35, decay: 2.6, sweep: 70 });
  }
  impact() {
    this._noiseBurst({ freq: 120, q: 0.9, peak: 0.55, decay: 1.1, sweep: 45 });
    this._noiseBurst({ freq: 2800, q: 2.0, peak: 0.2, decay: 0.5 });
  }
  breath(intensity = 1) {
    if (!this.ready) return;
    this.breathGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.breathGain.gain.setTargetAtTime(0.05 * intensity, this.ctx.currentTime, 0.25);
    setTimeout(() => this.breathGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.5), 900);
  }
  setHum(v) { if (this.ready) this.humGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4); }
  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.1);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.08); }
}
