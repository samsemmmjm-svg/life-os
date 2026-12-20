/** Keyboard + touch input. Actions are polled; `pressed()` is edge-triggered per frame. */
const MAP = {
  ArrowUp: 'throttle', KeyW: 'throttle',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost',
  Space: 'drift',
  KeyR: 'reset',
  KeyC: 'camera',
  Escape: 'pause',
  KeyP: 'photo',
  KeyH: 'hidehud',
  F1: 'debug.stats', F2: 'debug.freecam', F3: 'debug.wire',
  F4: 'debug.collide', F6: 'debug.post', F7: 'debug.lighting',
  F8: 'debug.shot', F9: 'debug.exitphoto', F10: 'debug.devbar',
};

export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.virtual = new Set();          // touch buttons feed the same actions
    this._pressed = new Set();
    this.enabled = true;
    this.pointer = { x: 0, y: 0, dx: 0, dy: 0, dragging: false };

    target.addEventListener('keydown', (e) => {
      if (e.code === 'F5') return;                    // never override reload
      const action = MAP[e.code];
      if (!action) return;
      if (!this.down.has(action)) this._pressed.add(action);
      this.down.add(action);
      if (e.code !== 'Escape' && !e.code.startsWith('F')) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => {
      const action = MAP[e.code];
      if (action) this.down.delete(action);
    });
    target.addEventListener('blur', () => this.down.clear());

    // pointer drag = free-cam orbit in photo mode / menu
    const el = document.getElementById('gl');
    if (el) {
      el.addEventListener('pointerdown', (e) => { this.pointer.dragging = true; this.pointer.x = e.clientX; this.pointer.y = e.clientY; });
      window.addEventListener('pointerup', () => { this.pointer.dragging = false; });
      window.addEventListener('pointermove', (e) => {
        if (!this.pointer.dragging) return;
        this.pointer.dx += e.clientX - this.pointer.x;
        this.pointer.dy += e.clientY - this.pointer.y;
        this.pointer.x = e.clientX; this.pointer.y = e.clientY;
      });
    }
  }

  isDown(action) { return this.enabled && (this.down.has(action) || this.virtual.has(action)); }

  setVirtual(action, on) {
    if (on) {
      if (!this.virtual.has(action)) this._pressed.add(action);
      this.virtual.add(action);
    } else {
      this.virtual.delete(action);
    }
  }
  pressed(action) { return this._pressed.has(action); }
  endFrame() { this._pressed.clear(); this.pointer.dx = 0; this.pointer.dy = 0; }

  /** Normalised driving axes. */
  axes() {
    return {
      throttle: this.isDown('throttle') ? 1 : 0,
      brake: this.isDown('brake') ? 1 : 0,
      steer: (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0),
      boost: this.isDown('boost') ? 1 : 0,
      drift: this.isDown('drift') ? 1 : 0,
    };
  }
}
