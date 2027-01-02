import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { courseThrough, type Flat, loft, type Vec } from './loft';
import { type TriMesh, vertexCount } from './mesh';

/**
 * The spinal cord. Neither release of the data set has one, so it is drawn by us:
 * laid through the middle of the canal of our spine, from the lower end of the
 * medulla oblongata to the disc between the first two lumbar vertebrae, with the
 * thicker parts of the neck and the loins. Its measures are those of the textbooks
 * (about 13 by 9 mm in the lower neck, 10 by 8 mm in the chest), made a little
 * smaller where our canal is narrower. Nobody with training has checked it.
 */

/** The vertebrae whose rings lead the cord, from the top. */
const RINGS = [
  'atlas',
  'axis',
  ...[3, 4, 5, 6, 7].map((n) => `cervical-vertebra-${n}`),
  ...Array.from({ length: 12 }, (_, i) => `thoracic-vertebra-${i + 1}`),
  'lumbar-vertebra-1',
  'lumbar-vertebra-2',
].map((slug) => `bone.${slug}`);

const TILTS = [-0.6, -0.4, -0.2, 0, 0.2, 0.4];
const RAYS = 24;
/** Nothing of a canal is further from its middle than this (metres). */
const WIDEST = 0.035;

/** The middle of the ring of a vertebra, and how much room there is around it. */
export interface RingMiddle {
  readonly middle: Vec;
  readonly room: number;
}

/**
 * The place inside the ring of a vertebra that is furthest from the bone: from
 * there every ray of a fan, level or a little tilted, meets the bone.
 */
export function ringOf(vertebra: TriMesh): RingMiddle {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertebra.positions, 3));
  geometry.setIndex(new BufferAttribute(vertebra.indices.slice(), 1));
  const bvh = new MeshBVH(geometry);
  const box = new Box3().setFromBufferAttribute(
    geometry.getAttribute('position') as BufferAttribute,
  );
  const p = new Vector3();
  const way = new Vector3();
  let best: RingMiddle = { middle: [0, 0, 0], room: 0 };
  const roomAt = (tilt: number, enough: number): number => {
    let room = Infinity;
    for (let i = 0; i < RAYS; i += 1) {
      const angle = (i / RAYS) * Math.PI * 2;
      way.set(Math.sin(angle), Math.cos(angle) * Math.sin(tilt), Math.cos(angle) * Math.cos(tilt));
      const hit = bvh.raycastFirst(new Ray(p, way), DoubleSide, 0, WIDEST);
      if (!hit || hit.distance <= enough) return 0;
      room = Math.min(room, hit.distance);
    }
    return room;
  };
  const search = (from: Vector3, to: Vector3, step: number): void => {
    for (let x = from.x; x <= to.x; x += step)
      for (let y = from.y; y <= to.y; y += step)
        for (let z = from.z; z <= to.z; z += step) {
          p.set(x, y, z);
          for (const tilt of TILTS) {
            const room = roomAt(tilt, Math.max(0.004, best.room));
            if (room === 0) continue;
            // Rays meet the bone from inside it as well.
            const inBone = bvh.raycast(new Ray(p, new Vector3(0.01, 1, 0.02)), DoubleSide);
            if (inBone.length % 2 === 0) best = { middle: [x, y, z], room };
          }
        }
  };
  const middle = (box.min.x + box.max.x) / 2;
  search(
    new Vector3(middle, box.min.y, box.min.z),
    new Vector3(middle, box.max.y, box.max.z),
    0.0025,
  );
  if (best.room === 0) throw new Error('This vertebra has no closed ring');
  const at = new Vector3(...best.middle);
  search(at.clone().addScalar(-0.002), at.clone().addScalar(0.002), 0.001);
  geometry.dispose();
  return best;
}

/** Half the width and half the depth of the cord (metres), by the ring it passes. */
const SIZES: Readonly<Record<string, readonly [number, number]>> = {
  'bone.atlas': [0.0058, 0.0046],
  'bone.axis': [0.0058, 0.0044],
  'bone.cervical-vertebra-3': [0.006, 0.0043],
  'bone.cervical-vertebra-4': [0.0064, 0.0043],
  'bone.cervical-vertebra-5': [0.0066, 0.0043],
  'bone.cervical-vertebra-6': [0.0066, 0.0043],
  'bone.cervical-vertebra-7': [0.0061, 0.0042],
  'bone.thoracic-vertebra-1': [0.0054, 0.0041],
  'bone.thoracic-vertebra-2': [0.0049, 0.0039],
  'bone.thoracic-vertebra-3': [0.0047, 0.0038],
  'bone.thoracic-vertebra-10': [0.0048, 0.004],
  'bone.thoracic-vertebra-11': [0.0052, 0.0043],
  'bone.thoracic-vertebra-12': [0.0052, 0.0044],
  'bone.lumbar-vertebra-1': [0.0036, 0.0033],
};
const CHEST = [0.0046, 0.0038] as const;

const SIDES = 72;
/** A hollow along the cord: where (radians from the front), how deep (share), how wide (radians). */
const HOLLOWS: readonly (readonly [at: number, deep: number, wide: number])[] = [
  // The median fissure at the front, the median furrow at the back, and the lines of the roots.
  [0, 0.42, 0.11],
  [Math.PI, 0.1, 0.1],
  [2.45, 0.06, 0.1],
  [-2.45, 0.06, 0.1],
  [0.8, 0.025, 0.14],
  [-0.8, 0.025, 0.14],
];

/** The outline of the cord, 1 wide and 1 deep to either side, from the left over the front. */
const OUTLINE: readonly Flat[] = Array.from({ length: SIDES }, (_, s) => {
  // Crowded at the front, where the fissure is narrow.
  const even = (s / SIDES) * Math.PI * 2 - Math.PI / 2;
  const angle = even - 0.72 * Math.sin(even);
  let size = 1;
  for (const [at, deep, wide] of HOLLOWS) {
    const off = Math.atan2(Math.sin(angle - at), Math.cos(angle - at));
    size -= deep * Math.exp(-((off / wide) ** 2));
  }
  return [-size * Math.sin(angle), size * Math.cos(angle)];
});

/** One half of the grey matter in a cut: the horn at the front is broad, the one at the back slim. */
const HORN: readonly Flat[] = [
  [0.13, 0.09],
  [0.2, 0.3],
  [0.36, 0.46],
  [0.52, 0.4],
  [0.56, 0.22],
  [0.47, 0.03],
  [0.36, -0.13],
  [0.37, -0.36],
  [0.45, -0.6],
  [0.43, -0.72],
  [0.33, -0.62],
  [0.24, -0.36],
  [0.14, -0.1],
];
const HORNS: readonly Flat[] = (() => {
  const mirrored = [...HORN].reverse().map(([x, z]): Flat => [-x, z]);
  // From the left over the back, turned round: the order the solid wants.
  const corners = [...HORN, ...mirrored].reverse();
  const out: Flat[] = [];
  // Two rounds of cutting the corners make the outline soft.
  let line: readonly Flat[] = corners;
  for (let round = 0; round < 2; round += 1) {
    out.length = 0;
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length] ?? a;
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    });
    line = [...out];
  }
  return line;
})();

const STEP = 0.0018;

/** A slice of the medulla, from `from` to `to` metres above its lower end: its middle and half its size. */
function sliceOf(
  medulla: TriMesh,
  from: number,
  to: number,
): { middle: Vector3; size: readonly [number, number] } {
  let low = Infinity;
  for (let v = 0; v < vertexCount(medulla); v += 1)
    low = Math.min(low, medulla.positions[v * 3 + 1] ?? 0);
  const box = new Box3();
  const p = new Vector3();
  for (let v = 0; v < vertexCount(medulla); v += 1) {
    p.fromArray(medulla.positions, v * 3);
    if (p.y >= low + from && p.y <= low + to) box.expandByPoint(p);
  }
  const size = box.getSize(new Vector3());
  return { middle: box.getCenter(new Vector3()), size: [size.x / 2, size.z / 2] };
}

/** The cord, its grey matter and its canal, in the place of the finished skeleton. */
export function drawCord(
  skeleton: ReadonlyMap<string, TriMesh>,
  medulla: TriMesh,
): { cord: TriMesh; horns: TriMesh; canal: TriMesh; rings: ReadonlyMap<string, RingMiddle> } {
  // The cord begins inside the medulla and goes on the way the medulla points.
  const end = sliceOf(medulla, 0, 0.0012);
  const way = end.middle
    .clone()
    .sub(sliceOf(medulla, 0.01, 0.013).middle)
    .normalize();
  const start = end.middle.clone().addScaledVector(way, -0.004);
  const onwards = end.middle.clone().addScaledVector(way, 0.007);
  // The medulla is cut off level; the outline of the cord stands square to its course.
  const size = [end.size[0] * 0.97, end.size[1] * Math.abs(way.y) * 0.95] as const;
  const rings = new Map<string, RingMiddle>();
  for (const id of RINGS) {
    const mesh = skeleton.get(id);
    if (!mesh) throw new Error(`The skeleton has no ${id}`);
    rings.set(id, ringOf(mesh));
  }
  const last = rings.get('bone.lumbar-vertebra-2')?.middle ?? [0, 0, 0];
  const before = rings.get('bone.lumbar-vertebra-1')?.middle ?? [0, 0, 0];
  // The tip lies at the disc between the two.
  const tip = [0, 1, 2].map((k) => ((before[k] ?? 0) + (last[k] ?? 0)) / 2) as unknown as Vec;
  const through: { point: Vec; size: readonly [number, number] }[] = [
    { point: start.toArray(), size },
    { point: onwards.toArray(), size: [0.006, 0.0048] },
  ];
  for (const [id, { middle, room }] of rings) {
    if (id === 'bone.lumbar-vertebra-2') continue;
    // The medulla ends behind the middle of the canal, between the first two vertebrae: the
    // cord needs the way past them to come back to the middle without a kink.
    if (middle[1] > onwards.y - 0.012) continue;
    const [wide, deep] = SIZES[id] ?? CHEST;
    const fits = Math.min(1, (room - 0.0015) / deep);
    through.push({ point: middle, size: [wide * fits, deep * fits] });
  }
  through.push({ point: tip, size: [0.0008, 0.0008] });
  const course = courseThrough(
    through.map(({ point }) => point),
    STEP,
  );
  // The size between two places, by height, going over softly.
  const sizes = course.map(([, y]): readonly [number, number] => {
    const i = Math.max(0, through.findIndex(({ point }, k) => k > 0 && y >= point[1]) - 1);
    const a = through[i];
    const b = through[i + 1];
    if (!a || !b) return through[through.length - 1]?.size ?? [0.0008, 0.0008];
    const t = Math.min(1, Math.max(0, (a.point[1] - y) / (a.point[1] - b.point[1])));
    const soft = t * t * (3 - 2 * t);
    return [0, 1].map(
      (k) => (a.size[k] ?? 0) + ((b.size[k] ?? 0) - (a.size[k] ?? 0)) * soft,
    ) as unknown as readonly [number, number];
  });
  const scaled =
    (outline: readonly Flat[]) =>
    (i: number): readonly Flat[] => {
      const [wide, deep] = sizes[i] ?? [0, 0];
      return outline.map(([x, z]): Flat => [x * wide, z * deep]);
    };
  const round = Array.from({ length: 12 }, (_, s): Flat => {
    const angle = (s / 12) * Math.PI * 2;
    return [0.00022 * Math.cos(angle), 0.00022 * Math.sin(angle)];
  });
  return {
    cord: loft(course, scaled(OUTLINE)),
    horns: loft(course, scaled(HORNS)),
    canal: loft(course, () => round),
    rings,
  };
}
