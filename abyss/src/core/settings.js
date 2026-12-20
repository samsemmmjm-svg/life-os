export const PRESETS = {
  low: {
    renderScale: 0.66, maxPixelRatio: 1, shadowMapSize: 512, shadowCasters: false,
    bloom: true, bloomStrength: 0.42, bloomRadius: 0.4, grain: 0.05, ca: 0.0008,
    postFX: true, antialias: false, particles: 0.4, flashlightShadow: false, ssao: false,
  },
  medium: {
    renderScale: 0.85, maxPixelRatio: 1.5, shadowMapSize: 1024, shadowCasters: true,
    bloom: true, bloomStrength: 0.55, bloomRadius: 0.55, grain: 0.055, ca: 0.0013,
    postFX: true, antialias: true, particles: 0.75, flashlightShadow: true, ssao: false,
  },
  high: {
    renderScale: 1, maxPixelRatio: 2, shadowMapSize: 2048, shadowCasters: true,
    bloom: true, bloomStrength: 0.62, bloomRadius: 0.62, grain: 0.06, ca: 0.0016,
    postFX: true, antialias: true, particles: 1, flashlightShadow: true, ssao: false,
  },
  ultra: {
    renderScale: 1, maxPixelRatio: 2, shadowMapSize: 2048, shadowCasters: true,
    bloom: true, bloomStrength: 0.72, bloomRadius: 0.7, grain: 0.065, ca: 0.0019,
    postFX: true, antialias: true, particles: 1.35, flashlightShadow: true, ssao: true,
  },
};
const KEY = 'abyss.settings.v1';

export class Settings {
  constructor() {
    this.preset = 'medium';
    this.values = { ...PRESETS.medium };
    this.listeners = new Set();
    const stored = this.load();
    if (!stored && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) {
      this.preset = 'low';
      this.values = { ...PRESETS.low };
    }
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) { try { fn(this); } catch (e) { console.warn(e); } } }
  get presetName() { return this.preset; }
  get presets() { return PRESETS; }
  get(k) { return this.values[k]; }
  set(k, v) { this.values[k] = v; this.preset = 'custom'; this.save(); this.emit(); }
  applyPreset(n) {
    if (!PRESETS[n]) return;
    this.preset = n; this.values = { ...PRESETS[n] }; this.save(); this.emit();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ preset: this.preset, values: this.values })); } catch {} }
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (d && d.values) { this.values = { ...PRESETS.medium, ...d.values }; this.preset = d.preset || 'custom'; return true; }
    } catch {}
    return false;
  }
}
