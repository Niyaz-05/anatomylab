import type { BufferGeometry } from 'three';
import {
  ellipsoid,
  ellipsoidPatches,
  merge,
  type P3,
  plate,
  ring,
  tube,
  type TubeStation,
} from './primitives';

/**
 * Placeholder shapes for the skeleton: simple tubes, ellipsoids and plates in
 * roughly the right place, built from general anatomical proportions. They
 * stand in for the licensed models (docs/ASSET_SPEC.md) and are not traced
 * from any other product.
 *
 * Coordinates as in the asset specification: metres, Y up, +Z anterior,
 * +X towards the body's left, origin on the floor between the feet,
 * anatomical position, stature about 1.70 m.
 *
 * Every function returns the shape of the LEFT bone, or of a midline bone.
 * The right side is the mirror image and is made by the caller.
 */

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const add = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mirror = (p: P3): P3 => [-p[0], p[1], p[2]];
function unit(a: P3): P3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}
function pick<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new Error(`Placeholder table has no entry ${index}`);
  return value;
}

const UP_Y: P3 = [0, 1, 0];

// ---------------------------------------------------------------------------
// Vertebral column
// ---------------------------------------------------------------------------

interface VertebraSpec {
  /** Centre of the vertebral body. */
  readonly y: number;
  readonly z: number;
  /** Half-width, half-depth and height of the body. */
  readonly rx: number;
  readonly rz: number;
  readonly h: number;
  readonly region: 'cervical' | 'thoracic' | 'lumbar';
}

const SACRUM_TOP_Y = 0.99;
const LUMBAR_PITCH = 0.035;
const THORACIC_PITCH = 0.0225;
const CERVICAL_PITCH = 0.0165;
const T12_BOTTOM_Y = SACRUM_TOP_Y + 5 * LUMBAR_PITCH;
const C7_BOTTOM_Y = T12_BOTTOM_Y + 12 * THORACIC_PITCH;
const AXIS_Y = C7_BOTTOM_Y + 5 * CERVICAL_PITCH + 0.0105;
const ATLAS_Y = AXIS_Y + 0.0175;

// Front-to-back position of each body: the neck and the loin curve forwards, the chest backwards.
const CERVICAL_Z = [-0.015, -0.012, -0.008, -0.006, -0.008, -0.014, -0.022];
const THORACIC_Z = [
  -0.03, -0.04, -0.05, -0.058, -0.064, -0.068, -0.07, -0.07, -0.067, -0.062, -0.056, -0.05,
];
const LUMBAR_Z = [-0.044, -0.038, -0.034, -0.035, -0.04];

function cervical(n: number): VertebraSpec {
  // n = 3..7, counted from the skull.
  return {
    y: C7_BOTTOM_Y + CERVICAL_PITCH * (7 - n + 0.5),
    z: pick(CERVICAL_Z, n - 1),
    rx: lerp(0.0105, 0.012, (n - 3) / 4),
    rz: 0.008,
    h: 0.0125,
    region: 'cervical',
  };
}

function thoracic(n: number): VertebraSpec {
  const t = (n - 1) / 11;
  return {
    y: T12_BOTTOM_Y + THORACIC_PITCH * (12 - n + 0.5),
    z: pick(THORACIC_Z, n - 1),
    rx: lerp(0.013, 0.019, t),
    rz: lerp(0.011, 0.016, t),
    h: 0.018,
    region: 'thoracic',
  };
}

function lumbar(n: number): VertebraSpec {
  return {
    y: SACRUM_TOP_Y + LUMBAR_PITCH * (5 - n + 0.5),
    z: pick(LUMBAR_Z, n - 1),
    rx: lerp(0.022, 0.025, (n - 1) / 4),
    rz: lerp(0.017, 0.018, (n - 1) / 4),
    h: 0.027,
    region: 'lumbar',
  };
}

/** Body, arch with transverse processes, and spinous process. */
function vertebra(spec: VertebraSpec): BufferGeometry {
  const { y, z, rx, rz, h, region } = spec;
  const reach = region === 'cervical' ? 0.012 : region === 'thoracic' ? 0.02 : 0.028;
  const spine =
    region === 'thoracic' ? { length: 0.034, drop: 0.022 } : { length: 0.024, drop: 0.004 };
  const back = z - rz;
  return merge([
    tube(
      [
        { at: [0, y - h / 2, z], r: [rx, rz] },
        { at: [0, y + h / 2, z], r: [rx, rz] },
      ],
      { radial: 12, perSegment: 1, capBulge: 0.08 },
    ),
    tube(
      [
        { at: [-(rx + reach), y, back - 0.01], r: 0.0042 },
        { at: [0, y, back - 0.013], r: 0.005 },
        { at: [rx + reach, y, back - 0.01], r: 0.0042 },
      ],
      { radial: 6, perSegment: 3, up: UP_Y },
    ),
    tube(
      [
        { at: [0, y, back - 0.012], r: [0.004, 0.006] },
        { at: [0, y - spine.drop, back - 0.012 - spine.length], r: [0.003, 0.004] },
      ],
      { radial: 6, perSegment: 1, up: [1, 0, 0] },
    ),
  ]);
}

function atlas(): BufferGeometry {
  const z = pick(CERVICAL_Z, 0);
  return merge([
    ring([0, ATLAS_Y, z - 0.003], 0.02, 0.0052, 0.85),
    ellipsoid([0.019, ATLAS_Y, z + 0.003], [0.008, 0.0068, 0.009]),
    ellipsoid([-0.019, ATLAS_Y, z + 0.003], [0.008, 0.0068, 0.009]),
    ellipsoid([0.034, ATLAS_Y, z], [0.008, 0.004, 0.005]),
    ellipsoid([-0.034, ATLAS_Y, z], [0.008, 0.004, 0.005]),
  ]);
}

function axis(): BufferGeometry {
  const z = pick(CERVICAL_Z, 1);
  const body = vertebra({ y: AXIS_Y, z, rx: 0.011, rz: 0.008, h: 0.019, region: 'cervical' });
  const dens = tube(
    [
      { at: [0, AXIS_Y + 0.009, z + 0.001], r: 0.0046 },
      { at: [0, ATLAS_Y + 0.006, z + 0.001], r: 0.004 },
    ],
    { radial: 8, perSegment: 1 },
  );
  return merge([body, dens]);
}

function sacrum(): BufferGeometry {
  return tube(
    [
      { at: [0, SACRUM_TOP_Y - 0.005, -0.052], r: [0.05, 0.02] },
      { at: [0, 0.95, -0.072], r: [0.043, 0.016] },
      { at: [0, 0.91, -0.088], r: [0.026, 0.011] },
      { at: [0, 0.876, -0.09], r: [0.012, 0.007] },
    ],
    { radial: 14, capBulge: 0.15 },
  );
}

function coccyx(): BufferGeometry {
  return tube(
    [
      { at: [0, 0.871, -0.09], r: 0.008 },
      { at: [0, 0.855, -0.084], r: 0.006 },
      { at: [0, 0.842, -0.074], r: 0.0035 },
    ],
    { radial: 8 },
  );
}

// ---------------------------------------------------------------------------
// Thorax
// ---------------------------------------------------------------------------

function sternum(): BufferGeometry {
  return tube(
    [
      { at: [0, 1.392, 0.058], r: [0.03, 0.006] },
      { at: [0, 1.345, 0.075], r: [0.026, 0.006] },
      { at: [0, 1.33, 0.079], r: [0.016, 0.005] },
      { at: [0, 1.28, 0.09], r: [0.02, 0.005] },
      { at: [0, 1.235, 0.098], r: [0.018, 0.005] },
      { at: [0, 1.218, 0.1], r: [0.008, 0.003] },
      { at: [0, 1.2, 0.1], r: [0.004, 0.002] },
    ],
    { radial: 12, perSegment: 3, capBulge: 0.3 },
  );
}

// Widest point of each rib from the midline, how far its front end hangs below
// its head, and where the bony part ends in front (x, z).
const RIB_WIDTH = [
  0.062, 0.088, 0.108, 0.12, 0.128, 0.134, 0.138, 0.139, 0.137, 0.132, 0.118, 0.085,
];
const RIB_DROP = [0.045, 0.057, 0.067, 0.074, 0.08, 0.085, 0.09, 0.092, 0.09, 0.085, 0.057, 0.032];
const RIB_END_X = [0.04, 0.045, 0.05, 0.055, 0.062, 0.072, 0.085, 0.1, 0.113, 0.122, 0.118, 0.085];
const RIB_END_Z = [0.045, 0.07, 0.086, 0.095, 0.1, 0.1, 0.095, 0.085, 0.07, 0.052, 0, -0.05];

function rib(n: number): BufferGeometry {
  const body = thoracic(n);
  const width = pick(RIB_WIDTH, n - 1);
  const drop = pick(RIB_DROP, n - 1);
  const endX = pick(RIB_END_X, n - 1);
  const endZ = pick(RIB_END_Z, n - 1);
  const headY = body.y + 0.006;
  const head: P3 = [body.rx + 0.004, headY, body.z - body.rz * 0.6];
  const angle: P3 = [Math.min(width * 0.6, 0.065), headY + 0.002, body.z - body.rz - 0.03];
  const end: P3 = [endX, headY - drop, endZ];
  const thick: readonly [number, number] = [0.0038, 0.0065];

  if (n >= 11) {
    // Floating ribs: a short arc that ends in the flank.
    return tube(
      [
        { at: head, r: 0.0055 },
        { at: angle, r: thick },
        {
          at: [lerp(angle[0], end[0], 0.6), headY - drop * 0.5, lerp(angle[2], end[2], 0.45)],
          r: thick,
        },
        { at: end, r: 0.003 },
      ],
      { radial: 7, perSegment: 5, up: UP_Y },
    );
  }
  const sideZ = lerp(body.z, endZ, 0.45);
  return tube(
    [
      { at: head, r: 0.0055 },
      { at: angle, r: thick },
      { at: [width, headY - drop * 0.45, sideZ], r: thick },
      { at: [lerp(width, endX, 0.55), headY - drop * 0.82, lerp(sideZ, endZ, 0.75)], r: thick },
      { at: end, r: [0.0035, 0.006] },
    ],
    { radial: 7, perSegment: 6, up: UP_Y },
  );
}

/**
 * The line a costal cartilage follows, from the end of its rib. The upper
 * seven end at the side of the sternum; the eighth to tenth end on the
 * cartilage above, a good third of the way along it.
 */
function costalCartilagePath(n: number): readonly [P3, P3, P3] {
  const from: P3 = [
    pick(RIB_END_X, n - 1),
    thoracic(n).y + 0.006 - pick(RIB_DROP, n - 1),
    pick(RIB_END_Z, n - 1),
  ];
  if (n >= 8) {
    const [start, middle] = costalCartilagePath(n - 1);
    const to: P3 = [
      lerp(start[0], middle[0], 0.75),
      lerp(start[1], middle[1], 0.75),
      lerp(start[2], middle[2], 0.75),
    ];
    return [
      from,
      // It sags a little on the way: the lower edge of the rib cage is an arch.
      [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.35), lerp(from[2], to[2], 0.6)],
      to,
    ];
  }
  // Where it meets the side of the sternum: lower and further forward from rib to rib.
  const to: P3 = [0.02, 1.385 - (n - 1) * 0.0235, 0.062 + (n - 1) * 0.006];
  return [
    from,
    [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.4), lerp(from[2], to[2], 0.6)],
    to,
  ];
}

/** The cartilage of one of the upper ten ribs. */
function costalCartilage(n: number): BufferGeometry {
  const [from, middle, to] = costalCartilagePath(n);
  const thick: readonly [number, number] = [0.0035, 0.006];
  return tube(
    [
      { at: from, r: thick },
      { at: middle, r: thick },
      { at: to, r: [0.0035, 0.0055] },
    ],
    { radial: 7, perSegment: 4, up: UP_Y },
  );
}

// ---------------------------------------------------------------------------
// Skull
// ---------------------------------------------------------------------------

const VAULT_CENTER: P3 = [0, 1.631, -0.012];
const VAULT_RADII: P3 = [0.072, 0.068, 0.09];

/**
 * The braincase is one ellipsoid cut into bones along approximate suture
 * lines. Directions are unit vectors from the centre: x left, y up, z forward.
 */
function classifyVault(x: number, y: number, z: number): string | undefined {
  const side = Math.abs(x);
  const temple = side > 0.6 && z >= 0.22 && z < 0.55;
  // The face is open: the facial bones fill it.
  if (z > 0.2 && y < -0.15 && !temple) return undefined;
  if (z < -0.5 && y < 0.5) return 'occipital';
  if (y < -0.62) return z < 0.15 ? 'occipital' : undefined;
  if (side > 0.5 && y < 0.12 && z < 0.22) return x > 0 ? 'temporal.left' : 'temporal.right';
  if (temple && y < 0.05) return 'sphenoid';
  if (z > 0.28) return 'frontal';
  return x > 0 ? 'parietal.left' : 'parietal.right';
}

let vaultCache: Map<string, BufferGeometry> | undefined;
function vault(name: string): BufferGeometry {
  vaultCache ??= ellipsoidPatches(VAULT_CENTER, VAULT_RADII, (d) => classifyVault(d.x, d.y, d.z));
  const patch = vaultCache.get(name);
  if (!patch) throw new Error(`The skull vault has no patch "${name}"`);
  // Callers may merge and dispose what they get, so hand out a copy.
  return patch.clone();
}

function sphenoid(): BufferGeometry {
  const wing = (sign: 1 | -1): BufferGeometry =>
    tube(
      [
        { at: [sign * 0.014, 1.602, 0.02], r: [0.012, 0.004] },
        { at: [sign * 0.06, 1.607, 0.03], r: [0.012, 0.003] },
      ],
      { radial: 8, perSegment: 2, up: UP_Y },
    );
  return merge([
    vault('sphenoid'),
    ellipsoid([0, 1.6, 0.015], [0.016, 0.012, 0.014]),
    wing(1),
    wing(-1),
  ]);
}

function maxilla(): BufferGeometry {
  return merge([
    ellipsoid([0.016, 1.555, 0.046], [0.017, 0.008, 0.026]),
    ellipsoid([0.022, 1.575, 0.05], [0.016, 0.016, 0.018]),
    tube(
      [
        { at: [0.012, 1.585, 0.068], r: 0.004 },
        { at: [0.011, 1.61, 0.072], r: 0.003 },
      ],
      { radial: 6, perSegment: 1 },
    ),
  ]);
}

function zygomatic(): BufferGeometry {
  return merge([
    ellipsoid([0.05, 1.583, 0.048], [0.012, 0.012, 0.014]),
    tube(
      [
        { at: [0.058, 1.585, 0.04], r: [0.003, 0.005] },
        { at: [0.066, 1.587, 0.01], r: [0.003, 0.004] },
      ],
      { radial: 6, perSegment: 2, up: UP_Y },
    ),
  ]);
}

function mandible(): BufferGeometry {
  const half: TubeStation[] = [
    { at: [0.047, 1.517, -0.006], r: [0.005, 0.011] },
    { at: [0.04, 1.512, 0.022], r: [0.006, 0.012] },
    { at: [0.027, 1.508, 0.055], r: [0.006, 0.012] },
  ];
  const body = tube(
    [
      ...half,
      { at: [0, 1.505, 0.07], r: [0.007, 0.013] },
      ...[...half]
        .reverse()
        .map((station): TubeStation => ({ at: mirror(station.at), r: station.r })),
    ],
    { radial: 8, perSegment: 4, up: UP_Y },
  );
  const ramus = (sign: 1 | -1): BufferGeometry =>
    tube(
      [
        { at: [sign * 0.047, 1.515, -0.006], r: [0.005, 0.014] },
        { at: [sign * 0.049, 1.55, -0.008], r: [0.004, 0.013] },
        { at: [sign * 0.05, 1.583, -0.006], r: [0.006, 0.007] },
      ],
      { radial: 8, perSegment: 3 },
    );
  return merge([body, ramus(1), ramus(-1)]);
}

function hyoid(): BufferGeometry {
  const half: TubeStation[] = [
    { at: [0.02, 1.492, 0.012], r: 0.0025 },
    { at: [0.017, 1.488, 0.03], r: 0.003 },
  ];
  return tube(
    [
      ...half,
      { at: [0, 1.486, 0.04], r: [0.004, 0.005] },
      ...[...half]
        .reverse()
        .map((station): TubeStation => ({ at: mirror(station.at), r: station.r })),
    ],
    { radial: 6, perSegment: 4, up: UP_Y },
  );
}

const TOOTH_ORDER = [
  'central-incisor',
  'lateral-incisor',
  'canine',
  'first-premolar',
  'second-premolar',
  'first-molar',
  'second-molar',
  'third-molar',
];
// Position along the dental arch, in degrees from the midline.
const TOOTH_ANGLE = [8, 24, 39, 52, 63, 76, 89, 101];
const TOOTH_RADII: readonly P3[] = [
  [0.0038, 0.0055, 0.0022],
  [0.0034, 0.0052, 0.0022],
  [0.0036, 0.006, 0.0034],
  [0.0036, 0.0045, 0.004],
  [0.0036, 0.0045, 0.004],
  [0.005, 0.0042, 0.005],
  [0.005, 0.0042, 0.005],
  [0.0046, 0.004, 0.0046],
];

function tooth(arch: 'maxillary' | 'mandibular', kind: string): BufferGeometry | undefined {
  const index = TOOTH_ORDER.indexOf(kind);
  if (index === -1) return undefined;
  const upper = arch === 'maxillary';
  const angle = (pick(TOOTH_ANGLE, index) * Math.PI) / 180;
  const halfWidth = upper ? 0.026 : 0.0245;
  const depth = upper ? 0.04 : 0.0375;
  const center: P3 = [
    halfWidth * Math.sin(angle),
    upper ? 1.545 : 1.534,
    0.032 + depth * Math.cos(angle),
  ];
  // Turn each crown so that its thin side faces along the arch.
  return ellipsoid(center, pick(TOOTH_RADII, index), [0, angle, 0], 6);
}

// ---------------------------------------------------------------------------
// Upper limb
// ---------------------------------------------------------------------------

function clavicle(): BufferGeometry {
  return tube(
    [
      { at: [0.022, 1.395, 0.058], r: 0.0085 },
      { at: [0.075, 1.402, 0.066], r: 0.0065 },
      { at: [0.125, 1.41, 0.025], r: 0.006 },
      { at: [0.17, 1.415, -0.022], r: [0.009, 0.005] },
    ],
    { radial: 8, perSegment: 5, up: UP_Y },
  );
}

function scapula(): BufferGeometry {
  return merge([
    plate(
      [
        [0.085, 1.405, -0.1],
        [0.075, 1.33, -0.112],
        [0.098, 1.255, -0.11],
        [0.165, 1.365, -0.05],
        [0.15, 1.405, -0.075],
      ],
      0.006,
    ),
    // Spine of the scapula running out to the acromion.
    tube(
      [
        { at: [0.082, 1.375, -0.112], r: 0.005 },
        { at: [0.13, 1.395, -0.085], r: 0.006 },
        { at: [0.172, 1.41, -0.055], r: [0.009, 0.005] },
        { at: [0.188, 1.413, -0.03], r: [0.011, 0.005] },
      ],
      { radial: 6, perSegment: 3, up: UP_Y },
    ),
    ellipsoid([0.15, 1.39, -0.02], [0.006, 0.006, 0.014]),
    ellipsoid([0.168, 1.366, -0.045], [0.008, 0.017, 0.012]),
  ]);
}

function humerus(): BufferGeometry {
  return merge([
    ellipsoid([0.196, 1.37, -0.04], [0.023, 0.023, 0.023], [0, 0, 0], 12),
    tube(
      [
        { at: [0.206, 1.36, -0.038], r: 0.019 },
        { at: [0.21, 1.325, -0.036], r: 0.013 },
        { at: [0.218, 1.2, -0.03], r: 0.0105 },
        { at: [0.228, 1.1, -0.022], r: [0.014, 0.009] },
        { at: [0.232, 1.074, -0.018], r: [0.03, 0.011] },
      ],
      { radial: 12, perSegment: 5, capBulge: 0.3 },
    ),
  ]);
}

function radius(): BufferGeometry {
  return tube(
    [
      { at: [0.25, 1.058, -0.014], r: 0.011 },
      { at: [0.252, 1.04, -0.013], r: 0.007 },
      { at: [0.262, 0.95, -0.008], r: 0.007 },
      { at: [0.278, 0.85, -0.003], r: [0.012, 0.008] },
      { at: [0.282, 0.822, -0.002], r: [0.016, 0.01] },
    ],
    { radial: 10, perSegment: 4, capBulge: 0.2 },
  );
}

function ulna(): BufferGeometry {
  return tube(
    [
      { at: [0.224, 1.088, -0.04], r: 0.011 },
      { at: [0.226, 1.06, -0.032], r: [0.012, 0.013] },
      { at: [0.23, 1.03, -0.026], r: 0.008 },
      { at: [0.245, 0.92, -0.016], r: 0.006 },
      { at: [0.257, 0.835, -0.012], r: 0.0065 },
      { at: [0.258, 0.824, -0.012], r: 0.007 },
    ],
    { radial: 10, perSegment: 4, capBulge: 0.3 },
  );
}

// The hand has its own axes: `across` towards the thumb, `distal` towards the
// fingertips and `palmar` towards the palm (the palm faces forwards).
const WRIST: P3 = [0.27, 0.812, -0.005];
const HAND_DISTAL = unit([0.13, -1, 0.03]);
const HAND_ACROSS = unit([1, 0.13, 0]);
const HAND_PALMAR: P3 = [0, 0, 1];
const hand = (across: number, distal: number, palmar = 0): P3 =>
  add(
    WRIST,
    add(scale(HAND_ACROSS, across), add(scale(HAND_DISTAL, distal), scale(HAND_PALMAR, palmar))),
  );

const CARPALS: Readonly<Record<string, { at: P3; r: P3 }>> = {
  'scaphoid-bone': { at: hand(0.014, 0.009), r: [0.008, 0.006, 0.006] },
  'lunate-bone': { at: hand(0.001, 0.007), r: [0.0065, 0.006, 0.006] },
  'triquetrum-bone': { at: hand(-0.011, 0.009), r: [0.006, 0.006, 0.0055] },
  'pisiform-bone': { at: hand(-0.013, 0.011, 0.009), r: [0.0045, 0.0045, 0.0045] },
  'trapezium-bone': { at: hand(0.02, 0.021), r: [0.0065, 0.006, 0.006] },
  'trapezoid-bone': { at: hand(0.009, 0.022), r: [0.005, 0.0055, 0.0055] },
  'capitate-bone': { at: hand(-0.001, 0.022), r: [0.0055, 0.008, 0.006] },
  'hamate-bone': { at: hand(-0.012, 0.022), r: [0.006, 0.007, 0.006] },
};

interface Ray {
  /** Start and end of the metacarpal or metatarsal. */
  readonly base: P3;
  readonly head: P3;
  readonly radius: number;
  /** Lengths of the phalanges, proximal first. */
  readonly phalanges: readonly number[];
  readonly phalanxRadius: number;
}

const THUMB_DIRECTION = unit(
  add(scale(HAND_ACROSS, 0.62), add(scale(HAND_DISTAL, 0.75), scale(HAND_PALMAR, 0.25))),
);
const THUMB_BASE = hand(0.024, 0.027, 0.004);

const HAND_RAYS: readonly Ray[] = [
  {
    base: THUMB_BASE,
    head: add(THUMB_BASE, scale(THUMB_DIRECTION, 0.044)),
    radius: 0.0052,
    phalanges: [0.03, 0.022],
    phalanxRadius: 0.0048,
  },
  {
    base: hand(0.011, 0.031),
    head: hand(0.017, 0.097),
    radius: 0.0042,
    phalanges: [0.04, 0.023, 0.016],
    phalanxRadius: 0.0042,
  },
  {
    base: hand(0, 0.031),
    head: hand(0.002, 0.094),
    radius: 0.0042,
    phalanges: [0.044, 0.027, 0.018],
    phalanxRadius: 0.0042,
  },
  {
    base: hand(-0.01, 0.031),
    head: hand(-0.012, 0.087),
    radius: 0.004,
    phalanges: [0.041, 0.026, 0.017],
    phalanxRadius: 0.004,
  },
  {
    base: hand(-0.019, 0.031),
    head: hand(-0.025, 0.083),
    radius: 0.004,
    phalanges: [0.032, 0.018, 0.015],
    phalanxRadius: 0.0036,
  },
];

const FOOT_RAYS: readonly Ray[] = [
  {
    base: [0.046, 0.037, 0.078],
    head: [0.041, 0.016, 0.142],
    radius: 0.0075,
    phalanges: [0.028, 0.022],
    phalanxRadius: 0.007,
  },
  {
    base: [0.062, 0.041, 0.074],
    head: [0.06, 0.014, 0.148],
    radius: 0.005,
    phalanges: [0.024, 0.012, 0.009],
    phalanxRadius: 0.0042,
  },
  {
    base: [0.076, 0.037, 0.078],
    head: [0.076, 0.013, 0.143],
    radius: 0.0048,
    phalanges: [0.022, 0.011, 0.009],
    phalanxRadius: 0.004,
  },
  {
    base: [0.09, 0.03, 0.056],
    head: [0.091, 0.012, 0.134],
    radius: 0.0048,
    phalanges: [0.02, 0.009, 0.008],
    phalanxRadius: 0.0038,
  },
  {
    base: [0.103, 0.024, 0.052],
    head: [0.106, 0.011, 0.122],
    radius: 0.005,
    phalanges: [0.018, 0.008, 0.008],
    phalanxRadius: 0.0036,
  },
];

/** The long bone of a ray: thicker at both ends than in the shaft. */
function rayBone(ray: Ray, up: P3): BufferGeometry {
  const middle = scale(add(ray.base, ray.head), 0.5);
  return tube(
    [
      { at: ray.base, r: ray.radius * 1.35 },
      { at: middle, r: ray.radius },
      { at: ray.head, r: ray.radius * 1.35 },
    ],
    { radial: 8, perSegment: 2, up, capBulge: 0.6 },
  );
}

const JOINT_GAP = 0.003;

/** Phalanx number `index` (0 = proximal) of a ray. `flatten` keeps toes on the ground. */
function phalanx(ray: Ray, index: number, up: P3, flatten: boolean): BufferGeometry | undefined {
  const length = ray.phalanges[index];
  if (length === undefined) return undefined;
  let direction = unit(sub(ray.head, ray.base));
  if (flatten) direction = unit([direction[0], -0.08, direction[2]]);
  let start = add(ray.head, scale(direction, JOINT_GAP + ray.radius * 0.6));
  for (let i = 0; i < index; i += 1)
    start = add(start, scale(direction, pick(ray.phalanges, i) + JOINT_GAP));
  const end = add(start, scale(direction, length));
  const taper = 1 - index * 0.12;
  return tube(
    [
      { at: start, r: ray.phalanxRadius * taper * 1.2 },
      { at: scale(add(start, end), 0.5), r: ray.phalanxRadius * taper * 0.9 },
      { at: end, r: ray.phalanxRadius * taper },
    ],
    { radial: 7, perSegment: 2, up, capBulge: 0.7 },
  );
}

const FINGER_INDEX: Readonly<Record<string, number>> = {
  thumb: 0,
  'index-finger': 1,
  'middle-finger': 2,
  'ring-finger': 3,
  'little-finger': 4,
};
const TOE_INDEX: Readonly<Record<string, number>> = {
  'great-toe': 0,
  'second-toe': 1,
  'third-toe': 2,
  'fourth-toe': 3,
  'little-toe': 4,
};
const PHALANX_ROW: Readonly<Record<string, number>> = { proximal: 0, middle: 1, distal: 2 };

function digitPhalanx(row: string, digit: string): BufferGeometry | undefined {
  const finger = FINGER_INDEX[digit];
  const toe = TOE_INDEX[digit];
  const rays = finger !== undefined ? HAND_RAYS : FOOT_RAYS;
  const ray = rays[finger ?? toe ?? -1];
  let index = PHALANX_ROW[row];
  if (!ray || index === undefined) return undefined;
  // The thumb and the great toe have no middle phalanx: their distal one is the second.
  if (ray.phalanges.length === 2 && row === 'distal') index = 1;
  return phalanx(ray, index, finger !== undefined ? [0, 0, 1] : UP_Y, finger === undefined);
}

// ---------------------------------------------------------------------------
// Lower limb
// ---------------------------------------------------------------------------

function ilium(): BufferGeometry {
  // A fan that widens from the hip joint up to the crest. Its broad side runs
  // from the front outer corner to the back inner corner, where it meets the sacrum.
  return tube(
    [
      { at: [0.09, 0.914, -0.008], r: [0.024, 0.018] },
      { at: [0.09, 0.955, -0.016], r: [0.036, 0.013] },
      { at: [0.088, 1.0, -0.021], r: [0.066, 0.0085] },
      { at: [0.088, 1.038, -0.02], r: [0.074, 0.007] },
      { at: [0.088, 1.056, -0.019], r: [0.058, 0.006] },
    ],
    { radial: 14, perSegment: 4, up: [0.86, 0, -0.51], capBulge: 0.4 },
  );
}

function ischium(): BufferGeometry {
  return tube(
    [
      { at: [0.086, 0.888, -0.02], r: 0.019 },
      { at: [0.072, 0.848, -0.04], r: 0.018 },
      { at: [0.062, 0.817, -0.046], r: 0.02 },
      { at: [0.046, 0.824, -0.014], r: 0.0095 },
      { at: [0.036, 0.832, 0.006], r: 0.008 },
    ],
    { radial: 10, perSegment: 3, up: [1, 0, 0] },
  );
}

function pubis(): BufferGeometry {
  return tube(
    [
      { at: [0.078, 0.896, 0.012], r: 0.0135 },
      { at: [0.042, 0.883, 0.036], r: 0.0095 },
      { at: [0.011, 0.868, 0.045], r: [0.0095, 0.017] },
      { at: [0.016, 0.85, 0.035], r: 0.0095 },
      { at: [0.031, 0.837, 0.015], r: 0.0075 },
    ],
    { radial: 10, perSegment: 3, up: UP_Y },
  );
}

function femur(): BufferGeometry {
  return merge([
    ellipsoid([0.088, 0.9, -0.005], [0.023, 0.023, 0.023], [0, 0, 0], 12),
    // The neck runs outwards and downwards from the head to the shaft.
    tube(
      [
        { at: [0.098, 0.896, -0.005], r: 0.0155 },
        { at: [0.12, 0.88, -0.008], r: 0.013 },
        { at: [0.14, 0.862, -0.011], r: 0.016 },
      ],
      { radial: 10, perSegment: 2, up: UP_Y },
    ),
    // Greater trochanter, shaft and condyles.
    tube(
      [
        { at: [0.153, 0.9, -0.014], r: 0.0125 },
        { at: [0.148, 0.866, -0.012], r: 0.0195 },
        { at: [0.139, 0.81, -0.004], r: 0.0155 },
        { at: [0.12, 0.69, 0.008], r: 0.0135 },
        { at: [0.09, 0.54, 0.008], r: [0.02, 0.016] },
        { at: [0.08, 0.502, 0], r: [0.04, 0.03] },
        { at: [0.08, 0.489, -0.002], r: [0.036, 0.028] },
      ],
      { radial: 12, perSegment: 5, capBulge: 0.15 },
    ),
  ]);
}

function tibia(): BufferGeometry {
  return merge([
    tube(
      [
        { at: [0.078, 0.48, 0], r: [0.038, 0.027] },
        { at: [0.078, 0.45, 0.004], r: [0.024, 0.02] },
        { at: [0.076, 0.3, 0.008], r: 0.013 },
        { at: [0.073, 0.11, 0.002], r: 0.0135 },
        { at: [0.071, 0.08, 0], r: [0.021, 0.017] },
      ],
      { radial: 12, perSegment: 5, capBulge: 0.1 },
    ),
    // Medial malleolus.
    ellipsoid([0.053, 0.07, 0], [0.008, 0.014, 0.011]),
  ]);
}

function fibula(): BufferGeometry {
  return tube(
    [
      { at: [0.117, 0.462, -0.018], r: 0.011 },
      { at: [0.114, 0.4, -0.016], r: 0.0065 },
      { at: [0.108, 0.12, -0.01], r: 0.0065 },
      { at: [0.1, 0.064, -0.006], r: 0.0105 },
      { at: [0.099, 0.05, -0.006], r: 0.007 },
    ],
    { radial: 8, perSegment: 4 },
  );
}

const TARSALS: Readonly<Record<string, { at: P3; r: P3 }>> = {
  talus: { at: [0.072, 0.057, 0.004], r: [0.019, 0.016, 0.026] },
  calcaneus: { at: [0.075, 0.03, -0.03], r: [0.016, 0.021, 0.042] },
  'navicular-bone': { at: [0.062, 0.05, 0.042], r: [0.016, 0.012, 0.009] },
  'cuboid-bone': { at: [0.094, 0.032, 0.036], r: [0.012, 0.012, 0.016] },
  'medial-cuneiform-bone': { at: [0.048, 0.04, 0.064], r: [0.008, 0.012, 0.012] },
  'intermediate-cuneiform-bone': { at: [0.063, 0.045, 0.062], r: [0.007, 0.009, 0.01] },
  'lateral-cuneiform-bone': { at: [0.077, 0.041, 0.064], r: [0.007, 0.009, 0.012] },
};

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

const SIMPLE: Readonly<Record<string, () => BufferGeometry>> = {
  'bone.frontal-bone': () => vault('frontal'),
  'bone.occipital-bone': () => vault('occipital'),
  'bone.parietal-bone': () => vault('parietal.left'),
  'bone.temporal-bone': () => vault('temporal.left'),
  'bone.sphenoid-bone': sphenoid,
  'bone.ethmoid-bone': () => ellipsoid([0, 1.603, 0.05], [0.012, 0.012, 0.016]),
  'bone.vomer': () => ellipsoid([0, 1.572, 0.035], [0.0015, 0.013, 0.016]),
  'bone.maxilla': maxilla,
  'bone.zygomatic-bone': zygomatic,
  'bone.nasal-bone': () => ellipsoid([0.005, 1.6, 0.082], [0.0045, 0.011, 0.004], [0.4, 0, 0], 6),
  'bone.lacrimal-bone': () => ellipsoid([0.016, 1.602, 0.062], [0.003, 0.006, 0.004], [0, 0, 0], 6),
  'bone.inferior-nasal-concha': () =>
    ellipsoid([0.011, 1.574, 0.052], [0.0035, 0.004, 0.014], [0, 0, 0], 6),
  'bone.palatine-bone': () =>
    merge([
      ellipsoid([0.009, 1.556, 0.012], [0.009, 0.004, 0.008], [0, 0, 0], 6),
      ellipsoid([0.014, 1.572, 0.012], [0.002, 0.014, 0.006], [0, 0, 0], 6),
    ]),
  'bone.mandible': mandible,
  'bone.hyoid-bone': hyoid,
  'bone.malleus': () => ellipsoid([0.047, 1.598, -0.014], [0.0015, 0.004, 0.0015], [0, 0, 0], 6),
  'bone.incus': () => ellipsoid([0.0445, 1.599, -0.017], [0.002, 0.003, 0.002], [0, 0, 0], 6),
  'bone.stapes': () => ellipsoid([0.042, 1.597, -0.018], [0.0017, 0.0012, 0.0012], [0, 0, 0], 6),
  'bone.atlas': atlas,
  'bone.axis': axis,
  'bone.sacrum': sacrum,
  'bone.coccyx': coccyx,
  'bone.sternum': sternum,
  'bone.clavicle': clavicle,
  'bone.scapula': scapula,
  'bone.humerus': humerus,
  'bone.radius': radius,
  'bone.ulna': ulna,
  'bone.ilium': ilium,
  'bone.ischium': ischium,
  'bone.pubis': pubis,
  'bone.femur': femur,
  'bone.patella': () => ellipsoid([0.08, 0.502, 0.043], [0.02, 0.021, 0.009]),
  'bone.tibia': tibia,
  'bone.fibula': fibula,
};

/**
 * Shape of a bone, tooth or cartilage, given its mesh name without the side
 * suffix (`bone.femur`, `tooth.maxillary-canine`). Returns undefined for a
 * name the placeholder set does not know.
 */
export function placeholderShape(baseId: string): BufferGeometry | undefined {
  const simple = SIMPLE[baseId];
  if (simple) return simple();

  const numbered =
    /^bone\.(cervical-vertebra|thoracic-vertebra|lumbar-vertebra|rib|metacarpal|metatarsal)-(\d+)$/.exec(
      baseId,
    );
  if (numbered) {
    const n = Number(numbered[2]);
    switch (numbered[1]) {
      case 'cervical-vertebra':
        return n >= 3 && n <= 7 ? vertebra(cervical(n)) : undefined;
      case 'thoracic-vertebra':
        return n >= 1 && n <= 12 ? vertebra(thoracic(n)) : undefined;
      case 'lumbar-vertebra':
        return n >= 1 && n <= 5 ? vertebra(lumbar(n)) : undefined;
      case 'rib':
        return n >= 1 && n <= 12 ? rib(n) : undefined;
      case 'metacarpal': {
        const ray = HAND_RAYS[n - 1];
        return ray ? rayBone(ray, [0, 0, 1]) : undefined;
      }
      case 'metatarsal': {
        const ray = FOOT_RAYS[n - 1];
        return ray ? rayBone(ray, UP_Y) : undefined;
      }
      default:
        return undefined;
    }
  }

  const costal = /^cartilage\.costal-cartilage-(\d+)$/.exec(baseId);
  if (costal) {
    const n = Number(costal[1]);
    return n >= 1 && n <= 10 ? costalCartilage(n) : undefined;
  }

  const digit = /^bone\.(proximal|middle|distal)-phalanx-of-(.+)$/.exec(baseId);
  if (digit?.[1] && digit[2]) return digitPhalanx(digit[1], digit[2]);

  const dental = /^tooth\.(maxillary|mandibular)-(.+)$/.exec(baseId);
  if (dental?.[2]) return tooth(dental[1] === 'maxillary' ? 'maxillary' : 'mandibular', dental[2]);

  const small = baseId.startsWith('bone.') ? baseId.slice('bone.'.length) : '';
  const block = CARPALS[small] ?? TARSALS[small];
  if (block) return ellipsoid(block.at, block.r, [0, 0, 0], 8);

  return undefined;
}

/** Frees the cached skull patches. Call when the placeholder set is no longer needed. */
export function disposePlaceholderCache(): void {
  if (!vaultCache) return;
  for (const patch of vaultCache.values()) patch.dispose();
  vaultCache = undefined;
}
