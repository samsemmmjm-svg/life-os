const MAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  ControlLeft: 'crouch', KeyC: 'crouch',
  KeyE: 'interact', Space: 'interact',
  KeyF: 'torch', KeyQ: 'torchLean',
  Escape: 'pause', KeyM: 'map',
  F1: 'dev.stats', F2: 'dev.noclip', F3: 'dev.wire', F4: 'dev.colliders',
  F6: 'dev.post', F7: 'dev.lights', F8: 'dev.shot', F10: 'dev.bar',
};

export class Input {
  constructor() {
    this.down = new Set();
    this._pressed = new Set();
    this.mouse = { dx: 0, dy: 0 };
    this.locked = false;
    this.enabled = true;

    addEventListener('keydown', (e) => {
      if (e.code === 'F5') return;
      const a = MAP[e.code];
      if (!a) return;
      if (!this.down.has(a)) this._pressed.add(a);
      this.down.add(a);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.down.delete(a); });
    addEventListener('blur', () => this.down.clear());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement != null;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
  }
  lock(el) { el.requestPointerLock?.(); }
  unlock() { document.exitPointerLock?.(); }
  isDown(a) { return this.enabled && this.down.has(a); }
  pressed(a) { return this._pressed.has(a); }
  endFrame() { this._pressed.clear(); this.mouse.dx = 0; this.mouse.dy = 0; }
  axes() {
    return {
      forward: (this.isDown('forward') ? 1 : 0) - (this.isDown('back') ? 1 : 0),
      strafe: (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0),
      sprint: this.isDown('sprint'),
      crouch: this.isDown('crouch'),
    };
  }
}
