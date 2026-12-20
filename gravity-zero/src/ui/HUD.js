/**
 * DOM HUD. Kept out of the 3D scene so text stays crisp at any render scale —
 * important on the LOW preset where the drawing buffer is 0.62×.
 */
export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.speed = document.getElementById('speed');
    this.boost = document.getElementById('boostBar');
    this.hull = document.getElementById('hullBar');
    this.hullPct = document.getElementById('hullPct');
    this.score = document.getElementById('score');
    this.mult = document.getElementById('mult');
    this.dist = document.getElementById('dist');
    this.toasts = document.getElementById('toastwrap');
    this.nav = document.getElementById('navDot')?.firstElementChild;
    this._last = {};
  }

  show(on) { this.root.hidden = !on; }

  toast(text, cls = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + cls;
    el.textContent = text;
    this.toasts.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 350);
    }, 1200);
  }

  update({ speed, boost, integrity, score, distance, multiplier, navX = 0 }) {
    const kmh = Math.round(speed * 3.6);
    if (kmh !== this._last.kmh) { this.speed.textContent = kmh; this._last.kmh = kmh; }

    const b = Math.round(boost);
    if (b !== this._last.b) { this.boost.style.width = b + '%'; this._last.b = b; }

    const h = Math.max(0, Math.round(integrity));
    if (h !== this._last.h) {
      this.hull.style.width = h + '%';
      this.hull.style.background = h > 55
        ? 'linear-gradient(90deg,#39e0ff,#7cf7c6)'
        : h > 25 ? 'linear-gradient(90deg,#ffb347,#ff9b3d)'
        : 'linear-gradient(90deg,#ff3d5e,#ff2b55)';
      this.hullPct.textContent = h + '%';
      this._last.h = h;
    }

    const s = Math.floor(score);
    if (s !== this._last.s) {
      this.score.textContent = s.toLocaleString('en-US');
      this._last.s = s;
    }
    const m = multiplier.toFixed(1);
    if (m !== this._last.m) { this.mult.textContent = '×' + m; this._last.m = m; }
    const d = Math.floor(distance);
    if (d !== this._last.d) { this.dist.textContent = d.toLocaleString('en-US') + ' m'; this._last.d = d; }

    if (this.nav) {
      this.nav.style.left = (50 + Math.max(-46, Math.min(46, navX * 46))) + '%';
    }
  }
}
