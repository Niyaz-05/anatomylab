import type { BufferGeometry } from 'three';
import type { GeometrySource, LoadedGeometries, LoadOptions, MeshDescriptor } from '../types';
import { buildFacet, type SideSign } from './facets';
import { ellipsoid, mirrorX } from './primitives';
import { placeholderShape } from './shapes';

/** Work is done in slices of this many milliseconds so the page stays responsive. */
const SLICE_MS = 12;

const sideOf = (meshId: string): SideSign =>
  meshId.endsWith('.left') ? 1 : meshId.endsWith('.right') ? -1 : 0;
const withoutSide = (meshId: string): string => meshId.replace(/\.(left|right)$/, '');

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Builds the placeholder skeleton in the browser. Solid meshes (bones, teeth)
 * come first; surface patches follow, because each is laid on its host.
 */
export const placeholderSource: GeometrySource = {
  kind: 'placeholder',

  async load(
    descriptors: readonly MeshDescriptor[],
    options: LoadOptions = {},
  ): Promise<LoadedGeometries> {
    const geometries = new Map<string, BufferGeometry>();
    const missing: string[] = [];
    const leftShapes = new Map<string, BufferGeometry | undefined>();
    const total = Math.max(1, descriptors.length);
    let done = 0;
    let sliceStart = now();

    const checkpoint = async (): Promise<void> => {
      if (now() - sliceStart < SLICE_MS) return;
      options.onProgress?.(done / total);
      await pause();
      options.signal?.throwIfAborted();
      sliceStart = now();
    };

    /** Something to show and pick in place of a mesh this source cannot make. */
    const marker = (meshId: string): BufferGeometry => {
      missing.push(meshId);
      return ellipsoid(
        [0.45 + 0.06 * (missing.length - 1), 0.03, 0],
        [0.02, 0.02, 0.02],
        [0, 0, 0],
        6,
      );
    };

    try {
      options.signal?.throwIfAborted();
      for (const descriptor of descriptors) {
        if (descriptor.hostMeshId !== undefined) continue;
        const base = withoutSide(descriptor.meshId);
        if (!leftShapes.has(base)) leftShapes.set(base, placeholderShape(base));
        const left = leftShapes.get(base);
        geometries.set(
          descriptor.meshId,
          !left
            ? marker(descriptor.meshId)
            : sideOf(descriptor.meshId) === -1
              ? mirrorX(left)
              : left.clone(),
        );
        done += 1;
        await checkpoint();
      }

      for (const descriptor of descriptors) {
        if (descriptor.hostMeshId === undefined) continue;
        const host = geometries.get(descriptor.hostMeshId);
        if (!host) {
          geometries.set(descriptor.meshId, marker(descriptor.meshId));
        } else {
          const targets = (descriptor.towardMeshIds ?? []).flatMap((meshId) => {
            const geometry = geometries.get(meshId);
            return geometry ? [{ side: sideOf(meshId), geometry }] : [];
          });
          geometries.set(
            descriptor.meshId,
            buildFacet({
              baseId: withoutSide(descriptor.meshId),
              side: sideOf(descriptor.meshId),
              host,
              targets,
            }),
          );
        }
        done += 1;
        await checkpoint();
      }
    } catch (error) {
      for (const geometry of geometries.values()) geometry.dispose();
      throw error;
    } finally {
      for (const shape of leftShapes.values()) shape?.dispose();
    }

    options.onProgress?.(1);
    return { geometries, missing };
  },
};
