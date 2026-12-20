import { clamp, damp } from '../core/mathx.js';

export const TUNE = {
  maxSpeed: 108,          // m/s  (~389 km/h)
  boostSpeed: 146,
  accel: 30,
  brakeForce: 52,
  reverseAccel: 12,
  drag: 0.42,
  steerRate: 1.32,        // rad/s at full lock
  steerAtSpeed: 0.42,     // how much steering authority remains at max speed
  lateralGrip: 6.2,
  driftGrip: 1.35,
  boostDrain: 34,         // per second
  boostRegen: 7.5,
  boostMin: 8,            // need at least this much to fire
  hoverHeight: 0.85,
  gravity: 26,
};

/** Pure, deterministic vehicle motion. No DOM, no three.js — unit-testable in node. */
export class VehiclePhysics {
  constructor(tune = TUNE) {
    this.tune = tune;
    this.reset();
  }

  reset() {
    this.pos = { x: 0, y: this.tune.hoverHeight, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;            // 0 = facing -Z
    this.speed = 0;          // forward speed m/s
    this.lateral = 0;        // sideways slip
    this.boost = 100;
    this.boosting = false;
    this.hoverPhase = Math.random() * Math.PI * 2;
    this.airborne = false;
    this.pitch = 0;
    this.roll = 0;
    this.events = [];
    this._acc = 0;
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  get forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
  get kmh() { return this.speed * 3.6; }

  /**
   * Fixed-timestep integrator. Rendering frame rate must never change the
   * simulation, so real dt is accumulated and consumed in 1/120 s slices.
   */
  step(dt, axes) {
    this._acc = (this._acc || 0) + clamp(dt, 0, 0.1);
    const H = 1 / 120;
    let guard = 0;
    while (this._acc >= H && guard++ < 16) {
      this._integrate(H, axes);
      this._acc -= H;
    }
    if (guard >= 16) this._acc = 0;      // tab was backgrounded; drop the backlog
    return this;
  }

  _integrate(dt, axes) {
    const T = this.tune;

    // ---- boost budget
    const wantsBoost = axes.boost > 0 && this.boost > 0.5;
    this.boosting = wantsBoost && (this.boosting ? this.boost > 0.5 : this.boost > T.boostMin);
    if (this.boosting) this.boost = clamp(this.boost - T.boostDrain * dt, 0, 100);
    else this.boost = clamp(this.boost + T.boostRegen * dt, 0, 100);

    // ---- longitudinal
    const top = this.boosting ? T.boostSpeed : T.maxSpeed;
    if (axes.throttle) this.speed += T.accel * (this.boosting ? 1.75 : 1) * dt;
    if (axes.brake) this.speed -= T.brakeForce * dt;
    if (!axes.throttle && !axes.brake) this.speed -= (T.drag * 6 + this.speed * 0.045) * dt;

    // drag rises with speed so the top end feels earned
    this.speed -= this.speed * Math.abs(this.speed) * 0.000026 * (this.boosting ? 0.6 : 1);
    this.speed = clamp(this.speed, -18, top);

    // ---- steering: authority falls off with speed, drift widens the arc
    const speedFactor = 1 - clamp(Math.abs(this.speed) / T.maxSpeed, 0, 1) * T.steerAtSpeed;
    const grip = axes.drift ? T.driftGrip : T.lateralGrip;
    const minSpeedToSteer = clamp(Math.abs(this.speed) / 12, 0, 1);
    this.yaw += axes.steer * T.steerRate * speedFactor * minSpeedToSteer * dt * (this.speed < 0 ? -1 : 1);

    // ---- lateral slip (drift feel + visual banking source)
    const slipTarget = axes.steer * Math.abs(this.speed) * (axes.drift ? 0.19 : 0.05);
    this.lateral = damp(this.lateral, slipTarget, grip, dt);

    // ---- integrate
    const f = this.forward;
    const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    this.pos.x += (f.x * this.speed + rightX * this.lateral) * dt;
    this.pos.z += (f.z * this.speed + rightZ * this.lateral) * dt;

    // ---- hover
    this.hoverPhase += dt * (2.1 + this.speed * 0.015);
    const base = T.hoverHeight + Math.sin(this.hoverPhase) * 0.035;
    if (this.airborne) {
      this.vel.y -= T.gravity * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= base) {
        this.pos.y = base; this.vel.y = 0; this.airborne = false;
        this.emit('land', { force: 1 });
      }
    } else {
      this.pos.y = damp(this.pos.y, base, 8, dt);
    }

    // ---- visual attitude
    const targetPitch = clamp(-axes.throttle * 0.055 + axes.brake * 0.09 - (this.boosting ? 0.05 : 0), -0.12, 0.14);
    this.pitch = damp(this.pitch, targetPitch, 5, dt);
    const targetRoll = clamp(-axes.steer * 0.34 - this.lateral * 0.035, -0.6, 0.6);
    this.roll = damp(this.roll, targetRoll, 4.5, dt);
  }

  jump(power = 7) {
    this.airborne = true;
    this.vel.y = power;
    this.emit('jump', { power });
  }

  addSpeed(amount) {
    this.speed = clamp(this.speed + amount, -18, this.tune.boostSpeed);
  }

  addBoost(amount) {
    this.boost = clamp(this.boost + amount, 0, 100);
  }
}
