// Resolve a user-facing vehicle request into a fully-specified, deterministic spec.
import { CATALOG, TYPE_KEYS, normalizeType, PAINT_COLORS } from './catalog.js';
import { makeRng, mixSeed } from './rng.js';

export function resolveSpec(input = {}) {
  const seed = (input.seed ?? 0) >>> 0;
  const rng = makeRng(mixSeed(seed, 'vehicle'));
  const type = normalizeType(input.type) || TYPE_KEYS[Math.floor(rng.next() * TYPE_KEYS.length)];
  const cat = CATALOG[type];
  const scale = input.scale ?? 1;
  const length = (input.length ?? cat.length) * scale;
  const width = (input.width ?? cat.width) * scale;
  const height = (input.height ?? cat.height) * scale;
  const wheelbase = (input.wheelbase ?? cat.wheelbase) * scale;

  let color = input.color;
  if (color == null || color === 'random') color = rng.weighted(PAINT_COLORS);
  if (typeof color === 'string') color = Number.parseInt(color.replace('#', '0x'), 16);

  const lod = input.lod === 'auto' ? 'auto' : Number.isFinite(input.lod) ? Math.max(0, Math.min(2, Math.round(input.lod))) : 0;

  return {
    seed, type, label: cat.label, group: cat.group,
    length, width, height, wheelbase,
    hoodLen: cat.hoodLen, cabinLen: cat.cabinLen, deckLen: cat.deckLen, bedLen: cat.bedLen,
    groundClearance: cat.groundClearance * scale, beltRatio: cat.beltRatio, roofRatio: cat.roofRatio,
    noseDrop: cat.noseDrop, tailDrop: cat.tailDrop, windowCount: cat.windowCount,
    wheelR: cat.wheelR * scale, wheelW: cat.wheelW * scale, trackRatio: cat.trackRatio,
    dualRear: !!cat.dualRear,
    color, colorVariant: rng.range(-0.05, 0.05),
    metalness: input.metalness ?? 0.65, roughness: input.roughness ?? 0.32,
    rimColor: input.rimColor ?? 0xc9ccd0, tireColor: input.tireColor ?? 0x1a1a1a,
    glassColor: input.glassColor ?? 0x263238, lightsOn: input.lightsOn ?? false,
    lod, rng,
  };
}

export function publicSpec(spec) {
  const { rng, ...rest } = spec;
  return rest;
}
