import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { type HitPointInfo, MeshBVH } from 'three-mesh-bvh';
import { type TriMesh, vertexCount } from './mesh';

/**
 * The move between the two skeletons is exact to a few millimetres, and a vessel
 * that lies on a bone can end up inside it. This moves it back out. All vessels
 * near such a place are moved together, by an amount that fades with the
 * distance, so that a branch stays on its trunk and no vessel gets a dent.
 */

/** Vessels that run through a bone, or through a canal that our bones do not have open. */
const THROUGH_BONE =
  /vertebral-(artery|vein)|internal-carotid|ophthalmic|sacral-v|sacral-a|basivertebral|nutrient/;
/** Inside the skull the way out of the bone is inwards. */
const INSIDE_SKULL =
  /cerebr|cerebell|basilar|pontine|labyrinthine|communicating|choroidal|temporal-(branch|artery)|parietal|gyrus|sulcus|occipital-artery|frontal|orbitofrontal|callos|cuneus|insular|thalam|striate|perforat|polar|sinus/;

/** Side of the cells in which one point of a vessel stands for all (metres). */
const CELL = 0.0016;
/** Places inside a bone this close to each other are taken as one (metres). */
const PLACE = 0.0035;
/** Within this distance of a place inside a bone a vessel is moved with it (metres). */
const REACH = 0.014;
/** A vessel comes to lie this far outside the bone (metres). */
const GAP = 0.0006;
/** A vessel leaves a bone in one direction over a stretch of this length (metres). */
const STRETCH = 0.03;
const ROUNDS = 5;
/** Nothing was moved deeper into a bone than this (metres). */
const DEEPEST = 0.012;
const WAYS = [
  [1, 0.02, 0.03],
  [-0.1, 1, 0.2],
  [0.1, -0.2, -1],
].map(([x, y, z]) => new Vector3(x, y, z).normalize());

interface Bone {
  readonly id: string;
  readonly mesh: TriMesh;
  readonly box: Box3;
  readonly bvh: MeshBVH;
}

/** Whether a point lies on the inner side of the triangle that is nearest to it. */
function behindFace(
  { positions, indices }: TriMesh,
  face: number,
  point: Vector3,
  p: Vector3,
): boolean {
  const [a, b, c] = [0, 1, 2].map((k) =>
    new Vector3().fromArray(positions, (indices[face * 3 + k] ?? 0) * 3),
  ) as [Vector3, Vector3, Vector3];
  const normal = b.sub(a).cross(c.sub(a));
  return p.clone().sub(point).dot(normal) < 0;
}

const keyOf = (x: number, y: number, z: number, size: number): number =>
  (Math.floor(x / size) + 2048) * 2 ** 26 +
  (Math.floor(y / size) + 2048) * 2 ** 13 +
  (Math.floor(z / size) + 2048);

/** Moves the vessels in place. Returns how many sampled points were inside a bone in each round. */
export function clearOfBones(
  vessels: ReadonlyMap<string, TriMesh>,
  skeleton: ReadonlyMap<string, TriMesh>,
): number[] {
  const bones: Bone[] = [];
  const cranium = new Box3();
  for (const [id, mesh] of skeleton) {
    if (!id.startsWith('bone.')) continue;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
    geometry.setIndex(new BufferAttribute(mesh.indices.slice(), 1));
    geometry.computeBoundingBox();
    const box = geometry.boundingBox ?? new Box3();
    // The tree sorts the triangles of its geometry: the mesh kept beside it has that order too.
    const bvh = new MeshBVH(geometry);
    const indices = geometry.getIndex()?.array as Uint32Array;
    bones.push({ id, mesh: { positions: mesh.positions, indices }, box, bvh });
    if (id.includes('parietal-bone')) cranium.union(box);
  }
  // The parietal bones span the vault; the middle of the brain is at their lower half.
  const brain = cranium.getCenter(new Vector3());
  brain.y = cranium.min.y + (cranium.max.y - cranium.min.y) * 0.3;

  const near: HitPointInfo = { point: new Vector3(), distance: 0, faceIndex: 0 };
  /** Asked in this order because the first answers are quick, and nearly always enough. */
  const inside = (bone: Bone, p: Vector3): boolean => {
    if (!bone.box.containsPoint(p)) return false;
    if (!bone.bvh.closestPointToPoint(p, near, 0, DEEPEST)) return false;
    if (near.distance > DEEPEST || !behindFace(bone.mesh, near.faceIndex, near.point, p)) {
      return false;
    }
    return (
      WAYS.filter((way) => bone.bvh.raycast(new Ray(p, way), DoubleSide).length % 2 === 1).length >=
      2
    );
  };

  const counts: number[] = [];
  const p = new Vector3();
  const hit: HitPointInfo = { point: new Vector3(), distance: 0, faceIndex: 0 };
  /** Cells of side REACH around the places that were moved: nothing else can have changed. */
  let changed: Set<number> | null = null;
  for (let round = 0; round < ROUNDS; round += 1) {
    /** Where a point is inside a bone, and the way out: x, y, z, dx, dy, dz. */
    const stretches = new Map<string, { bone: Bone; way: Vector3; points: Vector3[] }>();
    const places = new Map<number, number[]>();
    const moves = new Map<number, number[][]>();
    let count = 0;
    for (const [id, { positions }] of vessels) {
      if (THROUGH_BONE.test(id) || id.startsWith('organ.')) continue;
      const seen = new Set<number>();
      for (let i = 0; i < positions.length; i += 3) {
        p.fromArray(positions, i);
        const cell = keyOf(p.x, p.y, p.z, CELL);
        if (seen.has(cell)) continue;
        seen.add(cell);
        if (changed && !changed.has(keyOf(p.x, p.y, p.z, REACH))) continue;
        const bone = bones.find((candidate) => inside(candidate, p));
        if (!bone) continue;
        count += 1;
        const way = new Vector3();
        if (INSIDE_SKULL.test(id) && id.startsWith('artery.')) way.copy(brain).sub(p).normalize();
        else {
          bone.bvh.closestPointToPoint(p, hit);
          way.copy(hit.point).sub(p);
          // What lies just under the surface knows best on which side the vessel belongs.
          way.divideScalar(way.lengthSq() + 1e-7).multiplyScalar(0.001);
        }
        const key = `${id} ${bone.id} ${keyOf(p.x, p.y, p.z, STRETCH)}`;
        const stretch = stretches.get(key) ?? { bone, way: new Vector3(), points: [] };
        stretches.set(key, stretch);
        stretch.way.add(way);
        stretch.points.push(p.clone());
      }
    }
    for (const { bone, way, points } of stretches.values()) {
      way.normalize();
      for (const point of points) {
        const out = bone.bvh.raycastFirst(new Ray(point, way), DoubleSide);
        if (!out) continue;
        const far = Math.min(out.distance, DEEPEST) + GAP;
        const key = keyOf(point.x, point.y, point.z, PLACE);
        const sum = places.get(key) ?? [0, 0, 0, 0, 0, 0, 0];
        places.set(key, sum);
        [point.x, point.y, point.z, way.x * far, way.y * far, way.z * far, 1].forEach(
          (value, k) => (sum[k] = (sum[k] ?? 0) + value),
        );
      }
    }
    for (const [x = 0, y = 0, z = 0, dx = 0, dy = 0, dz = 0, n = 1] of places.values()) {
      const key = keyOf(x / n, y / n, z / n, REACH);
      const list = moves.get(key) ?? [];
      moves.set(key, list);
      list.push([x / n, y / n, z / n, dx / n, dy / n, dz / n]);
    }
    counts.push(count);
    if (count === 0) break;
    changed = new Set();
    for (const list of moves.values())
      for (const [x = 0, y = 0, z = 0] of list)
        for (let a = -2; a <= 2; a += 1)
          for (let b = -2; b <= 2; b += 1)
            for (let c = -2; c <= 2; c += 1)
              changed.add(keyOf(x + a * REACH, y + b * REACH, z + c * REACH, REACH));
    for (const [id, mesh] of vessels) {
      if (id.startsWith('organ.')) continue;
      const { positions } = mesh;
      for (let v = 0; v < vertexCount(mesh); v += 1) {
        const [x = 0, y = 0, z = 0] = positions.subarray(v * 3, v * 3 + 3);
        let weight = 0;
        let near = REACH;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        for (let a = -1; a <= 1; a += 1)
          for (let b = -1; b <= 1; b += 1)
            for (let c = -1; c <= 1; c += 1) {
              const list = moves.get(keyOf(x + a * REACH, y + b * REACH, z + c * REACH, REACH));
              if (!list) continue;
              for (const [mx = 0, my = 0, mz = 0, wx = 0, wy = 0, wz = 0] of list) {
                const distance = Math.hypot(mx - x, my - y, mz - z);
                if (distance >= REACH) continue;
                near = Math.min(near, distance);
                // Deep places count more: the vessel has to come out there too.
                const w = (1 - distance / REACH) ** 3 * (0.0005 + Math.hypot(wx, wy, wz));
                weight += w;
                dx += w * wx;
                dy += w * wy;
                dz += w * wz;
              }
            }
        if (weight === 0) continue;
        const t = 1 - near / REACH;
        const share = (t * t * (3 - 2 * t)) / weight;
        positions[v * 3] = x + dx * share;
        positions[v * 3 + 1] = y + dy * share;
        positions[v * 3 + 2] = z + dz * share;
      }
    }
  }
  return counts;
}
