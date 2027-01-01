import { type TriMesh, vertexCount } from './mesh';

/**
 * Closes a break in the course of a vessel. The data set ends some large
 * vessels before the next one begins: the common carotid artery stops in the
 * middle of the neck. A tube is laid from the end of one to the beginning of
 * the other, in the direction in which each of them runs. It is computed, not
 * part of the data set, and named as such in the licence note and in
 * docs/MODEL_PIPELINE.md.
 */
export const BRIDGES: readonly {
  /** The structure the tube is made part of. */
  readonly into: string;
  readonly from: string;
  readonly to: string;
  /** The tube ends in the wall of `to`, as a branch does, and not at its end. */
  readonly branch?: boolean;
}[] = [
  {
    into: 'artery.common-carotid-artery',
    from: 'artery.common-carotid-artery',
    to: 'artery.internal-carotid-artery',
  },
  {
    into: 'artery.anterior-tibial-artery',
    from: 'artery.anterior-tibial-artery',
    to: 'artery.dorsalis-pedis-artery',
  },
  {
    into: 'artery.vertebral-artery',
    from: 'artery.vertebral-artery',
    to: 'artery.subclavian-artery',
    branch: true,
  },
];

type Vec = [number, number, number];
const SIDES = 14;
/** What counts as the end of a vessel, and what as the piece before it (metres). */
const END = 0.004;
const BEFORE = 0.016;

const at = (mesh: TriMesh, v: number): Vec => [
  mesh.positions[v * 3] ?? 0,
  mesh.positions[v * 3 + 1] ?? 0,
  mesh.positions[v * 3 + 2] ?? 0,
];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const length = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => {
  const size = length(a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

interface End {
  readonly middle: Vec;
  /** Away from the vessel. */
  readonly out: Vec;
  readonly radius: number;
}

/** The end of a vessel that lies nearest to a point. */
function endOf(mesh: TriMesh, near: Vec): End {
  const points = Array.from({ length: vertexCount(mesh) }, (_, v) => at(mesh, v));
  let tip: Vec = [0, 0, 0];
  let best = Infinity;
  for (const p of points) {
    const distance = length(minus(p, near));
    if (distance < best) {
      best = distance;
      tip = p;
    }
  }
  const mean = (from: number, to: number): Vec => {
    const sum: Vec = [0, 0, 0];
    let n = 0;
    for (const p of points) {
      const distance = length(minus(p, tip));
      if (distance < from || distance > to) continue;
      for (const k of [0, 1, 2] as const) sum[k] += p[k];
      n += 1;
    }
    if (n === 0) throw new Error('A vessel ends in nothing');
    return [sum[0] / n, sum[1] / n, sum[2] / n];
  };
  // The tip lies on the rim; the wall around it is a vessel's width across.
  let middle = mean(0, END);
  const before = mean(END * 2, BEFORE);
  const out = unit(minus(middle, before));
  // The middle of the whole rim: what lies within a slice at the tip.
  const slice = points.filter((p) => {
    const d = minus(p, tip);
    const along = d[0] * out[0] + d[1] * out[1] + d[2] * out[2];
    return Math.abs(along) < 0.002 && length(d) < 0.02;
  });
  if (slice.length > 5) {
    middle = [0, 1, 2].map(
      (k) => slice.reduce((sum, p) => sum + (p[k] ?? 0), 0) / slice.length,
    ) as Vec;
  }
  // The cap that closes the end has vertices too, nearer to the middle than the wall is.
  const spread = slice.map((p) => length(minus(p, middle))).sort((x, y) => x - y);
  const radius = spread[Math.floor(spread.length * 0.8)] ?? 0;
  return { middle, out, radius };
}

const middleOf = (mesh: TriMesh): Vec => {
  const sum: Vec = [0, 0, 0];
  const n = vertexCount(mesh);
  for (let v = 0; v < n; v += 1) for (const k of [0, 1, 2] as const) sum[k] += at(mesh, v)[k];
  return [sum[0] / n, sum[1] / n, sum[2] / n];
};

/** The place in the wall of a vessel that lies nearest to the end of a branch. */
function wallOf(mesh: TriMesh, end: End): End {
  let middle: Vec = [0, 0, 0];
  let best = Infinity;
  for (let v = 0; v < vertexCount(mesh); v += 1) {
    const p = at(mesh, v);
    const distance = length(minus(p, end.middle));
    if (distance < best) {
      best = distance;
      middle = p;
    }
  }
  return { middle, out: unit(minus(end.middle, middle)), radius: end.radius };
}

export function bridge(from: TriMesh, to: TriMesh, branch = false): TriMesh {
  const a = endOf(from, middleOf(to));
  const b = branch ? wallOf(to, a) : endOf(to, a.middle);
  const gap = length(minus(b.middle, a.middle));
  const steps = Math.max(4, Math.ceil(gap / 0.0015));
  const positions: number[] = [];
  const indices: number[] = [];
  let side: Vec = unit(cross(a.out, [0.31, 0.17, 0.94]));
  for (let i = 0; i <= steps; i += 1) {
    // A little into both, so that no seam is left open.
    const t = i / steps;
    const h1 = 2 * t ** 3 - 3 * t ** 2 + 1;
    const h2 = t ** 3 - 2 * t ** 2 + t;
    const h3 = -2 * t ** 3 + 3 * t ** 2;
    const h4 = t ** 3 - t ** 2;
    const d1 = 6 * t ** 2 - 6 * t;
    const d2 = 3 * t ** 2 - 4 * t + 1;
    const d4 = 3 * t ** 2 - 2 * t;
    const point = [0, 1, 2].map(
      (k) =>
        h1 * (a.middle[k] ?? 0) +
        h2 * gap * (a.out[k] ?? 0) +
        h3 * (b.middle[k] ?? 0) -
        h4 * gap * (b.out[k] ?? 0),
    ) as Vec;
    const along = unit(
      [0, 1, 2].map(
        (k) =>
          d1 * ((a.middle[k] ?? 0) - (b.middle[k] ?? 0)) +
          d2 * gap * (a.out[k] ?? 0) -
          d4 * gap * (b.out[k] ?? 0),
      ) as Vec,
    );
    const up = unit(cross(along, side));
    side = unit(cross(up, along));
    const radius = a.radius + (b.radius - a.radius) * (3 * t ** 2 - 2 * t ** 3);
    for (let s = 0; s < SIDES; s += 1) {
      const angle = (s / SIDES) * Math.PI * 2;
      for (const k of [0, 1, 2] as const) {
        positions.push(point[k] + radius * (Math.cos(angle) * side[k] + Math.sin(angle) * up[k]));
      }
      if (i === 0) continue;
      const here = i * SIDES + s;
      const next = i * SIDES + ((s + 1) % SIDES);
      indices.push(here - SIDES, next - SIDES, here, next - SIDES, next, here);
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
