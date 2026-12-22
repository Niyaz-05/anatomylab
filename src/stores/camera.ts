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
 * origin facing +Z, so the camera sits on +Z. It looks a little below
 * mid-body height, which lifts the body clear of the system bar; at this
 * distance a 1.70 m body fills about four fifths of the view height, as in
 * the reference screenshots.
 */
export const DEFAULT_CAMERA_POSE: CameraPose = {
  position: [0, 0.82, 4.05],
  target: [0, 0.82, 0],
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
  /** Low-level setter. UI code uses the undoable actions in `actions.ts`. */
  setPose: (pose: CameraPose, options: { moveView: boolean }) => void;
}

export const useCameraStore = create<CameraState>()((set) => ({
  pose: DEFAULT_CAMERA_POSE,
  moveRequest: 0,
  isDefault: true,
  setPose(pose, { moveView }) {
    set((state) => ({
      pose,
      isDefault: posesEqual(pose, DEFAULT_CAMERA_POSE),
      moveRequest: moveView ? state.moveRequest + 1 : state.moveRequest,
    }));
  },
}));
