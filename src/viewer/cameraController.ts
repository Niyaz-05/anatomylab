import { type Camera, MOUSE, Spherical, TOUCH, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { ViewPose } from './types';

/** A gesture counts as finished when the view has been still for this long. */
const SETTLE_MS = 220;
/** Duration of a requested move such as Home. */
const MOVE_MS = 480;
const ROTATE_SPEED = 0.9;
const PAN_SPEED = 1;
/**
 * A press that travels no further than this, in CSS pixels, is a click; beyond
 * it the press is a drag. A click never moves the view and a drag never
 * selects, so the two cannot be confused. Fingers wander more than a mouse.
 */
const CLICK_SLOP_PX: Readonly<Record<string, number>> = { mouse: 3, pen: 5, touch: 8 };

interface Press {
  readonly pointerId: number;
  readonly button: number;
  readonly x: number;
  readonly y: number;
  readonly slop: number;
  dragged: boolean;
}

/** Where a click landed, in client (viewport) coordinates. */
export interface ClickPoint {
  readonly clientX: number;
  readonly clientY: number;
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Move {
  readonly fromTarget: Vector3;
  readonly toTarget: Vector3;
  readonly from: Spherical;
  readonly to: Spherical;
  readonly startedAt: number;
}

/**
 * Owns the orbit controls of the main camera.
 *
 * - User gestures (orbit, zoom, pan) move the view directly; when the view
 *   has settled the final pose is reported once, so that one gesture becomes
 *   one undo step no matter how many pointer events it took. Gestures that
 *   follow each other without a pause are reported together.
 * - `moveTo` brings the view to a pose on request (Home, undo, redo). It
 *   swings round the target rather than cutting through the model.
 * - A press with the main button that stays in place is reported as a click.
 */
export class CameraController {
  onGestureEnd: (pose: ViewPose) => void = () => undefined;
  onClick: (point: ClickPoint) => void = () => undefined;

  private readonly camera: Camera;
  private readonly element: HTMLElement;
  private readonly controls: OrbitControls;
  private readonly invalidate: () => void;
  private press: Press | null = null;
  private move: Move | null = null;
  /** The user has moved the view since the last report. */
  private dirty = false;
  /** The view is being placed by the program, not by the user. */
  private placing = false;
  private gestureEnded = false;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private damping = true;

  constructor(camera: Camera, element: HTMLElement, invalidate: () => void, pose: ViewPose) {
    this.camera = camera;
    this.element = element;
    this.invalidate = invalidate;
    const controls = new OrbitControls(camera, element);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = ROTATE_SPEED;
    controls.panSpeed = PAN_SPEED;
    controls.zoomToCursor = true;
    controls.minDistance = 0.12;
    controls.maxDistance = 9;
    controls.screenSpacePanning = true;
    // Our design (not observed): the right or the middle button pans.
    controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN };
    controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
    controls.addEventListener('start', this.handleStart);
    controls.addEventListener('end', this.handleEnd);
    controls.addEventListener('change', this.handleChange);
    this.controls = controls;
    element.addEventListener('pointerdown', this.handlePointerDown);
    element.addEventListener('pointermove', this.handlePointerMove);
    element.addEventListener('pointerup', this.handlePointerUp);
    element.addEventListener('pointercancel', this.handlePointerUp);
    this.place(new Vector3(...pose.target), offsetOf(pose));
  }

  /** With reduced motion there is no inertia and requested moves are instant. */
  setDamping(enabled: boolean): void {
    this.damping = enabled;
    this.controls.enableDamping = enabled;
  }

  pose(): ViewPose {
    const { position } = this.camera;
    const { target } = this.controls;
    return {
      position: [position.x, position.y, position.z],
      target: [target.x, target.y, target.z],
    };
  }

  /**
   * True while the view is moving or is about to: a press is held, a requested
   * move is running, or a gesture has not yet come to rest and been reported.
   * The pose only changes when a frame is drawn, so two equal readings of it
   * do not show that the view is at rest; this does.
   */
  isBusy(): boolean {
    return (
      this.press !== null || this.move !== null || this.dirty || this.settleTimer !== undefined
    );
  }

  /**
   * Reports, now, a gesture that has ended but whose end has not been reported
   * yet (the view may still be coasting). Call it before acting on the pose:
   * otherwise a command issued within a moment of a gesture would start from
   * the pose before that gesture, and the gesture would be lost for Undo.
   */
  flushGesture(): void {
    this.report();
  }

  moveTo(pose: ViewPose): void {
    this.cancelSettle();
    this.stopInertia();
    // Whatever was not reported by now is overridden by this move.
    this.dirty = false;

    const toTarget = new Vector3(...pose.target);
    const to = offsetOf(pose);
    if (!this.damping) {
      this.place(toTarget, to);
      return;
    }
    const from = new Spherical().setFromVector3(
      new Vector3().subVectors(this.camera.position, this.controls.target),
    );
    // Turn the short way round.
    const turn = to.theta - from.theta;
    if (turn > Math.PI) from.theta += Math.PI * 2;
    if (turn < -Math.PI) from.theta -= Math.PI * 2;
    this.controls.enabled = false;
    this.move = {
      fromTarget: this.controls.target.clone(),
      toTarget,
      from,
      to,
      startedAt: performance.now(),
    };
    this.invalidate();
  }

  /** Call once per rendered frame. */
  update(): void {
    const move = this.move;
    if (!move) {
      if (this.controls.enabled) this.controls.update();
      return;
    }
    const t = Math.min(1, (performance.now() - move.startedAt) / MOVE_MS);
    const k = easeInOut(t);
    const target = new Vector3().lerpVectors(move.fromTarget, move.toTarget, k);
    const offset = new Spherical(
      move.from.radius + (move.to.radius - move.from.radius) * k,
      move.from.phi + (move.to.phi - move.from.phi) * k,
      move.from.theta + (move.to.theta - move.from.theta) * k,
    );
    this.place(target, offset);
    if (t >= 1) {
      this.move = null;
      this.controls.enabled = true;
    } else {
      this.invalidate();
    }
  }

  dispose(): void {
    this.cancelSettle();
    this.controls.removeEventListener('start', this.handleStart);
    this.controls.removeEventListener('end', this.handleEnd);
    this.controls.removeEventListener('change', this.handleChange);
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerUp);
    this.controls.dispose();
  }

  /**
   * Ends whatever inertia is left without letting it move the view. The
   * controls keep a remainder of each gesture and spend it over the following
   * frames. Frames stop being drawn once that movement is too small to see, so
   * a little of it stays behind; left alone it would nudge the view later, and
   * the pose reported for the gesture would not be the pose the view rests in.
   */
  private stopInertia(): void {
    const position = this.camera.position.clone();
    const target = this.controls.target.clone();
    this.placing = true;
    // Without damping, one update spends the remainder and forgets it...
    this.controls.enableDamping = false;
    this.controls.update();
    // ...and the view is put back where it was.
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.controls.update();
    this.controls.enableDamping = this.damping;
    this.placing = false;
  }

  private place(target: Vector3, offset: Spherical): void {
    this.placing = true;
    this.controls.target.copy(target);
    this.camera.position.setFromSpherical(offset).add(target);
    this.camera.lookAt(target);
    this.controls.update();
    this.placing = false;
    this.invalidate();
  }

  /** Tells the application where the user has moved the view to, once per move. */
  private report(): void {
    this.cancelSettle();
    if (!this.dirty) return;
    this.stopInertia();
    this.dirty = false;
    this.onGestureEnd(this.pose());
  }

  private cancelSettle(): void {
    this.gestureEnded = false;
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
  }

  private armSettle(): void {
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.report();
    }, SETTLE_MS);
  }

  /** While a press may still turn out to be a click, dragging has no effect on the view. */
  private holdDrag(held: boolean): void {
    this.controls.rotateSpeed = held ? 0 : ROTATE_SPEED;
    this.controls.panSpeed = held ? 0 : PAN_SPEED;
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary) {
      // A second finger makes it a gesture, never a click.
      if (this.press) this.press.dragged = true;
      this.holdDrag(false);
      return;
    }
    // Keep receiving the pointer when it leaves the view, so the press always ends.
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone, or the environment has no pointer capture.
    }
    this.press = {
      pointerId: event.pointerId,
      button: event.button,
      x: event.clientX,
      y: event.clientY,
      slop: CLICK_SLOP_PX[event.pointerType] ?? CLICK_SLOP_PX.mouse ?? 3,
      dragged: false,
    };
    this.holdDrag(true);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const press = this.press;
    if (!press || press.dragged || press.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > press.slop) {
      press.dragged = true;
      this.holdDrag(false);
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const press = this.press;
    if (press?.pointerId !== event.pointerId) return;
    this.press = null;
    this.holdDrag(false);
    if (event.type === 'pointerup' && !press.dragged && press.button === 0) {
      this.onClick({ clientX: event.clientX, clientY: event.clientY });
    }
  };

  private readonly handleStart = (): void => {
    this.cancelSettle();
  };

  private readonly handleEnd = (): void => {
    this.gestureEnded = true;
    this.armSettle();
  };

  private readonly handleChange = (): void => {
    this.invalidate();
    if (this.placing) return;
    this.dirty = true;
    // Inertia keeps the view moving after the pointer is released: wait for it.
    if (this.gestureEnded) this.armSettle();
  };
}

function offsetOf(pose: ViewPose): Spherical {
  return new Spherical().setFromVector3(
    new Vector3(
      pose.position[0] - pose.target[0],
      pose.position[1] - pose.target[1],
      pose.position[2] - pose.target[2],
    ),
  );
}
