import { ShapeUtils, Vector2 } from 'three';
import type { TriMesh } from './mesh';

/**
 * Solids drawn by us: an outline is carried along a course and closed at both
 * ends. The spinal cord is made this way.
 */
export type Vec = readonly [number, number, number];
/** A point of an outline: across (to the left of the body) and forward, in metres. */
export type Flat = readonly [number, number];

const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};

/** A smooth course through some points (natural cubic over their distances), every `step` metres. */
export function courseThrough(points: readonly Vec[], step: number): Vec[] {
  const at = (i: number): Vec => {
    const point = points[i];
    if (!point) throw new Error('A course needs two points or more');
    return point;
  };
  const n = points.length;
  const t = [0];
  for (let i = 1; i < n; i += 1) t.push((t[i - 1] ?? 0) + Math.hypot(...minus(at(i), at(i - 1))));
  const gap = (i: number): number => (t[i + 1] ?? 0) - (t[i] ?? 0);
  // The second derivatives, from the usual three-term equations.
  const bends = ([0, 1, 2] as const).map((k) => {
    const upper = [0];
    const right = [0];
    for (let i = 1; i < n - 1; i += 1) {
      const own = 2 * (gap(i - 1) + gap(i)) - gap(i - 1) * (upper[i - 1] ?? 0);
      upper.push(gap(i) / own);
      const jump = (at(i + 1)[k] - at(i)[k]) / gap(i) - (at(i)[k] - at(i - 1)[k]) / gap(i - 1);
      right.push((6 * jump - gap(i - 1) * (right[i - 1] ?? 0)) / own);
    }
    const out = new Array<number>(n).fill(0);
    for (let i = n - 2; i > 0; i -= 1)
      out[i] = (right[i] ?? 0) - (upper[i] ?? 0) * (out[i + 1] ?? 0);
    return out;
  });
  const length = t[n - 1] ?? 0;
  const steps = Math.max(1, Math.round(length / step));
  const course: Vec[] = [];
  let i = 0;
  for (let s = 0; s <= steps; s += 1) {
    const here = (s / steps) * length;
    while (i < n - 2 && here > (t[i + 1] ?? 0)) i += 1;
    const h = gap(i);
    const b = (here - (t[i] ?? 0)) / h;
    const a = 1 - b;
    course.push(
      ([0, 1, 2] as const).map(
        (k) =>
          a * at(i)[k] +
          b * at(i + 1)[k] +
          (((a ** 3 - a) * (bends[k]?.[i] ?? 0) + (b ** 3 - b) * (bends[k]?.[i + 1] ?? 0)) *
            h *
            h) /
            6,
      ) as unknown as Vec,
    );
  }
  return course;
}

/**
 * Carries an outline along a course that runs down the body. `outlineAt` gets the
 * number of the place and gives the outline there, always with the same number of
 * points, from the left of the body over the front to the right.
 */
export function loft(course: readonly Vec[], outlineAt: (i: number) => readonly Flat[]): TriMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const count = outlineAt(0).length;
  course.forEach((point, i) => {
    const along = unit(minus(course[i + 1] ?? point, course[i - 1] ?? point));
    const forward = unit(cross([-1, 0, 0], along));
    const left = unit(cross(along, forward));
    for (const [x, z] of outlineAt(i)) {
      for (const k of [0, 1, 2] as const) positions.push(point[k] - x * left[k] + z * forward[k]);
    }
    if (i === 0) return;
    for (let s = 0; s < count; s += 1) {
      const here = i * count + s;
      const next = i * count + ((s + 1) % count);
      indices.push(here - count, next - count, here, next - count, next, here);
    }
  });
  const last = course.length - 1;
  for (const [i, turned] of [
    [0, false],
    [last, true],
  ] as const) {
    const flat = outlineAt(i).map(([x, z]) => new Vector2(x, z));
    for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(flat, [])) {
      const base = i * count;
      if (turned) indices.push(base + a, base + b, base + c);
      else indices.push(base + a, base + c, base + b);
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
