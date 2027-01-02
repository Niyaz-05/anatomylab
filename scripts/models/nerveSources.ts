import { PATHS, readJson } from '../../content-src/files';
import { NERVE_SHAPES } from '../../content-src/nervous/nerves';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { loadPartFiles } from './bodyparts3d';
import { splitMeshId } from './sources';

/** Where the shape of a part of the brain or of a nerve comes from. */
export interface NerveSource {
  readonly meshId: string;
  readonly release: '3.0' | '4.0' | 'drawn';
  /** The file, or the name of the drawing. */
  readonly file: string;
  /** Only the pieces on this side of the body are taken. */
  readonly only?: 'left' | 'right' | undefined;
}

/** The sources of every structure of the nervous system. */
export function nerveSources(): NerveSource[] {
  const files = loadPartFiles();
  const sources: NerveSource[] = [];
  for (const node of hierarchyFileSchema.parse(readJson(PATHS.nervous)).nodes) {
    const meshId = node.meshIds[0];
    if (meshId === undefined) continue;
    const { kind, slug, side } = splitMeshId(meshId);
    const from = NERVE_SHAPES.get(`${kind}.${slug}`);
    if (!from) throw new Error(`Nothing says where ${meshId} comes from`);
    if (from.startsWith('drawn:')) {
      sources.push({ meshId, release: 'drawn', file: from.slice(6) });
      continue;
    }
    const pair = /^(FJ\d+)\/(FJ\d+)$/.exec(from);
    if (pair) {
      const file = side === 'right' ? pair[2] : pair[1];
      sources.push({ meshId, release: '4.0', file: file ?? '' });
      continue;
    }
    const split = from.startsWith('split:');
    const name = from
      .replace(/^split:/, '')
      .replace('{side}', side ?? '')
      .replace('{other}', side === 'left' ? 'right' : 'left');
    const file = files.get(name);
    if (!file) throw new Error(`Release 3.0 has no part "${name}" (for ${meshId})`);
    sources.push({ meshId, release: '3.0', file, only: split ? side : undefined });
  }
  return sources;
}
