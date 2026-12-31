// Pure geometry: a lofted car/truck body silhouette (side profile x width taper), glass panes,
// lights, bumpers, mirrors and wheels. Returns THREE.BufferGeometry objects — no DOM, no renderer.
import * as THREE from 'three';

/** Piecewise-linear interpolation through sorted [frac, value] control points. */
function lerpPoints(points, t) {
  t = Math.max(0, Math.min(1, t));
  for (let i = 0; i < points.length - 1; i++) {
    const [t0, v0] = points[i], [t1, v1] = points[i + 1];
    if (t >= t0 && t <= t1) { const k = t1 === t0 ? 0 : (t - t0) / (t1 - t0); return v0 + (v1 - v0) * k; }
  }
  return points[points.length - 1][1];
}

/** Side-profile control points (frac of length -> top-surface height, metres) for the body loft. */
export function buildProfile(spec) {
  const H = spec.height, belt = H * spec.beltRatio, roof = H * spec.roofRatio;
  const noseY = belt * (1 - spec.noseDrop), tailY = belt * (1 - spec.tailDrop);
  const hoodEnd = spec.hoodLen, cabinEnd = spec.hoodLen + spec.cabinLen;
  if (spec.group === 'truck') {
    const bedRailY = belt * 0.55;
    return [
      [0, noseY], [0.03, belt * 0.9], [hoodEnd, belt], [hoodEnd + 0.04, roof],
      [cabinEnd - 0.012, roof], [cabinEnd, bedRailY], [0.97, bedRailY], [1, tailY],
    ];
  }
  // car / suv
  const deckStart = cabinEnd;
  return [
    [0, noseY], [0.05, belt * 0.92], [hoodEnd, belt], [hoodEnd + 0.08, roof],
    [deckStart - 0.03, roof], [deckStart, belt], [1 - 0.05, belt * 0.85], [1, tailY],
  ];
}

/** Width scale (0..1 of full width) at a length fraction, separately for the top row and bottom row. */
function widthScale(spec, frac, isTop) {
  const tipTaper = (frac < 0.02 ? frac / 0.02 : frac > 0.98 ? (1 - frac) / 0.02 : 1);
  const bottom = 0.86 + 0.14 * Math.min(1, tipTaper);
  if (!isTop) return bottom;
  const cabinStart = spec.hoodLen, cabinEnd = spec.hoodLen + spec.cabinLen;
  const inCabin = frac > cabinStart - 0.02 && frac < cabinEnd + 0.02;
  const greenhouse = inCabin ? 0.85 : 1;
  return greenhouse * (0.9 + 0.1 * Math.min(1, tipTaper));
}

/** The main exterior shell: one lofted BufferGeometry, smooth-shaded. */
export function buildBodyGeometry(spec) {
  const L = spec.length, H = spec.height, W = spec.width;
  const lenSeg = spec.lod >= 2 ? 1 : spec.lod === 1 ? 10 : 22;
  const widSeg = spec.lod >= 2 ? 1 : 4;
  const geo = new THREE.BoxGeometry(L, H, W, lenSeg, 1, widSeg);
  const pos = geo.attributes.position;
  const profile = buildProfile(spec);
  const groundY = -H / 2 + spec.groundClearance;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const frac = (x + L / 2) / L;
    const isTop = y0 > 0;
    if (spec.lod >= 2) { // box LOD: no loft, just a flattened silhouette box
      pos.setY(i, isTop ? -H / 2 + H * 0.78 : groundY);
      continue;
    }
    const topY = lerpPoints(profile, frac) - H / 2;
    const newY = isTop ? topY : groundY;
    const ws = widthScale(spec, frac, isTop);
    pos.setZ(i, z0 * ws);
    pos.setY(i, newY);
  }
  geo.computeVertexNormals();
  geo.translate(0, H / 2, 0); // sit on y=0
  return geo;
}

/** A flat quad from 4 corner points (counter-clockwise when viewed from the +normal side). */
function quadGeometry(p0, p1, p2, p3) {
  const pos = new Float32Array([...p0, ...p1, ...p2, ...p0, ...p2, ...p3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Flat glass panes: windshield, rear glass, and side windows (count varies by type). */
export function buildGlassGeometries(spec) {
  const L = spec.length, W = spec.width;
  const profile = buildProfile(spec);
  const toXY = ([f, y]) => [f * L - L / 2, y];
  const halfGlassW = W * 0.42;
  const panes = [];

  // The windshield and (for cars) rear glass are literally the body's own cowl->roof and
  // roof->decklid profile segments, extruded sideways — guaranteed to match the body silhouette.
  const addRake = (iLo, iHi) => {
    const [x0, y0] = toXY(profile[iLo]), [x1, y1] = toXY(profile[iHi]);
    panes.push(quadGeometry(
      [x0, y0, -halfGlassW], [x0, y0, halfGlassW], [x1, y1, halfGlassW], [x1, y1, -halfGlassW],
    ));
  };
  addRake(2, 3); // cowl -> roof front (windshield)
  if (spec.group !== 'truck') addRake(4, 5); // roof rear -> decklid (rear glass); trucks keep a flat cab back

  // side windows (both flanks), evenly spaced along the cabin, each sized to the body's own
  // local roof height (not a flat value) so none of them poke out through a sloped roof line
  const belt = spec.height * spec.beltRatio, roof = spec.height * spec.roofRatio;
  const cabinStart = spec.hoodLen * L - L / 2, cabinEnd = cabinStart + spec.cabinLen * L;
  const n = Math.max(1, Math.round(spec.windowCount / 2));
  const cabinLenM = cabinEnd - cabinStart;
  const margin = cabinLenM * 0.06;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < n; i++) {
      const w = (cabinLenM - margin * 2) / n;
      const x = cabinStart + margin + w * (i + 0.5);
      const localRoof = Math.min(roof, lerpPoints(profile, (x + L / 2) / L));
      const h = Math.max(0.1, (localRoof - belt) * 0.82);
      const g = new THREE.PlaneGeometry(w * 0.82, h, 1, 1);
      g.rotateY(Math.PI / 2);
      g.translate(x, belt + h / 2 + (localRoof - belt) * 0.04, side * (W * 0.5 * 0.85 + 0.002));
      panes.push(g);
    }
  }
  return panes;
}

/** Small boxes: headlights (front), taillights (rear), front grille, front/rear bumpers, mirrors. */
export function buildTrimGeometries(spec) {
  const L = spec.length, H = spec.height, W = spec.width;
  const belt = H * spec.beltRatio;
  const noseY = belt * (1 - spec.noseDrop), tailY = belt * (1 - spec.tailDrop);
  const out = {};
  const lightW = W * 0.16, lightH = H * 0.07, lightD = 0.06;
  const headL = new THREE.BoxGeometry(lightD, lightH, lightW).translate(-L / 2 + 0.05, noseY * 0.85, -W * 0.3);
  const headR = new THREE.BoxGeometry(lightD, lightH, lightW).translate(-L / 2 + 0.05, noseY * 0.85, W * 0.3);
  out.headlights = [headL, headR];
  const tailL = new THREE.BoxGeometry(lightD, lightH, lightW).translate(L / 2 - 0.05, tailY * 0.9, -W * 0.3);
  const tailR = new THREE.BoxGeometry(lightD, lightH, lightW).translate(L / 2 - 0.05, tailY * 0.9, W * 0.3);
  out.taillights = [tailL, tailR];
  const grille = new THREE.BoxGeometry(0.05, noseY * 0.9, W * 0.5).translate(-L / 2 + 0.03, noseY * 0.5, 0);
  out.grille = [grille];
  const bumperH = H * 0.16, bumperW = W * 0.98;
  const frontBumper = new THREE.BoxGeometry(0.18, bumperH, bumperW).translate(-L / 2 + 0.08, noseY * 0.9, 0);
  const rearBumper = new THREE.BoxGeometry(0.18, bumperH, bumperW).translate(L / 2 - 0.08, tailY * 0.95, 0);
  out.bumpers = [frontBumper, rearBumper];
  if (spec.lod === 0) {
    const mirrorArm = () => new THREE.BoxGeometry(0.16, 0.08, 0.05);
    const mL = mirrorArm().translate(-L / 2 + spec.hoodLen * L + 0.25, belt * 1.08, -W * 0.52);
    const mR = mirrorArm().translate(-L / 2 + spec.hoodLen * L + 0.25, belt * 1.08, W * 0.52);
    out.mirrors = [mL, mR];
  } else out.mirrors = [];
  return out;
}

/** One wheel (tyre + rim), centred at the origin, facing +x (rolling axis along z after placement). */
export function buildWheelGeometry(spec, detail = 0) {
  const r = spec.wheelR, w = spec.wheelW;
  const radialSeg = detail === 0 ? 16 : detail === 1 ? 10 : 6;
  // CylinderGeometry's axle defaults to the Y axis; rotate it onto Z (car width / lateral axis)
  // so the wheel's round face points sideways, matching how a wheel actually looks from the side.
  const tire = new THREE.CylinderGeometry(r, r, w, radialSeg, 1, true);
  tire.rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.01, Math.max(6, radialSeg), 1, false);
  rim.rotateX(Math.PI / 2);
  return { tire, rim };
}

/** Hub/axle positions for the wheel set (4, or 6 with dual rears on heavy work trucks). */
export function wheelPositions(spec) {
  const L = spec.length, W = spec.width;
  const halfWB = spec.wheelbase / 2;
  const track = (W * spec.trackRatio) / 2;
  const y = spec.wheelR;
  const pts = [
    { x: -halfWB, z: -track, axle: 'front' }, { x: -halfWB, z: track, axle: 'front' },
    { x: halfWB, z: -track, axle: 'rear' }, { x: halfWB, z: track, axle: 'rear' },
  ];
  if (spec.dualRear) {
    const dz = spec.wheelW * 1.15;
    pts.push({ x: halfWB, z: -track - dz, axle: 'rear' }, { x: halfWB, z: track + dz, axle: 'rear' });
  }
  return pts.map((p) => ({ ...p, y }));
}
