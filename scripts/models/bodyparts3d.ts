import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PATHS, readJson } from '../../content-src/files';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { type MeshOrigin, originOf } from './sources';

/**
 * BodyParts3D (c) The Database Center for Life Science, licensed under
 * CC Attribution 4.0 International. The files are downloaded by
 * `pnpm models:fetch` and are not kept in the repository.
 *
 * The skeleton is built from release 3.0 at "polygon reduction 95 %", the
 * finest meshes the archive offers. Release 4.0 exists at 99 % only, with
 * about a quarter of the triangles, and its skeleton has other proportions
 * (docs/MODEL_PIPELINE.md, section 1.1). In release 3.0 every part is one file,
 * named after the ID of the part.
 */
export const BP3D = {
  release: '3.0',
  reduction: '95 %',
  archiveUrl:
    'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_95.zip',
  listUrl: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/parts_list_e.txt',
  dir: join('assets-src', 'bodyparts3d-3.0'),
  listFile: join('assets-src', 'bodyparts3d-3.0', 'download', 'parts_list_e.txt'),
  objDir: join('assets-src', 'bodyparts3d-3.0', 'obj'),
} as const;

/** Reads the list of parts: two columns, the ID of a part and its English name. */
export function parsePartList(text: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const line of text.split(/\r?\n/).slice(1)) {
    const [id, name] = line.split('\t');
    if (id && name) files.set(name, id);
  }
  return files;
}

/** Part name -> the name of its file, without the extension. */
export function loadPartFiles(): Map<string, string> {
  if (!existsSync(BP3D.listFile)) {
    throw new Error(`Missing ${BP3D.listFile}. Run "pnpm models:fetch" first.`);
  }
  return parsePartList(readFileSync(BP3D.listFile, 'utf8'));
}

export interface MeshSource {
  readonly meshId: string;
  readonly origin: MeshOrigin;
}

/** Every bone, tooth and cartilage mesh of the hierarchy, with where it comes from. */
export function skeletonSources(): MeshSource[] {
  const hierarchy = hierarchyFileSchema.parse(readJson(PATHS.skeletal));
  const sources: MeshSource[] = [];
  for (const node of hierarchy.nodes) {
    if (node.kind !== 'bone' && node.kind !== 'tooth' && node.kind !== 'cartilage') continue;
    for (const meshId of node.meshIds) {
      const origin = originOf(meshId);
      if (!origin) throw new Error(`scripts/models/sources.ts has no rule for ${meshId}`);
      sources.push({ meshId, origin });
    }
  }
  return sources;
}

/** The names of the BodyParts3D parts a mesh is made from. */
export function partNamesOf(origin: MeshOrigin): readonly string[] {
  if (origin.kind === 'parts') return origin.names;
  if (origin.kind === 'region') return [origin.of];
  return [];
}

/** The files needed for the given meshes. Fails when a part name is unknown. */
export function requiredFiles(
  sources: readonly MeshSource[],
  files: ReadonlyMap<string, string>,
): Set<string> {
  const needed = new Set<string>();
  for (const { meshId, origin } of sources) {
    for (const name of partNamesOf(origin)) {
      const file = files.get(name);
      if (!file) throw new Error(`BodyParts3D has no part named "${name}" (needed for ${meshId})`);
      needed.add(file);
    }
  }
  return needed;
}
