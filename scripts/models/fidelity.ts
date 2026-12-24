import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { type TriMesh, vertexCount } from './mesh';

/**
 * How far the vertices of the data set lie from a finished surface. This is
 * what "the shape of the source was kept" means in numbers: refining, evening
 * out creases and simplifying each move the surface a little.
 *
 * The distance is taken to the nearest point of the surface, not to the vertex
 * that came from the source vertex. On the long, thin triangles of a shaft a
 * vertex slides along the surface by centimetres when the mesh is refined,
 * and the shape does not change by that.
 */
export interface Fidelity {
  /** Vertices of the source that were measured. */
  readonly vertices: number;
  /** Distances in millimetres. */
  readonly mean: number;
  readonly median: number;
  /** Nine in ten vertices lie this near to the surface, or nearer. */
  readonly within90: number;
  /** The same for ninety-nine in a hundred. */
  readonly within99: number;
  readonly furthest: number;
  /** The part that has the vertex that lies furthest off. */
  readonly furthestIn: string;
}

/** For every vertex of `source`, its distance from the surface of `surface` (metres). */
export function distancesFromSurface(source: TriMesh, surface: TriMesh): Float32Array {
  if (surface.indices.length === 0) throw new Error('The surface has no triangles');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(surface.positions, 3));
  // A copy: building the search tree puts the triangles in another order.
  geometry.setIndex(new BufferAttribute(surface.indices.slice(), 1));
  const bvh = new MeshBVH(geometry);
  const point = new Vector3();
  const target = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const count = vertexCount(source);
  const distances = new Float32Array(count);
  for (let v = 0; v < count; v += 1) {
    point.set(
      source.positions[v * 3] ?? 0,
      source.positions[v * 3 + 1] ?? 0,
      source.positions[v * 3 + 2] ?? 0,
    );
    bvh.closestPointToPoint(point, target);
    distances[v] = target.distance;
  }
  geometry.dispose();
  return distances;
}

const rounded = (metres: number): number => Number((metres * 1000).toFixed(3));

/** Sums up the distances of several parts, each measured against its own finished surface. */
export function fidelityOf(
  parts: Iterable<{ readonly key: string; readonly source: TriMesh; readonly surface: TriMesh }>,
): Fidelity {
  const all: number[] = [];
  let furthest = 0;
  let furthestIn = '';
  for (const { key, source, surface } of parts) {
    for (const distance of distancesFromSurface(source, surface)) {
      all.push(distance);
      if (distance > furthest) {
        furthest = distance;
        furthestIn = key;
      }
    }
  }
  all.sort((a, b) => a - b);
  const at = (share: number): number =>
    all[Math.min(all.length - 1, Math.floor(all.length * share))] ?? 0;
  const sum = all.reduce((total, distance) => total + distance, 0);
  return {
    vertices: all.length,
    mean: rounded(sum / Math.max(1, all.length)),
    median: rounded(at(0.5)),
    within90: rounded(at(0.9)),
    within99: rounded(at(0.99)),
    furthest: rounded(furthest),
    furthestIn,
  };
}
