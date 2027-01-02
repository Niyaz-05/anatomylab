import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { ROOT } from '../../content-src/files';
import { BP3D, loadPartFiles } from './bodyparts3d';
import { type CachedPiece, loadLevels, saveLevels } from './cache';
import { drawCord } from './cord';
import { log, thinTo, totalOf, writeSystem } from './levels';
import { bakeLight } from './light';
import {
  bendOf,
  compensate,
  computeNormals,
  fromBodyParts3d,
  measure,
  parseObj,
  pieceOfVertex,
  selectFaces,
  simplifierReady,
  simplify,
  subdivide,
  subMesh,
  toLimit,
  translate,
  type TriMesh,
  vertexCount,
  weld,
  withoutFragments,
} from './mesh';
import { type NerveSource, nerveSources } from './nerveSources';
import { shiftOf } from './place';
import { readSkeleton } from './skeletonMeshes';
import { BP3D4 } from './vesselFiles';
import { warpFromBones } from './warp';

/**
 * pnpm models:nerves
 *
 * Builds the brain, the spinal cord and the nerves, onto the finished skeleton
 * (run `pnpm models:build` first). Four steps:
 *
 * 1. The files of the brain are read; they are of release 3.0 and fit our skull as
 *    they are. The nerves of the eye socket are of release 4.0 and are moved onto our
 *    skull (warp.ts). The result is kept on disk.
 * 2. The spinal cord is drawn into the canal of our spine (cord.ts).
 * 3. Three levels of detail, and the light. The parts of the brain are shaded
 *    together, or the furrows between its folds would be bright; the cord and the
 *    nerves are shaded each by itself, as the vessels are.
 * 4. The files and the entry in public/assets/manifest.json.
 */

/** Triangles per level of detail. */
const BUDGET = [640_000, 240_000, 90_000] as const;
/** Longer edges than this show as corners on a round nerve (metres). */
const COARSE = 0.0008;
const BRAIN_LIGHT = {
  rays: 24,
  selfReach: 0.02,
  sceneReach: 0.02,
  enclosureReach: 0.0001,
  creaseReach: 0.002,
} as const;
const NERVE_LIGHT = { ...BRAIN_LIGHT, selfReach: 0.03, sceneReach: 0.03 } as const;
/** Change it when the code of step 1 changes: the structures on disk are then made again. */
const VERSION = 1;
/** How exactly a structure is kept on disk (metres): finer than any level needs. */
const KEPT = 0.00003;

const CACHE = join(ROOT, BP3D.dir, 'cache', 'nerves.bin');

const LICENCE = {
  name: 'Creative Commons Attribution 4.0 International',
  holder: 'The Database Center for Life Science (DBCLS)',
  spdx: 'CC-BY-4.0',
  url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
  attribution:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. ' +
    `The brain and the optic nerves are built from release ${BP3D.release} (polygon reduction ${BP3D.reduction}), ` +
    `the other nerves of the eye socket from release ${BP3D4.release} (polygon reduction ${BP3D4.reduction}). ` +
    'Changed for this app: converted, loose fragments left out, smoothed and simplified; ' +
    'the nerves of release 4.0 moved by calculation onto the skeleton of release 3.0. ' +
    'The spinal cord is drawn by the makers of this app and is not part of BodyParts3D.',
};

/** What is shaded as one: the brain, without the nerves that leave it. */
const isBrain = ({ meshId, release }: NerveSource): boolean =>
  release === '3.0' && meshId.startsWith('organ.');

/** Only the pieces of a part whose middle lies on one side of the brain. */
function onSide(mesh: TriMesh, side: 'left' | 'right'): TriMesh {
  const roots = pieceOfVertex(mesh);
  const sums = new Map<number, { x: number; n: number }>();
  for (let v = 0; v < vertexCount(mesh); v += 1) {
    const sum = sums.get(roots[v] ?? 0) ?? { x: 0, n: 0 };
    sum.x += mesh.positions[v * 3] ?? 0;
    sum.n += 1;
    sums.set(roots[v] ?? 0, sum);
  }
  const kept = selectFaces(mesh, (face) => {
    const sum = sums.get(roots[mesh.indices[face * 3] ?? 0] ?? 0);
    return sum !== undefined && sum.x / sum.n > MIDDLE === (side === 'left');
  });
  return subMesh(mesh, kept);
}
/** The plane between the halves of the brain, in the files of release 3.0 (metres). */
const MIDDLE = -0.0007;

/** Step 1. */
function prepare(
  sources: readonly NerveSource[],
  shift: readonly [number, number, number],
): CachedPiece[] {
  const warp = warpFromBones();
  return sources
    .filter(({ release }) => release !== 'drawn')
    .map(({ meshId, release, file, only }) => {
      const directory = release === '3.0' ? BP3D.objDir : BP3D4.objDir;
      const text = readFileSync(join(directory, `${file}.obj`), 'utf8');
      let mesh = weld(fromBodyParts3d(parseObj(text)));
      if (release === '4.0') {
        warp.mesh(mesh);
        if (measure(mesh).meanEdge > COARSE) mesh = toLimit(subdivide(compensate(mesh)));
      } else {
        if (only) mesh = onSide(mesh, only);
        mesh = withoutFragments(mesh).mesh;
        // A few small parts of the brain have a few hundred triangles only.
        if (mesh.indices.length < 3000) mesh = toLimit(subdivide(compensate(mesh)));
      }
      translate(mesh, ...shift);
      mesh = simplify(mesh, KEPT);
      mesh.normals = computeNormals(mesh);
      mesh.bend = bendOf(mesh, 0.002);
      return { key: meshId, mesh };
    });
}

async function main(): Promise<void> {
  if (!existsSync(BP3D.objDir)) throw new Error('Run "pnpm models:fetch" first.');
  await Promise.all([simplifierReady(), MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const sources = nerveSources();
  const skeleton = await readSkeleton(0);
  const shift = shiftOf(skeleton, loadPartFiles());
  const key = createHash('sha256')
    .update(
      JSON.stringify({
        VERSION,
        COARSE,
        sources: sources.map(({ meshId, file, only }) => [meshId, file, only]),
        shift: shift.map((value) => value.toFixed(5)),
      }),
    )
    .digest('hex');
  let pieces = loadLevels(CACHE, key)?.[0];
  if (!pieces) {
    pieces = prepare(sources, shift);
    saveLevels(CACHE, key, [pieces]);
  }
  const finest = new Map(pieces.map((piece) => [piece.key, piece.mesh]));
  log(`Step 1: ${finest.size} structures, ${totalOf(finest.values())} triangles`);

  // Step 2.
  const medulla = finest.get('organ.medulla-oblongata');
  if (!medulla) throw new Error('The cord has nothing to begin at');
  const { cord, horns, canal } = drawCord(await readSkeleton(1), medulla);
  const drawings = new Map(Object.entries({ cord, horns, canal }));
  for (const { meshId, release, file } of sources) {
    if (release !== 'drawn') continue;
    const mesh = drawings.get(file);
    if (!mesh) throw new Error(`There is no drawing "${file}" (for ${meshId})`);
    mesh.normals = computeNormals(mesh);
    mesh.bend = bendOf(mesh, 0.002);
    finest.set(meshId, mesh);
  }

  // Step 3.
  const level0 = thinTo(finest, BUDGET[0]);
  const meshOf = ({ meshId }: NerveSource): TriMesh[] => {
    const mesh = level0.get(meshId);
    return mesh ? [mesh] : [];
  };
  bakeLight(sources.filter(isBrain).flatMap(meshOf), BRAIN_LIGHT);
  for (const source of sources) if (!isBrain(source)) bakeLight(meshOf(source), NERVE_LIGHT);
  log('Light');
  const level1 = thinTo(level0, BUDGET[1]);
  const level2 = thinTo(level1, BUDGET[2]);

  // Step 4.
  await writeSystem(
    {
      id: 'nervous',
      systemId: 'system.nervous',
      name: 'nerves',
      licence: LICENCE,
      report: {
        source: `BodyParts3D ${BP3D.release} (${BP3D.reduction}) and ${BP3D4.release} (${BP3D4.reduction})`,
        drawn: sources.filter(({ release }) => release === 'drawn').length,
      },
    },
    [level0, level1, level2],
  );
  log('Done.');
}

await main();
