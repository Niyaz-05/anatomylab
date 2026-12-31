import { CapsuleGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { JointAxis, MuscleCourse } from '../types';
import { bendOf, movedPoint } from './bend';

/** An elbow at the origin of the world; a positive turn brings the forearm to the front. */
const ELBOW: JointAxis = { point: [0, 0, 0], direction: [-1, 0, 0] };

/** A muscle 2.4 cm thick in front of the arm, from 28 cm above the elbow to 5 cm below it. */
function biceps(): { positions: Float32Array; normals: Float32Array } {
  const body = new CapsuleGeometry(0.012, 0.306, 6, 16, 30).translate(0, 0.115, 0.03);
  return {
    positions: Float32Array.from(body.getAttribute('position').array),
    normals: Float32Array.from(body.getAttribute('normal').array),
  };
}

const past: MuscleCourse = {
  passes: 'hinge',
  still: [0, 0.28, 0.03],
  moving: [0, -0.05, 0.03],
  along: [0, 1],
  share: 1,
};

const bent = (
  rest: ReturnType<typeof biceps>,
  course: MuscleCourse,
  degrees: number,
): { positions: Float32Array; normals: Float32Array } => {
  const positions = new Float32Array(rest.positions.length);
  const normals = new Float32Array(rest.normals.length);
  bendOf(rest, ELBOW, course).write((degrees * Math.PI) / 180, positions, normals);
  return { positions, normals };
};

const pointsOf = (positions: Float32Array): Vector3[] =>
  Array.from({ length: positions.length / 3 }, (_, v) => new Vector3().fromArray(positions, v * 3));

describe.each<[string, MuscleCourse]>([
  ['a muscle that runs past the joint', past],
  ['a muscle that goes round the joint', { ...past, passes: 'turn' }],
  ['a muscle that is drawn after its end', { ...past, passes: 'pull' }],
])('%s', (_, course) => {
  it('is as it was when the joint stands as it stood', () => {
    const rest = biceps();
    const same = bent(rest, course, 0);
    pointsOf(same.positions).forEach((point, v) => {
      expect(point.distanceTo(new Vector3().fromArray(rest.positions, v * 3))).toBeLessThan(1e-4);
    });
  });

  it('keeps one end where it is and takes the other with the bone', () => {
    const rest = biceps();
    const now = pointsOf(bent(rest, course, 90).positions);
    const before = pointsOf(rest.positions);
    const top = before.findIndex((point) => point.y > 0.279);
    const foot = before.findIndex((point) => point.y < -0.049);
    expect(now[top]?.distanceTo(before[top] ?? new Vector3())).toBeLessThan(0.012);
    const goal = movedPoint([0, -0.05, 0.03], ELBOW, Math.PI / 2);
    // To the front: that is where a forearm goes that is bent.
    expect(goal[2]).toBeCloseTo(0.05, 5);
    expect(goal[1]).toBeCloseTo(0.03, 5);
    expect(now[foot]?.distanceTo(new Vector3(...goal))).toBeLessThan(0.016);
  });
});

describe('a broad muscle of the trunk', () => {
  it('stays on the trunk, however far that is from the joint', () => {
    // A sheet from the spine, half a metre behind the joint, to a place near the joint.
    const positions = Float32Array.from([0, 0, -0.5, 0, 0, -0.35, 0, 0, -0.03]);
    const rest = { positions, normals: Float32Array.from([1, 0, 0, 1, 0, 0, 1, 0, 0]) };
    const course: MuscleCourse = {
      passes: 'pull',
      still: [0, 0, -0.5],
      moving: [0, 0, -0.03],
      along: [0, 1],
      share: 1,
    };
    const [spine, back] = pointsOf(bent(rest, course, 70).positions);
    expect(spine?.distanceTo(new Vector3(0, 0, -0.5))).toBeLessThan(1e-6);
    expect(back?.distanceTo(new Vector3(0, 0, -0.35))).toBeLessThan(0.02);
  });
});

describe('the belly of a muscle that shortens', () => {
  it('gets thicker, does not break and stays in front of the bone', () => {
    const rest = biceps();
    const now = bent(rest, past, 130);
    const points = pointsOf(now.positions);
    const width = (list: readonly Vector3[]): number =>
      Math.max(...list.map(({ x }) => x)) - Math.min(...list.map(({ x }) => x));
    expect(width(points)).toBeGreaterThan(width(pointsOf(rest.positions)) * 1.04);
    expect(width(points)).toBeLessThan(width(pointsOf(rest.positions)) * 1.36);
    // No vertex is thrown away from its neighbours.
    const rings = 17;
    for (let v = 0; v + rings < points.length; v += 1) {
      const step = points[v]?.distanceTo(points[v + rings] ?? new Vector3()) ?? 0;
      expect(step).toBeLessThan(0.035);
    }
    // The upper half still lies along the arm.
    pointsOf(rest.positions).forEach((point, v) => {
      if (point.y > 0.16) expect(points[v]?.z).toBeGreaterThan(-0.005);
    });
  });

  it('keeps its normals upright on its surface', () => {
    const now = bent(biceps(), past, 100);
    for (const normal of pointsOf(now.normals)) expect(normal.length()).toBeCloseTo(1, 3);
  });
});

it('a moving end that makes only a part of the turn goes only so far', () => {
  const rest = biceps();
  const half = pointsOf(bent(rest, { ...past, passes: 'turn', share: 0.5 }, 90).positions);
  const foot = pointsOf(rest.positions).findIndex((point) => point.y < -0.049);
  const goal = movedPoint([0, -0.05, 0.03], ELBOW, Math.PI / 4);
  expect(half[foot]?.distanceTo(new Vector3(...goal))).toBeLessThan(0.016);
});
