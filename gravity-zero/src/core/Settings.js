import { clamp } from './mathx.js';

/**
 * Quality presets. Every value here maps to a real renderer/material toggle —
 * nothing is cosmetic. `renderScale` multiplies the drawing-buffer size, which is
 * the single biggest win on weak GPUs.
 */
export const PRESETS = {
  low: {
    renderScale: 0.62, maxPixelRatio: 1, shadows: 0, shadowMapSize: 512,
    bloom: false, bloomStrength: 0.5, bloomRadius: 0.35,
    rain: 900, traffic: 6, cityDetail: 0.5, postFX: false, antialias: false,
    fog: 0.55, particles: 0.4, reflections: 0,
  },
  medium: {
    renderScale: 0.85, maxPixelRatio: 1.5, shadows: 1, shadowMapSize: 1024,
    bloom: true, bloomStrength: 0.55, bloomRadius: 0.5,
    rain: 2400, traffic: 11, cityDetail: 0.75, postFX: true, antialias: true,
    fog: 0.75, particles: 0.7, reflections: 1,
  },
  high: {
    renderScale: 1, maxPixelRatio: 2, shadows: 1, shadowMapSize: 2048,
    bloom: true, bloomStrength: 0.68, bloomRadius: 0.6,
    rain: 4200, traffic: 16, cityDetail: 1, postFX: true, antialias: true,
    fog: 1, particles: 1, reflections: 2,
  },
  ultra: {
    renderScale: 1, maxPixelRatio: 2, shadows: 1, shadowMapSize: 2048,
    bloom: true, bloomStrength: 0.8, bloomRadius: 0.72,
    rain: 6800, traffic: 22, cityDetail: 1.3, postFX: true, antialias: true,
    fog: 1.15, particles: 1.4, reflections: 2,
  },
};

const KEY = 'gz.settings.v1';
const LISTENERS = new Set();

export class Settings {
  constructor() {
    this.preset = 'medium';
    this.values = { ...PRESETS.medium };
    this.load();
  }

  on(fn) { LISTENERS.add(fn); return () => LISTENERS.delete(fn); }
  emit() { for (const fn of LISTENERS) { try { fn(this); } catch (e) { console.warn(e); } } }

  applyPreset(name) {
    if (!PRESETS[name]) return;
    this.preset = name;
    this.values = { ...PRESETS[name] };
    this.save(); this.emit();
  }

  set(key, value) {
    if (!(key in this.values)) return;
    this.values[key] = value;
    this.preset = 'custom';
    this.save(); this.emit();
  }

  get(key) { return this.values[key]; }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ preset: this.preset, values: this.values }));
    } catch { /* storage disabled — run with defaults */ }
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.values) {
        this.values = { ...PRESETS.medium, ...data.values };
        this.preset = data.preset || 'custom';
        this.values.renderScale = clamp(this.values.renderScale, 0.4, 1);
      }
    } catch { /* corrupt payload — ignore */ }
  }
}
