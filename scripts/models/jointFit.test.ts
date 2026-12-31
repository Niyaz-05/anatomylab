import { CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { axisOf, ballOf } from './jointFit';
import type { TriMesh } from './mesh';

const meshOf = (geometry: SphereGeometry | CylinderGeometry): TriMesh => ({
  positions: Float32Array.from(geometry.getAttribute('position').array),
  indices: Uint32Array.from(geometry.getIndex()?.array ?? []),
});

describe('axisOf', () => {
  it('finds the axis of a spool that lies askew, from a part of its surface', () => {
    // Wider at one end, open, and only half of the way round: as the roll of the elbow.
    const spool = new CylinderGeometry(0.012, 0.016, 0.04, 40, 6, true, 0, Math.PI);
    const placed = new Matrix4().makeRotationZ(1.2).setPosition(0.2, 1.1, 0.03);
    spool.applyMatrix4(placed);
    const { point, direction } = axisOf([meshOf(spool)]);
    const expected = new Vector3(0, 1, 0).transformDirection(placed);
    expect(Math.abs(direction.dot(expected))).toBeCloseTo(1, 3);
    const away = new Vector3(0.2, 1.1, 0.03).sub(point);
    away.addScaledVector(direction, -away.dot(direction));
    expect(away.length()).toBeLessThan(0.0005);
  });
});

describe('ballOf', () => {
  it('finds the middle and the size of a ball from a cap of it', () => {
    const cap = new SphereGeometry(0.024, 30, 12, 0, Math.PI * 2, 0, 1.1).translate(
      0.17,
      1.3,
      -0.02,
    );
    const { centre, radius } = ballOf([meshOf(cap)]);
    expect(centre.distanceTo(new Vector3(0.17, 1.3, -0.02))).toBeLessThan(1e-4);
    expect(radius).toBeCloseTo(0.024, 4);
  });
});
