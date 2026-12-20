/**
 * Touch layer: dynamic thumbstick on the left, drag-to-look on the right,
 * four action pads. It only writes into Input — the player controller and the
 * game loop stay exactly the same as on desktop.
 */
const STICK_R = 48;
const DEAD = 0.14;
const LOOK_GAIN = 3.2;

export class TouchControls {
  constructor({ input, onPause }) {
    this.input = input;
    this.onPause = onPause;
    this.root = document.getElementById('touch');
    this.stick = document.getElementById('stick');
    this.knob = document.getElementById('stickKnob');
    this.buttons = {
      use: document.getElementById('tUse'),
      lamp: document.getElementById('tLamp'),
      run: document.getElementById('tRun'),
      crouch: document.getElementById('tCrouch'),
      pause: document.getElementById('tPause'),
    };
    this.stickId = null;
    this.lookId = null;
    this.origin = { x: 0, y: 0 };
    this.lookLast = { x: 0, y: 0 };
    this._bind();
  }

  _bind() {
    const root = this.root;
    if (!root) return;

    root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.tbtn')) return;
      root.setPointerCapture?.(e.pointerId);
      const leftSide = e.clientX < innerWidth * 0.46;
      if (leftSide && this.stickId === null) {
        this.stickId = e.pointerId;
        this.origin.x = e.clientX;
        this.origin.y = e.clientY;
        this.stick.style.left = `${e.clientX - 66}px`;
        this.stick.style.top = `${e.clientY - 66}px`;
        this.stick.style.bottom = 'auto';
        this.stick.classList.add('on');
        this._setKnob(0, 0);
      } else if (this.lookId === null) {
        this.lookId = e.pointerId;
        this.lookLast.x = e.clientX;
        this.lookLast.y = e.clientY;
      }
      e.preventDefault();
    }, { passive: false });

    root.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        const dx = e.clientX - this.origin.x;
        const dy = e.clientY - this.origin.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, STICK_R / len);
        this._setKnob(dx * k, dy * k);
        this._writeStick(dx / STICK_R, dy / STICK_R);
      } else if (e.pointerId === this.lookId) {
        const dx = e.clientX - this.lookLast.x;
        const dy = e.clientY - this.lookLast.y;
        this.lookLast.x = e.clientX;
        this.lookLast.y = e.clientY;
        this.input.addLook(dx * LOOK_GAIN, dy * LOOK_GAIN);
      }
      if (e.pointerId === this.stickId || e.pointerId === this.lookId) e.preventDefault();
    }, { passive: false });

    const release = (e) => {
      if (e.pointerId === this.stickId) {
        this.stickId = null;
        this.stick.classList.remove('on');
        this._writeStick(0, 0);
      }
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
    root.addEventListener('lostpointercapture', release);

    const pad = (el, down, up) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); down?.(el); }, { passive: false });
      el.addEventListener('pointerup', (e) => { e.preventDefault(); e.stopPropagation(); up?.(el); }, { passive: false });
      el.addEventListener('pointercancel', () => up?.(el));
      el.addEventListener('pointerleave', () => up?.(el));
    };

    pad(this.buttons.use, () => this.input.trigger('interact'));
    pad(this.buttons.lamp, () => this.input.trigger('torch'));
    pad(this.buttons.run, (el) => { el.classList.add('on'); this.input.touch.sprint = true; },
      (el) => { el.classList.remove('on'); this.input.touch.sprint = false; });
    pad(this.buttons.crouch, (el) => {
      const on = !this.input.touch.crouch;
      this.input.touch.crouch = on;
      el.classList.toggle('on', on);
    });
    pad(this.buttons.pause, () => this.onPause?.());
  }

  _setKnob(dx, dy) {
    if (!this.knob) return;
    this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  _writeStick(nx, ny) {
    const t = this.input.touch;
    const mag = Math.hypot(nx, ny);
    if (mag < DEAD) { t.forward = 0; t.strafe = 0; return; }
    // rescale so the stick is usable right outside the dead zone
    const scaled = Math.min(1, (mag - DEAD) / (1 - DEAD)) / mag;
    t.strafe = Math.max(-1, Math.min(1, nx * scaled));
    t.forward = Math.max(-1, Math.min(1, -ny * scaled));
  }

  show() {
    this.input.touchActive = true;
    document.body.classList.add('touch', 'playing');
    this.root?.classList.add('show');
  }

  hide() {
    this.input.touchActive = false;
    this.input.touch.forward = 0;
    this.input.touch.strafe = 0;
    this.input.touch.sprint = false;
    document.body.classList.remove('playing');
    this.root?.classList.remove('show');
    this.stick?.classList.remove('on');
    this.buttons.run?.classList.remove('on');
    this.stickId = null;
    this.lookId = null;
    this.input.touch.crouch = false;
    this.buttons.crouch?.classList.remove('on');
  }

  /** pure helper, unit-tested */
  static stickAxes(nx, ny) {
    const mag = Math.hypot(nx, ny);
    if (mag < DEAD) return { forward: 0, strafe: 0 };
    const scaled = Math.min(1, (mag - DEAD) / (1 - DEAD)) / mag;
    return {
      strafe: Math.max(-1, Math.min(1, nx * scaled)),
      forward: Math.max(-1, Math.min(1, -ny * scaled)),
    };
  }
}
