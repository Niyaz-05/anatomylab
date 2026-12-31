import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Painting places on a mesh. A place is known by a number at every vertex,
 * positive inside it (see areas.ts). A triangle that the edge of a place runs
 * through is cut along that edge, where the number is zero, so the edge of a
 * painted place is a clean line and does not follow the saw-teeth of the
 * triangles. The result is a copy of the geometry whose every corner carries
 * a tint: the colour of the place it lies in, or none.
 */

/** One place to paint. */
export interface PaintLayer {
  /** The number of every vertex of the geometry: positive inside the place. */
  readonly field: Float32Array;
  /**
   * The colour of the place: red, green and blue as the renderer counts them
   * (linear), 0 to 1. Null takes the place away instead of painting it.
   */
  readonly colour: readonly [number, number, number] | null;
}

/** The three corners of a triangle as shares of themselves: the triangle before any cut. */
const WHOLE: readonly number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Grows as it is written to: the number of corners is not known before the cutting is done. */
class Column<T extends Float32Array | Uint8Array> {
  private data: T;
  private readonly make: (size: number) => T;
  length = 0;

  constructor(make: (size: number) => T, size: number) {
    this.make = make;
    this.data = make(size);
  }

  push(value: number): void {
    if (this.length === this.data.length) {
      const larger = this.make(this.data.length * 2);
      larger.set(this.data);
      this.data = larger;
    }
    this.data[this.length] = value;
    this.length += 1;
  }

  done(): T {
    return this.data.slice(0, this.length) as T;
  }
}

/**
 * Cuts a polygon inside a triangle along the line where a number that runs
 * evenly over the triangle is zero. The corners of the polygon are given as
 * shares of the three corners of the triangle; `a`, `b` and `c` are the number
 * at those three. Returns the piece where the number is positive and the rest.
 */
export function cutPolygon(
  polygon: readonly number[],
  a: number,
  b: number,
  c: number,
): { inside: number[]; outside: number[] } {
  const inside: number[] = [];
  const outside: number[] = [];
  const corners = polygon.length / 3;
  for (let i = 0; i < corners; i += 1) {
    const j = (i + 1) % corners;
    const i0 = polygon[i * 3] ?? 0;
    const i1 = polygon[i * 3 + 1] ?? 0;
    const i2 = polygon[i * 3 + 2] ?? 0;
    const j0 = polygon[j * 3] ?? 0;
    const j1 = polygon[j * 3 + 1] ?? 0;
    const j2 = polygon[j * 3 + 2] ?? 0;
    const here = i0 * a + i1 * b + i2 * c;
    const next = j0 * a + j1 * b + j2 * c;
    // A corner on the line belongs to both pieces.
    if (here >= 0) inside.push(i0, i1, i2);
    if (here <= 0) outside.push(i0, i1, i2);
    if ((here > 0 && next < 0) || (here < 0 && next > 0)) {
      const t = here / (here - next);
      const x0 = i0 + t * (j0 - i0);
      const x1 = i1 + t * (j1 - i1);
      const x2 = i2 + t * (j2 - i2);
      inside.push(x0, x1, x2);
      outside.push(x0, x1, x2);
    }
  }
  return { inside, outside };
}

/**
 * A copy of `source` with the places painted on it. Where places overlap, the
 * one named first shows. The copy has no index: every triangle has corners of
 * its own, each with the tint of the place the triangle lies in (red, green,
 * blue and how strongly it covers the colour of the material; 0 for none).
 */
export function paintGeometry(
  source: BufferGeometry,
  layers: readonly PaintLayer[],
): BufferGeometry {
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal') as BufferAttribute | undefined;
  const light = source.getAttribute('color') as BufferAttribute | undefined;
  const fibre = source.getAttribute('fibre') as BufferAttribute | undefined;
  const index = source.getIndex();
  const triangles = (index ? index.count : position.count) / 3;
  const room = Math.ceil(triangles * 3 * 1.25);

  const positions = new Column((size) => new Float32Array(size), room * 3);
  const normals = new Column((size) => new Float32Array(size), room * 3);
  const lights = new Column((size) => new Uint8Array(size), room * 4);
  const tints = new Column((size) => new Uint8Array(size), room * 4);
  const fibres = new Column((size) => new Float32Array(size), fibre ? room * 4 : 1);
  const tintOf = layers.map(({ colour }) => colour?.map((value) => Math.round(value * 255)));
  /** Where places are only taken away, the copy needs no tints. */
  const withTints = layers.length === 0 || layers.some(({ colour }) => colour !== null);
  /** One of the four light values of a vertex, from 0 to 1, however the file stores them. */
  const lightAt = (vertex: number, part: number): number => {
    if (!light || part >= light.itemSize) return 1;
    if (part === 0) return light.getX(vertex);
    if (part === 1) return light.getY(vertex);
    if (part === 2) return light.getZ(vertex);
    return light.getW(vertex);
  };

  /** Writes a polygon as a fan of triangles; `layer` -1 leaves it unpainted. */
  const emit = (
    polygon: readonly number[],
    v0: number,
    v1: number,
    v2: number,
    layer: number,
  ): void => {
    const corners = polygon.length / 3;
    const tint = tintOf[layer];
    const corner = (at: number): void => {
      const s0 = polygon[at * 3] ?? 0;
      const s1 = polygon[at * 3 + 1] ?? 0;
      const s2 = polygon[at * 3 + 2] ?? 0;
      positions.push(s0 * position.getX(v0) + s1 * position.getX(v1) + s2 * position.getX(v2));
      positions.push(s0 * position.getY(v0) + s1 * position.getY(v1) + s2 * position.getY(v2));
      positions.push(s0 * position.getZ(v0) + s1 * position.getZ(v1) + s2 * position.getZ(v2));
      if (normal) {
        normals.push(s0 * normal.getX(v0) + s1 * normal.getX(v1) + s2 * normal.getX(v2));
        normals.push(s0 * normal.getY(v0) + s1 * normal.getY(v1) + s2 * normal.getY(v2));
        normals.push(s0 * normal.getZ(v0) + s1 * normal.getZ(v1) + s2 * normal.getZ(v2));
      }
      if (light) {
        // The light values are stored as whole numbers up to 255.
        for (let part = 0; part < 4; part += 1) {
          const value = s0 * lightAt(v0, part) + s1 * lightAt(v1, part) + s2 * lightAt(v2, part);
          lights.push(Math.round(value * 255));
        }
      }
      if (fibre) {
        fibres.push(s0 * fibre.getX(v0) + s1 * fibre.getX(v1) + s2 * fibre.getX(v2));
        fibres.push(s0 * fibre.getY(v0) + s1 * fibre.getY(v1) + s2 * fibre.getY(v2));
        fibres.push(s0 * fibre.getZ(v0) + s1 * fibre.getZ(v1) + s2 * fibre.getZ(v2));
        fibres.push(s0 * fibre.getW(v0) + s1 * fibre.getW(v1) + s2 * fibre.getW(v2));
      }
      if (!withTints) return;
      tints.push(tint?.[0] ?? 0);
      tints.push(tint?.[1] ?? 0);
      tints.push(tint?.[2] ?? 0);
      tints.push(tint ? 255 : 0);
    };
    for (let i = 1; i + 1 < corners; i += 1) {
      corner(0);
      corner(i);
      corner(i + 1);
    }
  };

  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const v0 = index ? index.getX(triangle * 3) : triangle * 3;
    const v1 = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
    const v2 = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
    let rest: readonly number[] = WHOLE;
    for (let layer = 0; layer < layers.length && rest.length >= 9; layer += 1) {
      const { field, colour } = layers[layer] ?? {};
      if (!field) continue;
      const a = field[v0] ?? 0;
      const b = field[v1] ?? 0;
      const c = field[v2] ?? 0;
      // Most triangles lie wholly on one side of an edge and need no cutting.
      if (a <= 0 && b <= 0 && c <= 0) continue;
      if (a > 0 && b > 0 && c > 0) {
        if (colour) emit(rest, v0, v1, v2, layer);
        rest = [];
        break;
      }
      const { inside, outside } = cutPolygon(rest, a, b, c);
      if (colour && inside.length >= 9) emit(inside, v0, v1, v2, layer);
      rest = outside;
    }
    if (rest.length >= 9) emit(rest, v0, v1, v2, -1);
  }

  const painted = new BufferGeometry();
  painted.setAttribute('position', new BufferAttribute(positions.done(), 3));
  if (normal) painted.setAttribute('normal', new BufferAttribute(normals.done(), 3));
  if (light) painted.setAttribute('color', new BufferAttribute(lights.done(), 4, true));
  if (fibre) painted.setAttribute('fibre', new BufferAttribute(fibres.done(), 4));
  if (withTints) painted.setAttribute('tint', new BufferAttribute(tints.done(), 4, true));
  painted.boundingBox = source.boundingBox?.clone() ?? null;
  painted.boundingSphere = source.boundingSphere?.clone() ?? null;
  if (!painted.boundingBox) painted.computeBoundingBox();
  if (!painted.boundingSphere) painted.computeBoundingSphere();
  return painted;
}
