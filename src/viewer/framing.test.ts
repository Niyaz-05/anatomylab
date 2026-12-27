import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { project, stateOf } from './cameraMath';
import {
  FRAME_MIN_HEIGHT,
  FRONT_BIAS,
  frameBox,
  frameDistance,
  type FrameView,
  sideFor,
  STAGE_MIN_HEIGHT,
} from './framing';
import type { ViewPose } from './types';

const VIEW: FrameView = { width: 1200, height: 800, tanHalfFov: Math.tan((15 * Math.PI) / 180) };
const FRONT: ViewPose = { position: [0, 0.75, 3.83], target: [0, 0.75, 0] };
const box = (min: readonly number[], max: readonly number[]): Box3 =>
  new Box3(new Vector3(...min), new Vector3(...max));

/** Where the corners of a box are drawn, as shares of the height of the view. */
function heightInView(shape: Box3, pose: ViewPose, view: FrameView): number {
  const state = stateOf(pose);
  const ys: number[] = [];
  for (const x of [shape.min.x, shape.max.x])
    for (const y of [shape.min.y, shape.max.y])
      for (const z of [shape.min.z, shape.max.z])
        ys.push(project(state, new Vector3(x, y, z), view.tanHalfFov, view.width / view.height).y);
  return (Math.max(...ys) - Math.min(...ys)) / 2;
}

// A thigh bone and a kneecap, with the sizes they have in the model.
const FEMUR = box([0.033, 0.407, -0.08], [0.144, 0.847, -0.005]);
const PATELLA = box([0.063, 0.401, -0.026], [0.105, 0.441, -0.004]);

describe('framing a structure', () => {
  it('shows a long bone at about three quarters of the height of the view (ADD-36)', () => {
    const { pose } = frameBox(FEMUR, VIEW, { side: 'behind', from: FRONT });
    const share = heightInView(FEMUR, pose, VIEW);
    expect(share).toBeGreaterThan(0.72);
    expect(share).toBeLessThan(0.88);
  });

  it('does not go closer to a small structure than a view 0.3 m high (ADD-36)', () => {
    const { pose } = frameBox(PATELLA, VIEW, { side: 'front', from: FRONT });
    const state = stateOf(pose);
    expect(2 * state.distance * VIEW.tanHalfFov).toBeCloseTo(FRAME_MIN_HEIGHT, 9);
    // The kneecap takes up about a sixth of the height.
    const share = heightInView(PATELLA, pose, VIEW);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.2);
  });

  it('looks level, from the front or from behind', () => {
    const centre = FEMUR.getCenter(new Vector3());
    const front = frameBox(FEMUR, VIEW, { side: 'front', from: FRONT });
    expect(front.pose.position[1]).toBeCloseTo(centre.y, 9);
    expect(front.pose.target[1]).toBeCloseTo(centre.y, 9);
    expect(front.pose.position[2]).toBeGreaterThan(centre.z);
    const behind = frameBox(FEMUR, VIEW, { side: 'behind', from: FRONT });
    expect(behind.pose.position[1]).toBeCloseTo(centre.y, 9);
    expect(behind.pose.position[2]).toBeLessThan(centre.z);
    expect(behind.centre).toEqual([centre.x, centre.y, centre.z]);
  });

  it('puts the middle of the structure where it is asked to, beside the middle of the view', () => {
    for (const side of ['front', 'behind'] as const) {
      const { pose } = frameBox(FEMUR, VIEW, { side, from: FRONT, shiftX: 114 });
      const seen = project(
        stateOf(pose),
        FEMUR.getCenter(new Vector3()),
        VIEW.tanHalfFov,
        VIEW.width / VIEW.height,
      );
      // 114 px right of the middle of a view 1200 px wide, at half its height.
      expect(seen.x).toBeCloseTo(114 / 600, 9);
      expect(seen.y).toBeCloseTo(0, 9);
    }
  });

  it('keeps the direction of view when asked to (a double-click, ADD-30)', () => {
    const from: ViewPose = { position: [2.2, 1.9, 1.4], target: [0, 0.9, 0] };
    const { pose } = frameBox(FEMUR, VIEW, { side: 'keep', from, shiftX: 114 });
    const before = stateOf(from);
    const after = stateOf(pose);
    expect(after.theta).toBeCloseTo(before.theta, 9);
    expect(after.phi).toBeCloseTo(before.phi, 9);
    const seen = project(
      after,
      FEMUR.getCenter(new Vector3()),
      VIEW.tanHalfFov,
      VIEW.width / VIEW.height,
    );
    expect(seen.x).toBeCloseTo(114 / 600, 9);
    expect(seen.y).toBeCloseTo(0, 9);
    expect(seen.depth).toBeCloseTo(after.distance, 9);
  });

  it('looks from any direction it is given: from the left, from above', () => {
    const centre = FEMUR.getCenter(new Vector3());
    const fromLeft = frameBox(FEMUR, VIEW, {
      side: { theta: Math.PI / 2, phi: Math.PI / 2 },
      from: FRONT,
    });
    // The left of the model lies on +X.
    expect(fromLeft.pose.position[0]).toBeGreaterThan(centre.x + 0.3);
    expect(fromLeft.pose.position[1]).toBeCloseTo(centre.y, 6);
    expect(fromLeft.pose.position[2]).toBeCloseTo(centre.z, 6);
    expect(fromLeft.centre).toEqual([centre.x, centre.y, centre.z]);

    const fromAbove = frameBox(PATELLA, VIEW, { side: { theta: Math.PI, phi: 0 }, from: FRONT });
    expect(fromAbove.pose.position[1]).toBeGreaterThan(PATELLA.max.y + 0.3);
    // Never straight down: the camera does not flip over (ADD-22).
    expect(stateOf(fromAbove.pose).phi).toBeGreaterThan(0);
  });

  it('comes closer to a small structure that is shown by itself (ADD-79)', () => {
    const usual = frameBox(PATELLA, VIEW, { side: 'front', from: FRONT });
    const alone = frameBox(PATELLA, VIEW, {
      side: 'front',
      from: FRONT,
      minHeight: STAGE_MIN_HEIGHT,
    });
    expect(STAGE_MIN_HEIGHT).toBeLessThan(FRAME_MIN_HEIGHT);
    expect(stateOf(alone.pose).distance / stateOf(usual.pose).distance).toBeCloseTo(
      STAGE_MIN_HEIGHT / FRAME_MIN_HEIGHT,
      6,
    );
    // A long bone is framed by its length either way.
    const femur = frameBox(FEMUR, VIEW, { side: 'front', from: FRONT });
    const femurAlone = frameBox(FEMUR, VIEW, {
      side: 'front',
      from: FRONT,
      minHeight: STAGE_MIN_HEIGHT,
    });
    expect(stateOf(femurAlone.pose).distance).toBeCloseTo(stateOf(femur.pose).distance, 9);
  });

  it('never goes further away than it is allowed to', () => {
    const body = box([-0.324, 0, -0.131], [0.324, 1.642, 0.111]);
    const free = frameBox(body, VIEW, { side: 'front', from: FRONT });
    expect(stateOf(free.pose).distance).toBeGreaterThan(3.83);
    const held = frameBox(body, VIEW, { side: 'front', from: FRONT, maxDistance: 3.83 });
    expect(stateOf(held.pose).distance).toBeCloseTo(3.83, 9);
  });

  it('fits the structure into the width of an upright view', () => {
    const wide = frameDistance(0.46, VIEW);
    const upright = frameDistance(0.46, { ...VIEW, width: 400, height: 800 });
    expect(upright).toBeCloseTo(wide * 2, 9);
  });

  it('shows what lies in the back half of the model from behind (ADD-38)', () => {
    const middle = -0.01;
    const at = (z: number): Box3 => box([0, 0, z - 0.02], [0.1, 0.1, z + 0.02]);
    expect(sideFor(at(0.048), middle)).toBe('front');
    expect(sideFor(at(middle), middle)).toBe('front');
    expect(sideFor(at(-0.05), middle)).toBe('behind');
    // The line is a little behind the middle: the kneecap is shown from the front.
    expect(sideFor(at(middle - FRONT_BIAS + 0.001), middle)).toBe('front');
    expect(sideFor(at(middle - FRONT_BIAS - 0.001), middle)).toBe('behind');
  });
});
