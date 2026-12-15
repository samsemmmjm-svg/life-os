// Fighter class: state machine, physics, animation, combat data.
const SPRITE_W = 64, SPRITE_H = 88;
const DRAW_SCALE = 1.65;          // on-screen size of the 64x88 art
const DW = SPRITE_W * DRAW_SCALE, DH = SPRITE_H * DRAW_SCALE;

const CHAR_DATA = {
  goku: {
    name: 'GOKU',
    formName: 'SUPER SAIYAN',
    hp: 1000,
    speed: 2.35,
    jump: 8.4,
    special: 'KAMEHAMEHA',
    specialFx: 'kame',
    colors: { main: '#ff8f1f', accent: '#2e63d8', bg: '#2b6bd8' },
    quote: 'I AM THE HOPE OF THE UNIVERSE',
  },
  vegeta: {
    name: 'VEGETA',
    formName: 'SUPER SAIYAN',
    hp: 1000,
    speed: 2.5,
    jump: 8.8,
    special: 'GALICK GUN',
    specialFx: 'galick',
    colors: { main: '#2e63d8', accent: '#f5f5fa', bg: '#7a3ad8' },
    quote: 'I AM THE PRINCE OF ALL SAIYANS',
  },
};

class Fighter {
  constructor(char, x, facing, isPlayer) {
    const d = CHAR_DATA[char];
    this.char = char;
    this.data = d;
    this.x = x;
    this.y = 300;          // ground line
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;  // 1 = right, -1 = left
    this.isPlayer = isPlayer;
    this.w = 40;
    this.h = 88;
    this.maxHp = d.hp;
    this.hp = d.hp;
    this.ki = 100;
    this.maxKi = 100;
    this.state = 'idle';
    this.stateTime = 0;
    this.frame = 0;
    this.animTime = 0;
    this.onGround = true;
    this.ssj = false;
    this.ssjTimer = 0;
    this.blocking = false;
    this.hitStun = 0;
    this.invuln = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.attackCooldown = 0;
    this.charging = false;
    this.specialPhase = 0;   // 0 charge, 1 fire
    this.specialTimer = 0;
    this.dead = false;
    this.flash = 0;
    this.auraTime = 0;
    this.dmgScale = 1;
  }

  get sprites() {
    return SPRITE_LIB[this.char][this.ssj ? 'ssj' : 'base'];
  }

  get charName() {
    return this.data.name + (this.ssj ? ' SSJ' : '');
  }

  setState(s, force = false) {
    if (this.state === s && !force) return;
    this.state = s;
    this.stateTime = 0;
    this.frame = 0;
  }

  canAct() {
    return !this.dead && this.hitStun <= 0 && this.attackCooldown <= 0 &&
      !['punch', 'kick', 'special', 'hurt', 'ko', 'ssj_rage'].includes(this.state);
  }

  punch() {
    if (!this.canAct()) return;
    this.setState('punch', true);
    this.attackCooldown = 26;
    this.combo = (this.comboTimer > 0) ? Math.min(this.combo + 1, 3) : 0;
    this.comboTimer = 42;
    const dmg = [34, 38, 46][this.combo];
    spawnAttack(this, 'punch', dmg);
  }

  kick() {
    if (!this.canAct()) return;
    this.setState('kick', true);
    this.attackCooldown = 34;
    spawnAttack(this, 'kick', 52);
  }

  kiBlast() {
    if (!this.canAct() || this.ki < 12) return;
    this.setState('charge', true);
    this.attackCooldown = 22;
    this.ki -= 12;
    spawnProjectile(this, this.ssj ? 1 : 0);
  }

  jump() {
    if (!this.onGround || this.dead || this.hitStun > 0) return;
    this.vy = -this.data.jump;
    this.onGround = false;
    this.setState('jump', true);
  }

  block(on) {
    if (this.dead || this.hitStun > 0) { this.blocking = false; return; }
    this.blocking = on;
    if (on && this.onGround) this.setState('block');
    else if (!on && this.state === 'block') this.setState('idle');
  }

  startSpecial() {
    if (!this.canAct() || this.ki < 40) return;
    this.setState('special', true);
    this.specialPhase = 0;
    this.specialTimer = 0;
    this.ki -= 40;
    this.attackCooldown = 70;
    this.charging = true;
    startChargeFx(this);
  }

  transform() {
    if (this.ssj || this.ki < 50) return;
    this.ki -= 50;
    this.ssj = true;
    this.ssjTimer = 0;
    this.setState('ssj_rage', true);
    this.hitStun = 34;
    this.maxHp = Math.round(this.maxHp * 1.15);
    this.hp = Math.min(this.maxHp, this.hp + 120);
    this.data = Object.assign({}, this.data, { speed: this.data.speed * 1.18 });
    playSfx('transform');
    spawnTransformFx(this);
    shakeScreen(14, 26);
  }

  takeHit(dmg, dir, kind = 'normal') {
    if (this.dead || this.invuln > 0) return;
    let d = dmg;
    // super armor: charging a super move won't flinch (damage still lands)
    const armored = this.state === 'special' && this.specialPhase === 0;
    if (armored) {
      this.hp = Math.max(0, this.hp - Math.round(d * 0.55));
      this.flash = 6;
      if (this.hp <= 0) { this.dead = true; this.setState('ko', true); }
      return;
    }
    if (this.blocking) {
      d = Math.round(d * 0.22);
      this.ki = Math.max(0, this.ki - 4);
      playSfx('block');
      spawnHitSpark(this.x + this.facing * 14, this.y - 52, 'block');
    } else {
      playSfx('hit');
      spawnHitSpark(this.x + dir * -16, this.y - 52, kind);
      this.hitStun = kind === 'special' ? 30 : 15;
      this.setState('hurt', true);
      this.vx = dir * (kind === 'special' ? 7.5 : 4.2);
    }
    this.hp = Math.max(0, this.hp - d);
    this.flash = 6;
    this.combo = 0;
    if (this.hp <= 0) {
      this.dead = true;
      this.setState('ko', true);
      this.vx = dir * 4;
    }
  }

  update(dt = 1, stageW = 900) {
    this.stateTime++;
    this.animTime += 1;
    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.hitStun > 0) this.hitStun--;
    if (this.invuln > 0) this.invuln--;
    if (this.comboTimer > 0) this.comboTimer--;
    else this.combo = 0;
    if (this.flash > 0) this.flash--;
    if (this.ssj) { this.auraTime += 1; this.ssjTimer++; }

    // ki regen
    if (this.ki < this.maxKi && this.state !== 'special' && !this.charging) {
      this.ki = Math.min(this.maxKi, this.ki + 0.12);
    }

    // physics
    this.x += this.vx;
    this.y += this.vy;
    if (!this.onGround) this.vy += 0.52;
    if (this.y >= 300) {
      if (!this.onGround && this.vy > 4) spawnDust(this.x, 302);
      this.y = 300;
      this.vy = 0;
      this.onGround = true;
    }
    if (this.hitStun <= 0) this.vx *= 0.72;
    else this.vx *= 0.94;

    const half = 40;
    this.x = Math.max(half, Math.min(stageW - half, this.x));

    // ---- super move state machine: charge -> fire -> recover ----
    if (this.state === 'special') {
      this.specialTimer++;
      const CHARGE = 24, HOLD = 58;
      if (this.specialTimer === CHARGE && this.specialPhase === 0) {
        this.specialPhase = 1;
        spawnBeam(this);
      }
      if (this.specialTimer >= HOLD) {
        this.specialPhase = 0;
        this.specialTimer = 0;
        if (this.hitStun <= 0) this.setState('idle');
      }
      // rooted while charging the beam
      this.vx *= 0.6;
    }

    // state transitions
    if (this.hitStun <= 0 && this.state !== 'special') {
      if (['punch', 'kick'].includes(this.state) && this.stateTime > 14) this.setState('idle');
      if (this.state === 'hurt' && this.stateTime > 6) this.setState('idle');
      if (this.state === 'jump' && this.onGround) this.setState('idle');
      if (this.state === 'ssj_rage' && this.stateTime > 30) this.setState('idle');
      if (this.state === 'block' && !this.blocking) this.setState('idle');
      if (this.state === 'idle' && Math.abs(this.vx) > 0.6) this.setState('walk');
      if (this.state === 'walk' && Math.abs(this.vx) < 0.6) this.setState('idle');
      if (!this.onGround && this.state !== 'hurt') this.setState('jump');
    }

    // animation frames
    if (this.state === 'walk') this.frame = Math.floor(this.animTime / 6) % 2;
    else if (this.state === 'idle') this.frame = Math.floor(this.animTime / 22) % 2;
    else this.frame = 0;
  }

  draw(ctx, camX) {
    const spr = this.sprites;
    let list = spr[this.state] || spr.idle;
    let key = this.state;
    if (this.state === 'special') {
      list = spr.special;
      const idx = Math.min(Math.floor(this.specialTimer / 5), list.length - 1);
      const img = getImage(list[idx]);
      this.drawSprite(ctx, img, list[idx], camX);
      return;
    }
    const img = getImage(list[Math.min(this.frame, list.length - 1)]);
    this.drawSprite(ctx, img, list[Math.min(this.frame, list.length - 1)], camX);
  }

  drawSprite(ctx, img, name, camX) {
    if (!img || !img.complete) return;
    const feetOffset = this.state === 'jump' ? -10 : 0;
    const dy = Math.round(this.y - DH + feetOffset);
    const cx = Math.round(this.x - camX);

    // shadow
    ctx.save();
    ctx.globalAlpha = this.onGround ? 0.45 : 0.22;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(cx, 303, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // super saiyan aura behind body
    if (this.ssj) {
      const frames = FX.aura;
      const idx = Math.floor(this.auraTime / 5) % frames.length;
      const aura = getImage(frames[idx]);
      if (aura && aura.complete) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6 + 0.16 * Math.sin(this.auraTime / 6);
        const aw = SPRITE_W * DRAW_SCALE;
        const ah = SPRITE_H * DRAW_SCALE;
        ctx.drawImage(aura, cx - aw / 2, dy - 10, aw, ah + 12);
        ctx.restore();
      }
    }

    const drawOne = (alpha, comp) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      if (comp) ctx.globalCompositeOperation = comp;
      if (this.facing === -1) {
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, -DW / 2, dy, DW, DH);
      } else {
        ctx.drawImage(img, cx - DW / 2, dy, DW, DH);
      }
      ctx.restore();
    };

    drawOne(1, null);
    if (this.flash > 0) drawOne(this.flash / 10, 'lighter');
  }
}
