import { Box3, type BufferGeometry, Vector3 } from 'three';
import { disc, merge } from './primitives';

/**
 * Placeholder articular surfaces. A real model carries each articular surface
 * as its own mesh; here a surface is a small disc laid on the host bone where
 * that bone comes closest to its joint partners.
 */

export type SideSign = 1 | -1 | 0;

export interface FacetTarget {
  readonly side: SideSign;
  readonly geometry: BufferGeometry;
}

export interface FacetInput {
  /** Mesh name of the surface without its side suffix, e.g. `feature.femur.head`. */
  readonly baseId: string;
  /** +1 for a left surface, -1 for a right one, 0 for a surface of a midline bone. */
  readonly side: SideSign;
  readonly host: BufferGeometry;
  readonly targets: readonly FacetTarget[];
}

/**
 * Corrections for surfaces that the "closest to the partner" rule cannot place
 * on its own, e.g. two surfaces of one bone that face the same partner.
 * Offsets are fractions of the host's half-size; `lateral` points away from
 * the midline, so one rule serves the left and the right bone.
 */
interface FacetRule {
  readonly test: RegExp;
  readonly lateral?: number;
  readonly up?: number;
  readonly anterior?: number;
  /** Put the surface at the top (1) or bottom (-1) end of the host. */
  readonly end?: 1 | -1;
  /** Paired surface of a midline bone: how far its two halves sit from the midline. */
  readonly spread?: number;
  /** A single surface on the midline of a midline bone. */
  readonly midline?: boolean;
}

const RULES: readonly FacetRule[] = [
  { test: /^feature\.atlas\.facet-for-dens$/, midline: true, anterior: 0.7 },
  {
    test: /^feature\.axis\.anterior-articular-facet-of-dens$/,
    midline: true,
    up: 0.9,
    anterior: 0.3,
  },
  { test: /^feature\.occipital-bone\.occipital-condyles$/, spread: 0.2 },
  { test: /^feature\.(atlas|axis)\.(superior|inferior)-articular-surface$/, spread: 0.5 },
  { test: /\.(superior|inferior)-articular-facet$/, spread: 0.4, anterior: -0.6 },
  { test: /\.superior-costal-facet$/, up: 0.5 },
  { test: /\.inferior-costal-facet$/, up: -0.5 },
  { test: /\.transverse-costal-facet$/, lateral: 0.8, anterior: -0.5 },
  { test: /\.articular-facet-of-tubercle$/, lateral: 0.45, anterior: -0.1 },
  { test: /^feature\.femur\.medial-condyle$/, lateral: -0.3 },
  { test: /^feature\.femur\.lateral-condyle$/, lateral: 0.3 },
  { test: /^feature\.radius\.articular-circumference-of-head$/, end: 1 },
  { test: /^feature\.radius\.ulnar-notch$/, end: -1 },
  { test: /^feature\.ulna\.radial-notch$/, end: 1 },
  { test: /^feature\.ulna\.articular-circumference-of-head$/, end: -1 },
  { test: /^feature\.tibia\.fibular-articular-facet$/, end: 1 },
  { test: /^feature\.fibula\.articular-facet-of-head$/, end: 1 },
  { test: /^feature\.tibia\.articular-facet-of-medial-malleolus$/, lateral: -0.8 },
  { test: /^feature\.talus\.medial-malleolar-facet$/, lateral: -1, up: -0.4 },
  { test: /^feature\.talus\.anterior-calcaneal/, anterior: 0.7 },
  { test: /^feature\.talus\.middle-calcaneal/, anterior: 0.15 },
  { test: /^feature\.talus\.posterior-calcaneal/, anterior: -0.6 },
  { test: /^feature\.calcaneus\.anterior-talar/, anterior: 0.45 },
  { test: /^feature\.calcaneus\.middle-talar/, anterior: 0.15, lateral: -0.5 },
  { test: /^feature\.calcaneus\.posterior-talar/, anterior: -0.15 },
];

const DEFAULT_RADIUS = 0.0032;
const RADII: readonly (readonly [RegExp, number])[] = [
  [/^feature\.(femur|tibia|humerus|sacrum|ilium)\./, 0.014],
  [/^feature\.(scapula\.glenoid|patella\.|talus\.trochlea|calcaneus\.)/, 0.01],
  [
    /^feature\.(radius|ulna|fibula|clavicle|scapula|talus|mandible|temporal-bone|occipital-bone)\./,
    0.0075,
  ],
  [/^feature\.(atlas|axis|[a-z]+-vertebra-\d+)\./, 0.005],
  [/^feature\.(navicular-bone|cuboid-bone|[a-z]+-cuneiform-bone)\./, 0.005],
  [/^feature\.metatarsal-\d\./, 0.0045],
  [/^feature\.rib-\d+\./, 0.0042],
];

const SAMPLE_LIMIT = 220;
const sampleCache = new WeakMap<BufferGeometry, Float32Array>();

/** An evenly thinned copy of the vertex positions: enough to find where two bones meet. */
function samples(geometry: BufferGeometry): Float32Array {
  const cached = sampleCache.get(geometry);
  if (cached) return cached;
  const position = geometry.getAttribute('position');
  const step = Math.max(1, Math.ceil(position.count / SAMPLE_LIMIT));
  const out = new Float32Array(Math.ceil(position.count / step) * 3);
  let cursor = 0;
  for (let i = 0; i < position.count; i += step) {
    out[cursor] = position.getX(i);
    out[cursor + 1] = position.getY(i);
    out[cursor + 2] = position.getZ(i);
    cursor += 3;
  }
  sampleCache.set(geometry, out);
  return out;
}

/** Centre of the part of `host` that lies closest to the partner bones. */
function contactPoint(
  host: Float32Array,
  partners: readonly Float32Array[],
  out: Vector3,
): boolean {
  const count = host.length / 3;
  const nearest = new Float32Array(count);
  let closest = Infinity;
  for (let i = 0; i < count; i += 1) {
    const x = host[i * 3] ?? 0;
    const y = host[i * 3 + 1] ?? 0;
    const z = host[i * 3 + 2] ?? 0;
    let best = Infinity;
    for (const partner of partners) {
      for (let j = 0; j < partner.length; j += 3) {
        const dx = (partner[j] ?? 0) - x;
        const dy = (partner[j + 1] ?? 0) - y;
        const dz = (partner[j + 2] ?? 0) - z;
        const squared = dx * dx + dy * dy + dz * dz;
        if (squared < best) best = squared;
      }
    }
    const distance = Math.sqrt(best);
    nearest[i] = distance;
    if (distance < closest) closest = distance;
  }
  if (!Number.isFinite(closest)) return false;
  const limit = closest * 1.25 + 0.004;
  let n = 0;
  out.set(0, 0, 0);
  for (let i = 0; i < count; i += 1) {
    if ((nearest[i] ?? Infinity) > limit) continue;
    out.x += host[i * 3] ?? 0;
    out.y += host[i * 3 + 1] ?? 0;
    out.z += host[i * 3 + 2] ?? 0;
    n += 1;
  }
  out.divideScalar(n);
  return true;
}

const emptyBox = new Box3();
const boxCenter = new Vector3();
const boxHalf = new Vector3();

/** One disc on `host`, facing `partners`. `sign` mirrors the lateral corrections. */
function facetDisc(
  host: BufferGeometry,
  partners: readonly BufferGeometry[],
  rule: FacetRule | undefined,
  sign: SideSign,
  spreadSign: SideSign,
  radius: number,
): BufferGeometry {
  const position = host.getAttribute('position');
  if (!host.boundingBox) host.computeBoundingBox();
  const box = host.boundingBox ?? emptyBox;
  box.getCenter(boxCenter);
  box.getSize(boxHalf).multiplyScalar(0.5);

  const aim = new Vector3();
  const found =
    partners.length > 0 &&
    contactPoint(
      samples(host),
      partners.map((partner) => samples(partner)),
      aim,
    );
  if (!found) aim.copy(boxCenter);

  const lateral =
    (rule?.lateral ?? 0) * (sign === 0 ? spreadSign : sign) + (rule?.spread ?? 0) * spreadSign;
  if (spreadSign !== 0) aim.x = boxCenter.x;
  aim.x += lateral * boxHalf.x;
  aim.y += (rule?.up ?? 0) * boxHalf.y;
  aim.z += (rule?.anterior ?? 0) * boxHalf.z;
  if (rule?.end === 1) aim.y = box.max.y;
  if (rule?.end === -1) aim.y = box.min.y;

  // The disc goes on the vertex of the host that is nearest to the aim point.
  let nearestIndex = 0;
  let nearestDistance = Infinity;
  const vertex = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    vertex.fromBufferAttribute(position, i);
    const distance = vertex.distanceToSquared(aim);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = i;
    }
  }
  const center = new Vector3().fromBufferAttribute(position, nearestIndex);
  const normal = new Vector3().fromBufferAttribute(host.getAttribute('normal'), nearestIndex);
  if (normal.lengthSq() < 1e-8) normal.subVectors(center, boxCenter);
  normal.normalize();
  // Lift the disc a little so that it stands proud of the bone and can be picked.
  center.addScaledVector(normal, radius * 0.1);
  return disc(center, normal, radius);
}

export function buildFacet(input: FacetInput): BufferGeometry {
  const rule = RULES.find((candidate) => candidate.test.test(input.baseId));
  const radius = RADII.find(([test]) => test.test(input.baseId))?.[1] ?? DEFAULT_RADIUS;
  const all = input.targets.map((target) => target.geometry);

  // A surface of a left or right bone: one disc.
  if (input.side !== 0) return facetDisc(input.host, all, rule, input.side, 0, radius);

  // A surface of a midline bone that meets a left and a right partner: one disc for each.
  const sided = input.targets.filter((target) => target.side !== 0);
  if (sided.length > 0) {
    return merge(
      sided.map((target) => facetDisc(input.host, [target.geometry], rule, target.side, 0, radius)),
    );
  }

  if (rule?.midline) return facetDisc(input.host, all, rule, 0, 0, radius);

  // Otherwise the surface is a left-right pair on a midline bone, such as the
  // articular facets of a vertebra: two discs in one mesh.
  const paired: FacetRule = rule?.spread === undefined ? { ...rule, test: /./, spread: 0.4 } : rule;
  return merge([
    facetDisc(input.host, all, paired, 0, 1, radius),
    facetDisc(input.host, all, paired, 0, -1, radius),
  ]);
}
