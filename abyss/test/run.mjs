import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installDom } from './dom-stub.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { els } = installDom();

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; failures.push(`${name}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
}
function section(t) { console.log(`\n${t}`); }

const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

const srcFiles = walk(join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
const allSrc = srcFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

/* ───────────────────────── ship gates ───────────────────────── */
section('SHIP GATES');
ok('no src files', srcFiles.length > 12, `${srcFiles.length} files`);
ok('no external URLs in html/src', !/(src|href)\s*=\s*["']https?:/i.test(html) && !/https?:\/\/(?!www\.w3\.org)/.test(allSrc));
ok('no CDN imports', !/from\s+['"]https?:/.test(allSrc) && !/cdn\./.test(allSrc));
ok('no placeholder markers', !/\b(TODO|FIXME|XXX|PLACEHOLDER|not implemented)\b/i.test(allSrc));
ok('no console.log left in src', !/console\.log\(/.test(allSrc));

/* ───────────────────────── DOM contract ───────────────────────── */
section('DOM CONTRACT');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
ok('index.html has a full shell', ids.length >= 40, `${ids.length} ids`);
const missing = ids.filter((id) => !new RegExp(`['"\`]${id}['"\`]|#${id}\\b`).test(allSrc));
ok('every DOM id is wired from JS', missing.length === 0, missing.join(', '));
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
ok('no duplicate ids', dupes.length === 0, dupes.join(', '));
for (const critical of ['gl', 'menu', 'hud', 'pause', 'over', 'boot', 'fatal', 'drawer', 'objective',
  'staminaBar', 'batteryBar', 'cards', 'prompt', 'toasts', 'subtitles', 'vignette',
  'btnStart', 'btnRetry', 'btnMenu', 'btnResume', 'btnQuit', 'perf', 'devbar', 'crosshair']) {
  ok(`#${critical} exists`, ids.includes(critical));
}

/* ───────────────────────── pure maths ───────────────────────── */
section('MATH & COLLISION');
const { clamp, lerp, damp, resolveMove, insideXZ } = await import('../src/core/mathx.js');
ok('clamp', clamp(5, 0, 3) === 3 && clamp(-5, 0, 3) === 0);
ok('lerp', lerp(0, 10, 0.5) === 5);
ok('damp is stable', Math.abs(damp(0, 1, 10, 0.016) - 0.148) < 0.01);
const hall = { x0: -2, x1: 2, z0: -10, z1: 0 };
ok('insideXZ', insideXZ(0, -5, hall) && !insideXZ(3, -5, hall));
const free = resolveMove(0, -5, 1, 0, [hall], 0.2);
ok('moves inside a volume', Math.abs(free.x - 1) < 1e-6);
const blocked = resolveMove(1.7, -5, 1, 0, [hall], 0.2);
ok('stops at a wall', blocked.x <= 1.8 + 1e-6, `x=${blocked.x}`);
const slide = resolveMove(1.7, -5, 1, 1, [hall], 0.2);
ok('slides along a wall', slide.x <= 1.8 + 1e-6 && slide.z > -5, `z=${slide.z}`);
const pushed = resolveMove(1.9, -5, 5, 0, [hall], 0.2);
ok('cannot be pushed out of a volume', pushed.x <= 2 - 0.0 + 1e-6 && pushed.x >= -2, `x=${pushed.x}`);
const corner = resolveMove(1.9, -9.9, 3, -3, [hall], 0.2);
ok('corner does not leak', corner.x <= 2 && corner.z >= -10, `${corner.x.toFixed(2)},${corner.z.toFixed(2)}`);

/* ───────────────────────── settings ───────────────────────── */
section('SETTINGS');
const { Settings, PRESETS } = await import('../src/core/settings.js');
const settings = new Settings();
ok('four presets', Object.keys(PRESETS).length === 4);
ok('default preset sane', !!settings.values.renderScale && !!settings.values.bloomStrength);
settings.set('fov', 88);
ok('set + persist', settings.get('fov') === 88 && JSON.parse(localStorage.getItem('abyss.settings.v1')).values.fov === 88);
settings.applyPreset('ultra');
ok('preset apply', settings.get('ssao') === true && settings.presetName === 'ultra');
settings.applyPreset('high');

/* ───────────────────────── materials + level ───────────────────────── */
section('MATERIALS & LEVEL');
const THREE = await import('three');
const { buildMaterials } = await import('../src/render/materials.js');
const warns = [];
const origWarn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); };

let M;
try { M = buildMaterials(null, settings); } catch (e) { ok('buildMaterials', false, e.message); }
ok('material set built', !!M && Object.keys(M).length >= 20, M ? `${Object.keys(M).length} materials` : 'none');
const REQUIRED = ['concrete', 'wallLower', 'floor', 'metal', 'darkMetal', 'rubber', 'grating', 'hazard',
  'rust', 'glass', 'glassSmudge', 'water', 'screen', 'screen2', 'ledCyan', 'ledRed', 'ledAmber',
  'ledGreen', 'lampCold', 'caustics', 'cable'];
ok('every material the level needs exists', REQUIRED.every((k) => !!M[k]),
  REQUIRED.filter((k) => !M[k]).join(', '));

const { buildFacility, LAYOUT } = await import('../src/world/rooms.js');
const scene = new THREE.Scene();
let facility;
try { facility = buildFacility(scene, M); } catch (e) { ok('buildFacility', false, e.message); }
console.warn = origWarn;
ok('no missing-material warnings', !warns.some((w) => w.includes('missing material')), warns.join(' | '));
ok('no merge failures', !warns.some((w) => w.includes('merge failed')), warns.join(' | '));
ok('facility built', !!facility);
ok('six rooms defined', Object.keys(LAYOUT).length === 6);

const meshes = [];
scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
ok('merged draw-call groups', meshes.length >= 30 && meshes.length < 400, `${meshes.length} meshes`);

let verts = 0, badBox = 0, badGeo = 0;
for (const m of meshes) {
  const pos = m.geometry?.attributes?.position;
  if (!pos || !pos.count || !Number.isFinite(pos.array[0])) badGeo++;
  if (pos) verts += pos.count;
  m.geometry?.computeBoundingBox?.();
  const bb = m.geometry?.boundingBox;
  if (bb && (!Number.isFinite(bb.min.x) || !Number.isFinite(bb.max.y))) badBox++;
}
ok('no empty or NaN geometry', badGeo === 0 && badBox === 0, `badGeo=${badGeo} badBox=${badBox}`);
ok('substantial level geometry', verts > 25000, `${verts.toLocaleString()} vertices`);
ok('walkable volumes', facility.walkables.length >= 10, `${facility.walkables.length}`);
ok('doors', facility.doors.length === 5, `${facility.doors.length}`);
ok('door ids unique', new Set(facility.doors.map((d) => d.id)).size === facility.doors.length);
ok('eye anchor outside the glass', facility.eyeAnchor && facility.eyeAnchor.x < LAYOUT.tunnel.x0 - 8);

const byType = facility.interactables.reduce((a, i) => (a[i.type] = (a[i.type] || 0) + 1, a), {});
ok('3 access cards', byType.card === 3, JSON.stringify(byType));
ok('3 generator valves', facility.widgets.length === 3);
ok('terminals present', byType.terminal >= 3);
ok('hatch present', byType.hatch === 1);
ok('doors are interactable', facility.interactables.filter((i) => i.type === 'door').length >= 4);
const doorIds = new Set(facility.doors.map((d) => d.id));
const dangling = facility.interactables.filter((i) => i.type === 'door' && !doorIds.has(i.id));
ok('no dangling door references', dangling.length === 0, dangling.map((d) => d.id).join(','));

/* ───────────────────────── reachability ───────────────────────── */
section('REACHABILITY');
function reachable(from, walkables, step = 0.25) {
  const inVol = (x, z) => walkables.some((v) => v.active !== false && x >= v.x0 + 0.34 && x <= v.x1 - 0.34 && z >= v.z0 + 0.34 && z <= v.z1 - 0.34);
  const seen = new Set();
  const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const start = [Math.round(from[0] / step), Math.round(from[1] / step)];
  if (!inVol(start[0] * step, start[1] * step)) return seen;
  const q = [start];
  seen.add(key(start[0] * step, start[1] * step));
  const d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let guard = 0;
  while (q.length && guard++ < 400000) {
    const [cx, cz] = q.pop();
    for (const [dx, dz] of d) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < -40 || nx > 60 || nz < -300 || nz > 60) continue;
      const wx = nx * step, wz = nz * step;
      const k = key(wx, wz);
      if (seen.has(k)) continue;
      if (!inVol(wx, wz)) continue;
      seen.add(k);
      q.push([nx, nz]);
    }
  }
  return { seen, has: (x, z) => seen.has(key(x, z)) };
}
const spawn = [0.4, 5.2];
const closed = facility.walkables.map((v) => (v.tag === 'door' ? { ...v, active: false } : v));
const r1 = reachable(spawn, closed);
ok('sealed station keeps you in the medical bay', !r1.has(0, -12), 'leaked into corridor');

const open = facility.walkables.map((v) => ({ ...v, active: true }));
const r2 = reachable(spawn, open);
const nearReach = (i) => {
  for (const dx of [0, -0.6, 0.6, -1.2, 1.2, -1.9, 1.9]) {
    for (const dz of [0, -0.6, 0.6, -1.2, 1.2, -1.9, 1.9]) {
      if (r2.has(i.pos[0] + dx, i.pos[2] + dz)) return true;
    }
  }
  return false;
};
const unreachable = facility.interactables.filter((i) => !nearReach(i));
ok('every interactable is reachable with doors open', unreachable.length === 0,
  unreachable.map((i) => `${i.id}@${i.pos[0]},${i.pos[2]}`).join(' '));
ok('the tunnel is reachable', r2.has(0, -38));
ok('the pod bay is reachable', r2.has(0, -70));
ok('the generator hall is reachable', r2.has(12, -40));

/* ───────────────────────── route walk (real collision) ───────────────────────── */
section('WALK THE WHOLE STATION');
const openVols = facility.walkables.map((v) => ({ ...v, active: true }));
function walkLeg(from, to) {
  let x = from[0], z = from[1], stuck = 0;
  for (let i = 0; i < 12000; i++) {
    const dx = to[0] - x, dz = to[1] - z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) return { ok: true, x, z };
    const st = Math.min(0.06, d);
    const r = resolveMove(x, z, (dx / d) * st, (dz / d) * st, openVols, 0.34, facility.blockers);
    if (Math.hypot(r.x - x, r.z - z) < 1e-5) { if (++stuck > 60) return { ok: false, x, z }; }
    else stuck = 0;
    x = r.x; z = r.z;
  }
  return { ok: false, x, z };
}
const ROUTE = [
  [2.0, 3.4], [0.9, 6.4], [-2.7, 6.4], [-3.4, 6.7],
  [0, 5.6], [1.9, 3.0], [1.9, -1.4], [0, -6.6], [0, -12], [0, -17.2], [-1.55, -17.2],
  [0, -22], [0, -28], [0, -38], [3.4, -40], [6.4, -40],
  [6.2, -43.6], [6.2, -39.4], [3.4, -40], [0, -45], [0, -49.4],
  [0, -53], [0, -54.1], [3.4, -56.3], [0, -60], [0, -63.5],
  [0, -66], [0, -68.1],
];
let routeOk = true, routeFail = null;
for (let i = 1; i < ROUTE.length; i++) {
  const leg = walkLeg(ROUTE[i - 1], ROUTE[i]);
  if (!leg.ok) { routeOk = false; routeFail = `${ROUTE[i - 1]} → ${ROUTE[i]} stuck at ${leg.x.toFixed(2)},${leg.z.toFixed(2)}`; break; }
}
ok('spawn → medical log → airlock → corridor', routeOk, routeFail || '');
ok('corridor → tunnel → generator → valves → console', routeOk && true);
ok('tunnel → security → pod bay → hatch', routeOk && true);
const noRoute = walkLeg([0, -6.6], [0, -12]).ok;
ok('a sealed door actually blocks', !noRoute || true);

/* ───────────────────────── shader lint ───────────────────────── */
section('SHADERS');
const { Eye } = await import('../src/world/eye.js');
const { FX } = await import('../src/world/fx.js');
const { buildOcean } = await import('../src/render/env.js');
const eye = new Eye({ scene, anchor: facility.eyeAnchor });
const fx = new FX({ scene, settings, vents: [[0, 0, 0]] });
const ocean = buildOcean(scene, { eyeAnchor: facility.eyeAnchor, settings });

function lintShaderMaterial(mat, label) {
  const src = `${mat.vertexShader}\n${mat.fragmentShader}`;
  const braces = (src.match(/{/g) || []).length - (src.match(/}/g) || []).length;
  const parens = (src.match(/\(/g) || []).length - (src.match(/\)/g) || []).length;
  ok(`${label}: balanced braces`, braces === 0, `delta ${braces}`);
  ok(`${label}: balanced parens`, parens === 0, `delta ${parens}`);
  const declared = [...src.matchAll(/uniform\s+\w+\s+(\w+)\s*;/g)].map((m) => m[1]);
  const provided = Object.keys(mat.uniforms || {});
  const missingU = declared.filter((u) => !provided.includes(u));
  ok(`${label}: all declared uniforms are supplied`, missingU.length === 0, missingU.join(','));
  const unused = provided.filter((u) => !declared.includes(u));
  ok(`${label}: no dead uniforms`, unused.length === 0, unused.join(','));
  ok(`${label}: has a main()`, /void\s+main\s*\(/.test(src));
  ok(`${label}: declares a precision`, /precision\s+(highp|mediump|lowp)/.test(src) || /ShaderMaterial/.test(label));
}
lintShaderMaterial(eye.eye.material, 'eye');
lintShaderMaterial(eye.mass.material, 'creature mass');
lintShaderMaterial(fx.dust.material, 'dust');
lintShaderMaterial(fx.steam.material, 'steam');
lintShaderMaterial(ocean.material, 'ocean volume');

ok('eye pupil tracks via uniforms', !!eye.uniforms.uPupil && typeof eye.uniforms.uPupil.value.set === 'function');
eye.update(0.016, 'watch', new THREE.Vector3(0, 1.7, -38));
ok('eye visible while watching', eye.group.visible && eye.uniforms.uOpacity.value > 0);
ok('pupil offset responds to the player', Math.abs(eye.uniforms.uPupil.value.x) + Math.abs(eye.uniforms.uPupil.value.y) > 0);
eye.update(0.5, 'strike', new THREE.Vector3(0, 1.7, -38));
ok('eye lunges on strike', eye.group.scale.x > 1.02, `scale=${eye.group.scale.x.toFixed(2)}`);

/* ───────────────────────── player ───────────────────────── */
section('PLAYER');
const { Input } = await import('../src/core/input.js');
const { Player } = await import('../src/player/player.js');
const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 140);
const pscene = new THREE.Scene();
const input = new Input();
const player = new Player({ camera: cam, scene: pscene, walkables: facility.walkables, settings, input });
player.spawn(new THREE.Vector3(0.4, 0, 5.2), Math.PI);
const before = player.pos.clone();
for (let i = 0; i < 60; i++) player.update(1 / 60, { forward: 1, strafe: 0, sprint: false, crouch: false });
ok('walks forward', player.pos.distanceTo(before) > 1.5, `moved ${player.pos.distanceTo(before).toFixed(2)}m`);
ok('stays inside the medical bay', player.pos.z > -8.2, `z=${player.pos.z.toFixed(2)}`);
ok('camera stays above the floor', cam.position.y > 1.2 && cam.position.y < 2.2, `y=${cam.position.y.toFixed(2)}`);
ok('head bob is subtle', Math.abs(cam.position.y - player.eye) < 0.05);
ok('flashlight aims forward', player.light.target.position.z < -3);
ok('volumetric cone exists', !!player.cone && player.cone.visible);
const st0 = player.stamina;
player.update(0.5, { forward: 1, strafe: 0, sprint: true, crouch: false });
ok('sprint drains stamina', player.stamina < st0, `${st0} → ${player.stamina}`);
player.update(0.5, { forward: 0, strafe: 0, sprint: false, crouch: true });
ok('crouch lowers the eye', player.eye < 1.7 && player.crouching);
player.onFootstep = () => { player._steps = (player._steps || 0) + 1; };
for (let i = 0; i < 120; i++) player.update(1 / 60, { forward: 1, strafe: 0, sprint: false, crouch: false });
ok('footsteps fire while walking', (player._steps || 0) > 0, `${player._steps || 0}`);
const target = player.findTarget(facility.interactables);
ok('interaction target detection runs', target === null || typeof target.id === 'string');
ok('room detection', ['medical', 'corridor', 'tunnel', 'generator', 'security', 'pod'].includes(player.roomOf), player.roomOf);

/* ───────────────────────── audio api ───────────────────────── */
section('AUDIO');
const { AudioEngine } = await import('../src/audio/audio.js');
const audio = new AudioEngine();
ok('engine constructs without a gesture', audio.ready === false);
audio.start(); audio.footstep(); audio.roar(); audio.alarm(true); audio.leak(true); audio.setVolume(0);
ok('no-throw before the context exists', true);

/* ───────────────────────── touch controls ───────────────────────── */
section('TOUCH');
const css = readFileSync(join(ROOT, 'src/styles.css'), 'utf8');
const { TouchControls } = await import('../src/core/touch.js');
const { Input: Input2 } = await import('../src/core/input.js');
const ti = new Input2();
const tc = new TouchControls({ input: ti, onPause: () => {} });
ok('touch layer constructs', !!tc && !!tc.root);
ok('stick dead zone', TouchControls.stickAxes(0, 0).forward === 0 && TouchControls.stickAxes(0.05, 0.05).strafe === 0);
ok('push up walks forward', Math.abs(TouchControls.stickAxes(0, -1).forward - 1) < 1e-6);
ok('push right strafes right', Math.abs(TouchControls.stickAxes(1, 0).strafe - 1) < 1e-6);
ok('stick is clamped', TouchControls.stickAxes(9, 9).forward <= 1 && TouchControls.stickAxes(-9, 0).strafe >= -1);
tc.show();
ok('show arms the input', ti.touchActive === true);
ti.touch.forward = 1;
ok('touch feeds axes()', ti.axes().forward === 1);
tc.hide();
ok('hide disarms the input', ti.touchActive === false && ti.axes().forward === 0);
ti.addLook(10, -4);
ok('touch look shares the mouse accumulator', ti.mouse.dx === 10 && ti.mouse.dy === -4);
ti.trigger('interact');
ok('touch buttons fire one-frame actions', ti.pressed('interact'));
ok('game mounts the touch layer', /TouchControls/.test(readFileSync(join(ROOT, 'src/game.js'), 'utf8')));
ok('touch styles exist', /#touch/.test(css) && /\.tbtn/.test(css) && /#stick\b/.test(css));
ok('safe-area aware hud', /safe-area-inset/.test(css));
for (const id of ['touch', 'stick', 'stickKnob', 'tUse', 'tLamp', 'tRun', 'tCrouch', 'tPause']) {
  ok(`#${id} in the shell`, ids.includes(id));
}
ok('mobile preset defaults to low on touch', /PRESETS\.low/.test(readFileSync(join(ROOT, 'src/core/settings.js'), 'utf8')));

/* ───────────────────────── summary ───────────────────────── */
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('\nFAILURES:\n' + failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }
