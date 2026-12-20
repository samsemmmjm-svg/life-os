/** Dumps the hero vehicle's triangles to JSON so a CPU rasteriser can preview it. */
import { installDomStub } from '../test/stubs.mjs';
installDomStub();
import * as THREE from 'three';
import fs from 'node:fs';
import { Vehicle } from '../src/vehicle/Vehicle.js';

const v = new Vehicle({ envMap: null, shadows: false });
v.group.updateMatrixWorld(true);

const out = [];
const col = new THREE.Color();
v.body.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material;
  const g = o.geometry;
  const pos = g.attributes.position;
  const idx = g.index;
  const tint = m.color ? m.color.clone() : new THREE.Color(0x888888);
  const emis = m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity ?? 1) : new THREE.Color(0);
  const additive = m.blending === THREE.AdditiveBlending;
  const a = m.transparent ? (m.opacity ?? 1) : 1;
  const n = idx ? idx.count : pos.count;
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i;
    const i1 = idx ? idx.getX(i + 1) : i + 1;
    const i2 = idx ? idx.getX(i + 2) : i + 2;
    vA.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
    vB.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
    vC.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
    col.copy(tint).multiplyScalar(0.55).add(emis);
    out.push({
      a: [vA.x, vA.y, vA.z], b: [vB.x, vB.y, vB.z], c: [vC.x, vC.y, vC.z],
      col: [+col.r.toFixed(3), +col.g.toFixed(3), +col.b.toFixed(3)],
      additive, alpha: a,
    });
  }
});

fs.writeFileSync('/tmp/vehicle.json', JSON.stringify(out));
console.log('triangles dumped:', out.length);
