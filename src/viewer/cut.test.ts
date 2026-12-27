import { describe, expect, it } from 'vitest';
import {
  type CutPlane,
  type CutRegion,
  cutField,
  distanceTo,
  insideOutline,
  lineCrosses,
  planeThrough,
  simplified,
} from './cut';
import type { Vec3Tuple } from './types';

const EYE: Vec3Tuple = [0, 0, 5];
/** The direction from the eye to a place of the plane z = 0. */
const to = (x: number, y: number): Vec3Tuple => [x - EYE[0], y - EYE[1], -EYE[2]];

describe('the plane of a line', () => {
  it('holds the eye and the line, and tells its two sides apart', () => {
    const plane = planeThrough(EYE, to(-1, 1), to(1, 1));
    if (!plane) throw new Error('No plane');
    expect(distanceTo(plane, ...EYE)).toBeCloseTo(0);
    expect(distanceTo(plane, 0.3, 1, 0)).toBeCloseTo(0);
    // The line lies above the eye, so the plane rises behind it: what is a
    // little under it there is on the lower side although it is above the line.
    expect(Math.sign(distanceTo(plane, 0, 2, 0))).toBe(-Math.sign(distanceTo(plane, 0, 0, 0)));
    expect(Math.sign(distanceTo(plane, 0, 1.1, -5))).toBe(Math.sign(distanceTo(plane, 0, 0, 0)));
  });

  it('is nothing for a line without a length', () => {
    expect(planeThrough(EYE, to(1, 1), to(1, 1))).toBeNull();
  });
});

describe('cutField', () => {
  const above: CutPlane = [0, 1, 0, -1];
  const below: CutPlane = [0, -1, 0, 2];

  it('is positive inside a half of space, and between two planes', () => {
    const places = [0, 0.5, 0, 0, 1.5, 0, 0, 2.5, 0];
    expect([...cutField({ type: 'planes', planes: [above] }, places)]).toEqual([-0.5, 0.5, 1.5]);
    expect([...cutField({ type: 'planes', planes: [above, below] }, places)]).toEqual([
      -0.5, 0.5, -0.5,
    ]);
  });

  it('is positive for what the eye sees inside a loop, however deep it lies', () => {
    const region: CutRegion = {
      type: 'loop',
      eye: EYE,
      right: [1, 0, 0],
      up: [0, 1, 0],
      forward: [0, 0, -1],
      // A square of 0.2 to each side for every step away from the eye.
      outline: [
        [-0.2, -0.2],
        [0.2, -0.2],
        [0.2, 0.2],
        [-0.2, 0.2],
      ],
    };
    const field = cutField(
      region,
      [
        // On the plane z = 0 the square is 1 to each side, twice as far away it is 2.
        0.9, 0, 0, 1.1, 0, 0, 1.9, 0, -5, 0, 2.1, -5,
        // Behind the eye nothing is seen.
        0, 0, 6,
      ],
    );
    expect([...field].map((value) => value > 0)).toEqual([true, false, true, false, false]);
  });
});

describe('insideOutline', () => {
  it('counts a dent as outside', () => {
    const dented = [
      [0, 0],
      [4, 0],
      [4, 4],
      [2, 1],
      [0, 4],
    ] as const;
    expect(insideOutline(dented, 0.5, 1)).toBeGreaterThan(0);
    expect(insideOutline(dented, 2, 3)).toBeLessThan(0);
    expect(insideOutline(dented, 5, 1)).toBeCloseTo(-1);
  });
});

describe('lineCrosses', () => {
  /** A square of the plane z = 0, one to each side of its middle, as two triangles. */
  const square = (x: number, y: number, half = 1): number[] => [
    x - half,
    y - half,
    0,
    x + half,
    y - half,
    0,
    x + half,
    y + half,
    0,
    x - half,
    y + half,
    0,
  ];
  const index = [0, 1, 2, 0, 2, 3];

  it('is true for a mesh the line passes over, also when both ends lie beside it', () => {
    expect(lineCrosses(EYE, to(-3, 0), to(3, 0), square(0, 0), index)).toBe(true);
    // The line ends on the mesh.
    expect(lineCrosses(EYE, to(-3, 0), to(0.2, 0.1), square(0, 0), index)).toBe(true);
  });

  it('is false for a mesh beside the line, and for one beyond its ends', () => {
    expect(lineCrosses(EYE, to(-3, 2), to(3, 2), square(0, 0), index)).toBe(false);
    expect(lineCrosses(EYE, to(-3, 0), to(-2, 0), square(0, 0), index)).toBe(false);
    expect(lineCrosses(EYE, to(2, 0), to(3, 0), square(0, 0), index)).toBe(false);
  });
});

describe('simplified', () => {
  it('leaves out what a straight line says as well, and keeps the corners', () => {
    const line = [
      [0, 0],
      [1, 0.01],
      [2, 0],
      [2, 1],
      [2, 2],
    ] as const;
    expect(simplified(line, 0.1)).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
    ]);
  });
});
