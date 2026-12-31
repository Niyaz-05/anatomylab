import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { TriMesh } from './mesh';

/**
 * Keeps the refined, simplified and lit meshes of a build on disk. Baking the
 * light takes several minutes; with the cache a later build that only changes
 * what happens afterwards (cutting regions, articular surfaces, writing the
 * files) takes well under a minute. The key names everything the cached
 * meshes depend on, so a stale cache is never used.
 */
export interface CachedPiece {
  readonly key: string;
  mesh: TriMesh;
}

interface Entry {
  key: string;
  vertices: number;
  indices: number;
  /** What a muscle carries besides (fibres.ts), and a mesh whose light is not worked out yet. */
  fibre?: boolean;
  unlit?: boolean;
}

export function saveLevels(file: string, key: string, levels: readonly CachedPiece[][]): void {
  const header = {
    key,
    levels: levels.map((level) =>
      level.map((piece): Entry => ({
        key: piece.key,
        vertices: piece.mesh.positions.length / 3,
        indices: piece.mesh.indices.length,
        ...(piece.mesh.fibre ? { fibre: true } : {}),
        ...(piece.mesh.light ? {} : { unlit: true }),
      })),
    ),
  };
  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const chunks: Buffer[] = [Buffer.alloc(4), json];
  chunks[0]?.writeUInt32LE(json.length, 0);
  const push = (array: Float32Array | Uint32Array): void => {
    chunks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
  };
  for (const level of levels) {
    for (const { mesh } of level) {
      if (!mesh.normals || !mesh.bend) throw new Error('Only finished meshes are cached');
      push(mesh.positions);
      push(mesh.indices);
      push(mesh.normals);
      if (mesh.light) push(mesh.light);
      push(mesh.bend);
      if (mesh.fibre) push(mesh.fibre);
    }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat(chunks));
}

/** What a file holds, if it was made with this key. Without a key: whatever it holds. */
export function loadLevels(file: string, key?: string): CachedPiece[][] | null {
  if (!existsSync(file)) return null;
  const data = readFileSync(file);
  const length = data.readUInt32LE(0);
  const header = JSON.parse(data.toString('utf8', 4, 4 + length)) as {
    key: string;
    levels: Entry[][];
  };
  if (key !== undefined && header.key !== key) return null;
  let at = 4 + length;
  const take = <T extends Float32Array | Uint32Array>(
    Type: new (buffer: ArrayBuffer) => T,
    count: number,
  ): T => {
    const bytes = count * 4;
    // Copy: the typed array needs memory of its own, aligned to four bytes.
    const copy = data.buffer.slice(data.byteOffset + at, data.byteOffset + at + bytes);
    at += bytes;
    return new Type(copy);
  };
  return header.levels.map((level) =>
    level.map((entry) => ({
      key: entry.key,
      mesh: {
        positions: take(Float32Array, entry.vertices * 3),
        indices: take(Uint32Array, entry.indices),
        normals: take(Float32Array, entry.vertices * 3),
        ...(entry.unlit ? {} : { light: take(Float32Array, entry.vertices * 2) }),
        bend: take(Float32Array, entry.vertices),
        ...(entry.fibre ? { fibre: take(Float32Array, entry.vertices * 4) } : {}),
      },
    })),
  );
}
