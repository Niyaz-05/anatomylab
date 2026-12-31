import {
  Box3,
  type BufferGeometry,
  type MeshPhysicalMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { structuresOf, table } from '@/features/anatomy/anatomy';
import { type LoadedGeometries, type MeshDescriptor, Model, placeholderSource } from '@/viewer';
import { viewportTokens } from '@/design-system/tokens';
import { CAMERA_FOV, DEFAULT_CAMERA_POSE } from '@/stores/camera';
import { createDisplayStates, createMeshDescriptors, selectedMeshIdsOf } from './descriptors';

const descriptors = createMeshDescriptors('system.skeletal');
let loaded: LoadedGeometries;
let buildMs = 0;

const boxOf = (geometry: BufferGeometry): Box3 => {
  geometry.computeBoundingBox();
  return geometry.boundingBox ?? new Box3();
};
const centerOf = (meshId: string): Vector3 => {
  const geometry = loaded.geometries.get(meshId);
  if (!geometry) throw new Error(`No geometry for ${meshId}`);
  return boxOf(geometry).getCenter(new Vector3());
};

beforeAll(async () => {
  const start = performance.now();
  loaded = await placeholderSource.load(descriptors);
  buildMs = performance.now() - start;
});

describe('mesh descriptors', () => {
  it('describe every mesh of the hierarchy exactly once', () => {
    const expected = structuresOf('system.skeletal').flatMap((node) => node.meshIds);
    expect(descriptors.map((item) => item.meshId).sort()).toEqual([...expected].sort());
    expect(new Set(expected).size).toBe(expected.length);
    expect(descriptors.length).toBe(715);
  });

  it('treat a costal cartilage as a structure of its own, not as a patch on a bone', () => {
    const costal = descriptors.filter((item) => item.meshId.startsWith('cartilage.'));
    expect(costal.length).toBe(20);
    for (const item of costal) {
      expect(item.role, item.meshId).toBe('cartilage');
      expect(item.hostMeshId, item.meshId).toBeUndefined();
    }
  });

  it('give every articular surface a host bone and at least one partner', () => {
    const patches = descriptors.filter((item) => item.meshId.startsWith('feature.'));
    expect(patches.length).toBe(453);
    for (const patch of patches) {
      expect(patch.hostMeshId, patch.meshId).toMatch(/^bone\./);
      expect(patch.towardMeshIds?.length, patch.meshId).toBeGreaterThan(0);
    }
  });
});

describe('placeholder skeleton', () => {
  it('has a shape for every mesh and reports nothing as missing', () => {
    expect(loaded.missing).toEqual([]);
    expect(loaded.geometries.size).toBe(descriptors.length);
  });

  it('builds quickly enough to run at start-up', () => {
    // Generous limit: the development machine is slow and test runs share it.
    expect(buildMs).toBeLessThan(20_000);
  });

  it('produces finite geometry inside the space of a standing body', () => {
    const body = new Box3(new Vector3(-0.45, -0.01, -0.25), new Vector3(0.45, 1.75, 0.3));
    for (const [meshId, geometry] of loaded.geometries) {
      const position = geometry.getAttribute('position');
      expect(position.count, meshId).toBeGreaterThan(3);
      expect(geometry.getAttribute('normal').count, meshId).toBe(position.count);
      const box = boxOf(geometry);
      expect(
        Number.isFinite(box.min.x + box.min.y + box.min.z + box.max.x + box.max.y + box.max.z),
        meshId,
      ).toBe(true);
      expect(body.containsBox(box), meshId).toBe(true);
    }
  });

  it('puts left structures on +X and makes right ones their mirror image', () => {
    const lefts = descriptors.filter((item) => item.meshId.endsWith('.left'));
    expect(lefts.length).toBe(298);
    for (const { meshId } of lefts) {
      const left = centerOf(meshId);
      const right = centerOf(meshId.replace(/\.left$/, '.right'));
      expect(left.x, meshId).toBeGreaterThan(0);
      expect(right.x, meshId).toBeCloseTo(-left.x, 4);
      expect(right.y, meshId).toBeCloseTo(left.y, 4);
      expect(right.z, meshId).toBeCloseTo(left.z, 4);
    }
  });

  it('keeps midline bones on the midline', () => {
    for (const meshId of [
      'bone.sternum',
      'bone.sacrum',
      'bone.mandible',
      'bone.atlas',
      'bone.lumbar-vertebra-3',
      'bone.frontal-bone',
    ]) {
      expect(Math.abs(centerOf(meshId).x), meshId).toBeLessThan(0.002);
    }
  });

  it('stacks the body in anatomical order', () => {
    const y = (meshId: string): number => centerOf(meshId).y;
    const order = [
      'bone.calcaneus.left',
      'bone.tibia.left',
      'bone.patella.left',
      'bone.femur.left',
      'bone.sacrum',
      'bone.lumbar-vertebra-3',
      'bone.thoracic-vertebra-6',
      'bone.cervical-vertebra-5',
      'bone.mandible',
      'bone.frontal-bone',
    ];
    for (let i = 1; i < order.length; i += 1) {
      const lower = order[i - 1] ?? '';
      const upper = order[i] ?? '';
      expect(y(upper), `${upper} above ${lower}`).toBeGreaterThan(y(lower));
    }
    // Anatomical position: the thumb side of the hand is lateral, the toes point forwards.
    expect(centerOf('bone.radius.left').x).toBeGreaterThan(centerOf('bone.ulna.left').x);
    expect(centerOf('bone.distal-phalanx-of-thumb.left').x).toBeGreaterThan(
      centerOf('bone.distal-phalanx-of-little-finger.left').x,
    );
    expect(centerOf('bone.distal-phalanx-of-great-toe.left').z).toBeGreaterThan(
      centerOf('bone.calcaneus.left').z + 0.15,
    );
    expect(centerOf('bone.sternum').z).toBeGreaterThan(
      centerOf('bone.thoracic-vertebra-6').z + 0.1,
    );
    const stature = boxOf(loaded.geometries.get('bone.parietal-bone.left')!).max.y;
    expect(stature).toBeGreaterThan(1.66);
    expect(stature).toBeLessThan(1.74);
  });

  it('lays each articular surface on its host bone', () => {
    for (const descriptor of descriptors) {
      if (descriptor.hostMeshId === undefined) continue;
      const host = boxOf(loaded.geometries.get(descriptor.hostMeshId)!)
        .clone()
        .expandByScalar(0.006);
      const patch = boxOf(loaded.geometries.get(descriptor.meshId)!);
      expect(host.intersectsBox(patch), descriptor.meshId).toBe(true);
    }
  });

  it('places partner surfaces of a joint near each other', () => {
    const near = (a: string, b: string, limit: number): void => {
      expect(centerOf(a).distanceTo(centerOf(b)), `${a} - ${b}`).toBeLessThan(limit);
    };
    near('feature.humerus.head.left', 'feature.scapula.glenoid-cavity.left', 0.04);
    near('feature.femur.patellar-surface.left', 'feature.patella.articular-surface.left', 0.045);
    near('feature.tibia.inferior-articular-surface.left', 'feature.talus.trochlea.left', 0.03);
    near('feature.temporal-bone.mandibular-fossa.right', 'bone.mandible', 0.09);
    // Two surfaces of one bone that face the same partner must not coincide.
    expect(centerOf('feature.femur.medial-condyle.left').x).toBeLessThan(
      centerOf('feature.femur.lateral-condyle.left').x - 0.01,
    );
    expect(centerOf('feature.radius.articular-circumference-of-head.left').y).toBeGreaterThan(
      centerOf('feature.radius.ulnar-notch.left').y + 0.15,
    );
  });
});

describe('geometry source', () => {
  it('reports progress and stops when it is aborted', async () => {
    const progress: number[] = [];
    await placeholderSource.load(descriptors.slice(0, 60), {
      onProgress: (value) => progress.push(value),
    });
    expect(progress.at(-1)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);

    const controller = new AbortController();
    controller.abort();
    await expect(
      placeholderSource.load(descriptors, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('gives an unknown mesh a marker instead of failing', async () => {
    const unknown: MeshDescriptor[] = [
      { meshId: 'bone.not-in-the-placeholder-set', role: 'bone' },
      {
        meshId: 'feature.orphan.patch',
        role: 'cartilage',
        hostMeshId: 'bone.absent',
        towardMeshIds: [],
      },
    ];
    const result = await placeholderSource.load(unknown);
    expect(result.missing).toEqual(unknown.map((item) => item.meshId));
    expect(result.geometries.size).toBe(2);
  });
});

describe('model', () => {
  it('shows, fades and hides meshes and highlights the selection', async () => {
    const part = descriptors.filter((item) => /femur|patella/.test(item.meshId));
    const model = new Model(part, await placeholderSource.load(part), viewportTokens);
    expect(model.meshCount).toBe(part.length);
    expect(model.triangleCount).toBeGreaterThan(100);

    const femur = table.require('bone.femur.left');
    const states = createDisplayStates({
      overrides: { 'bone.patella.left': 'hidden', 'bone.patella.right': 'faded' },
      systems: { 'system.skeletal': { enabled: true, depth: 0 } },
      others: null,
      region: null,
    });
    model.apply(states, selectedMeshIdsOf(['group.femur.left']));

    const patella = model.mesh('bone.patella.left');
    expect(patella?.visible).toBe(false);
    expect(model.mesh('bone.patella.right')?.material).toMatchObject({ transparent: true });
    const base = model.mesh('bone.femur.right')?.material;
    const picked = model.mesh(femur.meshIds[0] ?? '')?.material;
    expect(picked).not.toBe(base);
    // Selecting the group highlights the bone and its articular surfaces alike. The
    // surface has a material of its own, because it is drawn just above the bone.
    const colourOf = (material: unknown): string =>
      (material as MeshPhysicalMaterial).color.getHexString();
    expect(colourOf(model.mesh('feature.femur.head.left')?.material)).toBe(colourOf(picked));
    expect(colourOf(model.mesh('feature.femur.head.right')?.material)).not.toBe(colourOf(picked));
    expect(model.meshIdOf(patella as never)).toBe('bone.patella.left');

    // A system that is switched off hides everything in it.
    model.apply(
      createDisplayStates({
        overrides: {},
        systems: { 'system.skeletal': { enabled: false, depth: 0 } },
        others: null,
        region: null,
      }),
      new Set(),
    );
    expect(model.mesh('bone.femur.left')?.visible).toBe(false);

    // "Fade others": everything is faded but the structures that are kept (ADD-69).
    const faded = createDisplayStates({
      overrides: { 'bone.patella.left': 'hidden' },
      systems: { 'system.skeletal': { enabled: true, depth: 0 } },
      others: {
        kind: 'fade',
        keepIds: new Set(['bone.femur.left', 'feature.femur.head.left']),
        hiddenIds: [],
        previous: {},
      },
      region: null,
    });
    expect(faded.get('bone.femur.left')).toBeUndefined();
    expect(faded.get('feature.femur.head.left')).toBeUndefined();
    expect(faded.get('bone.femur.right')).toBe('faded');
    // What is hidden stays hidden.
    expect(faded.get('bone.patella.left')).toBe('hidden');
    model.dispose();
    expect(model.meshCount).toBe(0);
  });

  it('picks the front-most visible mesh under a point of the view', () => {
    const model = new Model(descriptors, loaded, viewportTokens);
    const camera = new PerspectiveCamera(CAMERA_FOV, 1102 / 866, 0.02, 60);
    camera.position.set(...DEFAULT_CAMERA_POSE.position);
    camera.lookAt(new Vector3(...DEFAULT_CAMERA_POSE.target));
    camera.updateMatrixWorld();

    /** A point of the view (normalised device coordinates) where the mesh is in front, if there is one. */
    const pointOn = (meshId: string): Vector3 | undefined => {
      const position = loaded.geometries.get(meshId)!.getAttribute('position');
      for (let i = 0; i < position.count; i += 7) {
        const point = new Vector3().fromBufferAttribute(position, i).project(camera);
        if (model.pick(camera, point.x, point.y) === meshId) return point;
      }
      return undefined;
    };

    // The whole body is inside the default view, with room to spare.
    for (const meshId of [
      'bone.parietal-bone.left',
      'bone.calcaneus.left',
      'bone.distal-phalanx-of-middle-finger.right',
    ]) {
      const point = centerOf(meshId).project(camera);
      expect(Math.abs(point.x), meshId).toBeLessThan(0.9);
      expect(Math.abs(point.y), meshId).toBeLessThan(0.9);
    }

    // Seen from the front, the body's left is on the viewer's right.
    const left = pointOn('bone.femur.left');
    const right = pointOn('bone.femur.right');
    expect(left?.x).toBeGreaterThan(0);
    expect(right?.x).toBeLessThan(0);
    expect(model.pick(camera, -0.95, 0.9)).toBeUndefined();

    // A hidden mesh is not picked: the click goes to whatever lies behind it, or to nothing.
    model.apply(new Map([['bone.femur.left', 'hidden']]), new Set());
    expect(model.pick(camera, left!.x, left!.y)).not.toBe('bone.femur.left');
    expect(pointOn('bone.femur.left')).toBeUndefined();
    // A faded mesh still is.
    model.apply(new Map([['bone.femur.left', 'faded']]), new Set());
    expect(model.pick(camera, left!.x, left!.y)).toBe('bone.femur.left');

    // The sternum lies in front of the spine, so that is what a click on the chest picks.
    const chest = centerOf('bone.sternum').project(camera);
    expect(model.pick(camera, chest.x, chest.y)).toBe('bone.sternum');
    model.dispose();
  });
});
