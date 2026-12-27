import type { Vec3Tuple } from '../types';
import {
  type AreaSubject,
  type BoxPoint,
  fieldOf,
  NearestVertex,
  type PaintArea,
  toModel,
  toModelDirection,
} from './areas';

/**
 * A single point on a mesh, said by a rule and found on the geometry: the
 * measuring points of the skull are such points. Many of them are defined as
 * the place where bones or sutures meet, so they can be found from the bones
 * themselves. Like every computed place they are approximate (D-29).
 */
export type PaintPlace =
  /** Where this mesh comes nearest to all of the given meshes at once: where bones meet. */
  | { readonly type: 'meeting'; readonly meshIds: readonly string[] }
  /** The point furthest in a direction (across, up, forward), inside an area if one is given. */
  | { readonly type: 'extreme'; readonly toward: Vec3Tuple; readonly within?: PaintArea }
  /** The point of the surface nearest to a place of the box of the mesh. */
  | { readonly type: 'at'; readonly point: BoxPoint };

/** Bones that "meet" may be this far apart at most, in metres: a gap wider than that is no meeting. */
const REACH = 0.02;

/** The point a rule describes, or null when the mesh has no such point. */
export function placeOf(place: PaintPlace, subject: AreaSubject): Vec3Tuple | null {
  const { positions, frame } = subject;
  const count = Math.floor(positions.length / 3);
  let best = -1;

  if (place.type === 'meeting') {
    const partners = place.meshIds.map((meshId) => {
      const vertices = subject.others(meshId);
      return vertices ? new NearestVertex([vertices], REACH) : null;
    });
    if (partners.length === 0 || partners.some((partner) => partner === null)) return null;
    let least = REACH;
    for (let i = 0; i < count; i += 1) {
      // A point is as near to the meeting as the furthest of the bones is from it.
      let furthest = 0;
      for (const partner of partners) {
        const distance =
          partner?.distance(
            positions[i * 3] ?? 0,
            positions[i * 3 + 1] ?? 0,
            positions[i * 3 + 2] ?? 0,
          ) ?? REACH;
        if (distance > furthest) furthest = distance;
        if (furthest >= least) break;
      }
      if (furthest < least) {
        least = furthest;
        best = i;
      }
    }
  } else if (place.type === 'extreme') {
    const toward = toModelDirection(place.toward, frame);
    const inside = place.within ? fieldOf(place.within, subject) : null;
    let most = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < count; i += 1) {
      if (inside && (inside[i] ?? 0) <= 0) continue;
      const along =
        (positions[i * 3] ?? 0) * toward[0] +
        (positions[i * 3 + 1] ?? 0) * toward[1] +
        (positions[i * 3 + 2] ?? 0) * toward[2];
      if (along > most) {
        most = along;
        best = i;
      }
    }
  } else {
    const target = toModel(place.point, frame);
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < count; i += 1) {
      const distance = Math.hypot(
        (positions[i * 3] ?? 0) - target[0],
        (positions[i * 3 + 1] ?? 0) - target[1],
        (positions[i * 3 + 2] ?? 0) - target[2],
      );
      if (distance < least) {
        least = distance;
        best = i;
      }
    }
  }
  if (best < 0) return null;
  return [positions[best * 3] ?? 0, positions[best * 3 + 1] ?? 0, positions[best * 3 + 2] ?? 0];
}
