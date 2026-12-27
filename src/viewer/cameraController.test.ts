// @vitest-environment jsdom
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CameraController,
  type ClickPoint,
  MOVE_MS,
  NEAR_LIMIT,
  TURN_RATE,
  ZOOM_IN,
  ZOOM_OUT,
} from './cameraController';
import { pointAtFocusDepth, project, rayThrough, stateOf } from './cameraMath';
import type { Vec3Tuple, ViewPose } from './types';

const START: ViewPose = { position: [0, 0.75, 3.83], target: [0, 0.75, 0] };
/** The middle of the model the tests pretend to show. */
const CENTRE: Vec3Tuple = [0, 0.82, -0.01];
const VIEW = { width: 800, height: 600 };
const TAN = Math.tan((15 * Math.PI) / 180);
const ASPECT = VIEW.width / VIEW.height;

interface PointerInit {
  button?: number;
  /** Which buttons are down, as the browser reports them. Default: the one of `button`, none after a release. */
  buttons?: number;
  pointerId?: number;
  pointerType?: string;
}

/** The bit of each button in `buttons`: main, middle, right. */
const BUTTON_BITS = [1, 4, 2];

let element: HTMLDivElement;
let camera: PerspectiveCamera;
let controller: CameraController;
let clicks: ClickPoint[];
let doubleClicks: ClickPoint[];
let gestures: ViewPose[];
const invalidate = vi.fn();

const fire = (type: string, x: number, y: number, init: PointerInit = {}): void => {
  const held = type === 'pointerdown' || type === 'pointermove';
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: init.button ?? 0,
    buttons: init.buttons ?? (held ? (BUTTON_BITS[init.button ?? 0] ?? 0) : 0),
    pointerId: init.pointerId ?? 1,
    pointerType: init.pointerType ?? 'mouse',
  });
  // A browser stamps an event with the time of the input, on the clock the
  // test controls; jsdom would stamp it with the real time.
  Object.defineProperty(event, 'timeStamp', { value: performance.now() });
  element.dispatchEvent(event);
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

/** One notch of a mouse wheel at a place: up (in) is negative. */
const wheel = (deltaY: number, x = 400, y = 300, init: WheelEventInit = {}): WheelEvent => {
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    deltaY,
    ...init,
  });
  element.dispatchEvent(event);
  return event;
};

/** Lets time pass and draws frames, as the browser would. */
const frames = (count: number, ms = 16): void => {
  for (let i = 0; i < count; i += 1) {
    vi.advanceTimersByTime(ms);
    controller.update();
  }
};

const distance = (pose: ViewPose): number =>
  new Vector3(...pose.position).distanceTo(new Vector3(...pose.target));
const expectPose = (pose: ViewPose, expected: ViewPose, digits = 6): void => {
  pose.position.forEach((value, i) => {
    expect(value).toBeCloseTo(expected.position[i] ?? 0, digits);
  });
  pose.target.forEach((value, i) => {
    expect(value).toBeCloseTo(expected.target[i] ?? 0, digits);
  });
};
/** Where a point of the world is drawn, in pixels of the view. */
const drawnAt = (point: Vector3): { x: number; y: number } => {
  const seen = project(stateOf(controller.pose()), point, TAN, ASPECT);
  return { x: ((seen.x + 1) / 2) * VIEW.width, y: ((1 - seen.y) / 2) * VIEW.height };
};
/**
 * A stand-in for the model: a wall in the plane z = 0, as wide and as tall as
 * a body. Returns where the ray through a place of the picture meets it.
 */
const wallAt = (ndcX: number, ndcY: number): Vector3 | undefined => {
  const state = stateOf(controller.pose());
  const ray = rayThrough(state, ndcX, ndcY, TAN, ASPECT);
  if (Math.abs(ray.z) < 1e-9) return undefined;
  const along = -state.eye.z / ray.z;
  if (along <= 0) return undefined;
  const point = state.eye.clone().addScaledVector(ray, along);
  return Math.abs(point.x) <= 0.3 && point.y >= 0 && point.y <= 1.64 ? point : undefined;
};

/** The same wall further back, at z = -0.3: what is seen through a gap in the first one. */
const farWallAt = (ndcX: number, ndcY: number): Vector3 | undefined => {
  const state = stateOf(controller.pose());
  const ray = rayThrough(state, ndcX, ndcY, TAN, ASPECT);
  if (Math.abs(ray.z) < 1e-9) return undefined;
  const along = (-0.3 - state.eye.z) / ray.z;
  return along > 0 ? state.eye.clone().addScaledVector(ray, along) : undefined;
};
/** A place of the view in pixels as the picture counts it: -1 to 1 each way, +y up. */
const placeOf = (x: number, y: number): [number, number] => [
  (x / VIEW.width) * 2 - 1,
  1 - (y / VIEW.height) * 2,
];
const eyeOf = (pose: ViewPose): Vector3 => new Vector3(...pose.position);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  element = document.createElement('div');
  Object.defineProperty(element, 'clientWidth', { value: VIEW.width });
  Object.defineProperty(element, 'clientHeight', { value: VIEW.height });
  // jsdom has no pointer capture.
  element.setPointerCapture = () => undefined;
  element.releasePointerCapture = () => undefined;
  document.body.append(element);
  camera = new PerspectiveCamera(30, ASPECT, 0.02, 60);
  controller = new CameraController(camera, element, invalidate, START, {
    home: START,
    centre: CENTRE,
  });
  clicks = [];
  doubleClicks = [];
  gestures = [];
  controller.onClick = (point) => clicks.push(point);
  controller.onDoubleClick = (point) => doubleClicks.push(point);
  controller.onGestureEnd = (pose) => gestures.push(pose);
});

afterEach(() => {
  controller.dispose();
  element.remove();
  vi.useRealTimers();
});

describe('camera controller: clicks', () => {
  it('starts in the pose it is given, and puts the camera there', () => {
    expectPose(controller.pose(), START);
    expect(camera.position.toArray()).toEqual([0, 0.75, 3.83]);
    const forward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    expect(forward.z).toBeCloseTo(-1, 9);
  });

  it('treats a press that stays in place as a click and leaves the view alone', () => {
    drag([
      [400, 300],
      [402, 301],
    ]);
    frames(3);
    expect(clicks).toEqual([{ clientX: 402, clientY: 301, pointerType: 'mouse' }]);
    expectPose(controller.pose(), START);
    // Nothing moved, so there is no gesture to report and nothing to wait for.
    expect(controller.isBusy()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(gestures).toEqual([]);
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
    vi.advanceTimersByTime(1000);
    drag(
      [
        [300, 100],
        [305, 103],
      ],
      { pointerType: 'mouse' },
    );
    expect(clicks).toHaveLength(1);
  });

  it('never clicks with the right button, nor when the press is cancelled', () => {
    drag(
      [
        [400, 300],
        [400, 300],
      ],
      { button: 2 },
    );
    fire('pointerdown', 300, 300);
    fire('pointercancel', 300, 300);
    expect(clicks).toEqual([]);
  });

  it('never clicks when a second finger comes down', () => {
    fire('pointerdown', 300, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointerdown', 340, 300, { pointerType: 'touch', pointerId: 2 });
    fire('pointerup', 340, 300, { pointerType: 'touch', pointerId: 2 });
    fire('pointerup', 300, 300, { pointerType: 'touch', pointerId: 1 });
    expect(clicks).toEqual([]);
  });

  it('reports two quick clicks at one place as a click and a double-click', () => {
    drag([[400, 300]]);
    vi.advanceTimersByTime(150);
    drag([[401, 300]]);
    expect(clicks).toHaveLength(1);
    expect(doubleClicks).toEqual([{ clientX: 401, clientY: 300, pointerType: 'mouse' }]);
    // A third click starts over: it is a click, not another double-click.
    vi.advanceTimersByTime(150);
    drag([[401, 300]]);
    expect(clicks).toHaveLength(2);
    expect(doubleClicks).toHaveLength(1);
  });

  it('takes clicks that are slow, or apart, as two clicks', () => {
    drag([[400, 300]]);
    vi.advanceTimersByTime(600);
    drag([[400, 300]]);
    vi.advanceTimersByTime(100);
    drag([[430, 300]]);
    expect(clicks).toHaveLength(3);
    expect(doubleClicks).toEqual([]);
  });

  it('ends a press whose release it never heard, and does not follow a pointer that only hovers', () => {
    fire('pointerdown', 300, 300);
    fire('pointermove', 310, 300);
    fire('pointermove', 360, 300);
    const turned = controller.pose();
    expect(stateOf(turned).theta).toBeCloseTo(-60 * TURN_RATE, 9);
    // The button was let go over another window. The pointer comes back with nothing held.
    fire('pointermove', 500, 340, { buttons: 0 });
    fire('pointermove', 560, 380, { buttons: 0 });
    expectPose(controller.pose(), turned);
    // The turn is reported like any other, and nothing is left waiting.
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, turned);
    expect(controller.isBusy()).toBe(false);
    expect(clicks).toEqual([]);
  });

  it('ends a press when the browser takes the pointer away', () => {
    fire('pointerdown', 300, 300);
    fire('pointermove', 310, 300);
    fire('pointermove', 360, 300);
    const turned = controller.pose();
    fire('lostpointercapture', 360, 300);
    fire('pointermove', 420, 300);
    expectPose(controller.pose(), turned);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(controller.isBusy()).toBe(false);
    // After an ordinary release the same event means nothing.
    drag([[100, 100]]);
    fire('lostpointercapture', 100, 100);
    expect(clicks).toHaveLength(1);
    expect(controller.isBusy()).toBe(false);
  });

  it('stops listening when it is disposed', () => {
    controller.dispose();
    drag([
      [400, 300],
      [401, 300],
    ]);
    expect(wheel(-100).defaultPrevented).toBe(false);
    expect(clicks).toEqual([]);
  });
});

describe('camera controller: turning', () => {
  it('turns by 0.45 degrees for every pixel: 200 pixels are a quarter turn (ADD-21)', () => {
    expect(TURN_RATE * 200).toBeCloseTo(Math.PI / 2, 9);
    // The first three pixels decide that this is a drag; the 200 after them count.
    fire('pointerdown', 300, 300);
    fire('pointermove', 303, 300);
    fire('pointermove', 503, 300);
    vi.advanceTimersByTime(500);
    fire('pointerup', 503, 300);
    const pose = controller.pose();
    // The front of the model has followed the pointer to the right: the eye is on its right side.
    expect(pose.position[0]).toBeCloseTo(-3.84, 6);
    expect(pose.position[1]).toBeCloseTo(0.75, 6);
    expect(pose.position[2]).toBeCloseTo(-0.01, 6);
    expect(distance(pose)).toBeCloseTo(3.83, 9);
    expect(clicks).toEqual([]);
    expect(gestures).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, controller.pose());
  });

  it('does not jump when a drag begins', () => {
    fire('pointerdown', 400, 300);
    fire('pointermove', 403, 300); // still a click
    frames(1);
    expectPose(controller.pose(), START);
    fire('pointermove', 405, 300); // now a drag: only these last two pixels count
    const state = stateOf(controller.pose());
    expect(state.theta).toBeCloseTo(-2 * TURN_RATE, 9);
    fire('pointerup', 405, 300);
    expect(clicks).toEqual([]);
  });

  it('tilts up to the top view and stops there, without flipping over (ADD-22)', () => {
    fire('pointerdown', 400, 100);
    fire('pointermove', 400, 104);
    fire('pointermove', 400, 304);
    const top = controller.pose();
    expect(top.position[1]).toBeGreaterThan(4.5);
    fire('pointermove', 400, 580);
    expectPose(controller.pose(), top);
    fire('pointerup', 400, 580);
    // The eye stays on the side it was on.
    expect(top.position[2]).toBeGreaterThan(CENTRE[2]);
  });

  it('turns about the middle of the model while the whole model is in view (ADD-26)', () => {
    controller.surfaceAt = wallAt;
    const middle = new Vector3(...CENTRE);
    const before = drawnAt(middle);
    // Pressed far from the middle, on the model and beside it: it makes no difference.
    for (const start of [
      [430, 150],
      [80, 500],
    ] as const) {
      fire('pointerdown', start[0], start[1]);
      fire('pointermove', start[0] + 60, start[1] + 25);
      fire('pointermove', start[0] + 140, start[1] - 40);
      vi.advanceTimersByTime(300);
      fire('pointerup', start[0] + 140, start[1] - 40);
      const after = drawnAt(middle);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
    }
  });

  it('zoomed in, turns about the point of the model that was pressed (ADD-27)', () => {
    controller.surfaceAt = wallAt;
    for (let step = 0; step < 5; step += 1) {
      wheel(-100, 400, 300);
      frames(40);
    }
    vi.advanceTimersByTime(1000);
    const pressed = wallAt(330 / 400 - 1, 1 - 260 / 300);
    expect(pressed).toBeDefined();
    fire('pointerdown', 330, 260);
    fire('pointermove', 340, 262);
    fire('pointermove', 420, 300);
    vi.advanceTimersByTime(300);
    fire('pointerup', 420, 300);
    const after = drawnAt(pressed!);
    expect(after.x).toBeCloseTo(330, 6);
    expect(after.y).toBeCloseTo(260, 6);
  });

  it('zoomed in, a drag that starts on empty space turns about the place zoomed at (ADD-27)', () => {
    controller.surfaceAt = wallAt;
    const focus = wallAt(0, 0);
    expect(focus).toBeDefined();
    for (let step = 0; step < 5; step += 1) {
      wheel(-100, 400, 300);
      frames(40);
    }
    vi.advanceTimersByTime(1000);
    // Slide the wall out of the way, so that the press lands beside it.
    controller.surfaceAt = () => undefined;
    fire('pointerdown', 700, 100);
    fire('pointermove', 710, 100);
    fire('pointermove', 760, 140);
    vi.advanceTimersByTime(300);
    fire('pointerup', 760, 140);
    const after = drawnAt(focus!);
    expect(after.x).toBeCloseTo(400, 6);
    expect(after.y).toBeCloseTo(300, 6);
  });

  it('after a move to a structure, turns about the middle of that structure (INT-141)', () => {
    const structure: Vec3Tuple = [0.19, 1.2, -0.05];
    // A view that looks past the structure: it is left of the middle of the picture.
    const pose: ViewPose = { position: [0.3, 1.2, -0.8], target: [0.3, 1.2, -0.05] };
    controller.moveTo(pose, structure);
    frames(60);
    expectPose(controller.pose(), pose);
    const before = drawnAt(new Vector3(...structure));
    fire('pointerdown', 600, 450);
    fire('pointermove', 610, 450);
    fire('pointermove', 700, 420);
    vi.advanceTimersByTime(300);
    fire('pointerup', 700, 420);
    const after = drawnAt(new Vector3(...structure));
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(Math.abs(before.x - 400)).toBeGreaterThan(50);
  });

  it('coasts on after a quick release and comes to rest (INT-039)', () => {
    fire('pointerdown', 300, 300);
    for (let x = 310; x <= 400; x += 10) {
      vi.advanceTimersByTime(8);
      fire('pointermove', x, 300);
    }
    vi.advanceTimersByTime(4);
    fire('pointerup', 400, 300);
    const released = stateOf(controller.pose()).theta;
    frames(5);
    const coasting = stateOf(controller.pose()).theta;
    expect(coasting).toBeLessThan(released - 0.05);
    expect(controller.isBusy()).toBe(true);
    expect(gestures).toEqual([]);
    frames(120);
    const rest = controller.pose();
    expect(stateOf(rest).theta).toBeLessThan(coasting);
    // It has gone on by less than a quarter turn, and has stopped.
    expect(stateOf(rest).theta).toBeGreaterThan(released - Math.PI / 2);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, rest);
    frames(20);
    expectPose(controller.pose(), rest);
    expect(controller.isBusy()).toBe(false);
  });

  it('measures the speed by when the pointer moved, not by when the page heard of it', () => {
    // A busy page gets a whole drag at once: every event is handled in the same instant.
    const at = (type: string, x: number, time: number): void => {
      const event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: 300,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        pointerId: 1,
        pointerType: 'mouse',
      });
      Object.defineProperty(event, 'timeStamp', { value: time });
      element.dispatchEvent(event);
    };
    const start = performance.now();
    at('pointerdown', 300, start - 200);
    for (let step = 1; step <= 10; step += 1)
      at('pointermove', 300 + step * 10, start - 200 + step * 8);
    at('pointerup', 400, start - 116);
    const released = stateOf(controller.pose()).theta;
    frames(60);
    // 1.25 pixels a millisecond carry the view on by about 200 pixels: 90 degrees.
    const carried = released - stateOf(controller.pose()).theta;
    expect(carried).toBeGreaterThan(1.2);
    expect(carried).toBeLessThan(1.7);
  });

  it('takes the speed from the single movements a slow page gets in one piece', () => {
    // A page that draws ten frames a second hears of a flick in one event. The
    // browser can say what movements that event stands for.
    const start = performance.now();
    const moveAt = (x: number, time: number, parts: PointerEvent[] = []): PointerEvent => {
      const event = new PointerEvent('pointermove', {
        bubbles: true,
        clientX: x,
        clientY: 300,
        buttons: 1,
        pointerId: 1,
        pointerType: 'mouse',
      });
      Object.defineProperty(event, 'timeStamp', { value: time });
      Object.defineProperty(event, 'getCoalescedEvents', { value: () => parts });
      return event;
    };
    fire('pointerdown', 300, 300);
    vi.advanceTimersByTime(104);
    const parts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((step) =>
      moveAt(300 + step * 10, start + 20 + step * 8),
    );
    element.dispatchEvent(moveAt(400, start + 100, parts));
    fire('pointerup', 400, 300);
    const released = stateOf(controller.pose()).theta;
    expect(released).toBeCloseTo(-100 * TURN_RATE, 9);
    frames(60);
    // 1.25 pixels a millisecond, as in the test before this one.
    const carried = released - stateOf(controller.pose()).theta;
    expect(carried).toBeGreaterThan(1.2);
    expect(carried).toBeLessThan(1.7);
  });

  it('does not coast when the pointer was held still before the release (INT-039)', () => {
    fire('pointerdown', 300, 300);
    for (let x = 310; x <= 400; x += 10) {
      vi.advanceTimersByTime(8);
      fire('pointermove', x, 300);
    }
    vi.advanceTimersByTime(200);
    fire('pointerup', 400, 300);
    const released = controller.pose();
    frames(30);
    expectPose(controller.pose(), released);
  });

  it('stops coasting when the view is pressed again', () => {
    fire('pointerdown', 300, 300);
    for (let x = 310; x <= 400; x += 10) {
      vi.advanceTimersByTime(8);
      fire('pointermove', x, 300);
    }
    fire('pointerup', 400, 300);
    frames(3);
    fire('pointerdown', 500, 300);
    const held = controller.pose();
    frames(30);
    expectPose(controller.pose(), held);
    fire('pointerup', 500, 300);
    // The turn before the press is still reported; the press itself was a click.
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(clicks).toHaveLength(1);
  });

  it('turns from the keyboard as a drag does, and reports it', () => {
    controller.turnBy(0.2, 0);
    expect(stateOf(controller.pose()).theta).toBeCloseTo(-0.2, 9);
    controller.turnBy(0, 0.1);
    expect(stateOf(controller.pose()).phi).toBeCloseTo(Math.PI / 2 - 0.1, 9);
    expect(gestures).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
  });
});

describe('camera controller: zooming', () => {
  it('one step of the wheel multiplies the distance by 0.70, gliding there (ADD-23)', () => {
    const event = wheel(-100);
    // The page must not scroll.
    expect(event.defaultPrevented).toBe(true);
    // Nothing has moved yet: the zoom glides.
    expectPose(controller.pose(), START);
    frames(2);
    const under = distance(controller.pose());
    expect(under).toBeLessThan(3.83);
    expect(under).toBeGreaterThan(3.83 * ZOOM_IN);
    frames(60);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN, 9);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, controller.pose());
    expect(controller.isBusy()).toBe(false);
  });

  it('one step out multiplies the distance by 1.30', () => {
    wheel(100);
    frames(60);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_OUT, 9);
  });

  it('keeps the point under the pointer where it is, on the model and beside it (ADD-23)', () => {
    controller.surfaceAt = wallAt;
    const onModel = wallAt(350 / 400 - 1, 1 - 200 / 300);
    expect(onModel).toBeDefined();
    wheel(-100, 350, 200);
    frames(60);
    expect(drawnAt(onModel!).x).toBeCloseTo(350, 6);
    expect(drawnAt(onModel!).y).toBeCloseTo(200, 6);

    // Beside the model the point at the depth looked at is held.
    expect(wallAt(700 / 400 - 1, 1 - 100 / 300)).toBeUndefined();
    const beside = pointAtFocusDepth(
      stateOf(controller.pose()),
      700 / 400 - 1,
      1 - 100 / 300,
      TAN,
      ASPECT,
    );
    wheel(100, 700, 100);
    frames(60);
    expect(drawnAt(beside).x).toBeCloseTo(700, 6);
    expect(drawnAt(beside).y).toBeCloseTo(100, 6);
  });

  it('can draw the canvas as a part of a wider picture, as under a side bar (ADD-20)', () => {
    // The camera of the page itself says where a point is drawn on the canvas.
    const onCanvas = (point: Vector3): { x: number; y: number } => {
      camera.updateMatrixWorld();
      const seen = point.clone().project(camera);
      return { x: ((seen.x + 1) / 2) * VIEW.width, y: ((1 - seen.y) / 2) * VIEW.height };
    };
    const lookedAt = new Vector3(...START.target);
    expect(onCanvas(lookedAt).x).toBeCloseTo(VIEW.width / 2, 6);

    // The picture goes on for 72 pixels to the right of the canvas.
    controller.setBeside(0, 72);
    expect(camera.aspect).toBeCloseTo((VIEW.width + 72) / VIEW.height, 9);
    // What the camera looks at now stands in the middle of the wider picture.
    expect(onCanvas(lookedAt).x).toBeCloseTo((VIEW.width + 72) / 2, 6);
    expect(onCanvas(lookedAt).y).toBeCloseTo(VIEW.height / 2, 6);

    // Zooming over empty space still holds the place under the pointer.
    const state = stateOf(controller.pose());
    const held = pointAtFocusDepth(
      state,
      (700 / (VIEW.width + 72)) * 2 - 1,
      1 - 100 / 300,
      TAN,
      (VIEW.width + 72) / VIEW.height,
    );
    expect(onCanvas(held).x).toBeCloseTo(700, 6);
    wheel(-100, 700, 100);
    frames(60);
    expect(distance(controller.pose())).toBeCloseTo(distance(START) * ZOOM_IN, 6);
    expect(onCanvas(held).x).toBeCloseTo(700, 6);
    expect(onCanvas(held).y).toBeCloseTo(100, 6);

    // And a drag still turns about the middle of the model, which stays in its place.
    const middle = new Vector3(...CENTRE);
    controller.moveTo(START, null);
    frames(80);
    const before = onCanvas(middle);
    fire('pointerdown', 200, 300);
    fire('pointermove', 260, 320);
    fire('pointermove', 320, 280);
    vi.advanceTimersByTime(300);
    fire('pointerup', 320, 280);
    expect(distance(controller.pose())).toBeCloseTo(distance(START), 6);
    expect(onCanvas(middle).x).toBeCloseTo(before.x, 6);
    expect(onCanvas(middle).y).toBeCloseTo(before.y, 6);

    // Without anything beside it the canvas is the whole picture again.
    controller.setBeside(0, 0);
    expect(camera.aspect).toBeCloseTo(ASPECT, 9);
  });

  it('does not add up steps that arrive at once: a burst is one step (ADD-24, INT-035)', () => {
    for (let i = 0; i < 15; i += 1) wheel(-100);
    frames(80);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN, 9);
  });

  it('goes further when the steps come one after another while it glides (ADD-24)', () => {
    for (let i = 0; i < 5; i += 1) {
      wheel(-100);
      frames(1, 15);
    }
    frames(80);
    const enlarged = 3.83 / distance(controller.pose());
    // More than one step (1.43), far less than five (5.95).
    expect(enlarged).toBeGreaterThan(1.5);
    expect(enlarged).toBeLessThan(2.1);
  });

  it('adds up the small movements of a touchpad to no more than a step', () => {
    for (let i = 0; i < 4; i += 1) wheel(-25);
    frames(80);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN, 9);
  });

  it('stops zooming out two steps beyond the view of the whole model (ADD-25)', () => {
    for (let step = 0; step < 6; step += 1) {
      wheel(100);
      frames(60);
    }
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_OUT ** 2, 9);
    // At the limit there is nothing left to wait for.
    vi.advanceTimersByTime(1000);
    expect(controller.isBusy()).toBe(false);
  });

  it('ends two steps out from the opening view wherever the pointer is, also over the model (ADD-25)', () => {
    // A wall 20 cm in front of the plane the view looks at, like the front of the body.
    controller.surfaceAt = (x, y) => {
      const state = stateOf(controller.pose());
      const ray = rayThrough(state, x, y, TAN, ASPECT);
      return state.eye.clone().addScaledVector(ray, (0.2 - state.eye.z) / ray.z);
    };
    const held = controller.surfaceAt(...placeOf(520, 180))!;
    const reach = eyeOf(START).distanceTo(held);
    for (let step = 0; step < 2; step += 1) {
      wheel(100, 520, 180);
      frames(60);
    }
    const twoOut = controller.pose();
    expect(eyeOf(twoOut).distanceTo(held)).toBeCloseTo(reach * ZOOM_OUT ** 2, 9);
    expect(drawnAt(held).x).toBeCloseTo(520, 6);
    expect(drawnAt(held).y).toBeCloseTo(180, 6);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(2);
    // A third step is not even begun: nothing moves and nothing is reported.
    wheel(100, 520, 180);
    expect(controller.isBusy()).toBe(false);
    frames(60);
    expectPose(controller.pose(), twoOut);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(2);
  });

  it('stops zooming out at the same distance from the model, whatever it zooms at', () => {
    const far = eyeOf(START).distanceTo(new Vector3(...CENTRE)) * ZOOM_OUT ** 2;
    for (const [x, y] of [
      [400, 300],
      [90, 520],
      [700, 60],
    ] as const) {
      controller.moveTo(START);
      frames(80);
      for (let step = 0; step < 8; step += 1) {
        wheel(100, x, y);
        frames(60);
      }
      const away = eyeOf(controller.pose()).distanceTo(new Vector3(...CENTRE));
      expect(away).toBeLessThanOrEqual(far + 1e-9);
      expect(away).toBeGreaterThan(far / 1.04);
    }
  });

  it('keeps to its limits after zooming at something near and then at something far behind it', () => {
    // Up to the near limit on the wall...
    controller.surfaceAt = wallAt;
    for (let step = 0; step < 30; step += 1) {
      wheel(-100);
      frames(40);
    }
    expect(distance(controller.pose())).toBeCloseTo(NEAR_LIMIT, 6);
    // ...then on, through a gap, at what stands 30 cm behind it.
    controller.surfaceAt = farWallAt;
    const behind = farWallAt(0, 0)!;
    for (let step = 0; step < 30; step += 1) {
      wheel(-100);
      frames(40);
    }
    expect(eyeOf(controller.pose()).distanceTo(behind)).toBeCloseTo(NEAR_LIMIT, 9);
    // The view knows how far away the thing it looks at is: 8 cm, not a quarter of that.
    expect(distance(controller.pose())).toBeCloseTo(NEAR_LIMIT, 6);

    // Over empty space a step out is a step of that distance, not of millimetres.
    controller.surfaceAt = () => undefined;
    const before = eyeOf(controller.pose());
    wheel(100);
    frames(60);
    expect(eyeOf(controller.pose()).distanceTo(before)).toBeCloseTo(NEAR_LIMIT * 0.3, 6);

    // And zooming out over the far wall ends where it always ends.
    controller.surfaceAt = farWallAt;
    for (let step = 0; step < 40; step += 1) {
      wheel(100);
      frames(60);
    }
    const far = eyeOf(START).distanceTo(new Vector3(...CENTRE)) * ZOOM_OUT ** 2;
    const away = eyeOf(controller.pose()).distanceTo(new Vector3(...CENTRE));
    expect(away).toBeLessThanOrEqual(far + 1e-9);
    expect(away).toBeGreaterThan(far / 1.04);
    // From out there the whole model is in view again: a drag turns about its middle.
    controller.surfaceAt = wallAt;
    const middle = new Vector3(...CENTRE);
    const drawn = drawnAt(middle);
    fire('pointerdown', 300, 200);
    fire('pointermove', 310, 200);
    fire('pointermove', 380, 230);
    vi.advanceTimersByTime(300);
    fire('pointerup', 380, 230);
    expect(drawnAt(middle).x).toBeCloseTo(drawn.x, 6);
    expect(drawnAt(middle).y).toBeCloseTo(drawn.y, 6);
  });

  it('lets a step out take back a step in that is still under way, also at the far limit', () => {
    for (let step = 0; step < 3; step += 1) {
      wheel(100);
      frames(60);
    }
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_OUT ** 2, 9);
    // A step in, and at once a step out again. The view has not moved yet, so
    // there is no room to go out; but the two together are a small step in,
    // as they are anywhere else (0.7 times 1.3).
    wheel(-100);
    wheel(100);
    frames(80);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_OUT ** 2 * ZOOM_IN * ZOOM_OUT, 9);
  });

  it('does not go closer to the point it zooms at than its near limit', () => {
    controller.surfaceAt = wallAt;
    const focus = wallAt(0, 0)!;
    for (let step = 0; step < 30; step += 1) {
      wheel(-100);
      frames(40);
    }
    const eye = new Vector3(...controller.pose().position);
    expect(eye.distanceTo(focus)).toBeCloseTo(NEAR_LIMIT, 9);
    expect(drawnAt(focus).x).toBeCloseTo(400, 6);
  });

  it('zooms from the keyboard towards the middle of the view', () => {
    controller.zoomBy(1);
    frames(60);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN, 9);
    expectPose({ position: START.position, target: controller.pose().target }, START);
    controller.zoomBy(-1);
    frames(60);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN * ZOOM_OUT, 9);
  });

  it('zooms from the keyboard towards what the camera looks at, also under a side bar (ADD-20)', () => {
    controller.setBeside(0, 72);
    // Where the middle of the wider picture is on the canvas: 36 pixels right of its own middle.
    const asked: number[] = [];
    controller.surfaceAt = (x, y) => {
      asked.push(x, y);
      // The wall, found with the camera of the page itself, which knows about the wider picture.
      camera.updateMatrixWorld();
      const ray = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      return camera.position.clone().addScaledVector(ray, -camera.position.z / ray.z);
    };
    controller.zoomBy(1);
    frames(60);
    expect(asked[0]).toBeCloseTo((436 / 800) * 2 - 1, 9);
    expect(asked[1]).toBeCloseTo(0, 9);
    // The eye has gone straight ahead: the model does not slide sideways.
    const pose = controller.pose();
    expect(pose.position[0]).toBeCloseTo(0, 9);
    expect(pose.position[1]).toBeCloseTo(0.75, 9);
    expect(pose.position[2]).toBeCloseTo(3.83 * ZOOM_IN, 9);
    // Beside the model it is the same.
    controller.surfaceAt = () => undefined;
    controller.zoomBy(1);
    frames(60);
    expect(controller.pose().position[0]).toBeCloseTo(0, 9);
    expect(controller.pose().position[2]).toBeCloseTo(3.83 * ZOOM_IN ** 2, 9);
  });

  it('zooms with two fingers by as much as they move apart', () => {
    fire('pointerdown', 350, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointerdown', 450, 300, { pointerType: 'touch', pointerId: 2 });
    fire('pointermove', 300, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointermove', 500, 300, { pointerType: 'touch', pointerId: 2 });
    // The fingers are twice as far apart: the model is twice as large.
    expect(distance(controller.pose())).toBeCloseTo(3.83 / 2, 9);
    fire('pointerup', 500, 300, { pointerType: 'touch', pointerId: 2 });
    // The finger that is left does not start turning the view.
    fire('pointermove', 200, 350, { pointerType: 'touch', pointerId: 1 });
    expect(stateOf(controller.pose()).theta).toBeCloseTo(0, 9);
    fire('pointerup', 200, 350, { pointerType: 'touch', pointerId: 1 });
    expect(clicks).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
  });
});

describe('camera controller: sliding', () => {
  it('moves the view with the right button: the point pressed follows the pointer', () => {
    const held = new Vector3(0, 0.75, 0);
    expect(drawnAt(held).x).toBeCloseTo(400, 9);
    expect(drawnAt(held).y).toBeCloseTo(300, 9);
    fire('pointerdown', 400, 300, { button: 2 });
    fire('pointermove', 404, 300, { button: 2 });
    fire('pointermove', 480, 330, { button: 2 });
    fire('pointerup', 480, 330, { button: 2 });
    const pose = controller.pose();
    // The point that was pressed is under the pointer again.
    expect(drawnAt(held).x).toBeCloseTo(480, 6);
    expect(drawnAt(held).y).toBeCloseTo(330, 6);
    expect(distance(pose)).toBeCloseTo(3.83, 9);
    expect(stateOf(pose).theta).toBeCloseTo(0, 9);
    expect(clicks).toEqual([]);
  });

  it('moves the view with the middle button as well', () => {
    drag(
      [
        [400, 300],
        [404, 300],
        [440, 300],
      ],
      { button: 1 },
    );
    expect(controller.pose().target[0]).toBeLessThan(-0.05);
  });

  it('leaves the other buttons of a mouse to the browser', () => {
    drag(
      [
        [400, 300],
        [404, 300],
        [440, 300],
      ],
      { button: 3 },
    );
    expectPose(controller.pose(), START);
    expect(controller.isBusy()).toBe(false);
  });
});

describe('camera controller: reporting and requested moves', () => {
  it('reports a finished gesture at once when asked, and only once', () => {
    wheel(-100);
    frames(2);
    expect(gestures).toEqual([]);
    // The view is still gliding. The report stops it where it is: no jump ahead.
    const seen = controller.pose();
    controller.flushGesture();
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, seen);
    frames(30);
    expectPose(controller.pose(), seen);
    vi.advanceTimersByTime(1000);
    controller.flushGesture();
    expect(gestures).toHaveLength(1);
  });

  it('reports gestures that follow each other without a pause as one', () => {
    drag([
      [400, 300],
      [404, 300],
      [460, 300],
    ]);
    vi.advanceTimersByTime(100);
    drag(
      [
        [400, 300],
        [400, 304],
        [400, 360],
      ],
      { button: 2 },
    );
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(Math.abs(gestures[0]!.position[0])).toBeGreaterThan(0.01);
    expect(gestures[0]!.target[1]).not.toBeCloseTo(START.target[1], 3);
  });

  it('does not report while a button is still held', () => {
    fire('pointerdown', 400, 300);
    fire('pointermove', 404, 300);
    fire('pointermove', 460, 300);
    vi.advanceTimersByTime(5000);
    expect(gestures).toEqual([]);
    fire('pointerup', 460, 300);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
  });

  it('glides to a requested pose, the short way round', () => {
    const side: ViewPose = { position: [3.83, 0.75, 0], target: [0, 0.75, 0] };
    controller.moveTo(side);
    frames(1, 0);
    expect(controller.pose().position[0]).toBeLessThan(1);
    vi.advanceTimersByTime(MOVE_MS / 2);
    controller.update();
    const midway = controller.pose();
    expect(midway.position[0]).toBeCloseTo(3.83 * Math.SQRT1_2, 6);
    expect(midway.position[2]).toBeCloseTo(3.83 * Math.SQRT1_2, 6);
    expect(distance(midway)).toBeCloseTo(3.83, 6);
    vi.advanceTimersByTime(MOVE_MS / 2 + 20);
    controller.update();
    expectPose(controller.pose(), side);
    // A requested move is not a gesture of the user.
    vi.advanceTimersByTime(1000);
    expect(gestures).toEqual([]);
  });

  it('starts a requested move from where the view is, and reports nothing it overrides', () => {
    wheel(-100);
    frames(2);
    const seen = controller.pose();
    controller.moveTo(START);
    expectPose(controller.pose(), seen);
    frames(80);
    expectPose(controller.pose(), START);
    vi.advanceTimersByTime(1000);
    controller.flushGesture();
    expect(gestures).toEqual([]);
  });

  it('is not disturbed by the wheel or a drag while a requested move is running', () => {
    const side: ViewPose = { position: [3.83, 0.75, 0], target: [0, 0.75, 0] };
    controller.moveTo(side);
    frames(5);
    wheel(-100);
    drag([
      [400, 300],
      [404, 300],
      [470, 300],
    ]);
    frames(80);
    expectPose(controller.pose(), side);
    vi.advanceTimersByTime(1000);
    expect(gestures).toEqual([]);
  });

  it('begins a requested move with the first frame that shows it, however late that frame is', () => {
    const side: ViewPose = { position: [3.83, 0.75, 0], target: [0, 0.75, 0] };
    controller.moveTo(side);
    // The page is busy for a while (a selection is being drawn); then the first frame comes.
    vi.advanceTimersByTime(400);
    controller.update();
    expectPose(controller.pose(), START);
    frames(1, 16);
    expect(controller.pose().position[0]).toBeGreaterThan(0);
    expect(controller.pose().position[0]).toBeLessThan(0.01);
    frames(1, MOVE_MS);
    expectPose(controller.pose(), side);
  });

  it('lets a drag that was begun during a requested move take hold when the move is over', () => {
    controller.surfaceAt = wallAt;
    // To a view 60 cm in front of the wall: close enough to turn about what is pressed.
    const close: ViewPose = { position: [0.1, 1.1, 0.6], target: [0.1, 1.1, 0] };
    controller.moveTo(close);
    frames(5);
    // Pressed and dragged while the view is still on its way: nothing happens.
    fire('pointerdown', 330, 260);
    fire('pointermove', 345, 262);
    frames(80);
    expectPose(controller.pose(), close);
    // The button is still held. From here on the drag turns the view about the
    // point that is under the pointer now, in the view as it is now.
    const pressed = wallAt(...placeOf(345, 262))!;
    fire('pointermove', 425, 300);
    expect(stateOf(controller.pose()).theta).toBeCloseTo(-80 * TURN_RATE, 9);
    expect(drawnAt(pressed).x).toBeCloseTo(345, 6);
    expect(drawnAt(pressed).y).toBeCloseTo(262, 6);
    fire('pointermove', 445, 290);
    expect(drawnAt(pressed).x).toBeCloseTo(345, 6);
    vi.advanceTimersByTime(300);
    fire('pointerup', 445, 290);
    expect(clicks).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
  });

  it('lets a slide that a requested move interrupts go on from the new view', () => {
    controller.surfaceAt = wallAt;
    fire('pointerdown', 400, 300, { button: 2 });
    fire('pointermove', 404, 300, { button: 2 });
    fire('pointermove', 420, 310, { button: 2 });
    // Undo, say, pressed on the keyboard with the button still down.
    controller.flushGesture();
    const close: ViewPose = { position: [0.1, 1.1, 0.6], target: [0.1, 1.1, 0] };
    controller.moveTo(close);
    fire('pointermove', 430, 315, { button: 2 });
    frames(80);
    expectPose(controller.pose(), close);
    // The point that is under the pointer now follows it: six times as close, a
    // pixel slides the view by a sixth of what it did before the move.
    const held = wallAt(...placeOf(430, 315))!;
    fire('pointermove', 500, 280, { button: 2 });
    expect(drawnAt(held).x).toBeCloseTo(500, 6);
    expect(drawnAt(held).y).toBeCloseTo(280, 6);
    fire('pointerup', 500, 280, { button: 2 });
  });

  it('lets two fingers that a requested move interrupts start afresh, without a jump', () => {
    fire('pointerdown', 350, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointerdown', 450, 300, { pointerType: 'touch', pointerId: 2 });
    fire('pointermove', 340, 300, { pointerType: 'touch', pointerId: 1 });
    controller.flushGesture();
    const side: ViewPose = { position: [3.83, 0.75, 0], target: [0, 0.75, 0] };
    controller.moveTo(side);
    // The fingers go on moving while the view glides: they are 200 pixels apart at the end.
    fire('pointermove', 300, 300, { pointerType: 'touch', pointerId: 1 });
    fire('pointermove', 500, 300, { pointerType: 'touch', pointerId: 2 });
    frames(80);
    expectPose(controller.pose(), side);
    // Their first movement afterwards only says where they are now.
    fire('pointermove', 498, 300, { pointerType: 'touch', pointerId: 2 });
    expectPose(controller.pose(), side);
    // From 198 pixels apart to 396: twice as large, and no more.
    fire('pointermove', 696, 300, { pointerType: 'touch', pointerId: 2 });
    expect(distance(controller.pose())).toBeCloseTo(3.83 / 2, 6);
    fire('pointerup', 696, 300, { pointerType: 'touch', pointerId: 2 });
    fire('pointerup', 300, 300, { pointerType: 'touch', pointerId: 1 });
  });

  it('reports what the user did last when the view is taken away', () => {
    wheel(-100);
    frames(2);
    const seen = controller.pose();
    expect(gestures).toEqual([]);
    controller.dispose();
    expect(gestures).toHaveLength(1);
    expectPose(gestures[0]!, seen);
    // And nothing is left behind that would report again.
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
  });

  it('says that it is busy until the view is at rest and the gesture is reported', () => {
    expect(controller.isBusy()).toBe(false);
    // A press that may still become a drag.
    fire('pointerdown', 400, 300);
    expect(controller.isBusy()).toBe(true);
    fire('pointermove', 460, 300);
    fire('pointermove', 520, 310);
    fire('pointerup', 520, 310);
    // Released, but nothing has been reported yet.
    expect(controller.isBusy()).toBe(true);
    expect(gestures).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(gestures).toHaveLength(1);
    expect(controller.isBusy()).toBe(false);

    // A requested move keeps it busy from the request to the last frame of the move.
    controller.moveTo(START);
    expect(controller.isBusy()).toBe(true);
    frames(10);
    expect(controller.isBusy()).toBe(true);
    frames(80);
    expect(controller.isBusy()).toBe(false);
    expectPose(controller.pose(), START);
  });

  it('takes up another scope at once: a part of the model shown by itself, and back', () => {
    // A small bone at the knee, framed from 0.6 m.
    const bone: Vec3Tuple = [0.08, 0.42, -0.015];
    const framed: ViewPose = { position: [0.08, 0.42, 0.585], target: bone };
    controller.setScope({ home: framed, centre: bone }, framed);
    // At once, without a glide.
    expectPose(controller.pose(), framed);
    expect(controller.isBusy()).toBe(false);
    expect(gestures).toEqual([]);

    // The view turns about the middle of the bone now, not of the body.
    controller.turnBy(Math.PI / 3, 0);
    expect(eyeOf(controller.pose()).distanceTo(new Vector3(...bone))).toBeCloseTo(0.6, 6);
    expect(new Vector3(...controller.pose().target).distanceTo(new Vector3(...bone))).toBeLessThan(
      1e-6,
    );

    // Zooming out stops against the view of the bone, not against the view of the body.
    controller.setScope({ home: framed, centre: bone }, framed);
    for (let i = 0; i < 12; i += 1) {
      wheel(100);
      frames(12);
    }
    const out = distance(controller.pose());
    expect(out).toBeGreaterThan(0.6 * ZOOM_OUT);
    expect(out).toBeLessThan(0.6 * ZOOM_OUT ** 2 * 1.05);

    // And the whole model again, in the pose it was left in.
    controller.setScope({ home: START, centre: CENTRE }, START);
    expectPose(controller.pose(), START);
  });

  it('turns about the chosen structure again after a scope that was left', () => {
    const chosen: Vec3Tuple = [0.1, 0.45, 0];
    controller.moveTo(START, chosen);
    frames(90);
    const pivot = controller.turnsAbout();
    expect(pivot).toEqual(chosen);
    const bone: Vec3Tuple = [0.08, 0.42, -0.015];
    const framed: ViewPose = { position: [0.08, 0.42, 0.585], target: bone };
    controller.setScope({ home: framed, centre: bone }, framed);
    expect(controller.turnsAbout()).toBeNull();
    controller.setScope({ home: START, centre: CENTRE }, START, pivot);
    expect(controller.turnsAbout()).toEqual(chosen);
  });

  it('knows whether the user has moved the view since it was sent somewhere', () => {
    expect(controller.movedByUser).toBe(false);
    controller.turnBy(0.3, 0);
    expect(controller.movedByUser).toBe(true);
    // Measuring against something else leaves the view, and that knowledge, alone.
    const seen = controller.pose();
    controller.setLimits({ home: START, centre: CENTRE });
    expectPose(controller.pose(), seen);
    expect(controller.movedByUser).toBe(true);
    controller.moveTo(START);
    expect(controller.movedByUser).toBe(false);
    frames(90);
    controller.turnBy(0.3, 0);
    controller.setScope({ home: START, centre: CENTRE }, START);
    expect(controller.movedByUser).toBe(false);
  });

  it('drops a gesture that was not reported yet when the scope changes', () => {
    drag([
      [300, 300],
      [340, 300],
      [380, 300],
    ]);
    expect(controller.isBusy()).toBe(true);
    controller.setScope({ home: START, centre: CENTRE }, START);
    frames(40);
    // The move belonged to what was shown before.
    expect(gestures).toEqual([]);
    expect(controller.isBusy()).toBe(false);
    expectPose(controller.pose(), START);
  });

  it('puts the camera back after someone borrowed it for a picture of their own', () => {
    camera.position.set(9, 9, 9);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    controller.refresh();
    expect(camera.position.toArray()).toEqual([...START.position]);
    expect(camera.aspect).toBeCloseTo(ASPECT, 9);
  });

  it('with reduced motion nothing glides or coasts', () => {
    controller.setDamping(false);
    const top: ViewPose = { position: [0, 3, 2], target: [0, 1, 0] };
    controller.moveTo(top);
    expectPose(controller.pose(), top);
    controller.moveTo(START);
    expectPose(controller.pose(), START);

    wheel(-100);
    expect(distance(controller.pose())).toBeCloseTo(3.83 * ZOOM_IN, 9);

    fire('pointerdown', 300, 300);
    for (let x = 310; x <= 400; x += 10) {
      vi.advanceTimersByTime(8);
      fire('pointermove', x, 300);
    }
    fire('pointerup', 400, 300);
    const released = controller.pose();
    frames(30);
    expectPose(controller.pose(), released);
  });
});

describe('a tool that has the main button', () => {
  const log: string[] = [];
  const tool = {
    down: ({ x, y }: { x: number; y: number }) => log.push(`down ${x} ${y}`),
    move: ({ x, y }: { x: number; y: number }) => log.push(`move ${x} ${y}`),
    up: ({ x, y }: { x: number; y: number }) => log.push(`up ${x} ${y}`),
    cancel: () => log.push('cancel'),
  };
  beforeEach(() => {
    log.length = 0;
    controller.setTool(tool);
  });

  it('gets the presses, and the view stays where it is', () => {
    const before = controller.pose();
    drag([
      [100, 100],
      [101, 100],
      [150, 120],
    ]);
    // The tool hears of the smallest move: for a pen there is no slack.
    expect(log).toEqual(['down 100 100', 'move 101 100', 'move 150 120', 'up 150 120']);
    expect(controller.pose()).toEqual(before);
    expect(clicks).toHaveLength(0);
    expect(gestures).toHaveLength(0);
  });

  it('leaves the wheel and the right button to the view (our design)', () => {
    const before = controller.pose();
    drag(
      [
        [400, 300],
        [440, 300],
      ],
      { button: 2 },
    );
    expect(log).toEqual([]);
    expect(controller.pose()).not.toEqual(before);
  });

  it('loses the press to a second finger', () => {
    fire('pointerdown', 100, 100, { pointerType: 'touch', pointerId: 1 });
    fire('pointerdown', 200, 100, { pointerType: 'touch', pointerId: 2 });
    expect(log).toEqual(['down 100 100', 'cancel']);
    fire('pointermove', 260, 100, { pointerType: 'touch', pointerId: 2 });
    fire('pointerup', 260, 100, { pointerType: 'touch', pointerId: 2 });
    fire('pointerup', 100, 100, { pointerType: 'touch', pointerId: 1 });
    expect(log).toHaveLength(2);
  });

  it('is told when it is taken away in the middle of a press, and hears no more', () => {
    fire('pointerdown', 100, 100);
    controller.setTool(null);
    expect(log).toEqual(['down 100 100', 'cancel']);
    drag([
      [400, 300],
      [440, 300],
    ]);
    expect(log).toHaveLength(2);
  });
});
