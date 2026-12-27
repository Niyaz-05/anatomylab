import type { Vec3Tuple } from './types';

/**
 * The Cut tool (F-35, D-74): what a line drawn on the picture takes away from
 * the model. A line on the picture is a plane in space, the one that holds the
 * eye and the line; a loop is a tube of any outline that runs from the eye
 * through everything. So a cut is described by numbers that do not depend on
 * the picture any more, and it stays where it is when the view turns.
 *
 * This file knows nothing of three.js or of a page: it works on plain numbers.
 */

/** A plane as x, y and z of its direction and its distance: positive on the side the direction points to. */
export type CutPlane = readonly [number, number, number, number];

/** A piece of space that is taken away from a mesh. */
export type CutRegion =
  /** Everything on the positive side of every plane: one plane is a half of space, two are what lies between. */
  | { readonly type: 'planes'; readonly planes: readonly CutPlane[] }
  /** Everything the eye sees inside an outline. */
  | {
      readonly type: 'loop';
      readonly eye: Vec3Tuple;
      readonly right: Vec3Tuple;
      readonly up: Vec3Tuple;
      readonly forward: Vec3Tuple;
      /** The outline as slopes: how far to the right and up for one step forward. */
      readonly outline: readonly (readonly [number, number])[];
    };

/** A piece of space together with the meshes it is taken away from; others are left whole. */
export interface CutShape {
  readonly region: CutRegion;
  readonly meshIds: readonly string[];
}

const dot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The plane that holds the eye and two directions from it. Null when the two
 * directions are one: a line without a length cuts nothing.
 */
export function planeThrough(eye: Vec3Tuple, a: Vec3Tuple, b: Vec3Tuple): CutPlane | null {
  const across = cross(a, b);
  const length = Math.hypot(...across);
  if (length < 1e-9) return null;
  const n: Vec3Tuple = [across[0] / length, across[1] / length, across[2] / length];
  return [n[0], n[1], n[2], -dot(n, eye)];
}

export const flipped = (plane: CutPlane): CutPlane => [-plane[0], -plane[1], -plane[2], -plane[3]];

/** How far a point lies on the positive side of a plane, in metres. */
export const distanceTo = (plane: CutPlane, x: number, y: number, z: number): number =>
  plane[0] * x + plane[1] * y + plane[2] * z + plane[3];

/**
 * How far a place lies inside an outline: positive inside, negative outside,
 * the distance to the nearest side of it either way.
 */
export function insideOutline(
  outline: readonly (readonly [number, number])[],
  x: number,
  y: number,
): number {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
    const a = outline[i];
    const b = outline[j];
    if (!a || !b) continue;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const span = dx * dx + dy * dy;
    const t = span > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / span)) : 0;
    const gap = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    if (gap < nearest) nearest = gap;
  }
  return inside ? nearest : -nearest;
}

/** The number of every vertex for one region: positive inside what is taken away. */
export function cutField(region: CutRegion, positions: ArrayLike<number>): Float32Array {
  const count = Math.floor(positions.length / 3);
  const field = new Float32Array(count);
  if (region.type === 'planes') {
    for (let i = 0; i < count; i += 1) {
      let least = Infinity;
      for (const plane of region.planes) {
        const side = distanceTo(
          plane,
          positions[i * 3] ?? 0,
          positions[i * 3 + 1] ?? 0,
          positions[i * 3 + 2] ?? 0,
        );
        if (side < least) least = side;
      }
      field[i] = least === Infinity ? -1 : least;
    }
    return field;
  }
  const { eye, right, up, forward, outline } = region;
  for (let i = 0; i < count; i += 1) {
    const from: Vec3Tuple = [
      (positions[i * 3] ?? 0) - eye[0],
      (positions[i * 3 + 1] ?? 0) - eye[1],
      (positions[i * 3 + 2] ?? 0) - eye[2],
    ];
    const depth = dot(from, forward);
    // Beside or behind the eye nothing is seen, so nothing is inside the loop.
    field[i] =
      depth <= 1e-4 ? -1 : insideOutline(outline, dot(from, right) / depth, dot(from, up) / depth);
  }
  return field;
}

/**
 * Whether a line on the picture crosses a mesh. The line is given by the eye
 * and the directions to its two ends. A mesh is crossed where one of its
 * triangles passes through the plane of the line, between the two ends.
 */
export function lineCrosses(
  eye: Vec3Tuple,
  from: Vec3Tuple,
  to: Vec3Tuple,
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
): boolean {
  const plane = planeThrough(eye, from, to);
  if (!plane) return false;
  const n: Vec3Tuple = [plane[0], plane[1], plane[2]];
  // Two more planes stand on the first one, one at each end of the line.
  const atStart = cross(n, from);
  const atEnd = cross(to, n);
  const corners = index ? index.length : Math.floor(positions.length / 3);
  const side = (vertex: number): number =>
    distanceTo(
      plane,
      positions[vertex * 3] ?? 0,
      positions[vertex * 3 + 1] ?? 0,
      positions[vertex * 3 + 2] ?? 0,
    );
  const isBetween = (p: number, q: number, sp: number, sq: number): boolean => {
    if (sp > 0 === sq > 0) return false;
    const t = sp / (sp - sq);
    const at = (axis: number): number => {
      const a = positions[p * 3 + axis] ?? 0;
      return a + t * ((positions[q * 3 + axis] ?? 0) - a) - (eye[axis] ?? 0);
    };
    const place: Vec3Tuple = [at(0), at(1), at(2)];
    return dot(place, atStart) >= 0 && dot(place, atEnd) >= 0;
  };
  for (let corner = 0; corner + 2 < corners; corner += 3) {
    const a = index ? (index[corner] ?? 0) : corner;
    const b = index ? (index[corner + 1] ?? 0) : corner + 1;
    const c = index ? (index[corner + 2] ?? 0) : corner + 2;
    const sa = side(a);
    const sb = side(b);
    const sc = side(c);
    if (sa > 0 === sb > 0 && sb > 0 === sc > 0) continue;
    if (isBetween(a, b, sa, sb) || isBetween(b, c, sb, sc) || isBetween(c, a, sc, sa)) return true;
  }
  return false;
}

/**
 * Leaves out the places of a drawn line that add nothing to its shape: every
 * place that lies within `slack` of the straight line between its neighbours
 * that stay (Ramer, Douglas and Peucker).
 */
export function simplified(
  line: readonly (readonly [number, number])[],
  slack: number,
): (readonly [number, number])[] {
  if (line.length < 3) return [...line];
  const kept = new Set<number>([0, line.length - 1]);
  const spans: [number, number][] = [[0, line.length - 1]];
  while (spans.length > 0) {
    const span = spans.pop();
    if (!span) break;
    const [first, last] = span;
    const a = line[first];
    const b = line[last];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    let furthest = -1;
    let most = slack;
    for (let i = first + 1; i < last; i += 1) {
      const p = line[i];
      if (!p) continue;
      const gap =
        length > 0
          ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length
          : Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (gap > most) {
        most = gap;
        furthest = i;
      }
    }
    if (furthest < 0) continue;
    kept.add(furthest);
    spans.push([first, furthest], [furthest, last]);
  }
  return line.filter((_, i) => kept.has(i));
}
