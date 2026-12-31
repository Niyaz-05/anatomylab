import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { TriMesh } from './mesh';

/**
 * Where a muscle is attached to a bone, worked out from the two meshes: the
 * end of the muscle (see `endsOf` in fibres.ts) is laid on the bone, and what
 * it touches is written down as a handful of dabs, points of the bone with one
 * radius for all. Together they cover the place. The data set says which
 * muscle it is and nothing about its attachment, so this is an estimate, and
 * the interface says so (D-96).
 */
export interface Footprint {
  /** x, y, z of every dab, in metres, on the surface of the bone. */
  readonly points: readonly (readonly [number, number, number])[];
  /** How far each dab reaches, in metres. */
  readonly radius: number;
  /** The least distance between the muscle and the bone, in metres. */
  readonly gap: number;
}

/** An end further from its bone than this has no place on it: 15 mm. */
const FAR = 0.015;
/** What counts as touching: this near, or this much further than the nearest place. */
const TOUCH = 0.0025;
const TOUCH_SPREAD = 0.0015;
/** The end of a muscle is asked at points this far apart. */
const SAMPLE = 0.0015;
/** About so many dabs make up a place, large or small. */
const DABS = 70;
const SMALLEST = 0.0022;
const LARGEST = 0.012;

const bvhs = new WeakMap<TriMesh, MeshBVH>();
function bvhOf(mesh: TriMesh): MeshBVH {
  const known = bvhs.get(mesh);
  if (known) return known;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  geometry.setIndex(new BufferAttribute(mesh.indices.slice(), 1));
  const bvh = new MeshBVH(geometry);
  bvhs.set(mesh, bvh);
  return bvh;
}

/** Points spread evenly over the triangles that lie wholly in the end of a muscle. */
function samplesOf(mesh: TriMesh, end: ReadonlySet<number>): Vector3[] {
  const at = (vertex: number): Vector3 => new Vector3().fromArray(mesh.positions, vertex * 3);
  const points = [...end].map(at);
  for (let f = 0; f < mesh.indices.length; f += 3) {
    const corners = [mesh.indices[f] ?? 0, mesh.indices[f + 1] ?? 0, mesh.indices[f + 2] ?? 0];
    if (!corners.every((vertex) => end.has(vertex))) continue;
    const [a, b, c] = corners.map(at) as [Vector3, Vector3, Vector3];
    const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const steps = Math.min(24, Math.ceil(longest / SAMPLE));
    for (let i = 0; i <= steps; i += 1) {
      for (let j = 0; i + j <= steps; j += 1) {
        points.push(
          new Vector3()
            .addScaledVector(a, i / steps)
            .addScaledVector(b, j / steps)
            .addScaledVector(c, (steps - i - j) / steps),
        );
      }
    }
  }
  return points;
}

/** One point for every cube of the given size that holds any: the one nearest its middle. */
function thinned(points: readonly Vector3[], size: number): Vector3[] {
  const cells = new Map<string, { point: Vector3; off: number }>();
  for (const point of points) {
    const cell = [point.x, point.y, point.z].map((value) => Math.floor(value / size));
    const off = Math.hypot(
      ...[point.x, point.y, point.z].map((value, k) => value / size - (cell[k] ?? 0) - 0.5),
    );
    const key = cell.join(' ');
    const known = cells.get(key);
    if (!known || off < known.off) cells.set(key, { point, off });
  }
  return [...cells.values()].map(({ point }) => point);
}

/** The place where the end of a muscle, given as vertices of its mesh, lies on a bone. */
export function footprintOf(
  muscle: TriMesh,
  end: readonly number[],
  bone: TriMesh,
): Footprint | null {
  if (end.length === 0) return null;
  const bvh = bvhOf(bone);
  const touched: { point: Vector3; distance: number }[] = [];
  let gap = Infinity;
  for (const sample of samplesOf(muscle, new Set(end))) {
    const hit = bvh.closestPointToPoint(sample, undefined, 0, FAR);
    if (!hit) continue;
    gap = Math.min(gap, hit.distance);
    touched.push({ point: hit.point.clone(), distance: hit.distance });
  }
  if (gap > FAR) return null;
  const limit = Math.max(TOUCH, gap + TOUCH_SPREAD);
  const points = touched.filter(({ distance }) => distance <= limit).map(({ point }) => point);
  // How large the place is, counted in squares of two millimetres, says how fine the dabs are.
  const area = thinned(points, 0.002).length * 0.002 * 0.002;
  const spacing = Math.min(LARGEST, Math.max(SMALLEST, Math.sqrt(area / DABS)));
  return {
    points: thinned(points, spacing).map(({ x, y, z }) => [x, y, z] as const),
    radius: Math.max(0.0028, spacing * 1.25),
    gap,
  };
}

/** So many vertices of a muscle, spread over it, are asked where it lies. */
const FACING_SAMPLES = 300;

/**
 * The side of its bones a muscle lies on, seen from above: the mean way from
 * the bones to its surface, as an angle in degrees (0 in front, 90 to the left
 * of the body). It says from where the muscle is best looked at.
 */
export function facingOf(muscle: TriMesh, bones: readonly TriMesh[]): number {
  const point = new Vector3();
  let x = 0;
  let z = 0;
  const count = muscle.positions.length / 3;
  const step = Math.max(1, Math.floor(count / FACING_SAMPLES));
  for (let v = 0; v < count; v += step) {
    point.fromArray(muscle.positions, v * 3);
    let nearest: { point: Vector3; distance: number } | null = null;
    for (const bone of bones) {
      const hit = bvhOf(bone).closestPointToPoint(point, undefined, 0, nearest?.distance);
      if (hit) nearest = { point: hit.point.clone(), distance: hit.distance };
    }
    if (!nearest) continue;
    x += point.x - nearest.point.x;
    z += point.z - nearest.point.z;
  }
  return x === 0 && z === 0 ? 0 : Math.round((Math.atan2(x, z) * 180) / Math.PI);
}

/** The sides a place is looked at from: round the bone, and from a slant above and below. */
const SIDES: readonly Vector3[] = [0, 0.7, -0.7].flatMap((height) =>
  Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    return new Vector3(Math.sin(angle), height, Math.cos(angle)).normalize();
  }),
);
/** A view from a slant has to show this much more than a level one. */
const SLANT = 0.85;
/** The look at a dab comes from this far away, and meets the dab if it ends this near to it (metres). */
const LOOK_FROM = 1;
const MET = 0.0015;

/**
 * The side from which most of a place can be seen, with nothing of its own bone
 * in front of it. The mean of the surface under it would mislead: a place may
 * go round a tip. As long as the share of the place that is seen.
 */
export function outwardOf(
  bone: TriMesh,
  points: readonly (readonly [number, number, number])[],
): [number, number, number] {
  const bvh = bvhOf(bone);
  const dabs = points.map((point) => new Vector3(...point));
  let best = new Vector3();
  let most = 0;
  for (const side of SIDES) {
    let seen = 0;
    for (const dab of dabs) {
      const from = dab.clone().addScaledVector(side, LOOK_FROM);
      const hit = bvh.raycastFirst(new Ray(from, side.clone().negate()), DoubleSide);
      // What is seen at a flat angle is seen as less.
      if (hit?.face && hit.point.distanceTo(dab) < MET) seen += Math.abs(hit.face.normal.dot(side));
    }
    const worth = side.y === 0 ? seen : seen * SLANT;
    if (worth > most) {
      most = worth;
      best = side.clone().multiplyScalar(seen / Math.max(1, dabs.length));
    }
  }
  return best.toArray();
}
