// three.js objects: one vehicle (Group), a THREE.LOD across all three levels, and an instanced
// batch path for parked/moving traffic at distance.
import * as THREE from 'three';
import { resolveSpec, publicSpec } from './spec.js';
import { buildCargoBox, buildBodyGeometry, buildGlassGeometries, buildTrimGeometries, buildWheelGeometry, wheelPositions } from './build.js';
import { getPaintMaterial, getGlassMaterial, getTrimMaterial, getLightMaterial, getTireMaterial, getRimMaterial } from './material.js';

function countTris(geo) {
  return geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
}

function addWheels(group, spec, detail) {
  const { tire, rim } = buildWheelGeometry(spec, detail);
  const tireMat = getTireMaterial(spec), rimMat = getRimMaterial(spec);
  let tris = 0;
  for (const p of wheelPositions(spec)) {
    const t = new THREE.Mesh(tire, tireMat);
    t.position.set(p.x, p.y, p.z);
    group.add(t);
    tris += countTris(tire);
    if (detail < 2) {
      const rimMesh = new THREE.Mesh(rim, rimMat);
      rimMesh.position.set(p.x, p.y, p.z);
      group.add(rimMesh);
      tris += countTris(rim);
    }
  }
  return tris;
}

/** One vehicle at one LOD level (0 = closest/most detailed, 2 = far silhouette box). */
export function generateVehicle(input) {
  const spec = resolveSpec(input);
  const group = new THREE.Group();
  let triangles = 0;

  function addParts(geometries, material) {
    for (const g of geometries) {
      group.add(new THREE.Mesh(g, material));
      triangles += countTris(g);
    }
  }

  const paint = getPaintMaterial(spec);
  addParts([buildBodyGeometry(spec)], paint);
  const trim = spec.lod < 2 || spec.type === 'motorcycle' ? getTrimMaterial() : null;
  if (trim) {
    const parts = buildTrimGeometries(spec);
    if (spec.type === 'motorcycle') {
      addParts(parts.paint, paint);
      addParts(parts.frame, trim);
      addParts(parts.metal, getRimMaterial(spec));
    } else {
      addParts(buildGlassGeometries(spec), getGlassMaterial(spec));
      addParts([...parts.grille, ...parts.bumpers, ...parts.mirrors], trim);
    }
    for (const kind of ['headlights', 'taillights']) {
      if (parts[kind].length) addParts(parts[kind], getLightMaterial(kind, spec.lightsOn));
    }
  }
  if (spec.type === 'box_truck') {
    const { box, trim: doorTrim } = buildCargoBox(spec);
    addParts([box], paint);
    if (trim) addParts(doorTrim, trim);
  }
  triangles += addWheels(group, spec, spec.lod);

  group.userData.spec = publicSpec(spec);
  group.userData.triangles = Math.round(triangles);
  group.position.y = 0;
  return group;
}

/** THREE.LOD with all three detail levels wired to real screen-space distances. */
export function generateVehicleLOD(input) {
  const lod = new THREE.LOD();
  const dists = [0, 14, 40];
  const specBase = resolveSpec(input);
  let lastSpec = null;
  for (let i = 0; i < 3; i++) {
    const obj = generateVehicle({ ...input, seed: specBase.seed, lod: i });
    lod.addLevel(obj, dists[i]);
    lastSpec = obj.userData.spec;
  }
  lod.userData.spec = lastSpec;
  lod.userData.triangles = lod.levels.map((l) => l.object.userData.triangles);
  return lod;
}

// ------------------------------------------------------------------ batched path (parked traffic)
function mergeColoredForInstancing(parts) {
  // parts: [{geometry, color}] -> one non-indexed geometry with a baked vertex colour per part,
  // ready for InstancedMesh + per-instance tint (multiplies with the baked colour).
  const geos = [];
  for (const { geometry, color } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

let batchGeoCache = null;
function batchGeometry() {
  if (batchGeoCache) return batchGeoCache;
  const spec = resolveSpec({ type: 'sedan', lod: 2, seed: 1 });
  const body = { geometry: buildBodyGeometry(spec), color: 0xffffff };
  const { tire } = buildWheelGeometry(spec, 2, true); // omit tyre caps in the distant batch
  const parts = [body];
  for (const p of wheelPositions(spec)) {
    const g = tire.clone().translate(p.x, p.y, p.z);
    parts.push({ geometry: g, color: 0x1a1a1a });
  }
  batchGeoCache = mergeColoredForInstancing(parts);
  return batchGeoCache;
}

/** An InstancedMesh for N parked/distant vehicles: one draw call, per-instance paint colour. */
export function createVehicleBatch(entries) {
  const geo = batchGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.5 });
  const mesh = new THREE.InstancedMesh(geo, mat, entries.length);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(entries.length * 3), 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  entries.forEach((e, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.rotationY || 0);
    const s = e.scale ?? 1;
    const scaleV = new THREE.Vector3(s, s, s);
    m.compose(new THREE.Vector3(e.x || 0, e.y || 0, e.z || 0), q, scaleV);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, new THREE.Color(e.color ?? 0xffffff));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.userData.triangles = countTris(geo) * entries.length;
  return mesh;
}
