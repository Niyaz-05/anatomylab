import type { Vec3Tuple } from '../types';

/**
 * Places on a mesh, said in words a content file can hold and worked out on
 * the geometry the view has. A bone of our model is one mesh; the data set
 * does not divide it into its parts, its surfaces and its landmarks. So each
 * such place is described by a rule (a ball round a point, the side of a
 * plane, what lies close to a neighbour), and the rule is applied to the
 * vertices of the mesh as it is drawn. Every place found this way is computed
 * and approximate, like the joint surfaces of the model (D-29).
 *
 * A rule gives every vertex a number: positive inside the place, negative
 * outside, and zero on its edge. Between vertices the number runs evenly, so
 * the edge of a place can cut through triangles (see paint.ts) instead of
 * following their sides.
 */

/**
 * A point in the box of the mesh: across, up and forward, each from 0 to 1.
 * "Across" runs from the midline of the body outwards for a mesh of one side,
 * so that one description fits the left bone and the right one; for a mesh of
 * the midline it runs from the body's right to its left.
 */
export type BoxPoint = readonly [number, number, number];

export type PaintArea =
  /** A box, by two opposite corners. */
  | { readonly type: 'box'; readonly min: BoxPoint; readonly max: BoxPoint }
  /** Everything within `radius` metres of a point. */
  | { readonly type: 'ball'; readonly centre: BoxPoint; readonly radius: number }
  /** Everything within `radius` metres of the line between two points. */
  | {
      readonly type: 'tube';
      readonly from: BoxPoint;
      readonly to: BoxPoint;
      readonly radius: number;
    }
  /** The side of the plane through `point` that `toward` points to (across, up, forward). */
  | { readonly type: 'side'; readonly point: BoxPoint; readonly toward: Vec3Tuple }
  /**
   * Where the surface faces a direction (across, up, forward). `least` is the
   * cosine it has to reach: 0 takes the whole half that faces there.
   */
  | { readonly type: 'facing'; readonly toward: Vec3Tuple; readonly least?: number }
  /**
   * Where the surface faces away from the middle of other meshes, or towards
   * it: the outer and the inner side of a bone of the skull, seen from the
   * middle of the braincase.
   */
  | { readonly type: 'facingFrom'; readonly meshIds: readonly string[]; readonly inward?: boolean }
  /** Everything within `within` metres of other meshes. */
  | { readonly type: 'near'; readonly meshIds: readonly string[]; readonly within: number }
  /**
   * Everything within `radius` metres of any of the points (x, y, z one after
   * the other, in metres of the model): a place that was measured, such as the
   * attachment of a muscle (D-96).
   */
  | { readonly type: 'dabs'; readonly points: readonly number[]; readonly radius: number }
  /** Inside every one of the areas. */
  | { readonly type: 'all'; readonly of: readonly PaintArea[] }
  /** Inside at least one of the areas. */
  | { readonly type: 'any'; readonly of: readonly PaintArea[] }
  | { readonly type: 'not'; readonly of: PaintArea }
  /** Everywhere: for the last part of a bone, which is what the others leave. */
  | { readonly type: 'rest' };

export interface AreaFrame {
  /** The box round the mesh, in metres. */
  readonly min: Vec3Tuple;
  readonly max: Vec3Tuple;
  /** True for a mesh of the right side of the body: "across" then counts from its greatest x downwards. */
  readonly mirrored: boolean;
}

/** The mesh a rule is applied to, as plain numbers. */
export interface AreaSubject {
  /** x, y, z of every vertex, in metres. */
  readonly positions: ArrayLike<number>;
  /** The unit normal of every vertex. */
  readonly normals: ArrayLike<number>;
  readonly frame: AreaFrame;
  /** The vertices of another mesh (x, y, z each), for places that lie near it. */
  readonly others: (meshId: string) => ArrayLike<number> | undefined;
  /** The middle of the box round some meshes. */
  readonly centreOf: (meshIds: readonly string[]) => Vec3Tuple | undefined;
}

/** A point of the box as a point of the model. */
export function toModel(point: BoxPoint, frame: AreaFrame): Vec3Tuple {
  const { min, max } = frame;
  const across = point[0] * (max[0] - min[0]);
  return [
    frame.mirrored ? max[0] - across : min[0] + across,
    min[1] + point[1] * (max[1] - min[1]),
    min[2] + point[2] * (max[2] - min[2]),
  ];
}

/** A point of the model as a point of the box: the inverse of `toModel`. */
export function toBox(point: Vec3Tuple, frame: AreaFrame): BoxPoint {
  const { min, max } = frame;
  const share = (axis: 0 | 1 | 2): number =>
    (point[axis] - min[axis]) / Math.max(max[axis] - min[axis], 1e-9);
  const across = share(0);
  return [frame.mirrored ? 1 - across : across, share(1), share(2)];
}

/** A direction given as across, up, forward, as a unit direction of the model. */
export function toModelDirection(direction: Vec3Tuple, frame: AreaFrame): Vec3Tuple {
  const x = frame.mirrored ? -direction[0] : direction[0];
  const length = Math.hypot(x, direction[1], direction[2]) || 1;
  return [x / length, direction[1] / length, direction[2] / length];
}

/**
 * Finds, for every point of one mesh, how far the nearest vertex of other
 * meshes is, up to a limit. The vertices are sorted into cells as wide as the
 * limit, so only the cells round a point have to be searched.
 */
export class NearestVertex {
  private readonly cells = new Map<number, number[]>();
  private readonly points: number[] = [];
  private readonly cell: number;

  constructor(vertexLists: readonly ArrayLike<number>[], limit: number) {
    this.cell = limit;
    for (const list of vertexLists) {
      for (let i = 0; i + 2 < list.length; i += 3) {
        const x = list[i] ?? 0;
        const y = list[i + 1] ?? 0;
        const z = list[i + 2] ?? 0;
        const at = this.points.length;
        this.points.push(x, y, z);
        const key = this.keyOf(Math.floor(x / limit), Math.floor(y / limit), Math.floor(z / limit));
        const cell = this.cells.get(key);
        if (cell) cell.push(at);
        else this.cells.set(key, [at]);
      }
    }
  }

  private keyOf(i: number, j: number, k: number): number {
    // Cells of a body two metres tall at a few millimetres each stay far below 2048 a side.
    return ((i + 1024) * 2048 + (j + 1024)) * 2048 + (k + 1024);
  }

  /** The distance to the nearest vertex, or the limit when none is that near. */
  distance(x: number, y: number, z: number): number {
    const { cell } = this;
    const i = Math.floor(x / cell);
    const j = Math.floor(y / cell);
    const k = Math.floor(z / cell);
    let best = cell * cell;
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let dk = -1; dk <= 1; dk += 1) {
          const list = this.cells.get(this.keyOf(i + di, j + dj, k + dk));
          if (!list) continue;
          for (const at of list) {
            const dx = (this.points[at] ?? 0) - x;
            const dy = (this.points[at + 1] ?? 0) - y;
            const dz = (this.points[at + 2] ?? 0) - z;
            const squared = dx * dx + dy * dy + dz * dz;
            if (squared < best) best = squared;
          }
        }
      }
    }
    return Math.sqrt(best);
  }
}

/**
 * Most rules count in metres. A rule about a direction counts in cosines,
 * which are a hundred times larger: joined with a rule in metres (`all`,
 * `any`) it would drown it, and the edge between the two would follow the
 * triangles. So a whole cosine is worth this many metres.
 */
const COSINE_METRES = 0.01;

/** The number of every vertex for one rule: positive inside the place it describes. */
export function fieldOf(area: PaintArea, subject: AreaSubject): Float32Array {
  const { positions, normals, frame } = subject;
  const count = Math.floor(positions.length / 3);
  const field = new Float32Array(count);
  const px = (i: number): number => positions[i * 3] ?? 0;
  const py = (i: number): number => positions[i * 3 + 1] ?? 0;
  const pz = (i: number): number => positions[i * 3 + 2] ?? 0;

  switch (area.type) {
    case 'rest':
      field.fill(1);
      return field;
    case 'box': {
      const a = toModel(area.min, frame);
      const b = toModel(area.max, frame);
      const low = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])] as const;
      const high = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])] as const;
      for (let i = 0; i < count; i += 1) {
        field[i] = Math.min(
          px(i) - low[0],
          high[0] - px(i),
          py(i) - low[1],
          high[1] - py(i),
          pz(i) - low[2],
          high[2] - pz(i),
        );
      }
      return field;
    }
    case 'ball': {
      const c = toModel(area.centre, frame);
      for (let i = 0; i < count; i += 1) {
        field[i] = area.radius - Math.hypot(px(i) - c[0], py(i) - c[1], pz(i) - c[2]);
      }
      return field;
    }
    case 'tube': {
      const a = toModel(area.from, frame);
      const b = toModel(area.to, frame);
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const squared = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
      for (let i = 0; i < count; i += 1) {
        const ap = [px(i) - a[0], py(i) - a[1], pz(i) - a[2]] as const;
        const t = Math.min(
          1,
          Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / squared),
        );
        field[i] =
          area.radius - Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
      }
      return field;
    }
    case 'side': {
      const q = toModel(area.point, frame);
      const n = toModelDirection(area.toward, frame);
      for (let i = 0; i < count; i += 1) {
        field[i] = (px(i) - q[0]) * n[0] + (py(i) - q[1]) * n[1] + (pz(i) - q[2]) * n[2];
      }
      return field;
    }
    case 'facing': {
      const n = toModelDirection(area.toward, frame);
      const least = area.least ?? 0;
      for (let i = 0; i < count; i += 1) {
        field[i] =
          COSINE_METRES *
          ((normals[i * 3] ?? 0) * n[0] +
            (normals[i * 3 + 1] ?? 0) * n[1] +
            (normals[i * 3 + 2] ?? 0) * n[2] -
            least);
      }
      return field;
    }
    case 'facingFrom': {
      const origin = subject.centreOf(area.meshIds);
      // Without the meshes to look from, nothing can be said to face away from them.
      if (!origin) {
        field.fill(-1);
        return field;
      }
      const sign = area.inward ? -1 : 1;
      for (let i = 0; i < count; i += 1) {
        const out = [px(i) - origin[0], py(i) - origin[1], pz(i) - origin[2]] as const;
        const length = Math.hypot(out[0], out[1], out[2]) || 1;
        field[i] =
          (COSINE_METRES *
            sign *
            ((normals[i * 3] ?? 0) * out[0] +
              (normals[i * 3 + 1] ?? 0) * out[1] +
              (normals[i * 3 + 2] ?? 0) * out[2])) /
          length;
      }
      return field;
    }
    case 'near': {
      const lists = area.meshIds
        .map((meshId) => subject.others(meshId))
        .filter((list): list is ArrayLike<number> => list !== undefined);
      // The distance is followed to twice the limit, so that the number still
      // runs evenly across the edge of the place.
      const nearest = new NearestVertex(lists, area.within * 2);
      for (let i = 0; i < count; i += 1) {
        field[i] = area.within - nearest.distance(px(i), py(i), pz(i));
      }
      return field;
    }
    case 'dabs': {
      const nearest = new NearestVertex([area.points], area.radius * 2);
      for (let i = 0; i < count; i += 1) {
        field[i] = area.radius - nearest.distance(px(i), py(i), pz(i));
      }
      return field;
    }
    case 'not': {
      const inner = fieldOf(area.of, subject);
      for (let i = 0; i < count; i += 1) field[i] = -(inner[i] ?? 0);
      return field;
    }
    case 'all':
    case 'any': {
      const pick = area.type === 'all' ? Math.min : Math.max;
      const parts = area.of.map((part) => fieldOf(part, subject));
      const [first, ...rest] = parts;
      if (!first) return field;
      field.set(first);
      for (const part of rest) {
        for (let i = 0; i < count; i += 1) field[i] = pick(field[i] ?? 0, part[i] ?? 0);
      }
      return field;
    }
  }
}
