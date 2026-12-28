import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import { PATHS, ROOT } from '../../content-src/files';
import { BONE_TISSUE_ID } from '../../content-src/tissue';
import { boneTissue } from './boneTissue';
import { bakeLight } from './light';
import { otherFiles } from './manifest';
import { simplifierReady, simplifyCarrying, type TriMesh, triangleCount } from './mesh';
import { writeGlb } from './writeGlb';

/**
 * pnpm models:detail
 *
 * Builds the detailed models, which are made of formulas and need no source
 * files (D-81). Today there is one: a block of bone tissue. It is written like
 * the skeleton: one compressed .glb per level of detail, and an entry in
 * public/assets/manifest.json.
 */

const LIGHT = {
  rays: 48,
  selfReach: 0.08,
  sceneReach: 0.12,
  // Larger than the block: nothing in it is a closed room.
  enclosureReach: 3,
  creaseReach: 0.002,
} as const;
/**
 * How far each level of detail may lie from the model as it was computed, in
 * metres: the finest for a close look, the middle one for the view of the
 * whole block (a pixel is about a millimetre there), the last one for devices
 * without a graphics chip.
 */
const LEVELS = [0.0001, 0.0005, 0.0014] as const;

const log = (message: string): void => {
  process.stdout.write(`${message}\n`);
};
const trianglesOf = (meshes: ReadonlyMap<string, TriMesh>): number =>
  [...meshes.values()].reduce((sum, mesh) => sum + triangleCount(mesh), 0);

async function main(): Promise<void> {
  await Promise.all([simplifierReady(), MeshoptEncoder.ready]);
  const full = boneTissue();
  log(`Bone tissue: ${full.size} meshes, ${trianglesOf(full)} triangles`);
  // The light is worked out once, on every vertex there is; the levels keep what they need of it.
  bakeLight([...full.values()], LIGHT);
  log('Light worked out');

  const id = 'bone-tissue';
  const folder = join(ROOT, 'public', 'assets', id);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const lods = [];
  for (const [level, error] of LEVELS.entries()) {
    const meshes = new Map([...full].map(([key, mesh]) => [key, simplifyCarrying(mesh, error)]));
    const bytes = await writeGlb(meshes, id);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    const file = `${id}/${id}.lod${level}.${hash}.glb`;
    writeFileSync(join(ROOT, 'public', 'assets', file), bytes);
    const triangles = trianglesOf(meshes);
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
        systemId: BONE_TISSUE_ID,
        nodeIds: [...full.keys()].sort(),
        lods,
        geometryCompression: 'meshopt',
        textureCompression: 'none',
        // Fetched when it is asked for, and kept for offline use then.
        core: false,
        licence: { name: 'Our own model', holder: 'AnatomyLab project' },
      },
    ],
  };
  writeFileSync(PATHS.assetManifest, `${JSON.stringify(manifest, null, 2)}\n`);
}

await main();
