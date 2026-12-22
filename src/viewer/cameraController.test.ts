// @vitest-environment jsdom
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraController, type ClickPoint } from './cameraController';
import type { ViewPose } from './types';

const START: ViewPose = { position: [0, 0.82, 4.05], target: [0, 0.82, 0] };
const VIEW = { width: 800, height: 600 };

interface PointerInit {
  button?: number;
  pointerId?: number;
  pointerType?: string;
  isPrimary?: boolean;
}

let element: HTMLDivElement;
let camera: PerspectiveCamera;
let controller: CameraController;
let clicks: ClickPoint[];
let gestures: ViewPose[];
const invalidate = vi.fn();

const fire = (type: string, x: number, y: number, init: PointerInit = {}): void => {
  element.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      button: init.button ?? 0,
      pointerId: init.pointerId ?? 1,
      pointerType: init.pointerType ?? 'mouse',
      isPrimary: init.isPrimary ?? true,
    }),
  );
};

/** Presses at the first point, moves through the others and releases at the last one. */
const drag = (points: readonly (readonly [number, number])[], init: PointerInit = {}): void => {
  const [first, ...rest] = points;
  if (!first) return;
  fire('pointerdown', first[0], first[1], init);
  for (const [x, y] of rest) fire('pointermove', x, y, init);
  const last = points.at(-1) ?? first;
  fire('pointerup', last[0], last[1], init);
};

const distance = (pose: ViewPose): number =>
  new Vector3(...pose.position).distanceTo(new Vector3(...pose.target));
const expectPose = (pose: ViewPose, expected: ViewPose): void => {
  pose.position.forEach((value, i) => {
    expect(value).toBeCloseTo(expected.position[i] ?? 0, 6);
  });
  pose.target.forEach((value, i) => {
    expect(value).toBeCloseTo(expected.target[i] ?? 0, 6);
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  element = document.createElement('div');
  Object.defineProperty(element, 'clientWidth', { value: VIEW.width });
  Object.defineProperty(element, 'clientHeight', { value: VIEW.height });
  // jsdom has no pointer capture.
  element.setPointerCapture = () => undefined;
  element.releasePointerCapture = () => undefined;
  document.body.append(element);
  camera = new PerspectiveCamera(30, VIEW.width / VIEW.height, 0.02, 60);
  controller = new CameraController(camera, element, invalidate, START);
  clicks = [];
  gestures = [];
  controller.onClick = (point) => clicks.push(point);
  controller.onGestureEnd = (pose) => gestures.push(pose);
});

afterEach(() => {
  controller.dispose();
  element.remove();
  vi.useRealTimers();
});

describe('camera controller', () => {
  it('starts in the pose it is given', () => {
    expectPose(controller.pose(), START);
  });

  it('treats a press that stays in place as a click and leaves the view alone', () => {
    drag([
      [400, 300],
      [402, 301],
    ]);
    controller.update();
    expect(clicks).toEqual([{ clientX: 402, clientY: 301 }]);
    expectPose(controller.pose(), START);
    // Nothing moved, so there is no gesture to report.
    vi.advanceTimersByTime(1000);
    expect(gestures).toEqual([]);
  });

  it('turns the view on a drag, reports one gesture and no click', () => {
    drag([
      [400, 300],
      [420, 300],
      [460, 300],
      [520, 310],
    ]);
    for (let i = 0; i < 60; i += 1) controller.update();
    expect(clicks).toEqual([]);
    const pose = controller.pose();
    expect(Math.abs(pose.position[0])).toBeGreaterThan(0.2);
    // Orbiting keeps the distance and the point looked at.
    expect(distance(pose)).toBeCloseTo(distance(START), 5);
    expectPose({ position: START.position, target: pose.target }, START);
    expect(gestures).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, controller.pose());
  });

  it('does not jump when a drag begins', () => {
    fire('pointerdown', 400, 300);
    fire('pointermove', 403, 300); // still a click
    controller.update();
    expectPose(controller.pose(), START);
    fire('pointermove', 405, 300); // now a drag: only these last two pixels count
    for (let i = 0; i < 200; i += 1) controller.update();
    const pose = controller.pose();
    const angle = Math.abs(Math.atan2(pose.position[0], pose.position[2]));
    expect(angle).toBeGreaterThan(0.001);
    expect(angle).toBeLessThan(0.03);
    fire('pointerup', 405, 300);
    expect(clicks).toEqual([]);
  });

  it('moves the view sideways with the right button and never clicks with it', () => {
    drag(
      [
        [400, 300],
        [400, 300],
      ],
      { button: 2 },
    );
    expect(clicks).toEqual([]);
    drag(
      [
        [400, 300],
        [440, 300],
        [480, 330],
      ],
      { button: 2 },
    );
    for (let i = 0; i < 60; i += 1) controller.update();
    const pose = controller.pose();
    expect(clicks).toEqual([]);
    expect(Math.abs(pose.target[0])).toBeGreaterThan(0.05);
    expect(pose.target[1]).toBeGreaterThan(START.target[1]);
    expect(distance(pose)).toBeCloseTo(distance(START), 5);
  });

  it('lets a finger wander a little more than a mouse', () => {
    drag(
      [
        [100, 100],
        [105, 103],
      ],
      { pointerType: 'touch' },
    );
    expect(clicks).toHaveLength(1);
    drag(
      [
        [100, 100],
        [105, 103],
      ],
      { pointerType: 'mouse' },
    );
    expect(clicks).toHaveLength(1);
  });

  it('never clicks when a second finger comes down', () => {
    fire('pointerdown', 300, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointerdown', 340, 300, { pointerType: 'touch', pointerId: 2, isPrimary: false });
    fire('pointerup', 340, 300, { pointerType: 'touch', pointerId: 2, isPrimary: false });
    fire('pointerup', 300, 300, { pointerType: 'touch', pointerId: 1 });
    expect(clicks).toEqual([]);
  });

  it('does not click when the press is cancelled', () => {
    fire('pointerdown', 300, 300);
    fire('pointercancel', 300, 300);
    expect(clicks).toEqual([]);
  });

  it('reports a finished gesture at once when asked, and only once', () => {
    drag([
      [400, 300],
      [460, 300],
    ]);
    controller.update();
    expect(gestures).toEqual([]);
    // The view is still coasting. The report freezes it where it is: no jump ahead.
    const seen = controller.pose();
    controller.flushGesture();
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, seen);
    expectPose(controller.pose(), seen);
    // The rest of the inertia is gone: the view stays where it was reported.
    for (let i = 0; i < 30; i += 1) controller.update();
    expectPose(controller.pose(), seen);
    vi.advanceTimersByTime(1000);
    controller.flushGesture();
    expect(gestures).toHaveLength(1);
  });

  it('rests exactly where it reported the gesture, however late the next frame comes', () => {
    drag([
      [400, 300],
      [460, 300],
    ]);
    // Only a few frames are drawn before the view counts as still.
    for (let i = 0; i < 5; i += 1) controller.update();
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    for (let i = 0; i < 200; i += 1) controller.update();
    expectPose(controller.pose(), gestures[0]!);
  });

  it('starts a requested move from where the view is, without spending the inertia first', () => {
    drag([
      [400, 300],
      [460, 300],
    ]);
    controller.update();
    const seen = controller.pose();
    controller.moveTo(START);
    expectPose(controller.pose(), seen);
  });

  it('reports gestures that follow each other without a pause as one', () => {
    drag([
      [400, 300],
      [460, 300],
    ]);
    controller.update();
    vi.advanceTimersByTime(100);
    drag(
      [
        [400, 300],
        [400, 360],
      ],
      { button: 2 },
    );
    controller.update();
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(Math.abs(gestures[0]!.position[0])).toBeGreaterThan(0.01);
    expect(gestures[0]!.target[1]).not.toBeCloseTo(START.target[1], 3);
  });

  it('does not report a requested move as a gesture, nor what it overrides', () => {
    drag([
      [400, 300],
      [460, 300],
    ]);
    controller.setDamping(false);
    controller.moveTo(START);
    vi.advanceTimersByTime(1000);
    controller.flushGesture();
    expect(gestures).toEqual([]);
    expectPose(controller.pose(), START);
  });

  it('glides to a requested pose, the short way round', () => {
    const side: ViewPose = { position: [4.05, 0.82, 0], target: [0, 0.82, 0] };
    controller.moveTo(side);
    controller.update();
    expect(controller.pose().position[0]).toBeLessThan(1);
    vi.advanceTimersByTime(240);
    controller.update();
    const midway = controller.pose();
    expect(midway.position[0]).toBeGreaterThan(1);
    expect(midway.position[2]).toBeGreaterThan(1);
    expect(distance(midway)).toBeCloseTo(4.05, 5);
    vi.advanceTimersByTime(300);
    controller.update();
    expectPose(controller.pose(), side);
    // A requested move is not a gesture of the user.
    vi.advanceTimersByTime(1000);
    expect(gestures).toEqual([]);
  });

  it('says that it is busy until the view is at rest and the gesture is reported', () => {
    expect(controller.isBusy()).toBe(false);
    // A press that may still become a drag.
    fire('pointerdown', 400, 300);
    expect(controller.isBusy()).toBe(true);
    fire('pointermove', 460, 300);
    fire('pointermove', 520, 310);
    fire('pointerup', 520, 310);
    // Released, but the view is still coasting and nothing has been reported.
    controller.update();
    expect(controller.isBusy()).toBe(true);
    expect(gestures).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(controller.isBusy()).toBe(false);

    // A requested move keeps it busy from the request to the last frame of the move.
    controller.moveTo(START);
    expect(controller.isBusy()).toBe(true);
    vi.advanceTimersByTime(240);
    controller.update();
    expect(controller.isBusy()).toBe(true);
    vi.advanceTimersByTime(2000);
    controller.update();
    expect(controller.isBusy()).toBe(false);
    expectPose(controller.pose(), START);
  });

  it('is not busy after a click, which moves nothing', () => {
    drag([
      [400, 300],
      [401, 300],
    ]);
    controller.update();
    expect(clicks).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(controller.isBusy()).toBe(false);
  });

  it('jumps to a requested pose when motion is reduced', () => {
    const top: ViewPose = { position: [0, 3, 2], target: [0, 1, 0] };
    controller.setDamping(false);
    controller.moveTo(top);
    expectPose(controller.pose(), top);
  });

  it('stops listening when it is disposed', () => {
    controller.dispose();
    drag([
      [400, 300],
      [401, 300],
    ]);
    expect(clicks).toEqual([]);
  });
});
