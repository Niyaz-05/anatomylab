import { describe, expect, it } from 'vitest';
import { facingOf, footprintOf, outwardOf } from './footprints';
import type { TriMesh } from './mesh';

/** A flat grid from (x0, y0) to (x1, y1) at height z, with sides of about 5 mm. */
function plate(x0: number, y0: number, x1: number, y1: number, z: number): TriMesh {
  const nx = Math.max(1, Math.round((x1 - x0) / 0.005));
  const ny = Math.max(1, Math.round((y1 - y0) / 0.005));
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      positions.push(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny, z);
      if (i === nx || j === ny) continue;
      const a = j * (nx + 1) + i;
      indices.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

const bone = plate(-0.1, -0.1, 0.1, 0.1, 0);
/** The vertices of a plate up to a height. */
const below = (mesh: TriMesh, y: number): number[] =>
  Array.from({ length: mesh.positions.length / 3 }, (_, v) => v).filter(
    (v) => (mesh.positions[v * 3 + 1] ?? 0) <= y + 1e-6,
  );

describe('footprintOf', () => {
  it('covers the end of the muscle on the bone, and no more', () => {
    const muscle = plate(0, 0, 0.02, 0.08, 0.001);
    const found = footprintOf(muscle, below(muscle, 0.02), bone);
    expect(found?.gap).toBeCloseTo(0.001, 5);
    const points = found?.points ?? [];
    expect(points.length).toBeGreaterThan(20);
    for (const [x, y, z] of points) {
      expect(z).toBeCloseTo(0, 5);
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(0.02 + 1e-6);
      expect(y).toBeLessThanOrEqual(0.02 + 1e-6);
    }
    // No gaps: every spot of the end lies under a dab.
    for (const spot of [
      [0.001, 0.001],
      [0.01, 0.01],
      [0.019, 0.019],
    ] as const) {
      const nearest = Math.min(...points.map(([x, y]) => Math.hypot(x - spot[0], y - spot[1])));
      expect(nearest).toBeLessThan(found?.radius ?? 0);
    }
  });

  it('takes the nearest part of an end that stops short of the bone, up to 15 mm', () => {
    const near = plate(0, 0, 0.02, 0.02, 0.01);
    expect(footprintOf(near, below(near, 1), bone)?.gap).toBeCloseTo(0.01, 5);
    const far = plate(0, 0, 0.02, 0.02, 0.02);
    expect(footprintOf(far, below(far, 1), bone)).toBeNull();
    expect(footprintOf(near, [], bone)).toBeNull();
  });
});

describe('facingOf', () => {
  it('says on which side of its bones a muscle lies', () => {
    expect(facingOf(plate(0, 0, 0.02, 0.02, 0.01), [bone])).toBe(0);
    expect(Math.abs(facingOf(plate(0, 0, 0.02, 0.02, -0.01), [bone]))).toBe(180);
    // Beside the bone, on the left of the body.
    expect(facingOf(plate(0.12, 0, 0.14, 0.02, 0), [bone])).toBe(90);
  });
});

describe('outwardOf', () => {
  it('says to which side a place on a bone looks', () => {
    const [x, y, z] = outwardOf(bone, [
      [0, 0, 0],
      [0.03, 0.02, 0],
    ]);
    expect([x, y]).toEqual([0, 0]);
    expect(z).toBeCloseTo(1, 5);
  });
});
