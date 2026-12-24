import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  basisOf,
  blend,
  depthOf,
  orientationOf,
  pointAtFocusDepth,
  POLE_MARGIN,
  poseOf,
  project,
  rayThrough,
  shortestTurn,
  slide,
  stateOf,
  targetOf,
  turnAbout,
  zoomAbout,
} from './cameraMath';
import type { ViewPose } from './types';

const FRONT: ViewPose = { position: [0, 0.75, 3.83], target: [0, 0.75, 0] };
const TAN = Math.tan((15 * Math.PI) / 180);
const ASPECT = 4 / 3;

const expectVector = (actual: Vector3, expected: readonly number[], digits = 9): void => {
  expect(actual.x).toBeCloseTo(expected[0] ?? 0, digits);
  expect(actual.y).toBeCloseTo(expected[1] ?? 0, digits);
  expect(actual.z).toBeCloseTo(expected[2] ?? 0, digits);
};

describe('camera maths', () => {
  it('describes the front view: eye on +Z, level, right is +X', () => {
    const state = stateOf(FRONT);
    expect(state.theta).toBeCloseTo(0, 12);
    expect(state.phi).toBeCloseTo(Math.PI / 2, 12);
    expect(state.distance).toBeCloseTo(3.83, 12);
    const { right, up, back } = basisOf(state.theta, state.phi);
    expectVector(right, [1, 0, 0]);
    expectVector(up, [0, 1, 0]);
    expectVector(back, [0, 0, 1]);
    expectVector(targetOf(state), FRONT.target);
  });

  it('gives a pose back unchanged', () => {
    const pose: ViewPose = { position: [1.2, 2.1, -0.7], target: [0.1, 0.9, 0.05] };
    const again = poseOf(stateOf(pose));
    again.position.forEach((value, i) => {
      expect(value).toBeCloseTo(pose.position[i] ?? 0, 9);
    });
    again.target.forEach((value, i) => {
      expect(value).toBeCloseTo(pose.target[i] ?? 0, 9);
    });
  });

  it('never rolls: the right of the picture stays level', () => {
    for (const [theta, phi] of [
      [0.4, 0.3],
      [2.5, 1.9],
      [-1.1, 3.0],
      [0, POLE_MARGIN],
    ] as const) {
      const state = { eye: new Vector3(0, 0, 0), theta, phi, distance: 1 };
      const right = new Vector3(1, 0, 0).applyQuaternion(orientationOf(state, new Quaternion()));
      expect(right.y).toBeCloseTo(0, 9);
      const forward = new Vector3(0, 0, -1).applyQuaternion(orientationOf(state));
      expectVector(forward, basisOf(theta, phi).back.negate().toArray());
    }
  });

  it('turns about a point without moving that point in the picture', () => {
    const state = stateOf({ position: [0.4, 1.1, 1.6], target: [0.1, 0.9, 0] });
    const pivot = new Vector3(0.25, 0.6, -0.1);
    const before = project(state, pivot, TAN, ASPECT);
    const turned = turnAbout(state, pivot, 0.7, -0.3);
    const after = project(turned, pivot, TAN, ASPECT);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    expect(after.depth).toBeCloseTo(before.depth, 9);
    // The direction of view did change, by what was asked for.
    expect(turned.theta - state.theta).toBeCloseTo(0.7, 9);
    expect(turned.phi - state.phi).toBeCloseTo(-0.3, 9);
    expect(turned.distance).toBe(state.distance);
  });

  it('turning about the point looked at is an orbit', () => {
    const state = stateOf(FRONT);
    const turned = turnAbout(state, targetOf(state), Math.PI / 2, 0);
    expectVector(turned.eye, [3.83, 0.75, 0]);
    expectVector(targetOf(turned), FRONT.target);
  });

  it('stops the tilt at the top and at the bottom view', () => {
    const state = stateOf(FRONT);
    const top = turnAbout(state, targetOf(state), 0, -10);
    expect(top.phi).toBe(POLE_MARGIN);
    expect(top.eye.y).toBeGreaterThan(4.5);
    const bottom = turnAbout(state, targetOf(state), 0, 10);
    expect(bottom.phi).toBe(Math.PI - POLE_MARGIN);
    expect(bottom.eye.y).toBeLessThan(-3);
    // The side the view was on is kept: the eye does not flip over to the back.
    expect(top.theta).toBe(state.theta);
  });

  it('zooms towards a point: the point stays put and its depth changes by the ratio', () => {
    const state = stateOf({ position: [0.3, 1.0, 2.4], target: [0, 0.8, 0] });
    const focus = new Vector3(0.35, 1.3, 0.05);
    const before = project(state, focus, TAN, ASPECT);
    expect(depthOf(state, focus)).toBeCloseTo(before.depth, 12);
    const zoomed = zoomAbout(state, focus, 0.7);
    const after = project(zoomed, focus, TAN, ASPECT);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    expect(after.depth).toBeCloseTo(before.depth * 0.7, 9);
    expect(zoomed.theta).toBe(state.theta);
    expect(zoomed.phi).toBe(state.phi);
    // The view now looks at the depth of that point, not at 0.7 times what it looked at before.
    expect(zoomed.distance).toBeCloseTo(before.depth * 0.7, 12);
    expect(zoomed.distance).not.toBeCloseTo(state.distance * 0.7, 2);
    expect(depthOf(zoomed, targetOf(zoomed))).toBeCloseTo(zoomed.distance, 12);
  });

  it('zooming about the point looked at multiplies the distance by the ratio', () => {
    const state = stateOf(FRONT);
    const zoomed = zoomAbout(state, targetOf(state), 1.3);
    expect(zoomed.distance).toBeCloseTo(3.83 * 1.3, 12);
    expectVector(targetOf(zoomed), [0, 0.75, 0]);
    // A point behind the eye has no depth to look at: the distance is only scaled.
    const behind = zoomAbout(state, new Vector3(0, 0.75, 5), 0.5);
    expect(behind.distance).toBeCloseTo(3.83 * 0.5, 12);
  });

  it('slides along the picture and keeps the direction', () => {
    const state = stateOf(FRONT);
    const moved = slide(state, 0.2, -0.1);
    expectVector(moved.eye, [0.2, 0.65, 3.83]);
    expectVector(targetOf(moved), [0.2, 0.65, 0]);
  });

  it('finds the point under a place of the picture, and that place again', () => {
    const state = stateOf({ position: [1.0, 1.4, 2.0], target: [0.1, 0.9, 0.2] });
    const point = pointAtFocusDepth(state, 0.4, -0.6, TAN, ASPECT);
    const seen = project(state, point, TAN, ASPECT);
    expect(seen.x).toBeCloseTo(0.4, 9);
    expect(seen.y).toBeCloseTo(-0.6, 9);
    expect(seen.depth).toBeCloseTo(state.distance, 9);
    // The same place, as a ray from the eye.
    const ray = rayThrough(state, 0.4, -0.6, TAN, ASPECT);
    const along = point.clone().sub(state.eye).normalize();
    expectVector(ray, along.toArray());
  });

  it('takes the shorter way round between two directions', () => {
    expect(shortestTurn(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 12);
    expect(shortestTurn(-3, 3)).toBeCloseTo(6 - Math.PI * 2, 12);
    expect(shortestTurn(3, -3)).toBeCloseTo(Math.PI * 2 - 6, 12);
    expect(shortestTurn(0.5, 0.5 + Math.PI * 4)).toBeCloseTo(0, 9);
  });

  it('blends two views by swinging round the model, not through it', () => {
    const from = stateOf(FRONT);
    const to = stateOf({ position: [3.83, 0.75, 0], target: [0, 0.75, 0] });
    const midway = blend(from, to, 0.5);
    expect(midway.distance).toBeCloseTo(3.83, 12);
    expect(midway.eye.x).toBeCloseTo(3.83 * Math.SQRT1_2, 9);
    expect(midway.eye.z).toBeCloseTo(3.83 * Math.SQRT1_2, 9);
    expectVector(blend(from, to, 0).eye, FRONT.position);
    expectVector(blend(from, to, 1).eye, [3.83, 0.75, 0]);
  });
});
