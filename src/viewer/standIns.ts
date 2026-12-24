import { buildPlaceholders } from './placeholder/placeholderSource';
import type { LoadedGeometries, MeshDescriptor } from './types';

/**
 * Fills the gaps of a model file. A structure the file has no mesh for is
 * drawn as its schematic stand-in shape, so that it can still be seen and
 * selected; it is never left out. A missing surface is laid on the real mesh
 * of its bone. `missing` keeps naming those structures, so that the caller
 * can say which ones are not real.
 */
export async function withStandIns(
  loaded: LoadedGeometries,
  descriptors: readonly MeshDescriptor[],
  signal?: AbortSignal,
): Promise<LoadedGeometries> {
  if (loaded.missing.length === 0) return loaded;
  const missing = new Set(loaded.missing);
  const standIns = await buildPlaceholders(
    descriptors.filter((descriptor) => missing.has(descriptor.meshId)),
    { signal },
    loaded.geometries,
  );
  return {
    geometries: new Map([...loaded.geometries, ...standIns.geometries]),
    missing: loaded.missing,
  };
}
