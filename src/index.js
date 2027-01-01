// AvioWeave Automobiles: procedural road vehicles for three.js from a type and paint spec.
export const VERSION = '0.1.0';

export { generateVehicle, generateVehicleLOD, createVehicleBatch } from './mesh.js';
export { resolveSpec, publicSpec } from './spec.js';
export { buildBodyGeometry, buildGlassGeometries, buildTrimGeometries, buildWheelGeometry, wheelPositions, buildProfile } from './build.js';
export { getPaintMaterial, getGlassMaterial, getTrimMaterial, getLightMaterial, getTireMaterial, getRimMaterial } from './material.js';
export { CATALOG, TYPE_KEYS, TYPE_ALIASES, normalizeType, PAINT_PRESETS, PAINT_COLORS, deriveType } from './catalog.js';
export { makeRng, mixSeed, hashString } from './rng.js';
