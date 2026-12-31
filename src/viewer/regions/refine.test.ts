import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { refineNear } from './refine';

/** Two large triangles that make a square of 10 cm, lying in the plane z = 0. */
function square(): BufferGeometry {
  const geometry = new BufferGeometry();
  const corners = [0, 0, 0, 0.1, 0, 0, 0.1, 0.1, 0, 0, 0.1, 0];
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(corners), 3));
  geometry.setAttribute(
    'normal',
    new BufferAttribute(Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3),
  );
  // Stored as whole numbers, as the model files store it.
  geometry.setAttribute(
    'color',
    new BufferAttribute(Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]), 3, true),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

function areaOf(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  let area = 0;
  for (let i = 0; i < (index?.count ?? 0); i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index?.getX(i + k) ?? 0) as [number, number, number];
    const x = (v: number): number => position.getX(v);
    const y = (v: number): number => position.getY(v);
    area += ((x(b) - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (y(b) - y(a))) / 2;
  }
  return area;
}

describe('refineNear', () => {
  it('divides the triangles round a point and leaves the shape as it was', () => {
    const source = square();
    const fine = refineNear(source, [0.02, 0.03, 0], 0.003);
    const position = fine.getAttribute('position');
    let close = 0;
    for (let v = 0; v < position.count; v += 1) {
      if (Math.hypot(position.getX(v) - 0.02, position.getY(v) - 0.03) < 0.003) close += 1;
      expect(position.getZ(v)).toBe(0);
    }
    // Before, the nearest corner was 36 mm away.
    expect(close).toBeGreaterThan(2);
    expect(areaOf(fine)).toBeCloseTo(0.01, 8);
    // Far from the point nothing is divided: a whole square this fine has over two thousand.
    expect((fine.getIndex()?.count ?? 0) / 3).toBeLessThan(400);
  });

  it('gives a new corner the mean of what the two ends of its side carry', () => {
    const fine = refineNear(square(), [0.05, 0, 0], 0.06);
    const position = fine.getAttribute('position');
    const colour = fine.getAttribute('color');
    const middle = Array.from({ length: position.count }, (_, v) => v).find(
      (v) => Math.abs(position.getX(v) - 0.05) < 1e-6 && position.getY(v) === 0,
    );
    expect(middle).toBeDefined();
    expect(colour.getX(middle ?? 0)).toBeCloseTo(0.5, 5);
    expect(colour.getY(middle ?? 0)).toBeCloseTo(0.5, 5);
    expect(fine.getAttribute('normal').getZ(middle ?? 0)).toBe(1);
  });

  it('gives the geometry back untouched when the point is far away', () => {
    const source = square();
    expect(refineNear(source, [2, 2, 2], 0.003)).toBe(source);
  });
});
