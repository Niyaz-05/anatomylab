import type { Box3 } from 'three';
import { Vector3 } from 'three';
import { basisOf, clampPhi, poseOf, stateOf } from './cameraMath';
import type { Vec3Tuple, ViewDirection, ViewPose } from './types';

/**
 * Framing: the view that shows one structure, as the reference does when a
 * structure is chosen in its tree (ADD-34 to ADD-38, ADD-42).
 *
 * The numbers below were read from the reference with a ruler on the screen;
 * the formula that ties them together is our reading, not something seen.
 */

/** Height of the view, as a multiple of the longest diagonal of the structure (ADD-36). */
export const FRAME_MARGIN = 1.2;
/** A small structure is not shown closer than this: the height of the view in metres (ADD-36). */
export const FRAME_MIN_HEIGHT = 0.3;
/**
 * The same limit for a structure that is shown by itself (Isolate and the
 * viewers that go with it). There the reference comes closer: the frontal bone
 * takes half the height of the window and the carpal bones a seventh
 * (ADD-79). With the sizes those bones have in our model, this limit gives
 * both shares to within what could be read from the screenshots.
 */
export const STAGE_MIN_HEIGHT = 0.2;
/**
 * A structure is shown from behind when its middle lies behind the middle of
 * the model by more than this (metres). Fitted to the sides seen in the
 * reference (ADD-37, ADD-38): with 0 the kneecap would be shown from behind,
 * and it is shown from the front.
 */
export const FRONT_BIAS = 0.006;

/** The model faces +Z: "front" looks at it from +Z, "behind" from -Z. */
export type FrameSide = 'front' | 'behind';

export interface FrameView {
  /** Size of the view in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** Tangent of half the vertical field of view. */
  readonly tanHalfFov: number;
}

export interface FrameOptions {
  /**
   * From which side: a fixed side, a direction given by its angles, or "keep"
   * to keep the direction of `from` (a double-click in the reference frames
   * without turning, ADD-30).
   */
  readonly side: FrameSide | 'keep' | ViewDirection;
  /** The view at the moment; only "keep" reads it. */
  readonly from: ViewPose;
  /** Where the middle of the structure goes: CSS pixels right of the middle of the view. */
  readonly shiftX?: number | undefined;
  /** The view never goes further away than this. */
  readonly maxDistance?: number | undefined;
  /** A small structure is not shown closer than this: the height of the view in metres. */
  readonly minHeight?: number | undefined;
}

export interface Framing {
  readonly pose: ViewPose;
  /** The middle of the structure; the view turns about it afterwards (INT-141). */
  readonly centre: Vec3Tuple;
}

/** The side a structure is shown from when nothing else is known about it (ADD-38). */
export function sideFor(box: Box3, modelCentreZ: number): FrameSide {
  const middle = (box.min.z + box.max.z) / 2;
  return middle < modelCentreZ - FRONT_BIAS ? 'behind' : 'front';
}

/** How far the camera stands from the middle of a structure of the given size. */
export function frameDistance(
  diagonal: number,
  view: FrameView,
  minHeight = FRAME_MIN_HEIGHT,
): number {
  const shown = Math.max(diagonal * FRAME_MARGIN, minHeight);
  // In an upright view the width is the smaller side, and the structure must fit that.
  const fit = Math.min(1, view.width / view.height);
  return shown / fit / (2 * view.tanHalfFov);
}

function directionOf(side: FrameOptions['side'], from: ViewPose): ViewDirection {
  if (side === 'keep') {
    const now = stateOf(from);
    return { theta: now.theta, phi: now.phi };
  }
  if (side === 'front') return { theta: 0, phi: Math.PI / 2 };
  if (side === 'behind') return { theta: Math.PI, phi: Math.PI / 2 };
  // Straight down and straight up are not views this camera has (ADD-22).
  return { theta: side.theta, phi: clampPhi(side.phi) };
}

/** The view that shows what is inside `box`. */
export function frameBox(box: Box3, view: FrameView, options: FrameOptions): Framing {
  const centre = box.getCenter(new Vector3());
  const diagonal = box.getSize(new Vector3()).length();
  const distance = Math.min(
    frameDistance(diagonal, view, options.minHeight),
    options.maxDistance ?? Number.POSITIVE_INFINITY,
  );

  // A level view from the front or from behind, a given direction, or the
  // direction the view has now.
  const { theta, phi } = directionOf(options.side, options.from);
  const { right, back } = basisOf(theta, phi);

  // The structure is put beside the middle of the picture, not in it: the eye
  // stands off to the side by as much as the shift is worth at that depth.
  const aspect = view.width / view.height;
  const shift = ((options.shiftX ?? 0) / (view.width / 2)) * distance * view.tanHalfFov * aspect;
  const eye = centre.clone().addScaledVector(back, distance).addScaledVector(right, -shift);
  return {
    pose: poseOf({ eye, theta, phi, distance }),
    centre: [centre.x, centre.y, centre.z],
  };
}
