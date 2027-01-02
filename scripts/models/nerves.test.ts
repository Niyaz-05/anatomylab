import { MeshBVH } from 'three-mesh-bvh';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { courseThrough, type Flat, loft } from './loft';
import { type TriMesh, vertexCount } from './mesh';
import { readModel, readSkeleton } from './skeletonMeshes';

/**
 * The tubes we draw ourselves, and whether the brain, the spinal cord and the
 * nerves of the model that ships lie where they belong among its bones.
 */

/** Edges that do not have a triangle on both sides, running opposite ways. */
function openEdges(mesh: TriMesh): number {
  const ways = new Map<string, number>();
  for (let f = 0; f < mesh.indices.length; f += 3) {
    for (let k = 0; k < 3; k += 1) {
      const a = mesh.indices[f + k] ?? 0;
      const b = mesh.indices[f + ((k + 1) % 3)] ?? 0;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      ways.set(key, (ways.get(key) ?? 0) + (a < b ? 1 : -1));
    }
  }
  return [...ways.values()].filter((sum) => sum !== 0).length;
}

/** What a closed mesh holds; below zero when its triangles look inwards. */
function volumeOf(mesh: TriMesh): number {
  const at = (corner: number): Vector3 =>
    new Vector3().fromArray(mesh.positions, (mesh.indices[corner] ?? 0) * 3);
  let sum = 0;
  for (let f = 0; f < mesh.indices.length; f += 3) {
    sum += at(f).dot(at(f + 1).cross(at(f + 2))) / 6;
  }
  return sum;
}

describe('a tube drawn along a course', () => {
  const course = courseThrough(
    [
      [0, 1, 0],
      [0, 0.5, 0.1],
      [0.1, 0, 0],
    ],
    0.01,
  );
  const circle: Flat[] = Array.from({ length: 24 }, (_, k): Flat => {
    const turn = (k / 24) * Math.PI * 2;
    return [Math.cos(turn) * 0.01, Math.sin(turn) * 0.01];
  });

  it('runs through the points it is given', () => {
    for (const [x, y, z] of [
      [0, 1, 0],
      [0, 0.5, 0.1],
      [0.1, 0, 0],
    ] as const) {
      const away = Math.min(...course.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z)));
      expect(away).toBeLessThan(0.0055);
    }
  });

  it('is closed and looks outwards', () => {
    const tube = loft(course, () => circle);
    expect(openEdges(tube)).toBe(0);
    const length = course
      .slice(1)
      .reduce(
        (sum, p, i) => sum + new Vector3(...p).distanceTo(new Vector3(...(course[i] ?? [0, 0, 0]))),
        0,
      );
    const expected = Math.PI * 0.01 ** 2 * length;
    expect(volumeOf(tube) / expected).toBeGreaterThan(0.95);
    expect(volumeOf(tube) / expected).toBeLessThan(1.02);
  });
});

describe('the nervous system of the model that ships', () => {
  let bones: { id: string; bvh: MeshBVH; geometry: BufferGeometry }[] = [];
  let nervous = new Map<string, TriMesh>();

  beforeAll(async () => {
    nervous = await readModel('nervous', 2);
    bones = [...(await readSkeleton(2))]
      .filter(([id]) => id.startsWith('bone.'))
      .map(([id, mesh]) => {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
        geometry.setIndex(new BufferAttribute(mesh.indices.slice(), 1));
        geometry.computeBoundingBox();
        return { id, bvh: new MeshBVH(geometry), geometry };
      });
  }, 60_000);

  const WAYS = [
    [1, 0.02, 0.03],
    [-0.1, 1, 0.2],
    [0.1, -0.2, -1],
  ].map(([x = 0, y = 0, z = 0]) => new Vector3(x, y, z).normalize());

  /** How deep each point of a mesh lies in a bone, in metres; 0 for one that lies in none. */
  function depthsInBone(mesh: TriMesh): number[] {
    const point = new Vector3();
    const near = { point: new Vector3(), distance: 0, faceIndex: 0 };
    const step = Math.max(1, Math.floor(vertexCount(mesh) / 400));
    const depths: number[] = [];
    for (let v = 0; v < vertexCount(mesh); v += step) {
      point.fromArray(mesh.positions, v * 3);
      const bone = bones.find(({ bvh, geometry }) => {
        if (!geometry.boundingBox?.containsPoint(point)) return false;
        const odd = WAYS.filter(
          (way) => bvh.raycast(new Ray(point, way), DoubleSide).length % 2 === 1,
        );
        return odd.length >= 2;
      });
      depths.push(bone ? (bone.bvh.closestPointToPoint(point, near)?.distance ?? 0) : 0);
    }
    return depths;
  }
  const insideBone = (mesh: TriMesh): number => {
    const depths = depthsInBone(mesh);
    return depths.filter((depth) => depth > 0).length / depths.length;
  };
  const deepestInBone = (mesh: TriMesh): number => Math.max(...depthsInBone(mesh));

  const meshOf = (id: string): TriMesh => {
    const mesh = nervous.get(id);
    if (!mesh) throw new Error(`The model has no ${id}`);
    return mesh;
  };

  it('has the spinal cord in the canal: no point of it lies in a vertebra', () => {
    expect(insideBone(meshOf('organ.white-matter-of-spinal-cord'))).toBe(0);
    expect(insideBone(meshOf('organ.grey-matter-of-spinal-cord'))).toBe(0);
  });

  it('ends the spinal cord between the first and the second lumbar vertebra', () => {
    const lowest = (mesh: { positions: Float32Array }): number => {
      let low = Infinity;
      for (let i = 1; i < mesh.positions.length; i += 3) {
        low = Math.min(low, mesh.positions[i] ?? 0);
      }
      return low;
    };
    const middleOf = (id: string): number => {
      const box = bones.find((bone) => bone.id === id)?.geometry.boundingBox;
      if (!box) throw new Error(`No ${id}`);
      return (box.min.y + box.max.y) / 2;
    };
    const end = lowest(meshOf('organ.white-matter-of-spinal-cord'));
    expect(end).toBeLessThan(middleOf('bone.lumbar-vertebra-1'));
    expect(end).toBeGreaterThan(middleOf('bone.lumbar-vertebra-2'));
  });

  it('has the brain in the skull', () => {
    // The pons and the medulla touch the base of the skull; the rest keeps clear of it.
    for (const [id, mesh] of nervous) {
      if (!id.startsWith('organ.')) continue;
      expect(insideBone(mesh), id).toBeLessThan(0.12);
    }
  });

  it('has no nerve deep in a bone', () => {
    // The nerves of the eye socket pass through small openings (the ethmoidal nerves, the
    // optic nerve) or lie close to its wall: a few millimetres at most, never through it.
    for (const [id, mesh] of nervous) {
      if (!id.startsWith('nerve.')) continue;
      expect(deepestInBone(mesh), id).toBeLessThan(0.0035);
    }
  });
});
