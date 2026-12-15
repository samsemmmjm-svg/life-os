// Sound effects synthesised with the WebAudio API (no asset files needed).
let ACTX = null;
const SFX_ON = true;

function audioCtx() {
  if (!ACTX) {
    try { ACTX = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ACTX = null; }
  }
  if (ACTX && ACTX.state === 'suspended') ACTX.resume();
  return ACTX;
}

function tone(freq, dur, type = 'square', gain = 0.08, slideTo = null, delay = 0) {
  const ctx = audioCtx();
  if (!ctx || !SFX_ON) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.12, filterFrom = 2400, filterTo = 220, delay = 0) {
  const ctx = audioCtx();
  if (!ctx || !SFX_ON) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(filterFrom, t0);
  flt.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt).connect(g).connect(ctx.destination);
  src.start(t0);
}

function playSfx(name) {
  switch (name) {
    case 'punch': tone(180, 0.08, 'square', 0.07, 90); noise(0.07, 0.10, 1800, 400); break;
    case 'kick': tone(120, 0.12, 'square', 0.08, 60); noise(0.1, 0.12, 1400, 300); break;
    case 'hit': tone(240, 0.1, 'sawtooth', 0.06, 80); noise(0.12, 0.12, 2600, 300); break;
    case 'block': tone(520, 0.07, 'square', 0.05, 420); noise(0.06, 0.06, 4200, 1400); break;
    case 'ki': tone(760, 0.14, 'sine', 0.06, 260); break;
    case 'kame': tone(300, 0.5, 'sine', 0.09, 620); noise(0.6, 0.10, 800, 3200); break;
    case 'galick': tone(220, 0.5, 'sawtooth', 0.07, 520); noise(0.6, 0.10, 600, 2600); break;
    case 'boom': noise(0.4, 0.18, 1200, 80); tone(90, 0.3, 'sine', 0.08, 40); break;
    case 'transform':
      tone(200, 0.9, 'sawtooth', 0.07, 900);
      noise(0.9, 0.10, 400, 4000);
      tone(600, 0.7, 'sine', 0.05, 1200, 0.1);
      break;
    case 'ui': tone(880, 0.05, 'square', 0.04, 880); break;
    case 'select': tone(660, 0.08, 'square', 0.05, 990); break;
    case 'ko': tone(300, 0.7, 'sawtooth', 0.07, 60); noise(0.7, 0.12, 900, 120); break;
  }
}

// ---------------- procedural chiptune BGM ----------------
// Simple minor-key arpeggio loop; no audio files needed.
let BGM = { on: false, timer: null, step: 0, gain: null };
const BGM_SCALE = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3];
const BGM_ROOT = 146.83; // D3-ish

function bgmNote(step) {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const semi = BGM_SCALE[step % BGM_SCALE.length] + (step % 24 >= 12 ? 3 : 0);
  const freq = BGM_ROOT * Math.pow(2, semi / 12);

  // lead
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.030, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.20);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + 0.22);

  // bass every 4 steps
  if (step % 4 === 0) {
    const b = ctx.createOscillator();
    const bg = ctx.createGain();
    b.type = 'triangle';
    b.frequency.setValueAtTime(freq / 4, t0);
    bg.gain.setValueAtTime(0, t0);
    bg.gain.linearRampToValueAtTime(0.05, t0 + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    b.connect(bg).connect(ctx.destination);
    b.start(t0); b.stop(t0 + 0.36);
  }
  // hat
  if (step % 2 === 1) noise(0.04, 0.018, 9000, 4000);
}

function startBgm() {
  if (BGM.on) return;
  audioCtx();
  BGM.on = true;
  BGM.timer = setInterval(() => { if (BGM.on) bgmNote(BGM.step++); }, 165);
}

function stopBgm() {
  BGM.on = false;
  if (BGM.timer) clearInterval(BGM.timer);
  BGM.timer = null;
}

function toggleBgm() {
  if (BGM.on) { stopBgm(); return false; }
  startBgm(); return true;
}
