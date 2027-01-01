import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BP3D } from './bodyparts3d';
import { boundsOf, centreOf, fromBodyParts3d, parseObj, type TriMesh } from './mesh';

/** A part of release 3.0, as it stands in its file. */
export const readPart = (file: string): TriMesh =>
  fromBodyParts3d(parseObj(readFileSync(join(BP3D.objDir, `${file}.obj`), 'utf8')));

/**
 * How far the skeleton was moved when it was stood on the origin (build.ts,
 * step 2). Read off one foot bone per side and checked against a bone far away
 * from them, so that what is added later and the bones are sure to share one place.
 */
export function shiftOf(
  skeleton: ReadonlyMap<string, TriMesh>,
  files: ReadonlyMap<string, string>,
): [number, number, number] {
  const shiftBy = (meshId: string, part: string): [number, number, number] => {
    const built = skeleton.get(meshId);
    const file = files.get(part);
    if (!built || !file) throw new Error(`Cannot compare ${meshId} with "${part}"`);
    const a = centreOf(boundsOf(built));
    const b = centreOf(boundsOf(readPart(file)));
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  };
  const shifts = [
    shiftBy('bone.calcaneus.left', 'left calcaneus'),
    shiftBy('bone.calcaneus.right', 'right calcaneus'),
    shiftBy('bone.humerus.left', 'left humerus'),
    shiftBy('bone.mandible', 'mandible'),
  ];
  const mean = [0, 1, 2].map((k) => shifts.reduce((sum, s) => sum + (s[k] ?? 0), 0) / 4);
  for (const shift of shifts) {
    const off = Math.hypot(...shift.map((value, k) => value - (mean[k] ?? 0)));
    // The two are not the same mesh: the built one is smoothed and thinned.
    if (off > 0.0006)
      throw new Error(`The skeleton stands elsewhere: ${(off * 1000).toFixed(2)} mm`);
  }
  return [mean[0] ?? 0, mean[1] ?? 0, mean[2] ?? 0];
}
