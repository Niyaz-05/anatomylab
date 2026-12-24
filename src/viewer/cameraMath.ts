import { Matrix4, Quaternion, Spherical, Vector3 } from 'three';
import type { Vec3Tuple, ViewPose } from './types';

/**
 * The geometry of the camera, kept apart from pointers and timers so that it
 * can be tested with numbers alone.
 *
 * The view never rolls: the horizon stays level. It is therefore described by
 * where the eye is, two angles and a distance. The angles are those of the
 * direction from the point looked at back to the eye: `theta` turns round the
 * vertical axis (0 when the eye is in front of the body, on +Z) and `phi` is
 * measured from straight above (a quarter turn when the eye is level).
 */
export interface ViewState {
  readonly eye: Vector3;
  readonly theta: number;
  readonly phi: number;
  /** Distance from the eye to the point looked at. */
  readonly distance: number;
}

/**
 * How close the view may come to looking straight down or straight up. The
 * reference stops there and never flips over (ADD-22). A hair short of the
 * pole keeps `theta` readable from a stored pose.
 */
export const POLE_MARGIN = 0.002;

export interface Basis {
  /** To the right of the picture. */
  readonly right: Vector3;
  /** To the top of the picture. */
  readonly up: Vector3;
  /** From the point looked at towards the eye. */
  readonly back: Vector3;
}

/** The three directions of a view with the given angles. Defined at the poles as well. */
export function basisOf(theta: number, phi: number): Basis {
  const back = new Vector3().setFromSphericalCoords(1, phi, theta);
  const right = new Vector3(Math.cos(theta), 0, -Math.sin(theta));
  const up = new Vector3().crossVectors(back, right);
  return { right, up, back };
}

export function clampPhi(phi: number): number {
  return Math.min(Math.PI - POLE_MARGIN, Math.max(POLE_MARGIN, phi));
}

export function stateOf(pose: ViewPose): ViewState {
  const eye = new Vector3(...pose.position);
  const offset = eye.clone().sub(new Vector3(...pose.target));
  const spherical = new Spherical().setFromVector3(offset);
  return {
    eye,
    theta: spherical.theta,
    phi: clampPhi(spherical.phi),
    distance: Math.max(spherical.radius, 1e-6),
  };
}

/** The point the view looks at. */
export function targetOf(state: ViewState): Vector3 {
  const { back } = basisOf(state.theta, state.phi);
  return state.eye.clone().addScaledVector(back, -state.distance);
}

export function poseOf(state: ViewState): ViewPose {
  const target = targetOf(state);
  return {
    position: [state.eye.x, state.eye.y, state.eye.z],
    target: [target.x, target.y, target.z],
  };
}

/** The rotation of a camera that shows this view. */
export function orientationOf(state: ViewState, into = new Quaternion()): Quaternion {
  const { right, up, back } = basisOf(state.theta, state.phi);
  return into.setFromRotationMatrix(new Matrix4().makeBasis(right, up, back));
}

/**
 * Turns the view about `pivot` by the given angles. The pivot keeps its place
 * in the picture, wherever in the picture it is: that is what "turning about
 * a point" means on screen (ADD-26, ADD-27). The tilt stops at the poles.
 */
export function turnAbout(
  state: ViewState,
  pivot: Vector3,
  deltaTheta: number,
  deltaPhi: number,
): ViewState {
  const before = basisOf(state.theta, state.phi);
  const toPivot = pivot.clone().sub(state.eye);
  // Where the pivot is as the camera sees it; this is what must not change.
  const x = toPivot.dot(before.right);
  const y = toPivot.dot(before.up);
  const z = toPivot.dot(before.back);
  const theta = state.theta + deltaTheta;
  const phi = clampPhi(state.phi + deltaPhi);
  const after = basisOf(theta, phi);
  const eye = pivot
    .clone()
    .addScaledVector(after.right, -x)
    .addScaledVector(after.up, -y)
    .addScaledVector(after.back, -z);
  return { eye, theta, phi, distance: state.distance };
}

/** How far in front of the eye a point is, measured along the direction of view. */
export function depthOf(state: ViewState, point: Vector3): number {
  return state.eye.clone().sub(point).dot(basisOf(state.theta, state.phi).back);
}

/**
 * Moves the eye towards `focus` (ratio below 1) or away from it (above 1).
 * Everything at the depth of `focus` grows or shrinks by 1 / ratio, and
 * `focus` itself keeps its place in the picture: zooming towards the pointer
 * (ADD-23).
 *
 * Afterwards the view looks at the depth of `focus`. The distance of a view
 * is thereby how far away the thing zoomed at really is, and not a count of
 * steps: a count goes wrong as soon as the view zooms at something near and
 * then, through a gap, at something far behind it. The choice of what the
 * view turns about and the depth at which empty space is held go by this
 * distance.
 */
export function zoomAbout(state: ViewState, focus: Vector3, ratio: number): ViewState {
  const eye = focus.clone().addScaledVector(state.eye.clone().sub(focus), ratio);
  const depth = depthOf(state, focus);
  // A point beside or behind the eye has no depth to look at; the view keeps its own.
  const distance = (depth > 1e-6 ? depth : state.distance) * ratio;
  return { eye, theta: state.theta, phi: state.phi, distance };
}

/** Slides the view: `right` and `up` are metres along the picture. */
export function slide(state: ViewState, right: number, up: number): ViewState {
  const basis = basisOf(state.theta, state.phi);
  const eye = state.eye.clone().addScaledVector(basis.right, right).addScaledVector(basis.up, up);
  return { ...state, eye };
}

/** The direction of the ray through a point of the picture (-1 to 1 each way, +y up). */
export function rayThrough(
  state: ViewState,
  ndcX: number,
  ndcY: number,
  tanHalfFov: number,
  aspect: number,
): Vector3 {
  const { right, up, back } = basisOf(state.theta, state.phi);
  return new Vector3()
    .addScaledVector(back, -1)
    .addScaledVector(right, ndcX * tanHalfFov * aspect)
    .addScaledVector(up, ndcY * tanHalfFov)
    .normalize();
}

/**
 * The point under a place of the picture at the depth of the point looked at:
 * what the pointer "holds" when there is no surface under it.
 */
export function pointAtFocusDepth(
  state: ViewState,
  ndcX: number,
  ndcY: number,
  tanHalfFov: number,
  aspect: number,
): Vector3 {
  const { right, up, back } = basisOf(state.theta, state.phi);
  const reach = state.distance * tanHalfFov;
  return state.eye
    .clone()
    .addScaledVector(back, -state.distance)
    .addScaledVector(right, ndcX * reach * aspect)
    .addScaledVector(up, ndcY * reach);
}

/** Where a point is in the picture (-1 to 1 each way), and how far in front of the eye. */
export function project(
  state: ViewState,
  point: Vector3,
  tanHalfFov: number,
  aspect: number,
): { x: number; y: number; depth: number } {
  const { right, up, back } = basisOf(state.theta, state.phi);
  const offset = point.clone().sub(state.eye);
  const depth = -offset.dot(back);
  const reach = Math.max(depth, 1e-9) * tanHalfFov;
  return { x: offset.dot(right) / (reach * aspect), y: offset.dot(up) / reach, depth };
}

/** The shorter way round from one angle to another, as a signed difference. */
export function shortestTurn(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  if (turn < -Math.PI) return turn + Math.PI * 2;
  return turn;
}

/**
 * A view part of the way from one to another. The point looked at moves in a
 * straight line while the eye swings round it, so a move from the front to the
 * back goes round the model and not through it.
 */
export function blend(from: ViewState, to: ViewState, amount: number): ViewState {
  const target = targetOf(from).lerp(targetOf(to), amount);
  const theta = from.theta + shortestTurn(from.theta, to.theta) * amount;
  const phi = from.phi + (to.phi - from.phi) * amount;
  const distance = from.distance + (to.distance - from.distance) * amount;
  const eye = target.addScaledVector(basisOf(theta, phi).back, distance);
  return { eye, theta, phi, distance };
}

export const tupleOf = (vector: Vector3): Vec3Tuple => [vector.x, vector.y, vector.z];
