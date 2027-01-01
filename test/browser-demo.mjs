// Headless browser check + screenshots for the demo.
//   NODE_PATH=/path/to/node_modules node test/browser-demo.mjs [baseUrl] [outDir] [--gpu] [--pages] [--only=name,name]
// Serve the repo root first (python3 -m http.server 18732 --bind 127.0.0.1).
import { TYPE_KEYS, PAINT_PRESETS } from '../src/catalog.js';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:18732').replace(/\/$/, '');
const out = args.filter((a) => !a.startsWith('--'))[1] || path.resolve('docs/screenshots');
const gpu = args.includes('--gpu');
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
fs.mkdirSync(out, { recursive: true });

const launchArgs = gpu
  ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launchArgs });
const page = await browser.newPage({ viewport: { width: 1400, height: 820 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + (args.includes('--pages') ? '/' : '/docs/'), { waitUntil: 'load' });
await page.waitForFunction(() => window.demo, null, { timeout: 120000 });
await page.evaluate(() => window.demo.pause());

const results = { gpu: await page.evaluate(() => window.demo.gpu()), shots: [], checks: [] };
const want = (n) => !only.length || only.some((o) => n === o || (o.endsWith('*') && n.startsWith(o.slice(0, -1))));
const shot = async (name, set) => {
  if (!want(name)) return;
  await page.evaluate((s) => { window.demo.set(s); window.demo.render(); }, set);
  if (['catalog', 'lot'].includes(name)) {
    const specs = await page.evaluate(() => {
      const vehicles = [];
      window.demo.scene.traverse((o) => { if (o.userData.spec) vehicles.push(o.userData.spec); });
      return vehicles;
    });
    const expected = name === 'lot' ? 6 : 1;
    const complete = TYPE_KEYS.every((type) => specs.filter((s) => s.type === type).length === expected);
    results.checks.push({ name: name + ' types and paints', ok: complete && new Set(specs.map((s) => s.color)).size > 1 });
  }
  const file = path.join(out, name + '.png');
  await page.locator('#scene').screenshot({ path: file });
  const info = await page.evaluate(() => window.demo.info());
  // pixel sanity: the canvas must not be a flat colour
  const px = await page.evaluate(() => {
    const gl = window.demo.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const seen = new Set(); for (let i = 0; i < b.length; i += 4 * 97) seen.add((b[i] >> 3) << 10 | (b[i + 1] >> 3) << 5 | (b[i + 2] >> 3));
    return seen.size;
  });
  results.shots.push({ name, file, colors: px, info: info.stats.vehicle, calls: info.info.calls });
  results.checks.push({ name, ok: px > 40 });
  console.log(name, px, info.stats.vehicle, info.info.calls);
};

const base0 = { lod: '0', seed: 7, color: '#d9d9d9', lightsOn: false };
const typeKeys = await page.evaluate(() => window.demo.types);
results.checks.push({ name: 'catalog keys', ok: TYPE_KEYS.every((t) => typeKeys.includes(t)) });
if (want('paint')) {
  const [name, color] = PAINT_PRESETS.find(([label]) => label === 'Navy');
  await page.selectOption('#paint', { label: name });
  const selected = await page.evaluate(() => JSON.parse(document.querySelector('#specOut').textContent).color);
  results.checks.push({ name: 'paint preset', ok: selected === color });
  await page.selectOption('#paint', 'random');
}
for (const t of typeKeys) await shot('type-' + t, { ...base0, view: 'single', type: t });
await shot('catalog', { ...base0, view: 'catalog', color: 'random' });
await shot('lods', { ...base0, view: 'lods', type: 'pickup' });
for (const type of ['minivan', 'box_truck', 'motorcycle']) {
  await shot('lods-' + type, { ...base0, view: 'lods', type, color: '#8a1f23' });
}
await shot('lot', { ...base0, view: 'lot', color: 'random' });
await shot('lights-on', { ...base0, view: 'single', type: 'sedan', lightsOn: true });
await shot('color-red', { ...base0, view: 'single', type: 'suv', color: '#8a1f23' });

if (want('stress')) {
  await page.evaluate(() => window.demo.set({ view: 'stress' }));
  const t0 = Date.now();
  for (let i = 0; i < 10; i++) await page.evaluate(() => window.demo.render());
  const ft = (Date.now() - t0) / 10;
  await page.locator('#scene').screenshot({ path: path.join(out, 'stress-1000.png') });
  const info = await page.evaluate(() => window.demo.info());
  results.stress = { frameMs: ft, calls: info.info.calls, vehicle: info.stats.vehicle };
  console.log('stress', JSON.stringify(results.stress));
}
results.errors = errors;
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
await browser.close();
const bad = results.checks.filter((c) => !c.ok);
console.log('errors', errors.length, errors.slice(0, 5));
if (errors.length || bad.length) { console.log('FAILED', bad); process.exit(1); }
console.log('ok', results.shots.length, 'shots');
