import { BufferAttribute, BufferGeometry } from 'three';

/** A triangle is divided no further than this many times: each time gives four. */
const MOST_ROUNDS = 5;

/**
 * A copy of a geometry whose triangles near some points are divided until
 * their sides are shorter than `size`. Its shape is the same: a new corner lies
 * in the middle of a side, and all that a corner carries (normal, light) is the
 * mean of the two ends. Returns the geometry itself when nothing had to be divided.
 *
 * `points` holds x, y, z of one point after the other.
 */
export function refineNear(
  source: BufferGeometry,
  points: readonly number[],
  size: number,
): BufferGeometry {
  const position = source.getAttribute('position');
  const names = Object.keys(source.attributes);
  const columns = names.map((name) => {
    const attribute = source.getAttribute(name);
    const values: number[] = [];
    for (let i = 0; i < attribute.count; i += 1) {
      for (let k = 0; k < attribute.itemSize; k += 1) values.push(attribute.getComponent(i, k));
    }
    return { name, itemSize: attribute.itemSize, values };
  });
  const place = columns.find(({ name }) => name === 'position')?.values ?? [];
  const at = (vertex: number, axis: number): number => place[vertex * 3 + axis] ?? 0;
  const between = (a: number, b: number): number =>
    Math.hypot(at(a, 0) - at(b, 0), at(a, 1) - at(b, 1), at(a, 2) - at(b, 2));
  const middles = new Map<string, number>();
  let count = position.count;
  const middleOf = (a: number, b: number): number => {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    const known = middles.get(key);
    if (known !== undefined) return known;
    for (const { itemSize, values } of columns) {
      for (let k = 0; k < itemSize; k += 1) {
        values.push(((values[a * itemSize + k] ?? 0) + (values[b * itemSize + k] ?? 0)) / 2);
      }
    }
    middles.set(key, count);
    count += 1;
    return count - 1;
  };
  /** Whether any of the points lies within `reach` of the middle of the triangle. */
  const isNear = (a: number, b: number, c: number, reach: number): boolean => {
    const x = (at(a, 0) + at(b, 0) + at(c, 0)) / 3;
    const y = (at(a, 1) + at(b, 1) + at(c, 1)) / 3;
    const z = (at(a, 2) + at(b, 2) + at(c, 2)) / 3;
    for (let i = 0; i < points.length; i += 3) {
      const dx = (points[i] ?? 0) - x;
      const dy = (points[i + 1] ?? 0) - y;
      const dz = (points[i + 2] ?? 0) - z;
      if (dx * dx + dy * dy + dz * dz < reach * reach) return true;
    }
    return false;
  };

  const indices: number[] = [];
  let divided = false;
  const divide = (a: number, b: number, c: number, round: number): void => {
    const longest = Math.max(between(a, b), between(b, c), between(c, a));
    if (round >= MOST_ROUNDS || longest <= size || !isNear(a, b, c, longest + size)) {
      indices.push(a, b, c);
      return;
    }
    divided = true;
    const ab = middleOf(a, b);
    const bc = middleOf(b, c);
    const ca = middleOf(c, a);
    divide(a, ab, ca, round + 1);
    divide(ab, b, bc, round + 1);
    divide(ca, bc, c, round + 1);
    divide(ab, bc, ca, round + 1);
  };
  const index = source.getIndex();
  const corners = index ? index.count : position.count;
  const corner = (i: number): number => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < corners; i += 3) divide(corner(i), corner(i + 1), corner(i + 2), 0);
  if (!divided) return source;

  const fine = new BufferGeometry();
  for (const { name, itemSize, values } of columns) {
    fine.setAttribute(name, new BufferAttribute(Float32Array.from(values), itemSize));
  }
  fine.setIndex(new BufferAttribute(Uint32Array.from(indices), 1));
  fine.boundingBox = source.boundingBox?.clone() ?? null;
  fine.boundingSphere = source.boundingSphere?.clone() ?? null;
  return fine;
}
