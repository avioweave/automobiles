// Vehicle catalog: the body dimensions and silhouette anchors every type generates from.
// Side-profile stations are fractions of total length (0 = front bumper, 1 = rear bumper);
// each station gives [beltY (where the cabin glass starts), roofY] in metres, with 0 = ground.
// build.js lofts a 2D side profile through these stations, then tapers width front/rear/greenhouse.

export const TYPE_KEYS = ['sedan', 'hatchback', 'suv', 'pickup', 'work_truck'];

export const TYPE_ALIASES = {
  car: 'sedan', saloon: 'sedan', coupe: 'sedan',
  hatch: 'hatchback',
  suburban: 'suv', crossover: 'suv', cuv: 'suv',
  truck: 'pickup', 'pick-up': 'pickup', 'pick_up': 'pickup',
  flatbed: 'work_truck', utility_truck: 'work_truck', box_truck: 'work_truck',
};

export function normalizeType(t) {
  if (!t) return null;
  const k = String(t).toLowerCase().replace(/[\s-]+/g, '_');
  if (CATALOG[k]) return k;
  if (TYPE_ALIASES[k]) return TYPE_ALIASES[k];
  return null;
}

// hoodLen/cabinLen/deckLen are fractions of total length; bedLen only applies to pickup/work_truck
// (replacing the deck with an open/flat cargo area). groundClearance and beltRatio/roofRatio are
// fractions of total height used to build the side-profile stations.
export const CATALOG = {
  sedan: {
    label: 'Sedan', group: 'car',
    length: 4.85, width: 1.82, height: 1.45, wheelbase: 2.82,
    hoodLen: 0.30, cabinLen: 0.40, deckLen: 0.30, bedLen: 0,
    groundClearance: 0.17, beltRatio: 0.62, roofRatio: 0.98,
    noseDrop: 0.55, tailDrop: 0.45, windowCount: 4,
    wheelR: 0.33, wheelW: 0.21, trackRatio: 1.04,
  },
  hatchback: {
    label: 'Hatchback', group: 'car',
    length: 4.10, width: 1.76, height: 1.50, wheelbase: 2.58,
    hoodLen: 0.27, cabinLen: 0.48, deckLen: 0.25, bedLen: 0,
    groundClearance: 0.16, beltRatio: 0.60, roofRatio: 1.0,
    noseDrop: 0.50, tailDrop: 0.08, windowCount: 4,
    wheelR: 0.31, wheelW: 0.2, trackRatio: 1.05,
  },
  suv: {
    label: 'SUV', group: 'suv',
    length: 4.92, width: 1.97, height: 1.82, wheelbase: 2.90,
    hoodLen: 0.28, cabinLen: 0.50, deckLen: 0.22, bedLen: 0,
    groundClearance: 0.22, beltRatio: 0.55, roofRatio: 1.0,
    noseDrop: 0.35, tailDrop: 0.05, windowCount: 6,
    wheelR: 0.37, wheelW: 0.24, trackRatio: 1.03,
  },
  pickup: {
    label: 'Pickup truck', group: 'truck',
    length: 5.65, width: 2.02, height: 1.92, wheelbase: 3.70,
    hoodLen: 0.26, cabinLen: 0.24, deckLen: 0, bedLen: 0.50,
    groundClearance: 0.28, beltRatio: 0.52, roofRatio: 1.0,
    noseDrop: 0.30, tailDrop: 0, windowCount: 4,
    wheelR: 0.40, wheelW: 0.26, trackRatio: 1.03,
  },
  work_truck: {
    label: 'Work truck (flatbed)', group: 'truck',
    length: 6.70, width: 2.20, height: 2.30, wheelbase: 4.10,
    hoodLen: 0.20, cabinLen: 0.20, deckLen: 0, bedLen: 0.60,
    groundClearance: 0.33, beltRatio: 0.48, roofRatio: 1.0,
    noseDrop: 0.15, tailDrop: 0, windowCount: 2,
    wheelR: 0.45, wheelW: 0.30, trackRatio: 1.04, dualRear: true,
  },
};

// Everyday paint colours; weight loosely mirrors real-world fleet/consumer distributions.
export const PAINT_COLORS = [
  [0xd9d9d9, 16], [0xffffff, 14], [0x1b1b1e, 14], [0x5b6066, 12],
  [0x7d8a94, 8], [0x8a1f23, 7], [0x173a63, 7], [0x1f3d2b, 5],
  [0xb08a3e, 4], [0xf2c021, 3], [0xc6450f, 3], [0x3a3f45, 7],
];

export function deriveType(seed01) {
  const list = TYPE_KEYS;
  return list[Math.floor(seed01 * list.length) % list.length];
}
