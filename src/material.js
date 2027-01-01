// Materials: simple, no procedural textures needed — paint colour + metalness/roughness carries
// the look, matching the "simple paint material" scope for v1 of this repo.
import * as THREE from 'three';

export function getPaintMaterial(spec) {
  const c = new THREE.Color(spec.color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  // Keep dark finishes distinct when a seed draws a negative lightness offset.
  const variation = spec.colorVariant * Math.min(1, hsl.l * 5);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + variation)));
  return new THREE.MeshPhysicalMaterial({
    color: c, metalness: spec.metalness, roughness: spec.roughness,
    clearcoat: spec.lod === 0 ? 0.6 : 0, clearcoatRoughness: 0.25,
  });
}

export function getGlassMaterial(spec) {
  return new THREE.MeshPhysicalMaterial({
    color: spec.glassColor, metalness: 0.1, roughness: 0.05,
    transmission: spec.lod === 0 ? 0.55 : 0, opacity: spec.lod === 0 ? 1 : 0.85,
    transparent: spec.lod !== 0, side: THREE.DoubleSide,
  });
}

export function getTrimMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.2, roughness: 0.7 });
}

export function getLightMaterial(kind, lit) {
  const isHead = kind === 'headlights';
  const base = isHead ? 0xf4f1e2 : 0x7a0e12;
  const emissive = isHead ? 0xfff6d8 : 0xff2a2a;
  return new THREE.MeshStandardMaterial({
    color: base, emissive, emissiveIntensity: lit ? (isHead ? 2.4 : 1.6) : 0.15, roughness: 0.4,
  });
}

export function getTireMaterial(spec) {
  return new THREE.MeshStandardMaterial({ color: spec.tireColor, roughness: 0.95, metalness: 0 });
}

export function getRimMaterial(spec) {
  return new THREE.MeshStandardMaterial({ color: spec.rimColor, roughness: 0.35, metalness: 0.75 });
}
