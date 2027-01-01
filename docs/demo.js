// AvioWeave Automobiles demo. window.demo exposes a small API for headless tests and screenshots.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { TYPE_KEYS, CATALOG, PAINT_PRESETS, generateVehicle, generateVehicleLOD, createVehicleBatch, resolveSpec, publicSpec } from './src/index.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
} catch (e) { $('scene').hidden = true; document.querySelector('.nogl').hidden = false; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.2, 2000);
camera.position.set(8, 4.5, 8.5);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.8, 0);
controls.enableDamping = false;
controls.maxPolarAngle = Math.PI * 0.495;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
sun.position.set(12, 20, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.1;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd6ff, 0x5a5040, 0.9);
scene.add(hemi);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.001; ground.receiveShadow = true;
scene.add(ground);

const content = new THREE.Group();
scene.add(content);
const labels = [];

// ------------------------------------------------------------------ UI setup
for (const k of TYPE_KEYS) { const o = document.createElement('option'); o.value = k; o.textContent = CATALOG[k].label; $('type').append(o); }
$('type').value = 'sedan';

const hex = (color) => '#' + color.toString(16).padStart(6, '0');
for (const [name, color] of PAINT_PRESETS) $('paint').add(new Option(name, hex(color)));
const state = { view: 'single', type: 'sedan', color: 'random', seed: 7, lod: '0', lightsOn: false };
function readUI() {
  state.view = $('viewSel').value; state.type = $('type').value; state.color = $('paint').value === 'custom' ? $('color').value : $('paint').value;
  state.seed = Number($('seed').value) || 0; state.lod = $('lod').value; state.lightsOn = $('lightsOn').checked;
}
function writeUI() {
  $('viewSel').value = state.view; $('type').value = state.type;
  $('paint').value = state.color;
  if (!$('paint').value) $('paint').value = 'custom';
  $('color').value = hex(resolveSpec(inputFromState()).color);
  $('seed').value = state.seed; $('lod').value = state.lod; $('lightsOn').checked = state.lightsOn;
}
function inputFromState(extra = {}) {
  return { type: state.type, color: state.color, seed: state.seed, lod: state.lod === 'auto' ? 0 : Number(state.lod), lightsOn: state.lightsOn, ...extra };
}

// ------------------------------------------------------------------ scene building
function clear() {
  content.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  content.clear();
  labels.length = 0;
  $('labels').innerHTML = '';
}
function addLabel(text, pos) {
  const el = document.createElement('span'); el.textContent = text; $('labels').append(el);
  labels.push({ el, pos: pos.clone() });
}
function place(obj, x, z, ry = 0) { obj.position.set(x, 0, z); obj.rotation.y = ry; content.add(obj); return obj; }
function shadowsOn(obj, on = true) { obj.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { o.castShadow = on; o.receiveShadow = on; } }); }

let lastSpec = null, stats = {};
function build() {
  clear();
  const t0 = performance.now();
  const v = state.view;
  if (v === 'single') {
    const inp = inputFromState();
    const obj = state.lod === 'auto' ? generateVehicleLOD(inp) : generateVehicle(inp);
    shadowsOn(obj); place(obj, 0, 0);
    lastSpec = obj.userData.spec;
    const tris = obj.userData.triangles;
    stats.vehicle = `${lastSpec.label} · ${Array.isArray(tris) ? tris.join('/') : tris} tris`;
    frame(obj);
  } else if (v === 'lods') {
    const inp = inputFromState();
    const spec = resolveSpec(inp);
    const span = spec.length + 3;
    const tri = [];
    for (let l = 0; l < 3; l++) {
      const o = generateVehicle({ ...inp, lod: l }); shadowsOn(o);
      place(o, (l - 1) * span, 0);
      tri.push(o.userData.triangles);
      addLabel(`LOD ${l}: ${o.userData.triangles} tris`, new THREE.Vector3((l - 1) * span, spec.height + 1, 0));
    }
    lastSpec = publicSpec(spec);
    stats.vehicle = `${lastSpec.label} · LODs ${tri.join('/')} tris`;
    frameBox(new THREE.Box3().setFromObject(content));
  } else if (v === 'catalog') {
    // Put long vehicles in the back row, with room for labels between rows.
    const types = [...TYPE_KEYS].sort((a, b) => CATALOG[b].length - CATALOG[a].length);
    const cols = Math.ceil(Math.sqrt(types.length));
    for (let i = 0; i < types.length; i += cols) {
      const row = types.slice(i, i + cols);
      let x = -row.reduce((sum, t) => sum + CATALOG[t].length + 1.5, 0) / 2;
      const z = (i / cols) * 7;
      for (const type of row) {
        const o = generateVehicle(inputFromState({ type, seed: state.seed + TYPE_KEYS.indexOf(type) }));
        const spec = o.userData.spec;
        x += (spec.length + 1.5) / 2;
        shadowsOn(o); place(o, x, z);
        addLabel(spec.label, new THREE.Vector3(x, spec.height + 0.6, z));
        x += (spec.length + 1.5) / 2;
      }
    }
    lastSpec = { label: 'Catalog' };
    stats.vehicle = `${types.length} types · ${content.children.reduce((sum, o) => sum + o.userData.triangles, 0)} tris`;
    frameBox(new THREE.Box3().setFromObject(content));
  } else if (v === 'lot') {
    const spacing = Math.max(...TYPE_KEYS.map((t) => CATALOG[t].length)) + 1;
    const cols = 6;
    for (let i = 0; i < cols * TYPE_KEYS.length; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const type = TYPE_KEYS[(col + row) % TYPE_KEYS.length];
      const o = generateVehicle(inputFromState({ type, seed: state.seed + i * 13 }));
      shadowsOn(o);
      place(o, (col - (cols - 1) / 2) * spacing, (row - (TYPE_KEYS.length - 1) / 2) * 5, (i % 2) * Math.PI);
    }
    lastSpec = { label: 'Parking lot' };
    stats.vehicle = `${content.children.length} vehicles (grouped meshes)`;
    frameBox(new THREE.Box3().setFromObject(content));
  } else if (v === 'stress') {
    const n = 1000;
    const entries = [];
    const cols = 30;
    for (let i = 0; i < n; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      entries.push({ x: col * 6 - cols * 3, y: 0, z: row * 8, rotationY: (i % 2) * Math.PI, color: resolveSpec({ type: 'sedan', color: state.color, seed: state.seed + i }).color });
    }
    const mesh = createVehicleBatch(entries);
    content.add(mesh);
    lastSpec = { label: 'Stress batch' };
    stats.vehicle = `${n} vehicles · 1 draw call · ${mesh.userData.triangles} tris`;
    frameBox(new THREE.Box3().setFromObject(content));
  }
  controls.update();
  renderer.info.reset();
  render();
  stats.ms = (performance.now() - t0).toFixed(1);
  updateStatsUI();
  $('specOut').textContent = JSON.stringify(lastSpec, null, 1);
}

function frame(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  controls.target.copy(center);
  const dist = Math.max(size.x, size.z) * 1.15 + 1.2;
  camera.position.set(center.x + dist * 0.55, center.y + dist * 0.42, center.z + dist * 0.75);
}
function frameBox(box) {
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  controls.target.copy(center);
  const aspect = canvas.clientWidth / canvas.clientHeight;
  const tilt = state.view === 'lot' ? 1.06 : 0.56;
  // The catalogue's widest row is in the back, so it can sit closer to the camera.
  const halfDepth = size.z * (state.view === 'catalog' ? 0.2 : 0.5);
  const halfHeight = (size.y * Math.cos(tilt) + size.z * Math.sin(tilt)) / 2 + 1;
  const dist = halfDepth * Math.cos(tilt) + Math.max(size.x * 0.55 / aspect, halfHeight) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(center.x, center.y + dist * Math.sin(tilt), center.z + dist * Math.cos(tilt));
}
function updateStatsUI() { $('stats').textContent = `${stats.vehicle || ''}\n${renderer.info.render.calls} calls · build ${stats.ms}ms`; }
function updateLabels() {
  const v = new THREE.Vector3();
  for (const l of labels) {
    v.copy(l.pos).project(camera);
    const x = (v.x * 0.5 + 0.5) * canvas.clientWidth, y = (-v.y * 0.5 + 0.5) * canvas.clientHeight;
    l.el.style.left = x + 'px'; l.el.style.top = y + 'px'; l.el.style.display = v.z > 1 ? 'none' : 'block';
  }
}

let paused = false;
function render() {
  const w = canvas.clientWidth || 800, h = canvas.clientHeight || 600;
  if (canvas.width !== w || canvas.height !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  renderer.render(scene, camera);
  updateLabels();
}
function loop() { if (!paused) { controls.update(); render(); } requestAnimationFrame(loop); }
requestAnimationFrame(loop);

$('color').addEventListener('change', () => { $('paint').value = 'custom'; readUI(); writeUI(); build(); });
$('paint').addEventListener('change', () => {
  readUI();
  if ($('paint').value === 'custom') $('color').click();
  else writeUI();
  build();
});
for (const id of ['viewSel', 'type', 'seed', 'lod', 'lightsOn']) $(id).addEventListener('change', () => { readUI(); writeUI(); build(); });
$('randomize').addEventListener('click', () => { $('seed').value = Math.floor(Math.random() * 100000); readUI(); writeUI(); build(); });
writeUI();
build();

// ------------------------------------------------------------------ test/debug API
window.demo = {
  renderer, scene, camera, controls,
  types: TYPE_KEYS,
  set(partial) { Object.assign(state, partial); writeUI(); build(); },
  render,
  pause() { paused = true; },
  resume() { paused = false; },
  info() { return { info: renderer.info.render, stats }; },
  gpu() { try { const dbg = renderer.getContext().getExtension('WEBGL_debug_renderer_info'); return dbg ? renderer.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown'; } catch { return 'unknown'; } },
};
