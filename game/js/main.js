// ---------------------------------------------------------------- //
//  LIFE OS PRESENTS: DRAGON BALL PIXEL WARRIORS                     //
//  Main loop, scenes (title / menu / select / fight / result)       //
// ---------------------------------------------------------------- //
const WORLD_W = 640, WORLD_H = 360, GROUND_Y = 300, STAGE_W = 900;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

let VIEW_SCALE = 1;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const scale = Math.min(w / WORLD_W, h / WORLD_H);
  canvas.width = Math.floor(WORLD_W * scale);
  canvas.height = Math.floor(WORLD_H * scale);
  canvas.style.width = canvas.width + 'px';
  canvas.style.height = canvas.height + 'px';
  VIEW_SCALE = scale;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- //
//  Global game state                                               //
// ---------------------------------------------------------------- //
const G = {
  scene: 'loading',
  sceneTime: 0,
  progress: 0,
  t: 0,
  mode: null,
  menuIndex: 0,
  selectStep: 0,       // 0 = P1 char, 1 = P2 char
  picks: [null, null],
  p1: null, p2: null,
  camera: { x: 0, shakeX: 0, shakeY: 0 },
  timer: 99,
  timerAcc: 0,
  round: 1,
  wins: [0, 0],
  announce: null,
  announceTime: 0,
  paused: false,
  pauseIndex: 0,
  result: null,
  arcadeStage: 0,
  survivalStreak: 0,
  streakHp: null,
  cpuLevel: 1,
  bgmStarted: false,
  lastHitTime: 0,
  hitCombo: 0,
  trainingHits: 0,
  hitStop: 0,
  slowmo: 0,
};

const MODES = [
  { id: 'arcade', name: 'ARCADE', desc: 'FIGHT 5 OPPONENTS IN A ROW' },
  { id: 'versus', name: 'VERSUS', desc: 'TWO PLAYERS - ONE SCREEN' },
  { id: 'survival', name: 'SURVIVAL', desc: 'ENDLESS ENEMIES. NO HEALING' },
  { id: 'training', name: 'TRAINING', desc: 'PRACTICE YOUR MOVES' },
  { id: 'boss', name: 'BOSS RUSH', desc: 'SUPER SAIYAN GAUNTLET' },
];

const NAME_ENTRY = {
  goku: { label: 'GOKU', sub: 'EARTH SAIYAN', quote: 'I WILL PROTECT EVERYONE!' },
  vegeta: { label: 'VEGETA', sub: 'PRINCE OF SAIYANS', quote: 'I AM THE STRONGEST!' },
};

const STAGES = ['bg_rocky', 'bg_namek', 'bg_space', 'bg_arena'];

// ---------------------------------------------------------------- //
//  Input                                                          //
// ---------------------------------------------------------------- //
const KEYS = {};
const PRESSED = {};

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleBgm(); return; }
  if (!KEYS[k]) PRESSED[k] = true;
  KEYS[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', e => { KEYS[e.key.toLowerCase()] = false; });

function wasPressed(...ks) { return ks.some(k => PRESSED[k]); }
function clearPressed() { for (const k in PRESSED) delete PRESSED[k]; }

// touch buttons (mobile)
const TOUCH = {};
function setupTouch() {
  document.querySelectorAll('[data-key]').forEach(el => {
    const key = el.dataset.key;
    const down = e => { e.preventDefault(); TOUCH[key] = true; if (!KEYS[key]) PRESSED[key] = true; KEYS[key] = true; };
    const up = e => { e.preventDefault(); TOUCH[key] = false; KEYS[key] = false; };
    el.addEventListener('touchstart', down, { passive: false });
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: false });
    el.addEventListener('mousedown', down);
    el.addEventListener('mouseup', up);
    el.addEventListener('mouseleave', up);
  });
}

// ---------------------------------------------------------------- //
//  Scene helpers                                                   //
// ---------------------------------------------------------------- //
function go(scene) { G.scene = scene; G.sceneTime = 0; }

function announce(text, color = '#ffe066', dur = 70) {
  G.announce = text;
  G.announceColor = color;
  G.announceTime = dur;
  G.announceMax = dur;
}

// heavy hits briefly freeze the action for impact
const _origTakeHit = Fighter.prototype.takeHit;
Fighter.prototype.takeHit = function (dmg, dir, kind) {
  const before = this.hp;
  _origTakeHit.call(this, dmg, dir, kind);
  if (this.hp < before) {
    G.hitStop = Math.max(G.hitStop, kind === 'special' ? 7 : 3);
  }
};

// ---------------------------------------------------------------- //
//  Fight setup                                                     //
// ---------------------------------------------------------------- //
let P1 = null, P2 = null;
let CPU = null;

function startFight(mode, c1, c2, opts = {}) {
  G.mode = mode;
  const stage = opts.stage || STAGES[Math.floor(Math.random() * STAGES.length)];
  G.stage = stage;
  P1 = new Fighter(c1, 300, 1, true);
  P2 = new Fighter(c2, 600, -1, mode === 'versus');
  if (mode === 'training') {
    P2.hp = P2.maxHp = 99999;
    P1.hp = P1.maxHp = 99999;
  }
  if (mode === 'survival' && G.streakHp != null) {
    P1.hp = Math.max(120, G.streakHp);
  }
  G.timer = mode === 'training' ? 0 : 99;
  G.timerAcc = 0;
  G.wins = [0, 0];
  G.round = 1;
  G.result = null;
  G.paused = false;
  G.trainingHits = 0;
  const lvl = opts.level || 2;
  CPU = createAI(P2, P1, lvl);
  if (mode !== 'versus') P2.dmgScale = [0.55, 0.72, 0.9, 1.05][Math.min(4, lvl) - 1] || 1;

  PARTICLES = []; PROJECTILES = []; BEAMS = []; ATTACKS = [];
  G.camera.x = 0;
  go('fight');
  announce('ROUND 1', '#ffffff', 80);
  setTimeout(() => playSfx('ui'), 60);
}

function createAI(me, foe, level) {
  return {
    me, foe, level,
    think: 0,
    action: 'idle',
    aggression: 0.4 + level * 0.15,
    react: 26 - level * 4,
    blockCooldown: 0,
    blockHold: 0,
  };
}

// ---------------------------------------------------------------- //
//  Update: fight                                                   //
// ---------------------------------------------------------------- //
function updateFight(dt = 1) {
  const p1 = P1, p2 = P2;
  if (!p1 || !p2) return;

  G.announceTime = Math.max(0, G.announceTime - 1);

  if (G.hitStop > 0) { G.hitStop--; updateParticles(); return; }
  const frozen = G.announceTime > 60 || G.paused || (G.result && G.result.time > 20);

  if (!frozen) {
    // ---- player 1 ----
    handlePlayerInput(p1, p2, {
      left: 'a', right: 'd', jump: 'w', block: 's',
      punch: 'j', kick: 'k', ki: 'l', special: 'u', transform: 'i',
    });

    // ---- player 2 / CPU ----
    if (G.mode === 'versus') {
      handlePlayerInput(p2, p1, {
        left: 'arrowleft', right: 'arrowright', jump: 'arrowup', block: 'arrowdown',
        punch: '1', kick: '2', ki: '3', special: '4', transform: '5',
      });
    } else if (!p2.dead) {
      updateAI(CPU);
      // restore hp in training
      if (G.mode === 'training' && p2.hp < 50000) p2.hp = p2.maxHp;
    }
    if (G.mode === 'training') p1.hp = p1.maxHp;

    p1.facing = p1.x <= p2.x ? 1 : -1;
    p2.facing = p2.x <= p1.x ? 1 : -1;

    p1.update(dt, STAGE_W);
    p2.update(dt, STAGE_W);

    // body collision push
    const dist = Math.abs(p1.x - p2.x);
    const minDist = 34;
    if (dist < minDist) {
      const push = (minDist - dist) / 2 + 0.5;
      const dir = p1.x < p2.x ? -1 : 1;
      p1.x += dir * push;
      p2.x -= dir * push;
    }

    updateAttacks([p1, p2]);
    updateProjectiles(dt, [p1, p2]);
    updateBeams([p1, p2]);
    updateParticles();

    // timer
    if (G.mode !== 'training' && !G.result) {
      G.timerAcc += 1;
      if (G.timerAcc >= 60) { G.timerAcc = 0; G.timer--; }
      if (G.timer <= 0) endRound('time');
    }

    // KO check
    if (!G.result) {
      if (p1.dead && p2.dead) endRound('double');
      else if (p2.dead) endRound('p2');
      else if (p1.dead) endRound('p1');
    }

    // camera follows the midpoint
    const mid = (p1.x + p2.x) / 2;
    const targetCam = Math.max(0, Math.min(STAGE_W - WORLD_W, mid - WORLD_W / 2));
    G.camera.x += (targetCam - G.camera.x) * 0.12;
  }

  // screen shake
  if (SHAKE.t > 0) {
    SHAKE.t--;
    G.camera.shakeX = (Math.random() - 0.5) * SHAKE.mag;
    G.camera.shakeY = (Math.random() - 0.5) * SHAKE.mag;
  } else { G.camera.shakeX = 0; G.camera.shakeY = 0; }

  // result delay
  if (G.result) {
    G.result.time++;
    if (G.result.time === 1) playSfx('ko');
    if (G.result.time === 90 && !G.result.finished) {
      G.result.finished = true;
      go('result');
    }
  }

  // pause
  if (wasPressed('escape', 'p') && !G.result) {
    G.paused = !G.paused;
    G.pauseIndex = 0;
    playSfx('ui');
  }
  if (G.paused) {
    if (wasPressed('arrowup', 'w')) { G.pauseIndex = (G.pauseIndex + 2) % 3; playSfx('ui'); }
    if (wasPressed('arrowdown', 's')) { G.pauseIndex = (G.pauseIndex + 1) % 3; playSfx('ui'); }
    if (wasPressed('enter', ' ')) {
      playSfx('select');
      if (G.pauseIndex === 0) G.paused = false;
      else if (G.pauseIndex === 1) { newMatchFromPause(); }
      else { G.paused = false; go('menu'); }
    }
  }
}

function newMatchFromPause() {
  G.paused = false;
  startFight(G.mode, G.picks[0] || 'goku', G.picks[1] || 'vegeta', { level: G.cpuLevel, stage: G.stage });
}

function endRound(who) {
  if (G.result) return;
  let text = '', color = '#ffe066', winner = null;
  if (who === 'time') {
    const a = P1.hp / P1.maxHp, b = P2.hp / P2.maxHp;
    winner = a >= b ? P1 : P2;
    text = 'TIME UP';
  } else if (who === 'double') {
    text = 'DOUBLE KO';
  } else {
    winner = who === 'p2' ? P1 : P2;
    text = 'K.O.';
  }
  if (winner) { G.wins[winner === P1 ? 0 : 1]++; }
  G.result = { text, color, winner, time: 0, who };
  announce(text, color, 200);
  spawnExplosion((winner || P1).x, 240, 2);
}

function handlePlayerInput(me, foe, k) {
  if (me.dead) return;
  const left = KEYS[k.left], right = KEYS[k.right];

  if (me.canAct() && !me.blocking) {
    if (left && !right) { me.vx = -me.data.speed; if (me.onGround) me.setState('walk'); }
    else if (right && !left) { me.vx = me.data.speed; if (me.onGround) me.setState('walk'); }
    else if (me.onGround && me.state === 'walk') { me.setState('idle'); }
  }

  if (wasPressed(k.jump)) me.jump();

  me.block(!!KEYS[k.block] && me.onGround);

  if (wasPressed(k.punch)) me.punch();
  if (wasPressed(k.kick)) me.kick();
  if (wasPressed(k.ki)) me.kiBlast();
  if (wasPressed(k.special)) me.startSpecial();
  if (wasPressed(k.transform)) me.transform();

  // charge ki by holding block + down when far away? keep simple: hold block regens faster
  if (me.blocking) me.ki = Math.min(me.maxKi, me.ki + 0.35);
}

function updateAI(ai) {
  const { me, foe } = ai;
  if (me.dead) return;
  if (me.hitStun > 0) return;
  ai.think--;

  const dx = foe.x - me.x;
  const adx = Math.abs(dx);
  const dir = Math.sign(dx) || 1;

  // occasional block reaction to an incoming projectile (per think, not per frame)
  if (ai.blockCooldown > 0) ai.blockCooldown--;
  const incoming = PROJECTILES.find(p => p.owner === foe && Math.abs(p.x - me.x) < 220);
  if (incoming && ai.blockCooldown <= 0 && Math.random() < 0.12 + ai.level * 0.05) {
    me.block(true);
    me.vx = 0;
    ai.blockCooldown = 40 - ai.level * 5;
    ai.blockHold = 18 + Math.random() * 12;
    return;
  }
  if (ai.blockHold > 0) { ai.blockHold--; me.block(true); me.vx = 0; return; }
  me.block(false);

  if (me.state === 'special') return;

  if (ai.think <= 0) {
    ai.think = ai.react + Math.random() * 20;
    const r = Math.random();
    if (adx < 60) {
      if (r < 0.34) me.punch();
      else if (r < 0.58) me.kick();
      else if (r < 0.68) me.jump();
      else if (r < 0.72 && me.ki >= 40) me.startSpecial();
      else if (r < 0.84 && !me.ssj && me.ki >= 50 && ai.level >= 3) me.transform();
      else { me.vx = -dir * me.data.speed * 0.8; }
    } else if (adx < 170) {
      if (r < 0.42) { me.vx = dir * me.data.speed; me.setState('walk'); }
      else if (r < 0.58) { me.kiBlast(); }
      else if (r < 0.68) { me.vx = -dir * me.data.speed; me.setState('walk'); }
      else if (r < 0.72) { me.startSpecial(); }
      else if (r < 0.86 && me.ki >= 50 && !me.ssj) { me.transform(); }
      else { me.jump(); me.vx = dir * me.data.speed; }
    } else {
      if (r < 0.5) { me.vx = dir * me.data.speed; me.setState('walk'); }
      else if (r < 0.72) { me.kiBlast(); }
      else if (r < 0.82 && me.ki >= 50 && !me.ssj) { me.transform(); }
      else if (r < 0.9) { me.jump(); me.vx = dir * me.data.speed; }
      else { me.startSpecial(); }
    }
  }

  // passive drift toward the foe
  if (ai.think > ai.react * 0.5 && me.state === 'walk') {
    me.vx = dir * me.data.speed;
  }
  // stop at the wall
  if (me.x <= 44 && dir < 0) me.vx = 0;
  if (me.x >= STAGE_W - 44 && dir > 0) me.vx = 0;
}

// ---------------------------------------------------------------- //
//  Render: fight                                                   //
// ---------------------------------------------------------------- //
function drawStage() {
  const bg = getImage(`${G.stage}.png`);
  if (!bg || !bg.complete) return;
  const camX = G.camera.x;
  // cover stage width with the 640px art, parallax 0.45
  const par = camX * 0.45;
  ctx.save();
  ctx.translate(-par, 0);
  for (let i = 0; i < 2; i++) {
    ctx.drawImage(bg, i * WORLD_W, 0, WORLD_W, WORLD_H);
  }
  ctx.restore();
  // subtle dark vignette at the ground
  const grd = ctx.createLinearGradient(0, GROUND_Y - 20, 0, WORLD_H);
  grd.addColorStop(0, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, GROUND_Y - 20, WORLD_W, WORLD_H - GROUND_Y + 20);
}

function drawFight() {
  const camX = G.camera.x - G.camera.shakeX;
  const camY = -G.camera.shakeY;

  ctx.save();
  ctx.translate(0, camY);

  drawStage();
  ctx.save();
  ctx.translate(-camX + G.camera.x, 0);

  // draw the loser first so the winner stays on top
  [P1, P2].forEach(f => { if (f && f.dead) f.draw(ctx, camX); });
  [P1, P2].forEach(f => { if (f && !f.dead) f.draw(ctx, camX); });

  drawProjectiles(ctx, camX);
  drawBeams(ctx, camX);
  drawParticles(ctx, camX);
  ctx.restore();
  ctx.restore();

  drawHUD();
  drawAnnounce();
  if (G.paused) drawPause();
}

function drawBar(x, y, w, h, pct, c1, c2, flip = false) {
  const bw = Math.round(w * Math.max(0, Math.min(1, pct)));
  // frame
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2a2a3e';
  ctx.fillRect(x, y, w, h);
  const gx = flip ? x + (w - bw) : x;
  const grd = ctx.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, c1);
  grd.addColorStop(0.5, c2);
  grd.addColorStop(1, c1);
  ctx.fillStyle = grd;
  ctx.fillRect(gx, y, bw, h);
  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(gx, y + 1, bw, Math.max(1, Math.floor(h / 4)));
}

function drawPortrait(f, x, y, facingRight) {
  const spr = f.sprites.idle[0];
  const img = getImage(spr);
  if (!img || !img.complete) return;
  ctx.save();
  // circular-ish frame
  ctx.fillStyle = '#12121e';
  ctx.fillRect(x, y, 46, 46);
  ctx.fillStyle = f.ssj ? '#ffd54a' : '#4a6ee0';
  ctx.fillRect(x - 2, y - 2, 50, 50);
  ctx.fillStyle = '#12121e';
  ctx.fillRect(x - 1, y - 1, 48, 48);
  ctx.beginPath();
  ctx.rect(x, y, 46, 46);
  ctx.clip();
  const sc = 0.78;
  const dw = 46 / (SPRITE_W * 0.62);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x + 23 - SPRITE_W * 0.62 / 2 * 1.0, y - 12 - (88 * 0.62 - 46) * 0.3,
    SPRITE_W * 0.78, 88 * 0.78);
  ctx.restore();
}

function drawHUD() {
  if (!P1 || !P2) return;
  const padY = 8;

  // ---- P1 (left) ----
  drawPortrait(P1, 10, padY + 2, true);
  drawText(ctx, P1.charName, 62, padY + 4, { scale: 1, color: P1.ssj ? '#ffe066' : '#ffffff', outline: '#000' });
  drawBar(62, padY + 16, 220, 12, P1.hp / P1.maxHp, '#e23a3a', '#ff7a5a');
  drawBar(62, padY + 31, 150, 6, P1.ki / P1.maxKi, '#2f6fe0', '#7ad4ff');
  drawText(ctx, 'KI', 218, padY + 30, { color: '#8fd0ff' });

  // ---- P2 (right) ----
  const rx = WORLD_W - 10;
  drawPortrait(P2, rx - 46, padY + 2, false);
  drawText(ctx, P2.charName, rx - 62, padY + 4, { scale: 1, color: P2.ssj ? '#ffe066' : '#ffffff', outline: '#000', align: 'right' });
  drawBar(rx - 282, padY + 16, 220, 12, P2.hp / P2.maxHp, '#e23a3a', '#ff7a5a', true);
  drawBar(rx - 212, padY + 31, 150, 6, P2.ki / P2.maxKi, '#2f6fe0', '#7ad4ff', true);
  drawText(ctx, 'KI', rx - 236, padY + 30, { color: '#8fd0ff', align: 'right' });

  // ---- timer ----
  const tTxt = G.mode === 'training' ? '--' : String(Math.max(0, G.timer)).padStart(2, '0');
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(WORLD_W / 2 - 26, padY + 2, 52, 34);
  ctx.fillStyle = '#2a2a3e';
  ctx.fillRect(WORLD_W / 2 - 24, padY + 4, 48, 30);
  drawText(ctx, tTxt, WORLD_W / 2, padY + 12, {
    scale: 2, align: 'center', color: G.timer <= 10 ? '#ff5a5a' : '#ffffff', outline: '#000',
  });

  // round wins pips
  for (let i = 0; i < 2; i++) {
    for (let w = 0; w < G.wins[i]; w++) {
      ctx.fillStyle = '#ffd54a';
      if (i === 0) ctx.fillRect(62 + w * 12, padY + 41, 8, 8);
      else ctx.fillRect(rx - 72 - w * 12, padY + 41, 8, 8);
    }
  }

  // survival streak
  if (G.mode === 'survival') {
    drawText(ctx, `STREAK ${G.survivalStreak}`, WORLD_W / 2, padY + 40, {
      align: 'center', color: '#ffe066', outline: '#000',
    });
  }
  // training readout
  if (G.mode === 'training') {
    drawText(ctx, 'TRAINING', WORLD_W / 2, padY + 40, { align: 'center', color: '#8fd0ff', outline: '#000' });
  }

  // combo popup
  const showCombo = (P1.combo > 0 || P2.combo > 0);
  if (P1.combo > 1) {
    drawText(ctx, `${P1.combo + 1} HIT COMBO`, 70, 96, { scale: 1, color: '#ffe066', outline: '#000' });
  }
  if (P2.combo > 1) {
    drawText(ctx, `${P2.combo + 1} HIT COMBO`, WORLD_W - 70, 96, { scale: 1, color: '#ffe066', outline: '#000', align: 'right' });
  }
}

function drawAnnounce() {
  if (G.announceTime <= 0 || !G.announce) return;
  const t = 1 - G.announceTime / (G.announceMax || 70);
  const pop = Math.min(1, t * 6);
  const scale = Math.max(2, Math.round((2 + (1 - pop) * 3)));
  ctx.save();
  ctx.globalAlpha = Math.min(1, G.announceTime / 20);
  drawText(ctx, G.announce, WORLD_W / 2, WORLD_H / 2 - 40, {
    scale, align: 'center', color: G.announceColor || '#fff', outline: '#000',
  });
  ctx.restore();
}

function drawPause() {
  ctx.fillStyle = 'rgba(6,6,16,0.78)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  drawText(ctx, 'PAUSED', WORLD_W / 2, 100, { scale: 3, align: 'center', color: '#ffe066', outline: '#000' });
  const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];
  items.forEach((it, i) => {
    const sel = i === G.pauseIndex;
    drawText(ctx, it, WORLD_W / 2, 170 + i * 26, {
      scale: 2, align: 'center', color: sel ? '#ffffff' : '#8a8aa8', outline: '#000',
    });
    if (sel) drawText(ctx, '>', WORLD_W / 2 - 90, 170 + i * 26, { scale: 2, color: '#ffe066' });
  });
  drawText(ctx, 'ESC TO CLOSE', WORLD_W / 2, 300, { align: 'center', color: '#6a6a88' });
}

// ---------------------------------------------------------------- //
//  Scenes                                                          //
// ---------------------------------------------------------------- //
function drawLoading() {
  ctx.fillStyle = '#0b0b16';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  drawText(ctx, 'LOADING', WORLD_W / 2, WORLD_H / 2 - 20, { scale: 2, align: 'center', color: '#ffe066' });
  ctx.fillStyle = '#22223a';
  ctx.fillRect(WORLD_W / 2 - 90, WORLD_H / 2 + 4, 180, 8);
  ctx.fillStyle = '#ff8f1f';
  ctx.fillRect(WORLD_W / 2 - 90, WORLD_H / 2 + 4, 180 * G.progress, 8);
}

function drawTitle() {
  // animated backdrop: space stage, dimmed
  const bg = getImage('bg_space.png');
  if (bg && bg.complete) {
    ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6,6,18,0.55)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  const t = G.sceneTime;

  // big logo
  const bounce = Math.sin(t / 22) * 3;
  drawText(ctx, 'DRAGON BALL', WORLD_W / 2 + 2, 66 + bounce + 2, { scale: 4, align: 'center', color: '#7a1a00' });
  drawText(ctx, 'DRAGON BALL', WORLD_W / 2, 66 + bounce, { scale: 4, align: 'center', color: '#ffd54a', outline: '#7a1a00' });
  drawText(ctx, 'PIXEL WARRIORS', WORLD_W / 2, 108 + bounce, { scale: 3, align: 'center', color: '#ffffff', outline: '#0a2a6a' });
  drawText(ctx, 'THE LIFE OS EDITION', WORLD_W / 2, 140 + bounce, { scale: 1, align: 'center', color: '#8fd0ff' });

  // rotating fighters
  const g = getImage(P1_FALLBACK_SPRITE('goku'));
  const v = getImage(P1_FALLBACK_SPRITE('vegeta'));
  if (g && g.complete) ctx.drawImage(g, 96, 170, 64, 88);
  if (v && v.complete) {
    ctx.save();
    ctx.translate(WORLD_W - 96, 170);
    ctx.scale(-1, 1);
    ctx.drawImage(v, -64, 0, 64, 88);
    ctx.restore();
  }

  if (Math.floor(t / 30) % 2 === 0) {
    drawText(ctx, 'PRESS ENTER', WORLD_W / 2, 268, { scale: 2, align: 'center', color: '#ffffff', outline: '#000' });
  }
  drawText(ctx, 'MADE FOR THE LIFE OS UNIVERSE', WORLD_W / 2, 322, { align: 'center', color: '#585878' });
  drawText(ctx, `M - MUSIC ${BGM.on ? 'ON' : 'OFF'}`, WORLD_W / 2, 338, { align: 'center', color: '#3f8fd0' });
}

function P1_FALLBACK_SPRITE(c) {
  return SPRITE_LIB[c] && SPRITE_LIB[c].base.idle ? SPRITE_LIB[c].base.idle[0] : '';
}

function drawMenu() {
  const bg = getImage('bg_arena.png');
  if (bg && bg.complete) {
    ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6,6,18,0.62)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  // dark panel so the mode list reads clearly over the stage art
  ctx.fillStyle = 'rgba(6,6,18,0.72)';
  ctx.fillRect(WORLD_W / 2 - 176, 60, 352, 214);
  ctx.fillStyle = 'rgba(255,143,31,0.35)';
  ctx.fillRect(WORLD_W / 2 - 176, 60, 352, 2);
  ctx.fillRect(WORLD_W / 2 - 176, 272, 352, 2);
  drawText(ctx, 'SELECT MODE', WORLD_W / 2, 34, { scale: 3, align: 'center', color: '#ffd54a', outline: '#000' });

  MODES.forEach((m, i) => {
    const sel = i === G.menuIndex;
    const y = 92 + i * 40;
    if (sel) {
      ctx.fillStyle = 'rgba(255,143,31,0.20)';
      ctx.fillRect(WORLD_W / 2 - 150, y - 8, 300, 34);
      ctx.fillStyle = '#ff8f1f';
      ctx.fillRect(WORLD_W / 2 - 150, y - 8, 4, 34);
      ctx.fillRect(WORLD_W / 2 + 146, y - 8, 4, 34);
    }
    drawText(ctx, m.name, WORLD_W / 2, y, {
      scale: 2, align: 'center', color: sel ? '#ffffff' : '#9a9ab8', outline: '#000',
    });
    if (sel) {
      drawText(ctx, m.desc, WORLD_W / 2, y + 18, { scale: 1, align: 'center', color: '#ffd54a' });
    }
  });

  drawText(ctx, 'UP/DOWN SELECT   ENTER CONFIRM   ESC BACK', WORLD_W / 2, 336, {
    scale: 1, align: 'center', color: '#6a6a88',
  });
}

function drawSelect() {
  const bg = getImage('bg_rocky.png');
  if (bg && bg.complete) {
    ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6,6,18,0.66)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  const who = G.selectStep === 0 ? 'PLAYER 1' : (G.mode === 'versus' ? 'PLAYER 2' : 'OPPONENT');
  drawText(ctx, G.selectStep === 0 ? 'CHOOSE YOUR FIGHTER' : `CHOOSE ${who}`, WORLD_W / 2, 22, {
    scale: 2, align: 'center', color: '#ffd54a', outline: '#000',
  });

  const chars = ['goku', 'vegeta'];
  chars.forEach((c, i) => {
    const cx = WORLD_W / 2 + (i === 0 ? -110 : 110);
    const selected = G.selectIndex === i;
    const taken = G.picks[0] === c && G.selectStep === 1;
    const spr = SPRITE_LIB[c].base.idle[0];
    const img = getImage(spr);

    // card
    ctx.fillStyle = selected ? 'rgba(255,143,31,0.22)' : 'rgba(10,10,24,0.55)';
    ctx.fillRect(cx - 74, 50, 148, 236);
    ctx.strokeStyle = selected ? '#ffd54a' : '#3a3a58';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 74, 50, 148, 236);

    if (img && img.complete) {
      ctx.save();
      ctx.translate(cx, 62);
      const bob = Math.sin((G.sceneTime + i * 20) / 20) * 3;
      ctx.drawImage(img, -64, bob, 128, 176);
      ctx.restore();
    }

    drawText(ctx, NAME_ENTRY[c].label, cx, 244, { scale: 2, align: 'center', color: selected ? '#ffffff' : '#8a8aa8', outline: '#000' });
    drawText(ctx, NAME_ENTRY[c].sub, cx, 264, { scale: 1, align: 'center', color: '#ffb060' });
    if (taken) {
      drawText(ctx, 'P1 PICKED', cx, 278, { scale: 1, align: 'center', color: '#ff5a5a' });
    }
    if (selected) {
      const blink = Math.floor(G.sceneTime / 12) % 2 === 0;
      if (blink) drawText(ctx, 'READY', cx, 292, { scale: 1, align: 'center', color: '#ffe066' });
    }
  });

  drawText(ctx, 'LEFT/RIGHT SELECT    ENTER CONFIRM    ESC BACK', WORLD_W / 2, 336, {
    scale: 1, align: 'center', color: '#6a6a88',
  });
}

function drawResult() {
  const bg = getImage(G.stage + '.png');
  if (bg && bg.complete) {
    ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6,6,18,0.78)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  const r = G.result;
  const winner = r.winner;
  const winChar = winner ? winner.char : (P1 ? P1.char : 'goku');
  const form = winner && winner.ssj ? 'ssj' : 'base';

  // radial spotlight
  const grd = ctx.createRadialGradient(WORLD_W / 2, 210, 10, WORLD_W / 2, 210, 190);
  grd.addColorStop(0, winner === P1 ? 'rgba(255,214,74,0.28)' : 'rgba(120,90,255,0.24)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // winner sprite with aura
  const list = SPRITE_LIB[winChar][form] && SPRITE_LIB[winChar][form].idle;
  const img = list && getImage(list[0]);
  if (img && img.complete) {
    const bob = Math.sin(G.sceneTime / 18) * 3;
    const dw = 128, dh = 176;
    if (form === 'ssj' && FX.aura.length) {
      const aura = getImage(FX.aura[Math.floor(G.sceneTime / 6) % FX.aura.length]);
      if (aura && aura.complete) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6;
        ctx.drawImage(aura, WORLD_W / 2 - dw / 2, 74 + bob, dw, dh + 10);
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(WORLD_W / 2, 76 + bob);
    ctx.drawImage(img, -dw / 2, 0, dw, dh);
    ctx.restore();
  }

  drawText(ctx, r.who === 'double' ? 'DOUBLE K.O.' : 'WINNER', WORLD_W / 2, 22, {
    scale: 3, align: 'center', color: '#ffd54a', outline: '#5c3a00',
  });
  if (winner) {
    drawText(ctx, winner.charName, WORLD_W / 2, 48, {
      scale: 2, align: 'center', color: '#ffffff', outline: '#000',
    });
    drawText(ctx, NAME_ENTRY[winChar].quote, WORLD_W / 2, 268, {
      scale: 1, align: 'center', color: '#ffd54a',
    });
  }

  const isPlayerWin = winner === P1;
  let msg = '';
  if (G.mode === 'arcade') {
    msg = isPlayerWin ? 'NEXT OPPONENT INCOMING' : 'GAME OVER';
  } else if (G.mode === 'survival') {
    msg = isPlayerWin ? `STREAK ${G.survivalStreak + 1}! PRESS ENTER` : 'SURVIVAL OVER';
  } else if (G.mode === 'training') {
    msg = 'PRESS ENTER TO CONTINUE';
  } else {
    msg = 'PRESS ENTER FOR REMATCH';
  }
  drawText(ctx, msg, WORLD_W / 2, 296, { scale: 2, align: 'center', color: '#8fd0ff', outline: '#000' });
  drawText(ctx, 'ESC - MAIN MENU', WORLD_W / 2, 336, { scale: 1, align: 'center', color: '#6a6a88' });
}

// ---------------------------------------------------------------- //
//  Scene input                                                     //
// ---------------------------------------------------------------- //
function updateTitle() {
  if (wasPressed('enter', ' ')) {
    playSfx('select');
    if (!BGM.on) startBgm();
    go('menu');
  }
  if (wasPressed('m')) toggleBgm();
}

function updateMenu() {
  if (wasPressed('arrowup', 'w')) { G.menuIndex = (G.menuIndex + MODES.length - 1) % MODES.length; playSfx('ui'); }
  if (wasPressed('arrowdown', 's')) { G.menuIndex = (G.menuIndex + 1) % MODES.length; playSfx('ui'); }
  if (wasPressed('enter', ' ')) {
    playSfx('select');
    G.mode = MODES[G.menuIndex].id;
    G.selectStep = 0;
    G.selectIndex = 0;
    G.picks = [null, null];
    go('select');
  }
  if (wasPressed('escape')) go('title');
}

function updateSelect() {
  if (wasPressed('arrowleft', 'a', 'arrowright', 'd')) {
    G.selectIndex = G.selectIndex === 0 ? 1 : 0;
    playSfx('ui');
  }
  const chars = ['goku', 'vegeta'];
  if (wasPressed('enter', ' ')) {
    playSfx('select');
    const pick = chars[G.selectIndex];
    if (G.selectStep === 0) {
      G.picks[0] = pick;
      if (G.mode === 'versus') {
        G.selectStep = 1;
        G.selectIndex = pick === 'goku' ? 1 : 0;
      } else {
        G.picks[1] = pick === 'goku' ? 'vegeta' : 'goku';
        launchMode();
      }
    } else {
      if (pick === G.picks[0]) { playSfx('block'); return; }
      G.picks[1] = pick;
      launchMode();
    }
  }
  if (wasPressed('escape')) { go('menu'); playSfx('ui'); }
}

function launchMode() {
  G.arcadeStage = 0;
  G.survivalStreak = 0;
  G.streakHp = null;
  if (G.mode === 'arcade') {
    G.cpuLevel = 1;
    startFight('arcade', G.picks[0], G.picks[1], { level: 1, stage: STAGES[0] });
  } else if (G.mode === 'survival') {
    startFight('survival', G.picks[0], G.picks[1], { level: 2, stage: STAGES[0] });
  } else if (G.mode === 'training') {
    startFight('training', G.picks[0], G.picks[1], { level: 1, stage: STAGES[3] });
  } else if (G.mode === 'boss') {
    startFight('boss', G.picks[0], G.picks[1] === 'goku' ? 'vegeta' : 'goku', { level: 4, stage: STAGES[2] });
    setTimeout(() => { if (P2) P2.transform(); }, 1400);
  } else {
    startFight('versus', G.picks[0], G.picks[1], { level: 2, stage: STAGES[0] });
  }
}

function updateResult() {
  if (wasPressed('enter', ' ')) {
    playSfx('select');
    const r = G.result;
    const playerWon = r.winner === P1;

    if (G.mode === 'arcade') {
      if (playerWon) {
        G.arcadeStage++;
        if (G.arcadeStage >= 5) { G.result = null; go('credit'); return; }
        G.cpuLevel = Math.min(4, 1 + G.arcadeStage);
        const foe = G.arcadeStage % 2 === 0 ? 'goku' : 'vegeta';
        startFight('arcade', G.picks[0], foe,
          { level: G.cpuLevel, stage: STAGES[G.arcadeStage % STAGES.length] });
        if (G.arcadeStage >= 2 && P2) P2.transform();
      } else { G.result = null; go('menu'); }
    } else if (G.mode === 'survival') {
      if (playerWon) {
        G.survivalStreak++;
        G.streakHp = P1.hp;
        startFight('survival', G.picks[0], Math.random() < 0.5 ? 'goku' : 'vegeta',
          { level: Math.min(4, 2 + Math.floor(G.survivalStreak / 2)), stage: STAGES[G.survivalStreak % 4] });
        if (G.survivalStreak >= 2 && P2) P2.transform();
      } else {
        G.streakHp = null;
        G.survivalStreak = 0;
        go('menu');
      }
    } else {
      startFight(G.mode, G.picks[0], G.picks[1], { level: G.cpuLevel, stage: STAGES[0] });
    }
  }
  if (wasPressed('escape')) { go('menu'); G.result = null; }
}

function drawCredit() {
  ctx.fillStyle = '#0b0b16';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  drawText(ctx, 'ARCADE CLEARED', WORLD_W / 2, 80, { scale: 3, align: 'center', color: '#ffd54a', outline: '#000' });
  drawText(ctx, 'YOU ARE THE STRONGEST IN THE UNIVERSE', WORLD_W / 2, 130, {
    scale: 1, align: 'center', color: '#ffffff',
  });
  const spr = getImage(SPRITE_LIB[G.picks[0] || 'goku'].ssj.idle[0]);
  if (spr && spr.complete) ctx.drawImage(spr, WORLD_W / 2 - 64, 150, 128, 176);
  if (Math.floor(G.sceneTime / 30) % 2 === 0) {
    drawText(ctx, 'PRESS ENTER', WORLD_W / 2, 336, { scale: 1, align: 'center', color: '#8fd0ff' });
  }
  if (wasPressed('enter', ' ')) { go('menu'); }
}

// ---------------------------------------------------------------- //
//  Main loop                                                       //
// ---------------------------------------------------------------- //
let lastTime = 0, acc = 0;
const STEP = 1000 / 60;

function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = ts;
  let delta = ts - lastTime;
  lastTime = ts;
  if (delta > 200) delta = 200;
  acc += delta;

  let steps = 0;
  while (acc >= STEP && steps < 5) {
    tick();
    acc -= STEP;
    steps++;
    clearPressed();
  }

  render();
}

let SKIP = 0;
function endStep() {
  // keep buffered presses alive while the action is frozen (hit-stop, ROUND 1)
  const frozen = G.scene === 'fight' && (G.hitStop > 0 || G.announceTime > 62 || G.paused);
  if (!frozen) clearPressed();
}

function tick() {
  G.sceneTime++;
  G.t++;
  if (G.scene === 'fight' && G.result && G.result.time < 40) {
    // brief slow-motion on the K.O.
    SKIP = (SKIP + 1) % 3;
    if (SKIP !== 0) return;
  }
  switch (G.scene) {
    case 'loading': break;
    case 'title': updateTitle(); break;
    case 'menu': updateMenu(); break;
    case 'select': updateSelect(); break;
    case 'fight': updateFight(1); break;
    case 'result': updateResult(); break;
    case 'credit': break;
  }
  endStep();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = VIEW_SCALE;
  ctx.setTransform(s, 0, 0, s, 0, 0);

  switch (G.scene) {
    case 'loading': drawLoading(); break;
    case 'title': drawTitle(); break;
    case 'menu': drawMenu(); break;
    case 'select': drawSelect(); break;
    case 'fight': drawFight(); break;
    case 'result': drawResult(); break;
    case 'credit': drawCredit(); break;
  }
}

// ---------------------------------------------------------------- //
//  Boot                                                            //
// ---------------------------------------------------------------- //
function goFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (req) { try { req.call(el); } catch (e) {} }
  setTimeout(resize, 250);
}

window.addEventListener('load', () => {
  resize();
  setupTouch();

  const fs = document.getElementById('fsBtn');
  if (fs && fs.addEventListener) fs.addEventListener('click', e => { e.preventDefault(); goFullscreen(); });
  const gameEl = document.getElementById('game');
  if (gameEl && gameEl.addEventListener) gameEl.addEventListener('dblclick', goFullscreen);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev =>
    document.addEventListener(ev, () => setTimeout(resize, 120)));
  loadAssets(p => { G.progress = p; }).then(() => {
    const bg = document.createElement('div');
    go('title');
    requestAnimationFrame(loop);
  });
});
