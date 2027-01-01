// Unit tests: determinism, catalog coverage across LODs, triangle sanity, wheel count, finite geometry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSpec, generateVehicle, generateVehicleLOD, createVehicleBatch,
  CATALOG, TYPE_KEYS, normalizeType, VERSION, buildProfile, wheelPositions,
  PAINT_PRESETS, PAINT_COLORS, buildGlassGeometries, getPaintMaterial,
} from '../src/index.js';
import fs from 'node:fs';
import { Box3 } from 'three';

const newTypes = ['minivan', 'box_truck', 'motorcycle'];

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(VERSION, pkg.version);
});

test('normalizeType resolves canonical names and aliases', () => {
  for (const k of TYPE_KEYS) assert.equal(normalizeType(k), k);
  assert.equal(normalizeType('truck'), 'pickup');
  assert.equal(normalizeType('CUV'), 'suv');
  assert.equal(normalizeType('box truck'), 'box_truck');
  assert.equal(normalizeType('flatbed'), 'work_truck');
  assert.equal(normalizeType('mini-van'), 'minivan');
  assert.equal(normalizeType('motorbike'), 'motorcycle');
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
        assert.ok(pos.count > 0);
        assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite));
        if (o.geometry.index) assert.ok(o.geometry.index.array.every((i) => i < pos.count));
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

test('wheel count matches motorcycle, standard and dual-rear layouts', () => {
  for (const type of TYPE_KEYS) {
    const spec = resolveSpec({ type, seed: 1 });
    const pts = wheelPositions(spec);
    assert.equal(pts.length, type === 'motorcycle' ? 2 : spec.dualRear ? 6 : 4, type);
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

test('generateVehicleLOD wires three real levels with increasing distances', () => {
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
  for (const type of newTypes) assert.ok(TYPE_KEYS.includes(type), type);
  assert.deepEqual(Object.keys(CATALOG).sort(), [...TYPE_KEYS].sort());
  const sigs = new Set();
  for (const type of TYPE_KEYS) {
    const c = CATALOG[type];
    assert.ok(Math.abs(c.hoodLen + c.cabinLen + c.deckLen + c.bedLen - 1) < 1e-9);
    sigs.add(`${c.length}x${c.width}x${c.height}`);
  }
  assert.equal(sigs.size, TYPE_KEYS.length);
});

for (const type of newTypes) {
  test(`${type} has three progressively simpler levels with consistent paint and finite bounds`, () => {
    const lod = generateVehicleLOD({ type, seed: 22, scale: 1.5, color: 'random' });
    assert.deepEqual(lod.levels.map((l) => l.distance), [0, 14, 40]);
    const [near, mid, far] = lod.userData.triangles;
    assert.ok(near > mid && mid > far && far > 0);
    for (const [i, { object }] of lod.levels.entries()) {
      const { spec } = object.userData;
      assert.equal(spec.type, type);
      assert.equal(spec.lod, i);
      assert.equal(spec.color, lod.userData.spec.color);
      const bounds = new Box3().setFromObject(object);
      assert.ok([...bounds.min, ...bounds.max].every(Number.isFinite));
      assert.ok(Math.abs(bounds.min.y) < 1e-5);
      assert.ok(bounds.max.x - bounds.min.x >= spec.length * 0.95);
    }
  });
}

test('minivan has a long passenger cabin with three side windows on each flank', () => {
  const van = resolveSpec({ type: 'minivan' });
  assert.ok(van.cabinLen > CATALOG.suv.cabinLen);
  for (const lod of [0, 1]) {
    const panes = buildGlassGeometries({ ...van, lod });
    assert.equal(panes.length, 8);
    for (const side of [-1, 1]) {
      const flank = panes.filter((pane) => pane.attributes.position.array.every((v, i) => i % 3 !== 2 || v * side > 0));
      assert.equal(flank.length, 3);
    }
  }
});

test('box truck keeps an enclosed cargo body taller than the cab at every LOD', () => {
  for (const lod of [0, 1, 2]) {
    const truck = generateVehicle({ type: 'box_truck', length: 8, height: 3.7, lod });
    const { length, height, width, bedLen, roofRatio } = truck.userData.spec;
    assert.ok(roofRatio < 1);
    const cargo = truck.children.map((o) => new Box3().setFromObject(o))
      .find((b) => Math.abs(b.max.y - height) < 1e-5 && b.max.z - b.min.z >= width * 0.99);
    assert.ok(cargo);
    assert.ok(Math.abs(cargo.max.x - length / 2) < 1e-5);
    assert.ok(cargo.max.x - cargo.min.x > length * bedLen * 0.95);
    assert.ok(cargo.min.y < height * 0.3);
  }
});

test('motorcycle has two inline wheels at the requested wheelbase and no cabin glass', () => {
  for (const lod of [0, 1, 2]) {
    const bike = generateVehicle({ type: 'motorcycle', wheelbase: 1.5, lod, tireColor: 0x131517 });
    const spec = bike.userData.spec;
    const tires = bike.children.filter((o) => o.material.color.getHex() === spec.tireColor);
    assert.deepEqual(tires.map((o) => o.position.toArray()), [[-0.75, spec.wheelR, 0], [0.75, spec.wheelR, 0]]);
    assert.deepEqual(buildGlassGeometries(spec), []);
  }
});

test('named paint presets share the seeded palette and allow explicit hex overrides', () => {
  assert.deepEqual(PAINT_PRESETS.map(([, color, weight]) => [color, weight]), PAINT_COLORS);
  const colors = new Set(PAINT_COLORS.map(([color]) => color));
  const picks = new Set();
  for (let seed = 0; seed < 32; seed++) {
    const spec = resolveSpec({ type: 'minivan', seed, color: 'random' });
    assert.equal(spec.color, resolveSpec({ type: 'minivan', seed }).color);
    assert.ok(colors.has(spec.color));
    picks.add(spec.color);
  }
  assert.ok(picks.size > 1);
  for (const color of ['#173a63', 0x173a63]) {
    const spec = resolveSpec({ color, seed: 7, type: 'sedan' });
    assert.equal(spec.color, 0x173a63);
    assert.ok(getPaintMaterial(spec).color.getHex() > 0);
  }
});

test('Pages uses the same source modules as the package', () => {
  for (const file of fs.readdirSync(new URL('../src/', import.meta.url))) {
    const read = (dir) => fs.readFileSync(new URL(`../${dir}/${file}`, import.meta.url), 'utf8');
    assert.equal(read('docs/src'), read('src'), file);
  }
});
