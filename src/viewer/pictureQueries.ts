import { PerspectiveCamera, Vector3 } from 'three';
import { orientationOf, stateOf } from './cameraMath';
import {
  type CutPlane,
  cutField,
  type CutRegion,
  distanceTo,
  lineCrosses,
  planeThrough,
} from './cut';
import type { Model } from './model';
import { positionsOf } from './regions/arrays';
import type { PicturePoint, SurfacePoint, Vec3Tuple, ViewPose } from './types';

/**
 * What the tools ask the view: what is under a place of the picture, what a
 * line drawn on it crosses, and where a point of the model is drawn. Places of
 * the picture are CSS pixels from the top left corner of the canvas.
 */

/** The picture that is asked about. */
export interface Picture {
  readonly camera: PerspectiveCamera;
  readonly width: number;
  readonly height: number;
}

const tuple = (v: Vector3): Vec3Tuple => [v.x, v.y, v.z];
const across = ({ width }: Picture, x: number): number => (x / width) * 2 - 1;
const upward = ({ height }: Picture, y: number): number => 1 - (y / height) * 2;

/** The direction from the eye through a place of the picture. */
function rayThrough(picture: Picture, at: PicturePoint): Vector3 {
  const { camera } = picture;
  return new Vector3(across(picture, at.x), upward(picture, at.y), 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
}

/** Where a point of the model is drawn; with `pose`, where it would be drawn from there. */
export function projectPoint(
  picture: Picture,
  point: Vec3Tuple,
  pose?: ViewPose,
): PicturePoint | null {
  let { camera } = picture;
  if (pose) {
    const state = stateOf(pose);
    camera = new PerspectiveCamera().copy(camera, false);
    camera.position.copy(state.eye);
    orientationOf(state, camera.quaternion);
  }
  camera.updateMatrixWorld();
  const seen = new Vector3(...point).project(camera);
  if (seen.z > 1) return null;
  return { x: ((seen.x + 1) / 2) * picture.width, y: ((1 - seen.y) / 2) * picture.height };
}

/** What is front-most under a place of the picture. */
export function surfaceUnder(
  model: Model,
  picture: Picture,
  at: PicturePoint,
): SurfacePoint | null {
  const { camera } = picture;
  const hit = model.hit(camera, across(picture, at.x), upward(picture, at.y));
  if (!hit) return null;
  const toEye = camera.position.clone().sub(hit.point);
  const normal = hit.normal?.clone() ?? toEye.clone().normalize();
  // The skin of a mesh can be hit from its inner side, where it was cut open.
  if (normal.dot(toEye) < 0) normal.negate();
  const depth = toEye.dot(camera.getWorldDirection(new Vector3()).negate());
  return {
    meshId: hit.meshId,
    hostMeshId: model.hostOf(hit.meshId),
    point: tuple(hit.point),
    normal: tuple(normal),
    metresPerPixel: (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / picture.height,
  };
}

/**
 * The plane that holds the eye and a line on the picture. Its positive side
 * is the one on which `toward` lies. Null for a line without a length.
 */
export function planeOfLine(
  picture: Picture,
  from: PicturePoint,
  to: PicturePoint,
  toward: PicturePoint,
): CutPlane | null {
  const eye = tuple(picture.camera.position);
  const ray = (at: PicturePoint): Vec3Tuple => tuple(rayThrough(picture, at));
  const plane = planeThrough(eye, ray(from), ray(to));
  if (!plane) return null;
  const there = ray(toward);
  const side = distanceTo(plane, eye[0] + there[0], eye[1] + there[1], eye[2] + there[2]);
  return side >= 0 ? plane : [-plane[0], -plane[1], -plane[2], -plane[3]];
}

/** What the eye sees inside an outline on the picture. Null for an outline that encloses nothing. */
export function tubeOfOutline(
  picture: Picture,
  outline: readonly PicturePoint[],
): CutRegion | null {
  if (outline.length < 3) return null;
  const right = new Vector3();
  const up = new Vector3();
  const back = new Vector3();
  picture.camera.updateMatrixWorld();
  picture.camera.matrixWorld.extractBasis(right, up, back);
  const forward = back.negate();
  return {
    type: 'loop',
    eye: tuple(picture.camera.position),
    right: tuple(right),
    up: tuple(up),
    forward: tuple(forward),
    outline: outline.map((at) => {
      const ray = rayThrough(picture, at);
      const depth = ray.dot(forward);
      return [ray.dot(right) / depth, ray.dot(up) / depth] as const;
    }),
  };
}

/** The solid meshes in view that a line on the picture crosses, those behind others among them. */
export function meshesCrossed(
  model: Model,
  picture: Picture,
  from: PicturePoint,
  to: PicturePoint,
): string[] {
  const eye = picture.camera.position;
  const a = tuple(rayThrough(picture, from));
  const b = tuple(rayThrough(picture, to));
  const plane = planeThrough(tuple(eye), a, b);
  if (!plane) return [];
  const crossed: string[] = [];
  for (const [meshId, mesh] of model.solidMeshes()) {
    const { geometry } = mesh;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const ball = geometry.boundingSphere;
    // Most meshes lie clear of the line: their ball tells it at once.
    if (
      ball &&
      Math.abs(distanceTo(plane, ball.center.x, ball.center.y, ball.center.z)) > ball.radius
    ) {
      continue;
    }
    const index = geometry.getIndex()?.array ?? null;
    if (lineCrosses(tuple(eye), a, b, positionsOf(geometry), index)) crossed.push(meshId);
  }
  return crossed;
}

/** The solid meshes in view of which something lies inside an outline on the picture. */
export function meshesUnder(
  model: Model,
  picture: Picture,
  outline: readonly PicturePoint[],
): string[] {
  const region = tubeOfOutline(picture, outline);
  if (!region) return [];
  const found: string[] = [];
  for (const [meshId, mesh] of model.solidMeshes()) {
    if (cutField(region, positionsOf(mesh.geometry)).some((value) => value > 0)) found.push(meshId);
  }
  return found;
}
