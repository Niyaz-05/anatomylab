import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PATHS, readJson } from '../../content-src/files';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { type MeshOrigin, originOf } from './sources';

/**
 * BodyParts3D (c) The Database Center for Life Science, licensed under
 * CC Attribution 4.0 International. The files are downloaded by
 * `pnpm models:fetch` and are not kept in the repository.
 */
export const BP3D = {
  archiveUrl: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip',
  listUrl: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_element_parts.txt',
  dir: join('assets-src', 'bodyparts3d'),
  listFile: join('assets-src', 'bodyparts3d', 'download', 'isa_element_parts.txt'),
  objDir: join('assets-src', 'bodyparts3d', 'obj'),
} as const;

/** Part name -> the element files that make it up. */
export function loadElementIndex(): Map<string, string[]> {
  if (!existsSync(BP3D.listFile)) {
    throw new Error(`Missing ${BP3D.listFile}. Run "pnpm models:fetch" first.`);
  }
  const index = new Map<string, string[]>();
  for (const line of readFileSync(BP3D.listFile, 'utf8').split(/\r?\n/).slice(1)) {
    const [, name, element] = line.split('\t');
    if (!name || !element) continue;
    const list = index.get(name);
    if (list) list.push(element);
    else index.set(name, [element]);
  }
  return index;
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

/** The element files needed for the given meshes. Fails when a part name is unknown. */
export function requiredElements(
  sources: readonly MeshSource[],
  index: ReadonlyMap<string, readonly string[]>,
): Set<string> {
  const elements = new Set<string>();
  for (const { meshId, origin } of sources) {
    for (const name of partNamesOf(origin)) {
      const files = index.get(name);
      if (!files) throw new Error(`BodyParts3D has no part named "${name}" (needed for ${meshId})`);
      for (const file of files) elements.add(file);
    }
  }
  return elements;
}
