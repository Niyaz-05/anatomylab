import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer';
import { PATHS, readJson, ROOT } from '../../content-src/files';
import { ATTACHMENTS } from '../../content-src/muscular/attachments';
import {
  ATTACHMENT_STEP,
  type AttachmentPlace,
  type AttachmentsFile,
} from '../../src/domain/content/attachments';
import { type AnatomyNode, hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { BP3D } from './bodyparts3d';
import { loadLevels } from './cache';
import { endsOf } from './fibres';
import { facingOf, type Footprint, footprintOf, outwardOf } from './footprints';
import type { TriMesh } from './mesh';
import { vertexCount } from './mesh';
import { endsInTip } from './muscleSources';
import { readSkeleton } from './skeletonMeshes';

/**
 * pnpm models:attachments
 *
 * Measures where every muscle lies on the bones it is attached to and writes
 * the places to content/attachments/muscular.json (F-52, DR-50, D-96). Run it
 * after `pnpm models:muscles`, whose parts on disk it reads. `--parts biceps`
 * measures a few muscles, prints them and writes nothing.
 */

const CACHE = join(ROOT, BP3D.dir, 'cache', 'muscles');

const toPlace = (
  meshId: string,
  bone: TriMesh,
  { points, radius }: Footprint,
): AttachmentPlace => ({
  meshId,
  radius: Math.round(radius / ATTACHMENT_STEP),
  points: points.flatMap((point) => point.map((value) => Math.round(value / ATTACHMENT_STEP))),
  outward: outwardOf(bone, points).map((value) => Math.round(value * 100)) as [
    number,
    number,
    number,
  ],
});

async function main(): Promise<void> {
  await MeshoptDecoder.ready;
  const at = process.argv.indexOf('--parts');
  const only = at < 0 ? undefined : process.argv[at + 1]?.split(',');
  const nodesOf = (path: string): AnatomyNode[] => hierarchyFileSchema.parse(readJson(path)).nodes;
  const bones = new Map(nodesOf(PATHS.skeletal).map((node) => [node.id, node]));
  const skeleton = await readSkeleton(0);
  const muscles: AttachmentsFile['muscles'] = {};
  const without: string[] = [];
  let places = 0;

  const all = nodesOf(PATHS.muscular);
  for (const [number, node] of all.entries()) {
    if (!only && number % 100 === 0) console.log(`${number} of ${all.length}`);
    const [meshId] = node.meshIds;
    const slug = node.id.split('.')[1] ?? '';
    const attachment = ATTACHMENTS[slug];
    if (meshId === undefined || !attachment) continue;
    if (only && !only.some((word) => slug.includes(word))) continue;
    const file = join(CACHE, `${meshId}.bin`);
    if (!existsSync(file)) throw new Error('Run "pnpm models:muscles" first.');
    const muscle = loadLevels(file)?.[0]?.[0]?.mesh;
    if (!muscle) throw new Error(`Nothing is stored for ${meshId}`);
    const targets = (ids: readonly string[] = []): (readonly [string, TriMesh])[] =>
      ids.flatMap((id) =>
        (bones.get(id)?.meshIds ?? []).flatMap((boneMesh) => {
          const mesh = skeleton.get(boneMesh);
          return mesh ? [[boneMesh, mesh] as const] : [];
        }),
      );
    const origin = targets(node.relations?.origin);
    const insertion = targets(node.relations?.insertion);
    const ends = endsOf(muscle, {
      origin: origin.map(([, mesh]) => mesh),
      insertion: insertion.map(([, mesh]) => mesh),
      originIsTip: endsInTip(slug, attachment[2]),
      insertionIsTip: endsInTip(slug, attachment[3]),
    });
    const everywhere = Array.from({ length: vertexCount(muscle) }, (_, vertex) => vertex);
    const placesOn = (
      list: readonly (readonly [string, TriMesh])[],
      end: readonly number[],
      name: string,
    ): AttachmentPlace[] =>
      list.flatMap(([boneMesh, bone]) => {
        // The end of the muscle as a whole may pass a bone by that it is said to reach.
        const found = footprintOf(muscle, end, bone) ?? footprintOf(muscle, everywhere, bone);
        if (!found) {
          without.push(`${node.id}: ${name} on ${boneMesh}`);
          return [];
        }
        if (only) {
          console.log(
            `${node.id} ${name} ${boneMesh}: ${found.points.length} dabs of ` +
              `${(found.radius * 1000).toFixed(1)} mm, gap ${(found.gap * 1000).toFixed(1)} mm`,
          );
        }
        return [toPlace(boneMesh, bone, found)];
      });
    const found = {
      facing: facingOf(
        muscle,
        [...origin, ...insertion].map(([, mesh]) => mesh),
      ),
      origin: placesOn(origin, ends.origin, 'origin'),
      insertion: placesOn(insertion, ends.insertion, 'insertion'),
    };
    places += found.origin.length + found.insertion.length;
    if (found.origin.length + found.insertion.length > 0) muscles[node.id] = found;
  }

  if (without.length > 0) console.log(`No place found for:\n  ${without.join('\n  ')}`);
  console.log(`${Object.keys(muscles).length} muscles with ${places} places`);
  if (only) return;
  const head = { schemaVersion: 1, generatedBy: 'pnpm models:attachments - do not edit by hand' };
  // One line per muscle keeps the file readable in a comparison and small on disk.
  const lines = Object.entries(muscles).map(
    ([id, entry]) => `    ${JSON.stringify(id)}: ${JSON.stringify(entry)}`,
  );
  const text = `{\n  "schemaVersion": ${head.schemaVersion},\n  "generatedBy": ${JSON.stringify(head.generatedBy)},\n  "muscles": {\n${lines.join(',\n')}\n  }\n}\n`;
  mkdirSync(dirname(PATHS.muscleAttachments), { recursive: true });
  writeFileSync(PATHS.muscleAttachments, text, 'utf8');
  console.log(`Wrote ${(text.length / 1024).toFixed(0)} kB`);
}

await main();
