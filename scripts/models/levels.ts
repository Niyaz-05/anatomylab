import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PATHS, ROOT } from '../../content-src/files';
import { otherFiles } from './manifest';
import { boundsOf, diagonalOf, simplify, type TriMesh, triangleCount } from './mesh';
import { writeGlb } from './writeGlb';

/** What the builds of the later systems share: thinning to a budget, and writing the files. */

export const log = (message: string): void => {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`);
};

export const totalOf = (meshes: Iterable<TriMesh>): number => {
  let sum = 0;
  for (const mesh of meshes) sum += triangleCount(mesh);
  return sum;
};

const sizeFactor = (mesh: TriMesh): number =>
  Math.min(1, Math.max(0.3, diagonalOf(boundsOf(mesh)) / 0.1));

/** The same part on the other side of the body. */
export function mirrored({ positions, indices }: TriMesh): TriMesh {
  return {
    positions: positions.map((value, i) => (i % 3 === 0 ? -value : value)),
    // The other way round, so that the outside stays outside.
    indices: indices.map((_, i) => indices[i - (i % 3) + [0, 2, 1][i % 3]!] ?? 0),
  };
}

/** The meshes with one tolerance for all, chosen so that they add up to about `budget` triangles. */
export function thinTo(
  meshes: ReadonlyMap<string, TriMesh>,
  budget: number,
  /** Makes the tolerance of a mesh larger or smaller than its size says. */
  factorOf: (id: string) => number = () => 1,
): Map<string, TriMesh> {
  const thin = (tolerance: number): Map<string, TriMesh> =>
    new Map(
      [...meshes].map(([id, mesh]) => [
        id,
        simplify(mesh, tolerance * sizeFactor(mesh) * factorOf(id)),
      ]),
    );
  if (totalOf(meshes.values()) <= budget) return new Map(meshes);
  let low = 5e-6;
  let high = 4e-3;
  let best = thin(high);
  for (let round = 0; round < 8; round += 1) {
    const middle = Math.sqrt(low * high);
    const result = thin(middle);
    if (totalOf(result.values()) > budget) low = middle;
    else {
      high = middle;
      best = result;
    }
  }
  log(`  tolerance ${(high * 1000).toFixed(3)} mm -> ${totalOf(best.values())} triangles`);
  return best;
}

export interface SystemFiles {
  /** The name of the folder and of the entry in the manifest. */
  readonly id: string;
  readonly systemId: string;
  /** The name of the files. */
  readonly name: string;
  readonly licence: object;
  /** Written into the report beside the sizes. */
  readonly report: object;
}

/** Writes one file per level of detail, the entry in the manifest and a report of the sizes. */
export async function writeSystem(
  { id, systemId, name, licence, report }: SystemFiles,
  levels: readonly ReadonlyMap<string, TriMesh>[],
): Promise<void> {
  const directory = join(ROOT, 'public', 'assets', id);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const lods = [];
  for (const [level, meshes] of levels.entries()) {
    const bytes = await writeGlb(meshes, name);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    const file = `${id}/${name}.lod${level}.${hash}.glb`;
    writeFileSync(join(ROOT, 'public', 'assets', file), bytes);
    const triangles = totalOf(meshes.values());
    lods.push({ level, file, sizeBytes: bytes.byteLength, triangles });
    log(`Wrote ${file}: ${(bytes.byteLength / 1e6).toFixed(2)} MB, ${triangles} triangles`);
  }
  const manifest = {
    schemaVersion: 1,
    units: 'metres',
    upAxis: 'Y',
    forwardAxis: '+Z',
    files: [
      ...otherFiles(id),
      {
        id,
        systemId,
        nodeIds: [...(levels[0]?.keys() ?? [])].sort(),
        lods,
        geometryCompression: 'meshopt',
        textureCompression: 'none',
        // Fetched when the first part of the system is shown, and kept for offline use then.
        core: false,
        licence,
      },
    ],
  };
  writeFileSync(PATHS.assetManifest, `${JSON.stringify(manifest, null, 2)}\n`);
  const reportFile = join(ROOT, 'docs', 'measurements', `${name.replace(/s$/, '')}-build.json`);
  mkdirSync(dirname(reportFile), { recursive: true });
  writeFileSync(
    reportFile,
    `${JSON.stringify({ ...report, meshes: levels[0]?.size ?? 0, levels: lods }, null, 2)}\n`,
  );
}
