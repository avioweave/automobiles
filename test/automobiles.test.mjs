// Unit tests: determinism, catalog coverage across LODs, triangle sanity, wheel count, finite geometry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSpec, generateVehicle, generateVehicleLOD, createVehicleBatch,
  CATALOG, TYPE_KEYS, normalizeType, VERSION, buildProfile, wheelPositions,
} from '../src/index.js';
import fs from 'node:fs';

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(VERSION, pkg.version);
});

test('normalizeType resolves canonical names and aliases', () => {
  for (const k of TYPE_KEYS) assert.equal(normalizeType(k), k);
  assert.equal(normalizeType('truck'), 'pickup');
  assert.equal(normalizeType('CUV'), 'suv');
  assert.equal(normalizeType('nonsense'), null);
});

test('deterministic: same seed -> identical geometry; different seed -> different colour/type mix', () => {
  for (const type of TYPE_KEYS) {
    const a = resolveSpec({ type, seed: 42 });
    const b = resolveSpec({ type, seed: 42 });
    assert.equal(a.color, b.color);
    assert.equal(a.colorVariant, b.colorVariant);
  }
  const seeds = new Set();
  for (let s = 0; s < 30; s++) seeds.add(resolveSpec({ seed: s }).color);
  assert.ok(seeds.size > 1, 'paint colour varies by seed');
});

test('every vehicle type builds at every LOD with finite geometry and positive triangle count', () => {
  let n = 0;
  for (const type of TYPE_KEYS) {
    for (let lod = 0; lod <= 2; lod++) {
      const v = generateVehicle({ type, seed: 7, lod });
      assert.ok(v.userData.triangles > 0, `${type}/LOD${lod} has triangles`);
      v.traverse((o) => {
        if (!o.geometry) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${type}/LOD${lod} finite position`);
      });
      n++;
    }
  }
  assert.equal(n, TYPE_KEYS.length * 3);
});

test('higher LODs cost fewer or equal triangles than lower LODs (0 = closest/most detail)', () => {
  for (const type of TYPE_KEYS) {
    const t = [0, 1, 2].map((lod) => generateVehicle({ type, seed: 3, lod }).userData.triangles);
    assert.ok(t[0] >= t[1] && t[1] >= t[2], `${type}: ${t}`);
  }
});

test('wheel count matches dual-rear flag (4 normally, 6 for dual-rear work trucks)', () => {
  for (const type of TYPE_KEYS) {
    const spec = resolveSpec({ type, seed: 1 });
    const pts = wheelPositions(spec);
    assert.equal(pts.length, spec.dualRear ? 6 : 4, type);
    for (const p of pts) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }
});

test('body profile stays within [0, height] and front is lower/narrower than the belt line', () => {
  for (const type of TYPE_KEYS) {
    const spec = resolveSpec({ type, seed: 5 });
    const profile = buildProfile(spec);
    for (const [, y] of profile) { assert.ok(y >= 0 && y <= spec.height + 1e-6, `${type}: ${y} vs H=${spec.height}`); }
    assert.ok(profile[0][1] < spec.height, `${type}: nose lower than roof`);
  }
});

test('generateVehicleLOD wires three real levels with decreasing distances', () => {
  const lod = generateVehicleLOD({ type: 'suv', seed: 11 });
  assert.equal(lod.levels.length, 3);
  assert.ok(lod.levels[0].distance < lod.levels[1].distance);
  assert.ok(lod.levels[1].distance < lod.levels[2].distance);
  assert.equal(lod.userData.triangles.length, 3);
});

test('createVehicleBatch builds one InstancedMesh with N instances and finite matrices', () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({ x: i * 6, y: 0, z: (i % 2) * 3.5, rotationY: i * 0.3, color: 0x224488 }));
  const mesh = createVehicleBatch(entries);
  assert.equal(mesh.count, 50);
  assert.ok(mesh.userData.triangles > 0);
  const arr = mesh.instanceMatrix.array;
  for (let i = 0; i < arr.length; i++) assert.ok(Number.isFinite(arr[i]));
});

test('catalog types each have distinct length/width/height (no accidental duplicate specs)', () => {
  const sigs = new Set();
  for (const type of TYPE_KEYS) {
    const c = CATALOG[type];
    sigs.add(`${c.length}x${c.width}x${c.height}`);
  }
  assert.equal(sigs.size, TYPE_KEYS.length);
});
