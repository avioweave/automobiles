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
  if (spec.type === 'motorcycle') {
    return [[0, noseY], [hoodEnd, belt], [hoodEnd + spec.cabinLen * 0.4, roof],
      [cabinEnd, belt], [1, tailY]];
  }
  if (spec.group === 'truck') {
    const bedRailY = belt * 0.55;
    return [
      [0, noseY], [0.03, belt * 0.9], [hoodEnd, belt], [hoodEnd + 0.04, roof],
      [cabinEnd - 0.012, roof], [cabinEnd, bedRailY], [0.97, bedRailY], [1, tailY],
    ];
  }
  // The minivan's short nose flows into a longer windshield and a nearly vertical hatch.
  const rake = spec.type === 'minivan' ? 0.13 : 0.08;
  const deckStart = cabinEnd;
  return [
    [0, noseY], [0.05, belt * 0.92], [hoodEnd, belt], [hoodEnd + rake, roof],
    [deckStart - 0.03, roof], [deckStart, belt], [1 - Math.min(0.05, spec.deckLen / 2), belt * 0.85], [1, tailY],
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
  if (spec.type === 'motorcycle') {
    const tankL = L * spec.cabinLen;
    const tankH = H * (spec.roofRatio - spec.beltRatio);
    const x = L * (spec.hoodLen + spec.cabinLen / 2 - 0.5);
    if (spec.lod === 2) return new THREE.BoxGeometry(tankL, tankH, W * 0.45).translate(x, H * spec.beltRatio, 0);
    return new THREE.SphereGeometry(1, spec.lod === 0 ? 10 : 6, spec.lod === 0 ? 6 : 4)
      .scale(tankL / 2, tankH * 0.7, W * 0.26).translate(x, H * spec.roofRatio - tankH * 0.7, 0);
  }
  if (spec.lod === 2) {
    // The cargo box supplies the rest of the box truck's far silhouette.
    const cabOnly = spec.type === 'box_truck';
    const length = cabOnly ? L * (1 - spec.bedLen) : L;
    const top = H * (cabOnly ? spec.roofRatio : 0.78);
    return new THREE.BoxGeometry(length, top - spec.groundClearance, W)
      .translate((length - L) / 2, (top + spec.groundClearance) / 2, 0);
  }
  const lenSeg = spec.lod === 1 ? 10 : 22;
  const widSeg = 4;
  const geo = new THREE.BoxGeometry(L, H, W, lenSeg, 1, widSeg);
  const pos = geo.attributes.position;
  const profile = buildProfile(spec);
  // Include each profile corner in the longitudinal grid, even at LOD 1. Uniform
  // sampling otherwise rounds off the cab and leaves the glass floating above it.
  const stations = profile.map(([f], i) => [Math.round(i * lenSeg / (profile.length - 1)) / lenSeg, f]);
  const groundY = -H / 2 + spec.groundClearance;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const u = (x + L / 2) / L;
    const isTop = y0 > 0;
    const frac = lerpPoints(stations, u);
    pos.setX(i, (frac - 0.5) * L);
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
  if (spec.type === 'motorcycle') return [];
  const L = spec.length, W = spec.width;
  const profile = buildProfile(spec);
  const toXY = ([f, y]) => [f * L - L / 2, y];
  const halfGlassW = W * 0.42;
  const panes = [];

  // The windshield and (for cars) rear glass are literally the body's own cowl->roof and
  // roof->decklid profile segments, extruded sideways — guaranteed to match the body silhouette.
  const addRake = (iLo, iHi) => {
    const [x0, y0] = toXY(profile[iLo]), [x1, y1] = toXY(profile[iHi]);
    const offset = Math.sign(y0 - y1) * W * 0.002;
    panes.push(quadGeometry(
      [x0, y0, -halfGlassW], [x0, y0, halfGlassW], [x1, y1, halfGlassW], [x1, y1, -halfGlassW],
    ).translate(offset, 0, 0));
  };
  addRake(2, 3); // cowl -> roof front (windshield)
  if (spec.group !== 'truck') addRake(4, 5); // roof rear -> decklid (rear glass); trucks keep a flat cab back

  // Follow the taper from full width at the sill to greenhouse width at the roof.
  const belt = spec.height * spec.beltRatio, roof = spec.height * spec.roofRatio;
  const start = toXY(profile[3])[0], end = toXY(profile[4])[0];
  const n = spec.windowCount / 2;
  const bay = (end - start) / n;
  for (const side of [-1, 1]) {
    const corner = (x, y) => {
      const t = (y - spec.groundClearance) / (roof - spec.groundClearance);
      return [x, y, side * W * (0.502 - 0.075 * t)];
    };
    for (let i = 0; i < n; i++) {
      const left = start + bay * (i + 0.05), right = start + bay * (i + 0.95);
      const low = belt + (roof - belt) * 0.05, high = roof - (roof - belt) * 0.1;
      panes.push(quadGeometry(corner(left, low), corner(right, low), corner(right, high), corner(left, high)));
    }
  }
  return panes;
}

/** Small boxes: headlights (front), taillights (rear), front grille, front/rear bumpers, mirrors. */
export function buildTrimGeometries(spec) {
  const L = spec.length, H = spec.height, W = spec.width;
  const belt = H * spec.beltRatio;
  const noseY = belt * (1 - spec.noseDrop), tailY = belt * (1 - spec.tailDrop);
  if (spec.type === 'motorcycle') return buildMotorcycleTrim(spec);
  const out = {};
  const lightW = W * 0.16, lightH = H * 0.065, lightD = W * 0.025;
  const headL = new THREE.BoxGeometry(lightD, lightH, lightW).translate(-L / 2, noseY * 0.85, -W * 0.3);
  const headR = new THREE.BoxGeometry(lightD, lightH, lightW).translate(-L / 2, noseY * 0.85, W * 0.3);
  out.headlights = [headL, headR];
  const tailL = new THREE.BoxGeometry(lightD, lightH, lightW).translate(L / 2, tailY * 0.9, -W * 0.3);
  const tailR = new THREE.BoxGeometry(lightD, lightH, lightW).translate(L / 2, tailY * 0.9, W * 0.3);
  out.taillights = [tailL, tailR];
  const grille = new THREE.BoxGeometry(lightD, noseY * 0.29, W * 0.4).translate(-L / 2, noseY * 0.78, 0);
  out.grille = [grille];
  const bumperH = H * 0.075, bumperW = W * 0.94;
  const bumper = (side, y) => new THREE.BoxGeometry(W * 0.09, bumperH, bumperW)
    .translate(side * (L / 2 - W * 0.04), (y + spec.groundClearance - bumperH) / 2, 0);
  out.bumpers = [bumper(-1, noseY), bumper(1, tailY)];
  if (spec.lod === 0) {
    const mirrorArm = () => new THREE.BoxGeometry(W * 0.08, W * 0.04, W * 0.08);
    const mL = mirrorArm().translate(-L / 2 + spec.hoodLen * L + W * 0.13, belt * 1.08, -W * 0.49);
    const mR = mirrorArm().translate(-L / 2 + spec.hoodLen * L + W * 0.13, belt * 1.08, W * 0.49);
    out.mirrors = [mL, mR];
  } else out.mirrors = [];
  return out;
}

/** One wheel (tyre + rim), centred at the origin, facing +x (rolling axis along z after placement). */
export function buildWheelGeometry(spec, detail = 0, openEnded = false) {
  const r = spec.wheelR, w = spec.wheelW;
  const radialSeg = detail === 0 ? 16 : detail === 1 ? 10 : 6;
  // CylinderGeometry's axle defaults to the Y axis; rotate it onto Z (car width / lateral axis)
  // so the wheel's round face points sideways, matching how a wheel actually looks from the side.
  if (spec.type === 'motorcycle' && detail === 0) {
    const tire = new THREE.TorusGeometry(r - w / 2, w / 2, 6, radialSeg);
    const rim = new THREE.TorusGeometry(r - w, w * 0.14, 4, radialSeg);
    return { tire, rim };
  }
  const tire = new THREE.CylinderGeometry(r, r, w, radialSeg, 1, openEnded);
  tire.rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.01, Math.max(6, radialSeg), 1, false);
  rim.rotateX(Math.PI / 2);
  return { tire, rim };
}

/** Centreline pair, four wheels or dual rears. */
export function wheelPositions(spec) {
  const W = spec.width;
  const halfWB = spec.wheelbase / 2;
  const track = (W * spec.trackRatio) / 2;
  const y = spec.wheelR;
  if (spec.type === 'motorcycle') {
    return [{ x: -halfWB, y, z: 0, axle: 'front' }, { x: halfWB, y, z: 0, axle: 'rear' }];
  }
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

/** Closed cargo body over the truck bed, with paired rear doors at close range. */
export function buildCargoBox(spec) {
  const { length: L, height: H, width: W, bedLen, lod } = spec;
  const depth = L * (lod === 2 ? bedLen : bedLen - 0.012); // clearance behind the cab
  const floor = lod === 2 ? spec.groundClearance : H * spec.beltRatio * 0.55;
  const mid = (floor + H) / 2;
  const box = new THREE.BoxGeometry(depth, H - floor, W).translate((L - depth) / 2, mid, 0);
  const trim = [];
  if (lod < 2) {
    trim.push(new THREE.BoxGeometry(W * 0.01, H - floor, W * 0.012).translate(L / 2, mid, 0));
    if (lod === 0) {
      for (const side of [-1, 1]) {
        trim.push(new THREE.BoxGeometry(W * 0.02, H * 0.06, W * 0.025)
          .translate(L / 2, mid - H * 0.12, side * W * 0.06));
        for (const y of [floor, H * 0.991]) {
          trim.push(new THREE.BoxGeometry(depth, H * 0.018, W * 0.018)
            .translate((L - depth) / 2, y, side * W * 0.5));
        }
      }
    }
  }
  return { box, trim };
}

/** A rectangular frame member joining two points in the side elevation. */
function beam(x0, y0, x1, y1, thickness, width, z = 0) {
  const dx = x1 - x0, dy = y1 - y0;
  return new THREE.BoxGeometry(Math.hypot(dx, dy), thickness, width)
    .rotateZ(Math.atan2(dy, dx)).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
}

/** The tank replaces the loft. Build the saddle, engine, swingarm and fork around it. */
function buildMotorcycleTrim(spec) {
  const { length: L, height: H, width: W, wheelR: r, wheelW, lod } = spec;
  const axle = spec.wheelbase / 2, neck = L * (spec.hoodLen - 0.5);
  const seat = H * spec.beltRatio, tail = L * (0.5 - spec.deckLen);
  const base = spec.groundClearance;
  const forkTop = H * 0.94;
  const frame = [
    beam(tail - L * 0.04, seat * 0.96, L * 0.4, seat * 1.1, H * 0.1, W * 0.4),
    beam(neck, forkTop, tail, seat * 0.9, W * 0.08, W * 0.12),
  ];
  for (const z of lod === 2 ? [0] : [-wheelW * 0.76, wheelW * 0.76]) {
    frame.push(beam(neck, forkTop, -axle, r, W * 0.09, W * 0.09, z),
      beam(tail, r, axle, r, H * 0.065, W * 0.08, z));
  }
  const metal = [];
  const paint = [beam(tail, seat * 0.88, L * 0.4, seat * 1.02, H * 0.07, W * 0.35)];
  if (lod === 0) {
    // Crankcase and a pair of inclined cylinders under the fuel tank.
    const crankX = (neck + tail) / 2, crankY = base + r * 0.52;
    metal.push(new THREE.CylinderGeometry(r * 0.52, r * 0.52, W * 0.46, 12)
      .rotateX(Math.PI / 2).translate(crankX, crankY, 0));
    for (const side of [-1, 1]) {
      const top = crankX + side * L * 0.085;
      frame.push(beam(crankX, crankY, top, seat, W * 0.18, W * 0.33));
      metal.push(beam(crankX, crankY, top, seat * 0.88, W * 0.14, W * 0.37));
    }
    // Short painted front fender above the tyre.
    paint.push(new THREE.TorusGeometry(r * 1.08, wheelW * 0.22, 5, 8, Math.PI * 0.6)
      .scale(1, 1, 2.5).rotateZ(Math.PI * 0.2).translate(-axle, r, 0));
  } else {
    metal.push(new THREE.BoxGeometry(tail - neck, seat - base, W * 0.42)
      .translate((neck + tail) / 2, (seat + base) / 2, 0));
  }
  const out = { frame, metal, paint, headlights: [], taillights: [], mirrors: [], grille: [], bumpers: [] };
  if (lod === 2) return out;
  frame.push(
    beam(tail, r, L * 0.27, seat, H * 0.065, W * 0.23),
    beam(neck, forkTop, neck, H * 0.97, H * 0.06, W),
  );
  out.headlights.push(new THREE.CylinderGeometry(W * 0.12, W * 0.12, W * 0.18, 10)
    .rotateZ(Math.PI / 2).translate(neck - W * 0.16, H * 0.79, 0));
  out.taillights.push(new THREE.BoxGeometry(L * 0.03, H * 0.07, W * 0.3).translate(L * 0.41, seat * 1.1, 0));
  if (lod === 0) {
    frame.push(beam(neck, seat, neck + L * 0.04, base * 1.3, W * 0.055, W * 0.12),
      beam(neck + L * 0.04, base * 1.3, tail, base * 1.3, W * 0.06, W * 0.12));
    for (const x of [-axle, axle]) {
      metal.push(new THREE.CylinderGeometry(r * 0.2, r * 0.2, wheelW * 2, 10).rotateX(Math.PI / 2).translate(x, r, 0));
      for (let i = 0; i < 4; i++) {
        metal.push(new THREE.BoxGeometry(2 * (r - wheelW), r * 0.08, wheelW * 0.3)
          .rotateZ(i * Math.PI / 4).translate(x, r, 0));
      }
    }
    for (const side of [-1, 1]) {
      frame.push(beam(tail, seat, tail, base * 1.3, W * 0.06, W * 0.06, side * W * 0.17));
      metal.push(beam(tail, base * 1.5, axle, r * 1.3, W * 0.11, W * 0.12, side * W * 0.22));
    }
  }
  return out;
}
