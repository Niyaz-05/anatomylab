import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { PATHS, readJson, ROOT } from '../../content-src/files';
import { assetManifestSchema } from '../../src/domain/assets/manifest';
import type { TriMesh } from './mesh';

/** The meshes of a level of a finished model file, by mesh ID. */
export async function readModel(id: string, level: number): Promise<Map<string, TriMesh>> {
  const manifest = assetManifestSchema.parse(readJson(PATHS.assetManifest));
  const file = manifest.files
    .find((entry) => entry.id === id)
    ?.lods.find((lod) => lod.level === level)?.file;
  if (!file) throw new Error(`No model "${id}" in the manifest. Build it first.`);
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.read(join(ROOT, 'public', 'assets', file));
  const meshes = new Map<string, TriMesh>();
  for (const node of document.getRoot().listNodes()) {
    const primitive = node.getMesh()?.listPrimitives()[0];
    const positions = primitive?.getAttribute('POSITION')?.getArray();
    const indices = primitive?.getIndices()?.getArray();
    if (!positions || !indices) continue;
    meshes.set(node.getName(), {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
    });
  }
  return meshes;
}

/** The finished skeleton. */
export const readSkeleton = (level: number): Promise<Map<string, TriMesh>> =>
  readModel('skeletal', level);
