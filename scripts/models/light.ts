import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { merge, type TriMesh, vertexCount } from './mesh';

/**
 * Soft shading baked into the vertices ("ambient occlusion"). For every vertex
 * a fan of rays is sent out over the surface; the more of them hit something
 * close by, the darker the vertex. Two results are kept: one that counts only
 * the mesh itself (grooves, hollows, the inside of a foramen) and one that
 * counts the whole skeleton (the inside of the rib cage, the gap of a joint).
 * The app uses the second for a structure while its neighbours are shown and
 * falls back to the first when one of them is hidden, so that a hidden bone
 * leaves no shadow.
 */
export interface LightOptions {
  /** Rays per vertex. */
  readonly rays: number;
  /** Distance in metres beyond which the mesh itself no longer darkens a vertex. */
  readonly selfReach: number;
  /** The same for other meshes. */
  readonly sceneReach: number;
  /** How far a ray is followed to find out whether a place is shut in (metres). */
  readonly enclosureReach: number;
  /**
   * A surface of the same mesh that is hit closer than this (metres) shades
   * less, down to nothing at no distance. That near, the surface that is hit
   * is the other side of a crease, not the wall of a hollow. The data set has
   * such creases where two parts of a bone meet; with their full shade they
   * are drawn as dark, jagged lines that look like cracks. Other meshes are
   * not affected: the gap of a joint or of a suture keeps its shade.
   */
  readonly creaseReach: number;
}

/**
 * Nearby surfaces alone do not tell a closed cavity from an open hollow: the
 * far wall of the skull is 15 cm from the near one, further than any shade
 * reaches, so the inside of the skull would be as bright as its outside and
 * would shine through the openings of the eye sockets and the nose. A place
 * from which fewer than `until` of all rays get away within `enclosureReach`
 * is therefore shut in, and is darkened down to `darkest` where none gets
 * away. This goes into the value that counts the whole skeleton only: a
 * single bone of the skull is an open shell.
 */
const ENCLOSED = { until: 0.2, darkest: 0.15 } as const;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Deterministic pseudo-random number in [0, 1) for a vertex. */
const hash = (n: number): number => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function bakeLight(
  meshes: readonly TriMesh[],
  options: LightOptions,
  onProgress?: (done: number, total: number) => void,
  /** Meshes that only stand in the way of the light and get none themselves. */
  others: readonly TriMesh[] = [],
): void {
  const all = merge(
    [...meshes, ...others].map(({ positions, indices }) => ({ positions, indices })),
  );
  // What belongs to none of the meshes keeps this number.
  const owner = new Uint16Array(vertexCount(all)).fill(0xffff);
  let at = 0;
  meshes.forEach((mesh, index) => {
    owner.fill(index, at, at + vertexCount(mesh));
    at += vertexCount(mesh);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(all.positions, 3));
  geometry.setIndex(new BufferAttribute(all.indices, 1));
  const bvh = new MeshBVH(geometry);
  const index = geometry.getIndex();
  if (!index) throw new Error('The merged geometry has no index');

  // Cosine-weighted directions around +Z: more rays near the normal, as light falls.
  const fan: number[] = [];
  for (let i = 0; i < options.rays; i += 1) {
    const radius = Math.sqrt((i + 0.5) / options.rays);
    fan.push(
      radius * Math.cos(i * GOLDEN_ANGLE),
      radius * Math.sin(i * GOLDEN_ANGLE),
      Math.sqrt(1 - radius * radius),
    );
  }

  const ray = new Ray();
  const normal = new Vector3();
  const tangent = new Vector3();
  const bitangent = new Vector3();
  const helper = new Vector3();
  let vertexBase = 0;
  const total = meshes.reduce((sum, mesh) => sum + vertexCount(mesh), 0);

  meshes.forEach((mesh, meshIndex) => {
    const count = vertexCount(mesh);
    const normals = mesh.normals;
    if (!normals) throw new Error('Light is baked after the normals are computed');
    const light = new Float32Array(count * 2);
    for (let v = 0; v < count; v += 1) {
      normal.set(normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 1);
      helper.set(Math.abs(normal.x) < 0.9 ? 1 : 0, Math.abs(normal.x) < 0.9 ? 0 : 1, 0);
      tangent.crossVectors(normal, helper).normalize();
      bitangent.crossVectors(normal, tangent);
      // Turn the fan by a different angle at every vertex, or its pattern would show.
      const turn = hash(vertexBase + v) * Math.PI * 2;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      ray.origin
        .set(
          mesh.positions[v * 3] ?? 0,
          mesh.positions[v * 3 + 1] ?? 0,
          mesh.positions[v * 3 + 2] ?? 0,
        )
        .addScaledVector(normal, 4e-5);
      let self = 0;
      let scene = 0;
      let stopped = 0;
      for (let i = 0; i < fan.length; i += 3) {
        const fx = (fan[i] ?? 0) * cos - (fan[i + 1] ?? 0) * sin;
        const fy = (fan[i] ?? 0) * sin + (fan[i + 1] ?? 0) * cos;
        ray.direction
          .copy(normal)
          .multiplyScalar(fan[i + 2] ?? 1)
          .addScaledVector(tangent, fx)
          .addScaledVector(bitangent, fy)
          .normalize();
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, options.enclosureReach);
        if (hit?.faceIndex === undefined || hit.faceIndex === null) continue;
        stopped += 1;
        const own = owner[index.getX(hit.faceIndex * 3)] === meshIndex;
        let counts = 1;
        if (own && hit.distance < options.creaseReach) {
          const t = hit.distance / options.creaseReach;
          counts = t * t * (3 - 2 * t);
        }
        if (hit.distance < options.sceneReach) {
          scene += counts * (1 - hit.distance / options.sceneReach);
        }
        if (own && hit.distance < options.selfReach) {
          self += counts * (1 - hit.distance / options.selfReach);
        }
      }
      const away = Math.min(1, (1 - stopped / options.rays) / ENCLOSED.until);
      const enclosure = ENCLOSED.darkest + (1 - ENCLOSED.darkest) * away * away * (3 - 2 * away);
      light[v * 2] = 1 - self / options.rays;
      light[v * 2 + 1] = (1 - scene / options.rays) * enclosure;
    }
    mesh.light = smooth(mesh, light);
    vertexBase += count;
    onProgress?.(vertexBase, total);
  });
  geometry.dispose();
}

/** Averages each value with its neighbours: removes the grain a small number of rays leaves. */
function smooth(mesh: TriMesh, values: Float32Array, passes = 2): Float32Array {
  const count = vertexCount(mesh);
  let current = values;
  for (let pass = 0; pass < passes; pass += 1) {
    const sum = new Float32Array(count * 2);
    const weight = new Uint32Array(count);
    for (let f = 0; f < mesh.indices.length; f += 3) {
      for (let k = 0; k < 3; k += 1) {
        const a = mesh.indices[f + k] ?? 0;
        const b = mesh.indices[f + ((k + 1) % 3)] ?? 0;
        sum[a * 2] = (sum[a * 2] ?? 0) + (current[b * 2] ?? 0);
        sum[a * 2 + 1] = (sum[a * 2 + 1] ?? 0) + (current[b * 2 + 1] ?? 0);
        weight[a] = (weight[a] ?? 0) + 1;
      }
    }
    const next = new Float32Array(count * 2);
    for (let v = 0; v < count; v += 1) {
      const n = weight[v] ?? 0;
      for (let k = 0; k < 2; k += 1) {
        const own = current[v * 2 + k] ?? 1;
        next[v * 2 + k] = n === 0 ? own : 0.5 * own + (0.5 * (sum[v * 2 + k] ?? 0)) / n;
      }
    }
    current = next;
  }
  return current;
}
