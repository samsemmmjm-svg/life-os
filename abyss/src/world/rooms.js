import * as THREE from 'three';
import { Builder, pipeRun, cable, bolts, ventGrille, valveWheel, locker, crateStack,
  barrel, ceilingLamp, monitor, desk, ladder, railing, wallServices } from './parts.js';

/* ───────────────────────── layout constants ───────────────────────── */
export const LAYOUT = {
  medical:   { x0: -6, x1: 6, z0: -8, z1: 8, y1: 3.4, name: 'MEDICAL BAY' },
  corridor:  { x0: -2.4, x1: 2.4, z0: -26, z1: -8, y1: 3.0, name: 'MAINTENANCE CORRIDOR' },
  tunnel:    { x0: -4.5, x1: 4.5, z0: -50, z1: -26, y1: 4.6, name: 'OBSERVATION TUNNEL' },
  generator: { x0: 4.5, x1: 18, z0: -46, z1: -34, y1: 5.0, name: 'GENERATOR HALL' },
  security:  { x0: -8, x1: 8, z0: -62, z1: -50, y1: 3.6, name: 'SECURITY CONTROL' },
  pod:       { x0: -7, x1: 7, z0: -78, z1: -62, y1: 5.6, name: 'ESCAPE POD BAY' },
};

/** Vertical wall with rectangular openings; axis 'x' runs along X (wall at z=fixed). */
function wall(b, key, { axis, fixed, from, to, y0, y1, t = 0.22, openings = [] }) {
  const piece = (u0, u1, a, c) => {
    if (u1 - u0 < 0.001 || c - a < 0.001) return;
    if (axis === 'x') b.span(key, u0, u1, a, c, fixed - t / 2, fixed + t / 2);
    else b.span(key, fixed - t / 2, fixed + t / 2, a, c, u0, u1);
  };
  const sorted = [...openings].sort((p, q) => p.c - q.c);
  let cursor = from;
  for (const o of sorted) {
    const a = o.c - o.w / 2, e = o.c + o.w / 2;
    const sill = o.sill ?? 0;
    if (a > cursor) piece(cursor, a, y0, y1);
    if (sill > 0) piece(a, e, y0, y0 + sill);
    const top = y0 + sill + o.h;
    if (top < y1) piece(a, e, top, y1);
    cursor = e;
  }
  if (cursor < to) piece(cursor, to, y0, y1);
}

function shell(b, r, { openings = {}, floor = 'floor', wallKey = 'wallLower', ceil = 'concrete', skirting = true }) {
  const { x0, x1, z0, z1, y1 } = r;
  b.span(floor, x0, x1, -0.12, 0, z0, z1);
  b.span(ceil, x0, x1, y1, y1 + 0.14, z0, z1);
  wall(b, wallKey, { axis: 'x', fixed: z0, from: x0, to: x1, y0: 0, y1, openings: openings.n || [] });
  wall(b, wallKey, { axis: 'x', fixed: z1, from: x0, to: x1, y0: 0, y1, openings: openings.s || [] });
  wall(b, wallKey, { axis: 'z', fixed: x0, from: z0, to: z1, y0: 0, y1, openings: openings.w || [] });
  wall(b, wallKey, { axis: 'z', fixed: x1, from: z0, to: z1, y0: 0, y1, openings: openings.e || [] });
  if (skirting) {
    b.span('darkMetal', x0, x1, 0, 0.14, z0, z0 + 0.1);
    b.span('darkMetal', x0, x1, 0, 0.14, z1 - 0.1, z1);
    b.span('darkMetal', x0, x0 + 0.1, 0, 0.14, z0, z1);
    b.span('darkMetal', x1 - 0.1, x1, 0, 0.14, z0, z1);
  }
}

function doorFrame(b, x, z, horizontal = true, w = 2.0, h = 2.5) {
  const t = 0.24;
  if (horizontal) {
    b.box('darkMetal', t, h, 0.34, x - w / 2 - t / 2, h / 2, z);
    b.box('darkMetal', t, h, 0.34, x + w / 2 + t / 2, h / 2, z);
    b.box('darkMetal', w + t * 2, 0.26, 0.34, x, h + 0.13, z);
    b.box('hazard', w, 0.1, 0.06, x, h - 0.05, z + 0.2);
  } else {
    b.box('darkMetal', 0.34, h, t, x, h / 2, z - w / 2 - t / 2);
    b.box('darkMetal', 0.34, h, t, x, h / 2, z + w / 2 + t / 2);
    b.box('darkMetal', 0.34, 0.26, w + t * 2, x, h + 0.13, z);
  }
}

/* ───────────────────────── room builders ───────────────────────── */

function medicalRoom(b, M, out) {
  const r = LAYOUT.medical;
  shell(b, r, { wallKey: 'concrete', openings: { n: [{ c: 0, w: 2.2, h: 2.5 }] } });
  // tile band + wainscot
  b.span('wallLower', r.x0 + 0.02, r.x1 - 0.02, 0.9, 1.0, r.z0 + 0.02, r.z0 + 0.06);
  // bed
  const bx = 0.4, bz = 1.4;
  b.box('darkMetal', 1.05, 0.16, 2.2, bx, 0.62, bz);
  for (const [dx, dz] of [[-0.42, -0.95], [0.42, -0.95], [-0.42, 0.95], [0.42, 0.95]]) {
    b.cyl('metal', 0.04, 0.04, 0.58, bx + dx, 0.29, bz + dz, 8);
  }
  b.box('rubber', 0.98, 0.16, 2.1, bx, 0.78, bz);
  b.box('wallLower', 0.5, 0.1, 0.36, bx, 0.9, bz - 0.9);
  for (const s of [-0.34, 0.34]) b.box('hazard', 0.1, 0.03, 1.6, bx + s, 0.87, bz);
  // medical arm / lamp
  pipeRun(b, 'metal', [bx + 1.2, 3.2, bz - 0.6], [bx + 0.2, 2.5, bz], 0.06, 0.1, 10);
  b.cyl('metal', 0.34, 0.26, 0.16, bx + 0.2, 2.42, bz, 14);
  b.cyl('lampCold', 0.26, 0.22, 0.05, bx + 0.2, 2.34, bz, 14);
  // wall equipment
  for (let i = 0; i < 3; i++) monitor(b, r.x0 + 0.15, 1.9, -2.2 + i * 1.5, 0.7, 0.44, Math.PI / 2, i === 1 ? 'screen2' : 'screen');
  b.box('wallLower', 0.3, 0.9, 1.2, r.x1 - 0.2, 1.5, 3.2);
  b.box('ledCyan', 0.02, 0.05, 0.5, r.x1 - 0.36, 1.8, 3.2);
  // cabinets + sink
  b.box('wallLower', 2.4, 0.9, 0.6, -3.4, 0.45, r.z1 - 0.4);
  b.box('metal', 2.5, 0.06, 0.66, -3.4, 0.93, r.z1 - 0.4);
  b.cyl('metal', 0.03, 0.03, 0.3, -3.4, 1.1, r.z1 - 0.35, 8);
  // IV stand
  b.cyl('metal', 0.02, 0.02, 1.7, -1.4, 0.85, 0.6, 8);
  b.cyl('metal', 0.18, 0.18, 0.03, -1.4, 0.04, 0.6, 12);
  b.box('ledGreen', 0.08, 0.14, 0.08, -1.4, 1.72, 0.6);
  // cryo pod (source of the awakening)
  b.cyl('darkMetal', 0.62, 0.62, 1.9, 3.2, 0.2, -3.4, 16, Math.PI / 2);
  b.cyl('metal', 0.66, 0.66, 0.22, 3.2, 0.2, -4.3, 16, Math.PI / 2);
  b.cyl('metal', 0.66, 0.66, 0.22, 3.2, 0.2, -2.5, 16, Math.PI / 2);
  b.cyl('ledCyan', 0.5, 0.5, 0.03, 3.2, 0.2, -4.32, 16, Math.PI / 2);
  // ceiling lamps
  ceilingLamp(b, -2.5, 3.22, -2, 2.2);
  ceilingLamp(b, 2.5, 3.22, 4, 2.2);
  ceilingLamp(b, 0, 3.22, 0.5, 1.4);
  bolts(b, 0, 3.1, -6, 0.5, 6);
  ventGrille(b, 0, 2.9, r.z1 - 0.14, 1.2, 0.6);
  wallServices(b, r.x0, -6, 'z', 5, 2.6);

  out.lights.push(
    { type: 'spot', pos: [0.4, 3.2, 1.4], target: [0.4, 0, 1.4], color: 0xcfeeff, intensity: 26, angle: 0.75, penumbra: 0.6, distance: 14, shadow: true },
    { type: 'point', pos: [-2.4, 2.5, 5.2], color: 0xa9d8ff, intensity: 7, distance: 13 },
  );
  out.interactables.push(
    { id: 'med_door', type: 'door', label: 'CYCLE AIRLOCK', pos: [0, 1.4, -7.6] },
    { id: 'med_terminal', type: 'terminal', label: 'READ LOG', pos: [-3.4, 1.2, 7.4] },
    { id: 'card_1', type: 'card', label: 'TAKE MEDICAL CARD', pos: [-3.4, 1.02, 7.1] },
  );
  out.walkables.push({ x0: r.x0 + 0.3, x1: r.x1 - 0.3, z0: r.z0 + 0.3, z1: r.z1 - 0.3, tag: 'medical' });
}

function corridorRoom(b, M, out) {
  const r = LAYOUT.corridor;
  shell(b, r, { wallKey: 'wallLower', openings: { n: [{ c: 0, w: 1.8, h: 2.4 }], s: [{ c: 0, w: 2.0, h: 2.5 }] } });
  // ribbed structure
  for (let z = r.z0 + 2; z < r.z1; z += 3.2) {
    b.span('darkMetal', r.x0, r.x0 + 0.14, 0, r.y1, z - 0.09, z + 0.09);
    b.span('darkMetal', r.x1 - 0.14, r.x1, 0, r.y1, z - 0.09, z + 0.09);
    b.span('darkMetal', r.x0, r.x1, r.y1 - 0.12, r.y1, z - 0.09, z + 0.09);
  }
  // grating strips + drain channel
  b.span('grating', -0.75, 0.75, 0.003, 0.02, r.z0, r.z1);
  b.span('darkMetal', -0.85, 0.85, -0.05, 0.0, r.z0, r.z1);
  // services both walls
  wallServices(b, r.x0 + 0.06, r.z0 + 1, 'z', r.z1 - r.z0 - 2, 2.2);
  wallServices(b, r.x1 - 0.06, r.z0 + 1, 'z', r.z1 - r.z0 - 2, 2.55);
  // overhead cable trays
  b.span('darkMetal', -1.4, 1.4, 2.72, 2.78, r.z0, r.z1);
  for (let z = r.z0 + 1; z < r.z1; z += 4) {
    cable(b, [-1.2, 2.7, z], [1.2, 2.7, z + 0.5], 0.25, 0.03);
  }
  // lamps
  for (let z = r.z0 + 3; z < r.z1; z += 6) ceilingLamp(b, 0, 2.86, z, 1.5);
  // wall kit
  for (let z = r.z0 + 4; z < r.z1; z += 9) {
    b.box('ledRed', 0.06, 0.16, 0.06, r.x1 - 0.2, 2.2, z);
    ventGrille(b, r.x0 + 0.12, 0.5, z + 2, 0.8, 0.4);
  }
  crateStack(b, r.x1 - 0.9, r.z0 + 3.4, 0.2);
  barrel(b, r.x0 + 0.8, r.z0 + 9);
  barrel(b, r.x0 + 1.3, r.z0 + 9.6, 'darkMetal');
  // flooded floor puddle
  b.span('water', -2.2, 2.2, 0.001, 0.035, r.z0 + 6, r.z0 + 12);

  out.lights.push(
    { type: 'point', pos: [0, 2.7, -13], color: 0xbfe4ff, intensity: 11, distance: 15, flicker: true },
    { type: 'point', pos: [0, 2.7, -21], color: 0xbfe4ff, intensity: 10, distance: 15, flicker: true },
  );
  out.interactables.push(
    { id: 'cor_door_n', type: 'door', label: 'OPEN AIRLOCK', pos: [0, 1.4, -25.6] },
    { id: 'cor_valve', type: 'valve', label: 'BULKHEAD BYPASS', pos: [-2.0, 1.2, -18] },
  );
  out.walkables.push({ x0: r.x0 + 0.25, x1: r.x1 - 0.25, z0: r.z0 + 0.2, z1: r.z1 - 0.2, tag: 'corridor' });
}

function tunnelRoom(b, M, out) {
  const r = LAYOUT.tunnel;
  // east / north / south walls solid; west is glass
  b.span('floor', r.x0, r.x1, -0.12, 0, r.z0, r.z1);
  b.span('concrete', r.x0, r.x1, r.y1, r.y1 + 0.14, r.z0, r.z1);
  wall(b, 'wallLower', { axis: 'x', fixed: r.z0, from: r.x0, to: r.x1, y0: 0, y1: r.y1, openings: [{ c: 0, w: 2.2, h: 2.5 }] });
  wall(b, 'wallLower', { axis: 'x', fixed: r.z1, from: r.x0, to: r.x1, y0: 0, y1: r.y1, openings: [{ c: 0, w: 2.0, h: 2.5 }] });
  wall(b, 'wallLower', { axis: 'z', fixed: r.x1, from: r.z0, to: r.z1, y0: 0, y1: r.y1, openings: [{ c: -40, w: 2.4, h: 2.6 }] });

  // glass wall (west) + mullions
  const gx = r.x0;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(r.z1 - r.z0, r.y1 - 0.1), M.glass);
  glass.rotation.y = Math.PI / 2;
  glass.position.set(gx + 0.02, (r.y1 - 0.1) / 2 + 0.05, (r.z0 + r.z1) / 2);
  glass.renderOrder = 3;
  out.extra.push(glass);

  const smudge = new THREE.Mesh(new THREE.PlaneGeometry(r.z1 - r.z0, r.y1 - 0.1), M.glassSmudge);
  smudge.rotation.y = Math.PI / 2;
  smudge.position.set(gx - 0.02, (r.y1 - 0.1) / 2 + 0.05, (r.z0 + r.z1) / 2);
  out.extra.push(smudge);

  for (let z = r.z0; z <= r.z1 + 0.1; z += 3.2) {
    b.box('darkMetal', 0.34, r.y1, 0.3, gx, r.y1 / 2, z);
  }
  b.box('darkMetal', 0.36, 0.3, r.z1 - r.z0, gx, r.y1 - 0.2, (r.z0 + r.z1) / 2);
  b.box('darkMetal', 0.36, 0.34, r.z1 - r.z0, gx, 0.2, (r.z0 + r.z1) / 2);

  // floor: polished + drain grates + caustics projection
  b.span('floor', -4.2, 4.2, 0.0, 0.012, r.z0, r.z1);
  for (let z = r.z0 + 3; z < r.z1; z += 6) b.span('grating', -4.2, 4.2, 0.012, 0.03, z, z + 0.7);
  const caust = new THREE.Mesh(new THREE.PlaneGeometry(8, r.z1 - r.z0), M.caustics.clone());
  caust.rotation.x = -Math.PI / 2;
  caust.position.set(-2.4, 0.02, (r.z0 + r.z1) / 2);
  caust.material.opacity = 0.22;
  out.extra.push(caust);
  out.caustics = caust;

  // structural ribs on ceiling + east wall services
  for (let z = r.z0 + 2; z < r.z1; z += 4) {
    b.span('darkMetal', r.x0, r.x1, r.y1 - 0.3, r.y1, z - 0.12, z + 0.12);
    b.span('darkMetal', r.x1 - 0.2, r.x1, 0, r.y1, z - 0.1, z + 0.1);
  }
  wallServices(b, r.x1 - 0.08, r.z0 + 1, 'z', r.z1 - r.z0 - 2, 3.1);
  for (let z = r.z0 + 4; z < r.z1; z += 8) {
    ceilingLamp(b, -1.5, r.y1 - 0.4, z, 1.8, 'lampCold');
    b.box('ledRed', 0.1, 0.1, 0.1, gx + 0.3, r.y1 - 0.5, z + 3);
  }
  railing(b, -4.1, -3.2, 0, r.z0 + 6);
  railing(b, -4.1, -3.2, 0, r.z1 - 6);

  out.lights.push(
    { type: 'point', pos: [-2, r.y1 - 0.8, -31], color: 0xa6d8f5, intensity: 9, distance: 17 },
    { type: 'point', pos: [-2, r.y1 - 0.8, -43], color: 0xa6d8f5, intensity: 9, distance: 17 },
  );
  out.interactables.push(
    { id: 'tun_door_e', type: 'door', label: 'GENERATOR HALL', pos: [4.2, 1.5, -40] },
    { id: 'tun_door_s', type: 'door', label: 'SECURITY', pos: [0, 1.4, -49.6] },
  );
  out.walkables.push({ x0: r.x0 + 0.35, x1: r.x1 - 0.3, z0: r.z0 + 0.2, z1: r.z1 - 0.2, tag: 'tunnel' });
  out.eyeAnchor = new THREE.Vector3(-14, 3.2, -38);
}

function generatorRoom(b, M, out) {
  const r = LAYOUT.generator;
  shell(b, r, { wallKey: 'concrete', floor: 'grating', openings: { w: [{ c: -40, w: 2.4, h: 2.6 }] } });
  // flooded floor
  const water = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 - 0.4, r.z1 - r.z0 - 0.4), M.water);
  water.rotation.x = -Math.PI / 2;
  water.position.set((r.x0 + r.x1) / 2, 0.42, (r.z0 + r.z1) / 2);
  out.extra.push(water);
  out.water = water;

  // main generator drum
  const cx = 11, cz = -40;
  b.cyl('darkMetal', 1.9, 1.9, 3.4, cx, 1.9, cz, 24);
  for (const yy of [1.0, 1.9, 2.8]) {
    const ring = new THREE.TorusGeometry(1.95, 0.07, 6, 24);
    ring.rotateX(Math.PI / 2); ring.translate(cx, yy, cz);
    b.add('metal', ring);
  }
  b.cyl('metal', 2.1, 2.1, 0.18, cx, 3.62, cz, 24);
  b.cyl('rust', 0.5, 0.5, 0.6, cx, 3.9, cz, 16);
  // core glow
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, toneMapped: false }));
  core.position.set(cx, 1.9, cz);
  out.extra.push(core);
  out.core = core;
  // pipes from drum to walls
  pipeRun(b, 'metal', [cx, 3.1, cz - 1.6], [cx, 3.1, r.z0 + 0.3], 0.16, 0.15, 14);
  pipeRun(b, 'rust', [cx, 2.4, cz + 1.6], [cx + 4, 2.4, r.z1 - 0.3], 0.12, 0.2, 14);
  pipeRun(b, 'metal', [cx - 1.8, 1.2, cz], [r.x0 + 0.4, 1.2, cz - 3], 0.14, 0.1, 14);
  // transformer cabinets
  for (let i = 0; i < 3; i++) {
    const x = r.x1 - 1.2, z = r.z0 + 2 + i * 2.4;
    b.box('darkMetal', 0.9, 2.2, 1.4, x, 1.1, z);
    b.box('hazard', 0.02, 0.12, 1.2, x - 0.46, 1.7, z);
    b.box('ledAmber', 0.06, 0.06, 0.06, x - 0.47, 1.4, z + 0.4);
    ventGrille(b, x - 0.47, 0.6, z, 1.1, 0.5, 'x');
  }
  // valve station (the repair puzzle)
  const vz = r.z0 + 2.2;
  b.box('darkMetal', 0.36, 2.0, 2.6, r.x0 + 0.5, 1.0, vz + 2.4);
  for (let i = 0; i < 3; i++) {
    const z = vz + i * 1.0;
    b.cyl('metal', 0.12, 0.12, 0.7, r.x0 + 0.75, 1.35, z, 10, 0, Math.PI / 2);
    valveWheel(b, r.x0 + 1.12, 1.35, z, 0.3, 'x');
    out.widgets.push({ id: `gen_valve_${i}`, type: 'valve', pos: [r.x0 + 1.12, 1.35, z], axis: 'x' });
  }
  // catwalk + ladder
  b.span('grating', cx - 2.6, cx + 2.6, 2.2, 2.26, cz - 4.4, cz - 1.4);
  railing(b, cx - 2.6, cx + 2.6, 2.26, cz - 1.4);
  ladder(b, r.x0 + 1.2, r.z1 - 2, 0.5, 2.2);
  // barrels & crates in water
  crateStack(b, r.x0 + 2.4, r.z1 - 3.2, 0.3);
  barrel(b, r.x0 + 3.4, r.z1 - 4.4);
  ceilingLamp(b, cx - 2, r.y1 - 0.2, cz + 2, 2.4, 'ledAmber');
  ceilingLamp(b, r.x0 + 3, r.y1 - 0.2, r.z1 - 3, 2.0, 'ledRed');

  out.lights.push(
    { type: 'point', pos: [cx, 2.6, cz], color: 0xff8b3a, intensity: 18, distance: 20 },
    { type: 'point', pos: [r.x0 + 2.5, 3.6, r.z1 - 3], color: 0xff4030, intensity: 6, distance: 13 },
  );
  out.interactables.push(
    { id: 'tun_door_e', type: 'door', label: 'OBSERVATION TUNNEL', pos: [4.6, 1.4, -40] },
    { id: 'gen_console', type: 'terminal', label: 'PRIME PUMPS', pos: [r.x0 + 1.4, 1.3, r.z0 + 5] },
  );
  out.walkables.push({ x0: r.x0 + 0.3, x1: r.x1 - 0.3, z0: r.z0 + 0.3, z1: r.z1 - 0.3, tag: 'generator' });
  out.walkables.push({ x0: 4.3, x1: 5.2, z0: -42.2, z1: -37.8, tag: 'tunnel' }); // doorway
}

function securityRoom(b, M, out) {
  const r = LAYOUT.security;
  shell(b, r, { wallKey: 'wallLower', openings: { s: [{ c: 0, w: 2.2, h: 2.5 }], n: [{ c: 0, w: 2.0, h: 2.5 }] } });
  // monitor wall (north)
  for (let i = 0; i < 8; i++) {
    const x = -5.2 + (i % 4) * 1.6, y = 2.35 + Math.floor(i / 4) * 0.62;
    b.box('darkMetal', 1.4, 0.5, 0.1, x, y, r.z0 + 0.16);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.42),
      i % 3 === 0 ? M.screen2 : M.screen);
    scr.position.set(x, y, r.z0 + 0.22);
    out.extra.push(scr);
  }
  // desks
  desk(b, -3.6, -57.5, 2.6, 0.9);
  desk(b, 3.4, -57.5, 2.6, 0.9);
  for (let i = 0; i < 3; i++) {
    monitor(b, -4.4 + i * 0.9, 1.15, -57.9, 0.62, 0.4);
    monitor(b, 2.6 + i * 0.9, 1.15, -57.9, 0.62, 0.4, 0, 'screen2');
  }
  // server racks
  for (let i = 0; i < 3; i++) {
    const z = -58.5 + i * 1.3;
    b.box('darkMetal', 0.9, 2.1, 1.1, r.x1 - 0.8, 1.05, z);
    for (let k = 0; k < 7; k++) b.box('ledCyan', 0.03, 0.03, 0.6, r.x1 - 1.28, 0.4 + k * 0.22, z);
    ventGrille(b, r.x1 - 1.28, 1.7, z, 0.8, 0.4, 'x');
  }
  // central map table
  b.cyl('darkMetal', 1.1, 1.1, 0.08, 0, 0.9, -56, 20);
  b.cyl('metal', 0.16, 0.16, 0.9, 0, 0.45, -56, 10);
  const mapTex = new THREE.Mesh(new THREE.CircleGeometry(1.02, 24),
    new THREE.MeshBasicMaterial({ color: 0x123a4a, transparent: true, opacity: 0.85 }));
  mapTex.rotation.x = -Math.PI / 2; mapTex.position.set(0, 0.95, -56);
  out.extra.push(mapTex);
  // lockers, cables, lamps
  locker(b, r.x0 + 0.9, -52.5, Math.PI / 2, 3);
  for (let i = 0; i < 6; i++) cable(b, [r.x0 + 1, 2.9, -60 + i], [0, 2.75, -60 + i], 0.3, 0.03);
  ceilingLamp(b, 0, 3.42, -56, 2.6, 'ledCyan');
  ceilingLamp(b, -5, 3.42, -60, 1.6, 'lampCold');

  out.lights.push(
    { type: 'point', pos: [0, 3.0, -56], color: 0x9fe0ff, intensity: 12, distance: 17 },
    { type: 'point', pos: [5.4, 2.4, -59], color: 0xff4040, intensity: 4, distance: 10, pulse: true },
  );
  out.interactables.push(
    { id: 'sec_door_s', type: 'door', label: 'POD BAY', pos: [0, 1.4, -61.6] },
    { id: 'sec_terminal', type: 'terminal', label: 'ACCESS CONSOLE', pos: [0, 1.0, -55.5] },
    { id: 'card_2', type: 'card', label: 'TAKE SECURITY CARD', pos: [3.4, 1.0, -57.5] },
  );
  out.walkables.push({ x0: r.x0 + 0.3, x1: r.x1 - 0.3, z0: r.z0 + 0.3, z1: r.z1 - 0.3, tag: 'security' });
}

function podRoom(b, M, out) {
  const r = LAYOUT.pod;
  shell(b, r, { wallKey: 'concrete', openings: { s: [{ c: 0, w: 2.2, h: 2.5 }] } });
  // giant circular hatch on the far wall
  const hz = r.z1 - 0.2, hy = 2.6;
  for (let i = 0; i < 3; i++) {
    const torus = new THREE.TorusGeometry(2.6 - i * 0.34, 0.16, 8, 32);
    torus.translate(0, hy, hz);
    b.add(i === 1 ? 'rust' : 'metal', torus);
  }
  b.cyl('darkMetal', 2.3, 2.3, 0.34, 0, hy, hz - 0.05, 26, Math.PI / 2);
  b.cyl('water', 2.1, 2.1, 0.1, 0, hy, hz - 0.24, 26, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.cyl('darkMetal', 0.1, 0.1, 0.5, Math.cos(a) * 2.45, hy + Math.sin(a) * 2.45, hz - 0.3, 8, Math.PI / 2);
  }
  // escape pod on a gantry
  b.span('grating', -2.4, 2.4, 0.9, 0.98, -74, -67);
  railing(b, -2.4, 2.4, 0.98, -74);
  b.cyl('metal', 1.15, 1.15, 3.2, 0, 1.9, -70.5, 20, Math.PI / 2);
  b.cyl('darkMetal', 1.0, 1.15, 0.5, 0, 1.9, -68.9, 20, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.TorusGeometry(1.17, 0.06, 6, 20);
    ring.translate(0, 1.9, -72 + i * 0.9);
    b.add('darkMetal', ring);
  }
  b.box('ledAmber', 0.9, 0.08, 0.02, 0, 2.4, -68.6);
  // gantry steps + console
  for (let i = 0; i < 4; i++) b.span('grating', -1.2, 1.2, i * 0.22, i * 0.22 + 0.1, -67 + i * 0.55, -66.4 + i * 0.55);
  b.box('darkMetal', 1.8, 0.9, 0.8, 3.6, 0.45, -66.5);
  monitor(b, 3.6, 1.15, -66.2, 0.9, 0.5);
  // pipes + steam vents + emergency lights
  pipeRun(b, 'metal', [r.x1 - 0.4, 4.4, r.z0 + 1], [r.x1 - 0.4, 4.4, r.z1 - 1], 0.14, 0.1, 10);
  pipeRun(b, 'rust', [r.x0 + 0.4, 4.0, r.z0 + 1], [r.x0 + 0.4, 4.0, r.z1 - 1], 0.1, 0.1, 10);
  for (const [x, z] of [[-5, -65], [5, -65], [-5, -75], [5, -75]]) ventGrille(b, x, 0.5, z, 1.0, 0.6);
  for (const [x, z] of [[-5.6, -64], [5.6, -64]]) b.box('ledRed', 0.2, 0.2, 0.2, x, 4.6, z);
  ceilingLamp(b, 0, 5.4, -68, 2.4, 'ledRed');
  ladder(b, r.x0 + 1.0, -76, 0, 3.2);

  out.lights.push(
    { type: 'point', pos: [0, 4.6, -70], color: 0xff4a3a, intensity: 13, distance: 21, pulse: true },
    { type: 'point', pos: [0, 3.4, -66], color: 0xa8d8ff, intensity: 8, distance: 16 },
  );
  out.interactables.push(
    { id: 'pod_hatch', type: 'hatch', label: 'LAUNCH ESCAPE POD', pos: [0, 1.9, -68.4] },
    { id: 'card_3', type: 'card', label: 'TAKE ENGINEER CARD', pos: [3.6, 1.2, -66.5] },
  );
  out.walkables.push({ x0: r.x0 + 0.3, x1: r.x1 - 0.3, z0: r.z0 + 0.3, z1: r.z1 - 0.3, tag: 'pod' });
}

/** Doorways: walkable connectors + sliding slabs. */
function buildDoors(M, out) {
  const mk = (id, x, z, w, h, horizontal, orient) => {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? w : 0.16, h, horizontal ? 0.16 : w),
      M.darkMetal
    );
    slab.position.set(x, h / 2, z);
    slab.castShadow = true;
    const g = new THREE.Group();
    g.add(slab);
    // split line + light strip
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? w * 0.9 : 0.02, 0.05, horizontal ? 0.02 : w * 0.9),
      M.ledCyan
    );
    strip.position.set(x, h * 0.55, z + (horizontal ? 0.09 : 0));
    g.add(strip);
    out.extra.push(g);
    const door = {
      id, mesh: g, slab, strip, open: false, t: 0, locked: id !== 'med_door', defaultLocked: id !== 'med_door',
      closedAt: { x, z }, horizontal, w, h,
      axis: horizontal ? 'z' : 'x',
      volume: { x0: horizontal ? x - w / 2 - 0.15 : x - 1.0, x1: horizontal ? x + w / 2 + 0.15 : x + 1.0,
                z0: horizontal ? z - 1.0 : z - w / 2 - 0.15, z1: horizontal ? z + 1.0 : z + w / 2 + 0.15,
                tag: 'door', active: false },
    };
    out.doors.push(door);
    out.walkables.push(door.volume);
    return door;
  };
  mk('med_door', 0, -8, 2.2, 2.5, true);
  mk('cor_door_n', 0, -26, 2.2, 2.5, true);
  mk('tun_door_e', 4.5, -40, 2.4, 2.6, false);
  mk('tun_door_s', 0, -50, 2.2, 2.5, true);
  mk('sec_door_s', 0, -62, 2.2, 2.5, true);
}

export function buildFacility(scene, M, opts = {}) {
  const out = {
    group: new THREE.Group(), walkables: [], interactables: [], widgets: [],
    lights: [], doors: [], extra: [], blockers: [], eyeAnchor: null, caustics: null,
  };
  const b = new Builder(M);

  medicalRoom(b, M, out);
  corridorRoom(b, M, out);
  tunnelRoom(b, M, out);
  generatorRoom(b, M, out);
  securityRoom(b, M, out);
  podRoom(b, M, out);
  buildDoors(M, out);

  // solid props the player must walk around (x0,x1,z0,z1)
  out.blockers.push(
    { x0: -0.25, x1: 1.05, z0: 0.2, z1: 2.6 },        // medical bed
    { x0: -4.7, x1: -2.1, z0: 7.15, z1: 8.0 },        // medical counter
    { x0: 2.5, x1: 3.95, z0: -4.4, z1: -2.4 },        // cryo pod
    { x0: 1.3, x1: 2.1, z0: -23.3, z1: -21.4 },       // corridor crates
    { x0: 8.9, x1: 13.1, z0: -42.1, z1: -37.9 },      // generator drum
    { x0: 6.55, x1: 7.75, z0: -59.2, z1: -55.2 },     // server racks
    { x0: -1.15, x1: 1.15, z0: -57.15, z1: -54.85 },  // map table
    { x0: -1.25, x1: 1.25, z0: -71.9, z1: -69.1 },    // escape pod
    { x0: -4.9, x1: -2.3, z0: -58.2, z1: -56.8 },     // left desk
    { x0: 2.1, x1: 4.7, z0: -58.2, z1: -56.8 },       // right desk
  );

  b.build(out.group, { shadows: opts.shadows !== false });
  for (const e of out.extra) out.group.add(e);
  scene.add(out.group);

  return out;
}
