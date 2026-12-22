import { type Camera, MOUSE, Spherical, TOUCH, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { ViewPose } from './types';

/** A gesture counts as finished when the view has been still for this long. */
const SETTLE_MS = 220;
/** Duration of a requested move such as Home. */
const MOVE_MS = 480;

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
 *   one undo step no matter how many pointer events it took.
 * - `moveTo` brings the view to a pose on request (Home, undo, redo). It
 *   swings round the target rather than cutting through the model.
 */
export class CameraController {
  onGestureEnd: (pose: ViewPose) => void = () => undefined;

  private readonly camera: Camera;
  private readonly controls: OrbitControls;
  private readonly invalidate: () => void;
  private move: Move | null = null;
  private gestureEnded = false;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private damping = true;

  constructor(camera: Camera, element: HTMLElement, invalidate: () => void, pose: ViewPose) {
    this.camera = camera;
    this.invalidate = invalidate;
    const controls = new OrbitControls(camera, element);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.9;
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

  moveTo(pose: ViewPose): void {
    this.cancelSettle();
    // Apply whatever inertia is left now, so that it cannot resume after the move.
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = this.damping;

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
    this.controls.dispose();
  }

  private place(target: Vector3, offset: Spherical): void {
    this.controls.target.copy(target);
    this.camera.position.setFromSpherical(offset).add(target);
    this.camera.lookAt(target);
    this.controls.update();
    this.invalidate();
  }

  private cancelSettle(): void {
    this.gestureEnded = false;
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
  }

  private armSettle(): void {
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined;
      this.gestureEnded = false;
      this.onGestureEnd(this.pose());
    }, SETTLE_MS);
  }

  private readonly handleStart = (): void => {
    this.cancelSettle();
  };

  private readonly handleEnd = (): void => {
    this.gestureEnded = true;
    this.armSettle();
  };

  private readonly handleChange = (): void => {
    this.invalidate();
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
