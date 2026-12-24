import { Box3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ellipsoid } from './placeholder/primitives';
import { withStandIns } from './standIns';
import type { LoadedGeometries, MeshDescriptor } from './types';

const DESCRIPTORS: MeshDescriptor[] = [
  { meshId: 'bone.femur.left', role: 'bone' },
  { meshId: 'bone.tibia.left', role: 'bone' },
  {
    meshId: 'feature.femur.medial-condyle.left',
    role: 'cartilage',
    hostMeshId: 'bone.femur.left',
    towardMeshIds: ['bone.tibia.left'],
  },
];

/** A ball, as a stand-in for the mesh of a model file. */
const ball = (centre: readonly [number, number, number], radius: number): BufferGeometry =>
  ellipsoid(centre, [radius, radius, radius], [0, 0, 0], 16);

const boundsOf = (geometry: BufferGeometry | undefined): Box3 => {
  if (!geometry) throw new Error('Expected a geometry');
  geometry.computeBoundingBox();
  return geometry.boundingBox ?? new Box3();
};

describe('stand-ins for what a model file lacks', () => {
  it('changes nothing when the file has every mesh', async () => {
    const loaded: LoadedGeometries = {
      geometries: new Map(DESCRIPTORS.map((item) => [item.meshId, ball([0, 0.5, 0], 0.02)])),
      missing: [],
    };

    expect(await withStandIns(loaded, DESCRIPTORS)).toBe(loaded);
  });

  it('draws a missing bone as its placeholder shape and keeps naming it as missing', async () => {
    const tibia = ball([0.09, 0.3, 0], 0.03);
    const loaded: LoadedGeometries = {
      geometries: new Map([['bone.tibia.left', tibia]]),
      missing: ['bone.femur.left', 'feature.femur.medial-condyle.left'],
    };

    const filled = await withStandIns(loaded, DESCRIPTORS);

    expect([...filled.geometries.keys()].sort()).toEqual(
      DESCRIPTORS.map((item) => item.meshId).sort(),
    );
    // The mesh of the file is passed on as it is.
    expect(filled.geometries.get('bone.tibia.left')).toBe(tibia);
    // A thigh bone is long: a real shape, not the small marker of an unknown mesh.
    const femur = boundsOf(filled.geometries.get('bone.femur.left'));
    expect(femur.max.y - femur.min.y).toBeGreaterThan(0.3);
    expect(filled.missing).toEqual(loaded.missing);
  });

  it('lays a missing surface on the real mesh of its bone', async () => {
    const femur = ball([0.09, 0.7, 0], 0.03);
    const loaded: LoadedGeometries = {
      geometries: new Map([
        ['bone.femur.left', femur],
        ['bone.tibia.left', ball([0.09, 0.62, 0], 0.03)],
      ]),
      missing: ['feature.femur.medial-condyle.left'],
    };

    const filled = await withStandIns(loaded, DESCRIPTORS);

    const surface = boundsOf(filled.geometries.get('feature.femur.medial-condyle.left'));
    const host = boundsOf(femur).expandByScalar(0.005);
    expect(host.containsBox(surface)).toBe(true);
    // It faces the partner: on the lower half of the ball, where the tibia is.
    expect(surface.max.y).toBeLessThan(0.7);
  });

  it('stops when the load is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const loaded: LoadedGeometries = { geometries: new Map(), missing: ['bone.femur.left'] };

    await expect(withStandIns(loaded, DESCRIPTORS, controller.signal)).rejects.toThrow();
  });
});
