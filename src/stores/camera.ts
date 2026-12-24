import { create } from 'zustand';

export type Vec3 = readonly [number, number, number];

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Vertical field of view of the main camera, in degrees. */
export const CAMERA_FOV = 30;

/**
 * Anterior view of the whole body (INT-021, INT-041). The model stands on the
 * origin facing +Z, so the camera sits on +Z. As measured in the reference
 * (ADD-20, research screenshot `03_01`), the body takes up four fifths of the
 * height of the view and stands a little above its middle, clear of the system
 * bar: at this distance the view is 2.05 m high at the body, which is 1.64 m
 * tall, and it looks at a point 7 cm below the middle of the body.
 */
export const DEFAULT_CAMERA_POSE: CameraPose = {
  position: [0, 0.75, 3.83],
  target: [0, 0.75, 0],
};

export function posesEqual(a: CameraPose, b: CameraPose, epsilon = 1e-3): boolean {
  const close = (p: Vec3, q: Vec3): boolean =>
    Math.abs(p[0] - q[0]) < epsilon &&
    Math.abs(p[1] - q[1]) < epsilon &&
    Math.abs(p[2] - q[2]) < epsilon;
  return close(a.position, b.position) && close(a.target, b.target);
}

interface CameraState {
  readonly pose: CameraPose;
  /**
   * Counts requests to move the view to `pose` (Home, undo, redo). A gesture
   * that has already moved the view stores its pose without raising it.
   */
  readonly moveRequest: number;
  /** True while the view is the default one; the Home button hides itself then. */
  readonly isDefault: boolean;
  /**
   * Goes with the last request to move: the point the view turns about
   * afterwards, which is the middle of a structure the view was sent to
   * (INT-141). Null after Home, undo and redo.
   */
  readonly pivot: Vec3 | null;
  /** Low-level setter. UI code uses the undoable actions in `actions.ts`. */
  setPose: (pose: CameraPose, options: { moveView: boolean; pivot?: Vec3 | null }) => void;
}

export const useCameraStore = create<CameraState>()((set) => ({
  pose: DEFAULT_CAMERA_POSE,
  moveRequest: 0,
  isDefault: true,
  pivot: null,
  setPose(pose, { moveView, pivot = null }) {
    set((state) => ({
      pose,
      isDefault: posesEqual(pose, DEFAULT_CAMERA_POSE),
      moveRequest: moveView ? state.moveRequest + 1 : state.moveRequest,
      // A gesture has moved the view already and has its own pivot.
      pivot: moveView ? pivot : state.pivot,
    }));
  },
}));
