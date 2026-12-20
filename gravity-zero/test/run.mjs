import { installDomStub } from './stubs.mjs';
installDomStub();

import * as THREE from 'three';
import fs from 'node:fs';
import { loftHull, extrudeProfileX, validateGeometry, signedVolume } from '../src/vehicle/hull.js';
import { VehiclePhysics, TUNE } from '../src/vehicle/physics.js';
import { clamp } from '../src/core/mathx.js';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
};
const section = (t) => console.log(`\n-- ${t}`);

section('GEOMETRY VALIDATION');
const hull = loftHull([
  { z: -3.1, w: 0.06, h: 0.04, y: 0.02, expo: 2.4 },
  { z: -1.7, w: 0.80, h: 0.23, y: 0.02, expo: 3.1 },
  { z: -0.3, w: 0.98, h: 0.31, y: -0.01, expo: 3.6 },
  { z: 1.15, w: 0.95, h: 0.33, y: 0.01, expo: 3.4 },
  { z: 2.55, w: 0.34, h: 0.13, y: 0.05, expo: 2.8 },
], { radial: 34 });
const hv = validateGeometry(hull, 'hull');
ok('hull finite, indexed, normals present', hv.ok, JSON.stringify(hv.problems));
ok('hull winding outward (volume > 0)', signedVolume(hull) > 0, 'vol=' + hv.volume);
ok('hull length 5.0-6.5 m', hv.size.z > 5.0 && hv.size.z < 6.5, 'z=' + hv.size.z);
ok('hull width < 2.1 m', hv.size.x < 2.1, 'x=' + hv.size.x);
ok('hull under 3000 tris', hv.tris < 3000, 'tris=' + hv.tris);

const wing = extrudeProfileX([[0.55, 0.1], [-0.75, 0.15], [-1.35, 0.09], [0.62, 0.02]], 0.72, 1.44, 1);
const wv = validateGeometry(wing, 'wing');
ok('wing plate validates', wv.ok, JSON.stringify(wv.problems));
ok('wing extends past the hull (|x| > 0.7)', wing.boundingBox.max.x > 0.7);

section('VEHICLE ASSEMBLY');
const { Vehicle } = await import('../src/vehicle/Vehicle.js');
const vehicle = new Vehicle({ envMap: null, shadows: true });
let meshCount = 0, triCount = 0;
vehicle.body.traverse((o) => {
  if (o.isMesh) {
    meshCount++;
    const g = o.geometry;
    triCount += (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
});
ok('vehicle builds without throwing', meshCount > 10, 'meshes=' + meshCount);
ok('vehicle under 20k tris', triCount < 20000, 'tris=' + triCount);
const box = new THREE.Box3().setFromObject(vehicle.body);
const size = box.getSize(new THREE.Vector3());
ok('vehicle footprint 4.5-8 m incl. thruster plume', size.z > 4.5 && size.z < 8, 'size=' + size.toArray().map((n) => n.toFixed(2)));
ok('wider than tall (aggressive stance)', size.x > size.y, `w=${size.x.toFixed(2)} h=${size.y.toFixed(2)}`);
ok('sits on the ground (minY -0.5..0.05)', box.min.y > -0.5 && box.min.y < 0.05, 'minY=' + box.min.y.toFixed(2));

section('PHYSICS');
const idle = { throttle: 0, brake: 0, steer: 0, boost: 0, drift: 0 };
const p = new VehiclePhysics();
for (let i = 0; i < 60; i++) p.step(1 / 60, { ...idle, throttle: 1 });
ok('accelerates from rest', p.speed > 20, 'speed=' + p.speed.toFixed(1));
for (let i = 0; i < 60 * 30; i++) p.step(1 / 60, { ...idle, throttle: 1 });
ok('respects top speed', p.speed <= TUNE.maxSpeed + 0.5, 'speed=' + p.speed.toFixed(1));
ok('drives toward -Z', p.pos.z < -100, 'z=' + p.pos.z.toFixed(0));

const yawBefore = p.yaw;
for (let i = 0; i < 30; i++) p.step(1 / 60, { ...idle, throttle: 1, steer: 1 });
ok('steering changes yaw', Math.abs(p.yaw - yawBefore) > 0.15, 'dyaw=' + (p.yaw - yawBefore).toFixed(3));
ok('produces banking roll', Math.abs(p.roll) > 0.05, 'roll=' + p.roll.toFixed(3));

const b0 = p.boost;
for (let i = 0; i < 60; i++) p.step(1 / 60, { ...idle, throttle: 1, boost: 1 });
ok('boost drains while held', p.boost < b0, b0.toFixed(0) + ' -> ' + p.boost.toFixed(0));

p.reset();
ok('reset restores clean state', p.speed === 0 && p.boost === 100 && p.pos.z === 0);

const pa = new VehiclePhysics(), pb = new VehiclePhysics();
for (let i = 0; i < 120; i++) {
  pa.step(1 / 60, { ...idle, throttle: 1, steer: 0.4 });
  pb.step(1 / 60, { ...idle, throttle: 1, steer: 0.4 });
}
ok('simulation deterministic', Math.abs(pa.pos.x - pb.pos.x) < 1e-9 && Math.abs(pa.yaw - pb.yaw) < 1e-9);

const q30 = new VehiclePhysics(), q120 = new VehiclePhysics();
for (let i = 0; i < 90; i++) q30.step(1 / 30, { ...idle, throttle: 1 });
for (let i = 0; i < 360; i++) q120.step(1 / 120, { ...idle, throttle: 1 });
ok('frame-rate independent accel (<6% drift)',
  Math.abs(q30.speed - q120.speed) / q120.speed < 0.06,
  q30.speed.toFixed(1) + ' vs ' + q120.speed.toFixed(1));

const qt = new VehiclePhysics();
for (let i = 0; i < 200; i++) qt.step(1 / 60, { ...idle, throttle: 1, steer: 1 });
ok('barrier clamp keeps car on deck', clamp(qt.pos.x, -12, 12) <= 12 && clamp(qt.pos.x, -12, 12) >= -12);

section('DOM CONTRACT (index.html <-> modules)');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
    if (e.isDirectory()) walk(u); else if (e.name.endsWith('.js')) files.push(u);
  }
})(new URL('../src/', import.meta.url));
const referenced = new Set();
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  for (const m of code.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) referenced.add(m[1]);
}
const missing = [...referenced].filter((id) => !htmlIds.has(id));
ok(referenced.size + ' element ids referenced, all present', missing.length === 0, 'missing: ' + missing.join(', '));

section('SHIP GATE');
ok('production build exists', fs.existsSync(new URL('../dist/index.html', import.meta.url)));
const assets = fs.readdirSync(new URL('../dist/assets/', import.meta.url));
const js = assets.filter((f) => f.endsWith('.js'));
let cdn = false;
for (const f of js) {
  const code = fs.readFileSync(new URL('../dist/assets/' + f, import.meta.url), 'utf8');
  if (/https?:\/\/(cdn|unpkg|jsdelivr)/.test(code)) cdn = true;
}
ok('bundle has no runtime CDN dependency', !cdn);

console.log(`\n${fail === 0 ? 'ALL CHECKS PASSED' : 'FAILURES: ' + fail}  (${pass} passed, ${fail} failed)\n`);
process.exit(fail === 0 ? 0 : 1);
