// Asset loading, FX spawning and the fight renderer.
const QUESTIONS = null;
const ASSET_BASE = 'assets/';
const SPRITE_LIB = {};
const IMG_CACHE = {};

function getImage(name) {
  if (!IMG_CACHE[name]) {
    const im = new Image();
    im.src = ASSET_BASE + name;
    IMG_CACHE[name] = im;
  }
  return IMG_CACHE[name];
}

const FX = { kame: [], galick: [], aura: [], boom: [], dust: [], hit: [], ki: [], kip: [] };

function loadAssets(onProgress) {
  const jobs = [];
  const push = (name, arr) => jobs.push({ name, arr });

  // sprites for both chars, both forms, all states
  ['goku', 'vegeta'].forEach(c => {
    SPRITE_LIB[c] = { base: {}, ssj: {} };
    ['base', 'ssj'].forEach(form => {
      SPRITE_LIB[c][form] = {};
      Object.keys(SPRITE_MANIFEST[c][form]).forEach(state => {
        SPRITE_LIB[c][form][state] = SPRITE_MANIFEST[c][form][state];
        SPRITE_MANIFEST[c][form][state].forEach(n => push(n));
      });
    });
  });
  ['kame', 'galick'].forEach(k => {
    for (let i = 0; i < 9; i++) { FX[k].push(`fx_${k}_${i}.png`); push(`fx_${k}_${i}.png`); }
  });
  for (let i = 0; i < 8; i++) { FX.aura.push(`fx_aura_${i}.png`); push(`fx_aura_${i}.png`); }
  for (let i = 0; i < 6; i++) { FX.boom.push(`fx_boom_${i}.png`); push(`fx_boom_${i}.png`); }
  for (let i = 0; i < 4; i++) { FX.dust.push(`fx_dust_${i}.png`); push(`fx_dust_${i}.png`); }
  for (let i = 0; i < 4; i++) { FX.hit.push(`fx_hit_${i}.png`); push(`fx_hit_${i}.png`); }
  for (let i = 0; i < 2; i++) { FX.ki.push(`fx_ki_${i}.png`); push(`fx_ki_${i}.png`); FX.kip.push(`fx_kip_${i}.png`); push(`fx_kip_${i}.png`); }
  ['bg_rocky', 'bg_namek', 'bg_arena', 'bg_space'].forEach(b => push(`${b}.png`));

  let done = 0;
  return new Promise(resolve => {
    jobs.forEach(j => {
      const im = getImage(j.name);
      const finish = () => { done++; onProgress && onProgress(done / jobs.length); if (done === jobs.length) resolve(); };
      if (im.complete && im.naturalWidth) finish();
      else { im.onload = finish; im.onerror = finish; }
    });
  });
}

// ---------------- FX system ----------------
let PARTICLES = [];
let SHAKE = { t: 0, mag: 0 };

function shakeScreen(mag, t) { SHAKE.mag = mag; SHAKE.t = t; }
function spawnDust(x, y) {
  PARTICLES.push({ kind: 'dust', x, y, t: 0, life: 20 });
}
function spawnHitSpark(x, y, kind) {
  PARTICLES.push({ kind: 'hit', x, y, t: 0, life: 16, power: kind === 'special' ? 2 : 1 });
}
function spawnExplosion(x, y, scale = 1) {
  PARTICLES.push({ kind: 'boom', x, y, t: 0, life: 34, scale });
  shakeScreen(9, 14);
  playSfx('boom');
}
function spawnAttack(f, kind, dmg) {
  const reach = kind === 'kick' ? 52 : 44;
  const hx = f.x + f.facing * reach;
  const hy = f.y - (kind === 'kick' ? 32 : 54);
  ATTACKS.push({ owner: f, kind, x: hx, y: hy, w: 46, h: kind === 'kick' ? 34 : 30, dmg: dmg * f.dmgScale, life: 6, t: 0 });
  playSfx(kind === 'kick' ? 'kick' : 'punch');
}
function spawnProjectile(f, variant) {
  const purple = f.char === 'vegeta';
  PROJECTILES.push({
    owner: f, x: f.x + f.facing * 34, y: f.y - 52,
    vx: f.facing * 9.5, variant: variant || 0, kind: purple ? 'kip' : 'ki',
    dmg: (purple ? 62 : 46) * f.dmgScale, t: 0, r: 14,
  });
  playSfx('ki');
}
function startChargeFx(f) {
  f.specialTimer = 0;
  f.chargeParticles = 0;
}
function spawnTransformFx(f) {
  for (let i = 0; i < 14; i++) {
    PARTICLES.push({ kind: 'dust', x: f.x + (Math.random() - 0.5) * 40, y: 302, t: -i * 2, life: 26 });
  }
  PARTICLES.push({ kind: 'boom', x: f.x, y: f.y - 44, t: 0, life: 20, scale: 1.6 });
}

function updateParticles() {
  PARTICLES = PARTICLES.filter(p => {
    p.t++;
    return p.t < p.life;
  });
}

function drawParticles(ctx, camX) {
  PARTICLES.forEach(p => {
    if (p.t < 0) return;
    const f = p.t / p.life;
    let name = null;
    if (p.kind === 'dust') name = FX.dust[Math.min(3, Math.floor(f * 4))];
    else if (p.kind === 'hit') name = FX.hit[Math.min(3, Math.floor(f * 4))];
    else if (p.kind === 'boom') name = FX.boom[Math.min(5, Math.floor(f * 6))];
    const img = name && getImage(name);
    if (!img || !img.complete) return;
    const sc = (p.scale || 1) * (p.kind === 'boom' ? 2.2 : 2.0);
    ctx.save();
    ctx.globalAlpha = p.kind === 'boom' ? 1 - f * 0.35 : Math.max(0, 1 - f);
    ctx.globalCompositeOperation = p.kind === 'boom' || p.kind === 'hit' ? 'lighter' : 'source-over';
    ctx.drawImage(img, Math.round(p.x - camX - img.width * sc / 2), Math.round(p.y - img.height * sc / 2),
      Math.round(img.width * sc), Math.round(img.height * sc));
    ctx.restore();
  });
}

// ---------------- Projectiles / beams ----------------
let PROJECTILES = [];
let BEAMS = [];
let ATTACKS = [];

function updateProjectiles(dt, fighters) {
  PROJECTILES = PROJECTILES.filter(p => {
    p.t++;
    p.x += p.vx;
    p.owner.ki = p.owner.ki;
    const target = fighters.find(f => f !== p.owner && !f.dead);
    if (target) {
      const dx = p.x - target.x;
      const dy = p.y - (target.y - 46);
      if (Math.abs(dx) < 26 && Math.abs(dy) < 46) {
        target.takeHit(p.dmg, Math.sign(p.vx), 'normal');
        spawnHitSpark(p.x, p.y, 'normal');
        return false;
      }
    }
    if (p.x < -60 || p.x > 1400) return false;
    if (p.t > 150) return false;
    return true;
  });
}

function drawProjectiles(ctx, camX) {
  PROJECTILES.forEach(p => {
    const list = p.kind === 'ki' ? FX.ki : FX.kip;
    const name = list[Math.floor(p.t / 4) % list.length];
    const img = getImage(name);
    if (!img || !img.complete) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // trail
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.25 / i;
      ctx.drawImage(img, p.x - camX - 20 - i * p.vx * 1.6, p.y - 20, 40, 40);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(img, p.x - camX - 22, p.y - 22, 44, 44);
    ctx.restore();
  });
}

function updateAttacks(fighters) {
  ATTACKS = ATTACKS.filter(a => {
    a.t++;
    const target = fighters.find(f => f !== a.owner && !f.dead);
    if (target && a.t < 4) {
      if (Math.abs(target.x - a.x) < a.w / 2 + 16 &&
          Math.abs((target.y - 44) - a.y) < a.h / 2 + 34) {
        target.takeHit(a.dmg, Math.sign(a.x - a.owner.x) || a.owner.facing, 'normal');
        return false;
      }
    }
    return a.t < a.life + 2;
  });
}

// ---------------- Super beam ----------------
// A beam grows from the attacker's hands, hits once while sweeping.
const BEAM_SCALE = 1.7;
function spawnBeam(f) {
  const isKame = f.char === 'goku';
  const list = isKame ? FX.kame : FX.galick;
  BEAMS.push({
    owner: f, t: 0, list, y: f.y - 58,
    x: f.x + f.facing * 46,
    dir: f.facing, hit: false,
  });
  shakeScreen(6, 30);
  playSfx(isKame ? 'kame' : 'galick');
}

function updateBeams(fighters) {
  BEAMS = BEAMS.filter(b => {
    b.t++;
    const idx = Math.min(Math.floor((b.t - 6) / 5), b.list.length - 1);
    const firing = b.t > 6;
    const target = fighters.find(f => f !== b.owner && !f.dead);
    if (firing && target && !b.hit) {
      const idxNow = Math.min(Math.floor((b.t - 6) / 5), 8);
      const span = ([30, 60, 95, 130, 170, 170, 170, 170, 170][idxNow] || 0) * BEAM_SCALE;
      const tip = b.x + b.dir * span;
      const minX = Math.min(b.x, tip), maxX = Math.max(b.x, tip);
      if (target.x > minX - 26 && target.x < maxX + 26 && Math.abs((target.y - 58) - (b.y - 2)) < 70) {
        target.takeHit(190 * b.owner.dmgScale, b.dir, 'special');
        spawnExplosion(target.x, target.y - 46, 1.2);
        b.hit = true;
      }
    }
    return b.t < 62;
  });
}

function drawBeams(ctx, camX) {
  BEAMS.forEach(b => {
    if (b.t < 6) {
      // ---- charge: orb grows in front of the hands ----
      const cidx = Math.min(Math.floor(b.t / 1.5), 3);
      const img = getImage(b.list[cidx]);
      if (!img || !img.complete) return;
      const w = img.width * BEAM_SCALE, h = img.height * BEAM_SCALE;
      ctx.save();
      if (b.dir === -1) {
        ctx.translate(Math.round(b.x - camX), Math.round(b.y));
        ctx.scale(-1, 1);
        ctx.drawImage(img, -40 * BEAM_SCALE, -h / 2, w, h);
      } else {
        ctx.drawImage(img, Math.round(b.x - camX) - 40 * BEAM_SCALE, Math.round(b.y) - h / 2, w, h);
      }
      ctx.restore();
      return;
    }
    const idx = Math.min(Math.floor((b.t - 6) / 5), 4);
    const img = getImage(b.list[4 + idx]);
    if (!img || !img.complete) return;
    const w = img.width * BEAM_SCALE, h = img.height * BEAM_SCALE;
    ctx.save();
    if (b.dir === -1) {
      ctx.translate(Math.round(b.x - camX), Math.round(b.y));
      ctx.scale(-1, 1);
      ctx.drawImage(img, -10 * BEAM_SCALE, -h / 2, w, h);
    } else {
      ctx.drawImage(img, Math.round(b.x - camX) - 10 * BEAM_SCALE, Math.round(b.y) - h / 2, w, h);
    }
    ctx.restore();
    // soft light bloom along the beam
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16;
    const bx = Math.round(b.x - camX) - 10 * BEAM_SCALE;
    if (b.dir === 1) ctx.drawImage(img, bx, Math.round(b.y) - h * 0.85, w, h * 1.7);
    else {
      ctx.translate(Math.round(b.x - camX), Math.round(b.y));
      ctx.scale(-1, 1);
      ctx.drawImage(img, -10 * BEAM_SCALE, -h * 0.85, w, h * 1.7);
    }
    ctx.restore();
  });
}
