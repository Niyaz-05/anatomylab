import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { ROOT } from '../../content-src/files';
import { BP3D, loadPartFiles } from './bodyparts3d';
import { bridge, BRIDGES } from './bridges';
import { type CachedPiece, loadLevels, saveLevels } from './cache';
import { log, mirrored, thinTo, totalOf, writeSystem } from './levels';
import { bakeLight } from './light';
import {
  bendOf,
  compensate,
  computeNormals,
  fromBodyParts3d,
  measure,
  merge,
  parseObj,
  simplifierReady,
  simplify,
  subdivide,
  toLimit,
  translate,
  type TriMesh,
  vertexCount,
  weld,
  withoutFragments,
} from './mesh';
import { clearOfBones } from './clear';
import { shiftOf } from './place';
import { readSkeleton } from './skeletonMeshes';
import { BP3D4 } from './vesselFiles';
import { directoryOf, MIRROR, type VesselSource, vesselSources } from './vesselSources';
import { warpFromBones } from './warp';

/**
 * pnpm models:vessels
 *
 * Builds the heart, the arteries and the veins, onto the finished skeleton (run
 * `pnpm models:build` first). Three steps:
 *
 * 1. The files of a structure are read and joined. Those of release 4.0 are
 *    moved from the skeleton of that release onto ours (warp.ts); coarse ones are
 *    rounded. The result is kept on disk: this step takes minutes, the others one.
 * 2. What came to lie inside a bone is moved out of it (clear.ts), and a few breaks
 *    in the course of a large vessel are closed (bridges.ts).
 * 3. Three levels of detail, and the light. A vessel is shaded by itself alone:
 *    what lies around it is mostly switched off when it is looked at.
 * 4. The files and the entry in public/assets/manifest.json.
 */

/** Triangles per level of detail. */
const BUDGET = [520_000, 210_000, 80_000] as const;
/** Longer edges than this show as corners on a round vessel (metres). */
const COARSE = 0.0011;
const LIGHT = {
  rays: 24,
  selfReach: 0.03,
  sceneReach: 0.03,
  enclosureReach: 0.0001,
  creaseReach: 0.002,
} as const;
/** Change it when the code of step 1 changes: the structures on disk are then made again. */
const VERSION = 2;
/** How exactly a structure is kept on disk (metres): finer than any level needs. */
const KEPT = 0.00003;

const CACHE = join(ROOT, BP3D.dir, 'cache', 'vessels.bin');

const LICENCE = {
  name: 'Creative Commons Attribution 4.0 International',
  holder: 'The Database Center for Life Science (DBCLS)',
  spdx: 'CC-BY-4.0',
  url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
  attribution:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. ' +
    `The heart and its vessels are built from release ${BP3D.release} (polygon reduction ${BP3D.reduction}), ` +
    `all other vessels from release ${BP3D4.release} (polygon reduction ${BP3D4.reduction}). ` +
    'Changed for this app: converted, parts joined, smoothed and simplified; ' +
    'the vessels of release 4.0 moved by calculation onto the skeleton of release 3.0; ' +
    'breaks in the course of a few large vessels closed with computed pieces that are not part of BodyParts3D.',
};

/** Step 1. */
function prepare(
  sources: readonly VesselSource[],
  shift: readonly [number, number, number],
): CachedPiece[] {
  const warp = warpFromBones();
  log(`The move between the releases rests on ${warp.used} bones; not used: ${warp.left.join()}`);
  const meshes = new Map<string, TriMesh>();
  for (const { meshId, release, files } of sources) {
    const pieces = files.map((file) => {
      const name = file.replace(MIRROR, '');
      const text = readFileSync(join(directoryOf(release), `${name}.obj`), 'utf8');
      let mesh = weld(fromBodyParts3d(parseObj(text)));
      if (name !== file) mesh = mirrored(mesh);
      if (release === '4.0') {
        warp.mesh(mesh);
        if (measure(mesh).meanEdge > COARSE) mesh = toLimit(subdivide(compensate(mesh)));
      } else mesh = withoutFragments(mesh).mesh;
      return mesh;
    });
    const joined = pieces.length === 1 && pieces[0] ? pieces[0] : merge(pieces);
    translate(joined, ...shift);
    joined.normals = computeNormals(joined);
    meshes.set(meshId, simplify(joined, KEPT));
  }
  return [...meshes].map(([key, mesh]) => {
    mesh.normals = computeNormals(mesh);
    mesh.bend = bendOf(mesh, 0.002);
    return { key, mesh };
  });
}

/** Step 2, second half. */
function close(meshes: Map<string, TriMesh>): void {
  for (const { into, from, to, branch } of BRIDGES) {
    for (const side of ['left', 'right']) {
      const own = meshes.get(`${into}.${side}`);
      const a = meshes.get(`${from}.${side}`);
      const b = meshes.get(`${to}.${side}`);
      if (!own || !a || !b) throw new Error(`No ${from} or ${to} to close the gap between`);
      meshes.set(`${into}.${side}`, merge([own, bridge(a, b, branch)]));
    }
  }
}

async function main(): Promise<void> {
  if (!existsSync(BP3D.objDir)) throw new Error('Run "pnpm models:fetch" first.');
  await Promise.all([simplifierReady(), MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const { sources, unused } = vesselSources();
  log(`${sources.length} structures; files not used: ${unused.map(({ name }) => name).join('; ')}`);
  const skeleton = await readSkeleton(0);
  const shift = shiftOf(skeleton, loadPartFiles());
  const key = createHash('sha256')
    .update(
      JSON.stringify({
        VERSION,
        COARSE,
        sources: sources.map(({ meshId, files }) => [meshId, files]),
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
  const left = clearOfBones(finest, await readSkeleton(1));
  log(`Moved out of the bones; points still inside one, round by round: ${left.join(', ')}`);
  close(finest);
  for (const mesh of finest.values()) {
    mesh.normals = computeNormals(mesh);
    mesh.bend = bendOf(mesh, 0.002);
  }

  // Step 3.
  const level0 = thinTo(finest, BUDGET[0]);
  let vertices = 0;
  for (const mesh of level0.values()) {
    bakeLight([mesh], LIGHT);
    vertices += vertexCount(mesh);
  }
  log(`Light for ${vertices} vertices`);
  const level1 = thinTo(level0, BUDGET[1]);
  const level2 = thinTo(level1, BUDGET[2]);

  // Step 4.
  await writeSystem(
    {
      id: 'cardiovascular',
      systemId: 'system.cardiovascular',
      name: 'vessels',
      licence: LICENCE,
      report: {
        source: `BodyParts3D ${BP3D.release} (${BP3D.reduction}) and ${BP3D4.release} (${BP3D4.reduction})`,
        sourceFiles: sources.reduce((sum, { files }) => sum + files.length, 0),
      },
    },
    [level0, level1, level2],
  );
  log('Done.');
}

await main();
