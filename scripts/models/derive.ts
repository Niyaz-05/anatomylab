import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import {
  type Bounds,
  boundsOf,
  centreOf,
  computeNormals,
  diagonalOf,
  faceCentre,
  selectFaces,
  subMesh,
  type TriMesh,
  triangleCount,
  vertexCount,
} from './mesh';
import type { CostalArchRegion, HipRegion, SacralRegion } from './sources';

/**
 * Meshes the BodyParts3D data does not contain as such. Everything in this
 * file is our own derivation and an approximation: regions cut out of a bone
 * by a geometric rule, stand-ins for missing parts, and the articular
 * surfaces, which are taken to be where a bone lies closest to its partner.
 */

// --- Hip bone -----------------------------------------------------------------

/** The centre of the head of a femur: the part of its upper end nearest to the midline. */
export function femoralHeadCentre(femur: TriMesh): [number, number, number] {
  const bounds = boundsOf(femur);
  const top = bounds.max[1] - 0.12 * (bounds.max[1] - bounds.min[1]);
  const p = femur.positions;
  let nearest = Infinity;
  for (let i = 0; i < p.length; i += 3) {
    if ((p[i + 1] ?? 0) > top) nearest = Math.min(nearest, Math.abs(p[i] ?? 0));
  }
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < p.length; i += 3) {
    if ((p[i + 1] ?? 0) > top && Math.abs(p[i] ?? 0) < nearest + 0.045) {
      sum[0] = (sum[0] ?? 0) + (p[i] ?? 0);
      sum[1] = (sum[1] ?? 0) + (p[i + 1] ?? 0);
      sum[2] = (sum[2] ?? 0) + (p[i + 2] ?? 0);
      count += 1;
    }
  }
  return [(sum[0] ?? 0) / count, (sum[1] ?? 0) / count, (sum[2] ?? 0) / count];
}

/**
 * Ilium, ischium and pubis meet in the hip socket. Seen from the side, the
 * ilium is everything above the socket, the pubis lies in front of and below
 * it, the ischium behind and below; pubis and ischium join under the obturator
 * foramen. The borders are straight lines from the centre of the socket.
 */
export function splitHipBone(
  hip: TriMesh,
  socket: readonly [number, number, number],
): Record<HipRegion, TriMesh> {
  const regionOf = (face: number): HipRegion => {
    const centre = faceCentre(hip, face);
    const angle = (Math.atan2(centre[1] - socket[1], centre[2] - socket[2]) * 180) / Math.PI;
    if (angle >= -80 && angle < 15) return 'pubis';
    if (angle >= -170 && angle < -80) return 'ischium';
    return 'ilium';
  };
  const part = (region: HipRegion): TriMesh =>
    subMesh(
      hip,
      selectFaces(hip, (face) => regionOf(face) === region),
    );
  return { ilium: part('ilium'), ischium: part('ischium'), pubis: part('pubis') };
}

// --- Sacrum and coccyx --------------------------------------------------------

/** The data has sacrum and coccyx in one piece; it is cut where it is narrowest near its lower end. */
export function splitSacrum(piece: TriMesh): Record<SacralRegion, TriMesh> {
  const bounds = boundsOf(piece);
  const height = bounds.max[1] - bounds.min[1];
  const bins = 60;
  const low = new Float32Array(bins).fill(Infinity);
  const high = new Float32Array(bins).fill(-Infinity);
  for (let i = 0; i < piece.positions.length; i += 3) {
    const bin = Math.min(
      bins - 1,
      Math.floor((((piece.positions[i + 1] ?? 0) - bounds.min[1]) / height) * bins),
    );
    low[bin] = Math.min(low[bin] ?? Infinity, piece.positions[i] ?? 0);
    high[bin] = Math.max(high[bin] ?? -Infinity, piece.positions[i] ?? 0);
  }
  let cut = Math.floor(bins * 0.25);
  let narrowest = Infinity;
  for (let bin = Math.floor(bins * 0.12); bin < Math.floor(bins * 0.4); bin += 1) {
    const width = (high[bin] ?? 0) - (low[bin] ?? 0);
    if (width < narrowest) {
      narrowest = width;
      cut = bin;
    }
  }
  const level = bounds.min[1] + ((cut + 0.5) / bins) * height;
  return {
    sacrum: subMesh(
      piece,
      selectFaces(piece, (face) => faceCentre(piece, face)[1] >= level),
    ),
    coccyx: subMesh(
      piece,
      selectFaces(piece, (face) => faceCentre(piece, face)[1] < level),
    ),
  };
}

// --- The cartilages of the eighth to tenth ribs -------------------------------

/** A place of the cartilage is joined to a rib when it is at most this much (metres) further from it than the nearest place. */
const JOINED = 0.002;

/**
 * The data set has the cartilages of the eighth, ninth and tenth ribs as one
 * piece per side. Each of the three runs from the end of its rib towards the
 * middle and upwards and ends where it joins the cartilage above it; the
 * eighth joins the seventh. The piece is cut at those joins.
 *
 * The joins are found by coming closer to the seventh cartilage, measured over
 * the surface of the piece. The ends at the three ribs are the places furthest
 * from it. On the way, the cartilage of the tenth rib runs into that of the
 * ninth, and the two into that of the eighth: from the place where two meet,
 * everything nearer belongs to the upper one.
 */
export function splitCostalArch(
  piece: TriMesh,
  ribs: readonly [eighth: TriMesh, ninth: TriMesh, tenth: TriMesh],
  seventhCartilage: TriMesh,
): Record<CostalArchRegion, TriMesh> {
  const vertices = vertexCount(piece);
  const point = new Vector3();
  const target = { point: new Vector3(), distance: 0, faceIndex: 0 };
  /** The vertices of the piece that are joined to another mesh. */
  const joinedTo = (other: TriMesh): number[] => {
    const { bvh } = solidOf(other);
    const distance = Float32Array.from({ length: vertices }, (_, v) => {
      point.set(
        piece.positions[v * 3] ?? 0,
        piece.positions[v * 3 + 1] ?? 0,
        piece.positions[v * 3 + 2] ?? 0,
      );
      return bvh.closestPointToPoint(point, target)?.distance ?? Infinity;
    });
    let nearest = Infinity;
    for (const value of distance) nearest = Math.min(nearest, value);
    const joined: number[] = [];
    distance.forEach((value, v) => {
      if (value <= nearest + JOINED) joined.push(v);
    });
    return joined;
  };

  // 1. How far every vertex is from the seventh cartilage, over the surface.
  const neighbours = neighboursOf(piece);
  const far = new Float64Array(vertices).fill(Infinity);
  for (const v of joinedTo(seventhCartilage)) far[v] = 0;
  distancesOver(piece, neighbours, far);

  // 2. Take the vertices from the furthest to the nearest. Those taken so far form
  //    groups of neighbours. A group is named after the uppermost rib it is joined to
  //    (0 the eighth, 2 the tenth), and so is every vertex at the moment it is taken.
  const joined = new Int8Array(vertices).fill(-1);
  ribs.forEach((rib, index) => {
    for (const v of joinedTo(rib)) if ((joined[v] ?? -1) === -1) joined[v] = index;
  });
  const order = Array.from({ length: vertices }, (_, v) => v).sort(
    (a, b) => (far[b] ?? 0) - (far[a] ?? 0),
  );
  const parent = new Int32Array(vertices).fill(-1);
  const find = (v: number): number => {
    let root = v;
    while ((parent[root] ?? root) !== root) root = parent[root] ?? root;
    while ((parent[v] ?? v) !== root) {
      const next = parent[v] ?? v;
      parent[v] = root;
      v = next;
    }
    return root;
  };
  const nameOfGroup = new Int8Array(vertices).fill(-1);
  const region = new Int8Array(vertices).fill(-1);
  for (const v of order) {
    parent[v] = v;
    let name = joined[v] ?? -1;
    for (let i = neighbours.start[v] ?? 0; i < (neighbours.start[v + 1] ?? 0); i += 1) {
      const other = neighbours.list[i] ?? 0;
      if ((parent[other] ?? -1) === -1) continue;
      const root = find(other);
      if (root === v) continue;
      const theirs = nameOfGroup[root] ?? -1;
      if (theirs !== -1 && (name === -1 || theirs < name)) name = theirs;
      parent[root] = v;
    }
    nameOfGroup[v] = name;
    region[v] = name;
  }
  // A bump that is no end of a rib was taken before its group had a name: it gets
  // the name of the cartilage it sits on.
  const queue: number[] = [];
  for (let v = 0; v < vertices; v += 1) if ((region[v] ?? -1) !== -1) queue.push(v);
  for (const v of queue) {
    for (let i = neighbours.start[v] ?? 0; i < (neighbours.start[v + 1] ?? 0); i += 1) {
      const other = neighbours.list[i] ?? 0;
      if ((region[other] ?? -1) !== -1) continue;
      region[other] = region[v] ?? -1;
      queue.push(other);
    }
  }

  // 3. A triangle goes with its corner that is furthest from the seventh cartilage.
  const regionOfFace = (face: number): number => {
    let best = -1;
    let furthest = -Infinity;
    for (let k = 0; k < 3; k += 1) {
      const v = piece.indices[face * 3 + k] ?? 0;
      if ((far[v] ?? 0) > furthest) {
        furthest = far[v] ?? 0;
        best = region[v] ?? -1;
      }
    }
    return best;
  };
  const part = (index: number): TriMesh =>
    subMesh(
      piece,
      selectFaces(piece, (face) => regionOfFace(face) === index),
    );
  return { eighth: part(0), ninth: part(1), tenth: part(2) };
}

// --- Stand-ins ----------------------------------------------------------------

/** A closed surface in the shape of an ellipsoid. */
function ellipsoid(
  centre: readonly [number, number, number],
  radii: readonly [number, number, number],
): TriMesh {
  let points: number[][] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  let faces: number[][] = [
    [0, 2, 4],
    [2, 1, 4],
    [1, 3, 4],
    [3, 0, 4],
    [2, 0, 5],
    [1, 2, 5],
    [3, 1, 5],
    [0, 3, 5],
  ];
  for (let level = 0; level < 3; level += 1) {
    const middle = new Map<string, number>();
    const next: number[][] = [];
    const between = (a: number, b: number): number => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let index = middle.get(key);
      if (index === undefined) {
        const pa = points[a] ?? [0, 0, 0];
        const pb = points[b] ?? [0, 0, 0];
        const m = [0, 1, 2].map((k) => ((pa[k] ?? 0) + (pb[k] ?? 0)) / 2);
        const length = Math.hypot(m[0] ?? 0, m[1] ?? 0, m[2] ?? 0);
        index = points.length;
        points = [...points, m.map((value) => value / length)];
        middle.set(key, index);
      }
      return index;
    };
    for (const [a = 0, b = 0, c = 0] of faces) {
      const ab = between(a, b);
      const bc = between(b, c);
      const ca = between(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  const mesh: TriMesh = {
    positions: new Float32Array(
      points.flatMap((point) =>
        [0, 1, 2].map((k) => centre[k as 0] + (point[k] ?? 0) * radii[k as 0]),
      ),
    ),
    indices: new Uint32Array(faces.flat()),
  };
  mesh.normals = computeNormals(mesh);
  mesh.light = new Float32Array(vertexCount(mesh) * 2).fill(1);
  mesh.bend = new Float32Array(vertexCount(mesh));
  return mesh;
}

/**
 * Stand-ins for the three ear ossicles, which the data lacks: small rounded
 * shapes of about the right size, placed inside the temporal bone where the
 * middle ear is. They are not anatomical models.
 */
export function ossicleStandIns(
  temporal: TriMesh,
  side: 1 | -1,
): Record<'malleus' | 'incus' | 'stapes', TriMesh> {
  const bounds = boundsOf(temporal);
  const outer = side === 1 ? bounds.max[0] : bounds.min[0];
  const inner = side === 1 ? bounds.min[0] : bounds.max[0];
  const x = outer + 0.42 * (inner - outer);
  const y = bounds.min[1] + 0.42 * (bounds.max[1] - bounds.min[1]);
  const z = bounds.min[2] + 0.5 * (bounds.max[2] - bounds.min[2]);
  const outward = Math.sign(outer - inner);
  return {
    malleus: ellipsoid([x + outward * 0.0025, y, z + 0.001], [0.0012, 0.004, 0.0013]),
    incus: ellipsoid([x, y + 0.001, z - 0.0025], [0.0016, 0.0032, 0.0022]),
    stapes: ellipsoid([x - outward * 0.0035, y - 0.0005, z - 0.001], [0.0017, 0.001, 0.0014]),
  };
}

/** A copy of a mesh, moved outwards along its normals by `distance` metres. */
export function raised(mesh: TriMesh, distance: number): TriMesh {
  const normals = mesh.normals ?? computeNormals(mesh);
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i += 1) {
    positions[i] = (mesh.positions[i] ?? 0) + (normals[i] ?? 0) * distance;
  }
  return { ...mesh, positions, normals };
}

/** A copy of a mesh, moved by `shift` and made smaller around its own centre. */
export function movedCopy(
  mesh: TriMesh,
  shift: readonly [number, number, number],
  scale: number,
): TriMesh {
  const centre = centreOf(boundsOf(mesh));
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i += 1) {
    const axis = (i % 3) as 0 | 1 | 2;
    positions[i] = centre[axis] + ((mesh.positions[i] ?? 0) - centre[axis]) * scale + shift[axis];
  }
  return {
    positions,
    indices: mesh.indices.slice(),
    ...(mesh.normals ? { normals: mesh.normals.slice() } : {}),
    ...(mesh.light ? { light: mesh.light.slice() } : {}),
    ...(mesh.bend ? { bend: mesh.bend.slice() } : {}),
  };
}

// --- Articular surfaces -------------------------------------------------------

export interface FeatureSpec {
  readonly meshId: string;
  /** The bone the surface lies on. */
  readonly hostMeshId: string;
  /** The structures it articulates with. */
  readonly towardMeshIds: readonly string[];
}

/** Partners further away than this do not make a surface. */
const MAX_GAP = 0.008;
/** How far the search for a partner reaches from a vertex. */
const REACH = 0.016;
/** A place that does not look at the partner counts as this much further away. */
const TURNED_AWAY = 0.008;
/** The surface is lifted off the bone by this much so that it never flickers against it. */
const LIFT = 0.00012;
/** A surface never takes more than this share of its bone. */
const MAX_SHARE = 0.4;
/**
 * Over which distance the outline of a surface is evened out (see `evenOutline`):
 * a share of the width of a square of the same area, within limits (metres).
 */
const OUTLINE = { share: 0.1, least: 0.0004, most: 0.002 } as const;
/** `evenOutline` answers in millimetres from the border (metres per unit). */
const OUTLINE_UNIT = 0.001;
/** No surface lies here: a number far above every answer of `evenOutline`. */
const FREE = 1e6;

type Axis = 'absX' | 'z' | 'upright';

/**
 * Two surfaces of one bone that face the same partner cannot be told apart by
 * closeness. These rules say along which direction they are separated, and in
 * which order (0 first: nearer the midline, further back, or facing sideways).
 */
const ORDER: readonly { test: RegExp; axis: Axis; rank: number }[] = [
  { test: /\.(facet-for-dens|anterior-articular-facet-of-dens)$/, axis: 'absX', rank: 0 },
  { test: /^feature\.(atlas|axis)\.(inferior|superior)-articular-surface$/, axis: 'absX', rank: 1 },
  { test: /\.transverse-costal-facet$/, axis: 'absX', rank: 1 },
  { test: /\.(superior-)?costal-facet$/, axis: 'absX', rank: 0 },
  { test: /\.articular-facet-of-head$/, axis: 'absX', rank: 0 },
  { test: /\.articular-facet-of-tubercle$/, axis: 'absX', rank: 1 },
  { test: /\.medial-condyle$/, axis: 'absX', rank: 0 },
  { test: /\.lateral-condyle$/, axis: 'absX', rank: 1 },
  { test: /malleol/, axis: 'upright', rank: 0 },
  {
    test: /^feature\.(tibia\.inferior-articular-surface|talus\.trochlea)$/,
    axis: 'upright',
    rank: 1,
  },
  { test: /\.posterior-(calcaneal|talar)-articular-surface$/, axis: 'z', rank: 0 },
  { test: /\.middle-(calcaneal|talar)-articular-surface$/, axis: 'z', rank: 1 },
  { test: /\.anterior-(calcaneal|talar)-articular-surface$/, axis: 'z', rank: 2 },
];

/**
 * Closeness alone does not find every joint. Where two bones come close in
 * other places too, the surface is searched in one part of its bone only and
 * reaches less far past the closest point (`margin`, metres).
 *
 * - The radius and the ulna, and the tibia and the fibula, lie side by side
 *   (measured: 3 to 7 mm apart over the upper third of the forearm). Their
 *   joints are at the ends: `end` is the share of the bone's height, counted
 *   from its upper or lower end.
 * - Neighbouring vertebrae are as close at their bodies and spinous processes
 *   as at their facet joints (measured in the neck: about 2 mm everywhere).
 *   The facet joints lie to the side of the middle (`aside`, metres) and
 *   behind the body (`depth`: shares of the bone's depth, from the front).
 */
interface Place {
  readonly test: RegExp;
  readonly margin: number;
  readonly end?: readonly ['upper' | 'lower', number];
  readonly depth?: readonly [number, number];
  readonly aside?: number;
}

/**
 * The large hinge joints. A condyle or a trochlea is a roller: its cartilage
 * runs around it, far past the strip that touches the partner in the pose of
 * the model. These surfaces therefore reach further past the closest point
 * (`margin`, metres) than the few millimetres that suit a flat facet. They are
 * still found by closeness alone, so they stay narrower than in a real joint.
 */
const WIDE: readonly { readonly test: RegExp; readonly margin: number }[] = [
  { test: /^feature\.femur\.(medial|lateral)-condyle$/, margin: 0.012 },
  { test: /^feature\.tibia\.superior-articular-surface$/, margin: 0.01 },
  { test: /^feature\.humerus\.(trochlea|capitulum)$/, margin: 0.009 },
  { test: /^feature\.ulna\.trochlear-notch$/, margin: 0.009 },
  { test: /^feature\.talus\.trochlea$/, margin: 0.009 },
  { test: /^feature\.tibia\.inferior-articular-surface$/, margin: 0.008 },
];

const PLACES: readonly Place[] = [
  {
    test: /^feature\.radius\.articular-circumference-of-head$/,
    end: ['upper', 0.1],
    margin: 0.003,
  },
  { test: /^feature\.radius\.ulnar-notch$/, end: ['lower', 0.08], margin: 0.003 },
  { test: /^feature\.ulna\.radial-notch$/, end: ['upper', 0.2], margin: 0.0025 },
  { test: /^feature\.ulna\.articular-circumference-of-head$/, end: ['lower', 0.08], margin: 0.003 },
  { test: /^feature\.tibia\.fibular-articular-facet$/, end: ['upper', 0.14], margin: 0.003 },
  { test: /^feature\.fibula\.articular-facet-of-head$/, end: ['upper', 0.1], margin: 0.003 },
  {
    test: /^feature\.(cervical-vertebra-\d+\.(superior|inferior)|axis\.inferior)-articular-facet$/,
    aside: 0.012,
    depth: [0.28, 0.72],
    margin: 0.003,
  },
  {
    test: /^feature\.thoracic-vertebra-\d+\.(superior|inferior)-articular-facet$/,
    aside: 0.007,
    depth: [0.45, 0.88],
    margin: 0.003,
  },
  {
    test: /^feature\.lumbar-vertebra-\d+\.(superior|inferior)-articular-facet$/,
    aside: 0.008,
    depth: [0.42, 0.88],
    margin: 0.004,
  },
  { test: /^feature\.sacrum\.superior-articular-facet$/, aside: 0.012, margin: 0.004 },
];

/**
 * How far (metres) each vertex of a bone lies outside the part a rule names.
 * Zero inside it. The distance is added to the distance from the partner, so
 * that the surface ends in a smooth line and not at a straight cut.
 */
function outsideOf(host: TriMesh, bounds: Bounds, place: Place): Float32Array {
  const { min, max } = bounds;
  const middle = (min[0] + max[0]) / 2;
  const height = max[1] - min[1];
  const depth = max[2] - min[2];
  return Float32Array.from({ length: vertexCount(host) }, (_, v) => {
    const x = host.positions[v * 3] ?? 0;
    const y = host.positions[v * 3 + 1] ?? 0;
    const z = host.positions[v * 3 + 2] ?? 0;
    let outside = 0;
    if (place.end) {
      const [end, share] = place.end;
      outside += Math.max(
        0,
        end === 'upper' ? max[1] - share * height - y : y - (min[1] + share * height),
      );
    }
    if (place.depth) {
      const fromFront = max[2] - z;
      outside += Math.max(
        0,
        place.depth[0] * depth - fromFront,
        fromFront - place.depth[1] * depth,
      );
    }
    if (place.aside !== undefined) outside += Math.max(0, place.aside - Math.abs(x - middle));
    return outside;
  });
}

const withoutSide = (meshId: string): string => meshId.replace(/\.(left|right)$/, '');

interface Solid {
  readonly bvh: MeshBVH;
  readonly bounds: Bounds;
}

function solidOf(mesh: TriMesh): Solid {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  geometry.setIndex(new BufferAttribute(mesh.indices.slice(), 1));
  return { bvh: new MeshBVH(geometry), bounds: boundsOf(mesh) };
}

function faceNormalAndArea(mesh: TriMesh, face: number): [number, number, number, number] {
  const p = mesh.positions;
  const a = (mesh.indices[face * 3] ?? 0) * 3;
  const b = (mesh.indices[face * 3 + 1] ?? 0) * 3;
  const c = (mesh.indices[face * 3 + 2] ?? 0) * 3;
  const ux = (p[b] ?? 0) - (p[a] ?? 0);
  const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
  const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
  const vx = (p[c] ?? 0) - (p[a] ?? 0);
  const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
  const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length, length / 2];
}

/** Splits numbers into `k` groups of neighbouring values; returns the group of each, 0 for the lowest. */
function clusters(values: readonly number[], k: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  let centres = Array.from(
    { length: k },
    (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)] ?? 0,
  );
  let assigned: number[] = [];
  for (let round = 0; round < 12; round += 1) {
    assigned = values.map((value) => {
      let best = 0;
      for (let i = 1; i < k; i += 1) {
        if (Math.abs(value - (centres[i] ?? 0)) < Math.abs(value - (centres[best] ?? 0))) best = i;
      }
      return best;
    });
    centres = centres.map((centre, i) => {
      const own = values.filter((_, index) => assigned[index] === i);
      return own.length > 0 ? own.reduce((sum, value) => sum + value, 0) / own.length : centre;
    });
  }
  return assigned;
}

/** Averages a number per vertex with its neighbours, `passes` times. */
function smoothField(mesh: TriMesh, field: Float32Array, passes: number): Float32Array {
  let current = field;
  for (let pass = 0; pass < passes; pass += 1) {
    const sum = Float64Array.from(current);
    const count = new Float64Array(current.length).fill(1);
    for (let i = 0; i < mesh.indices.length; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        const a = mesh.indices[i + k] ?? 0;
        const b = mesh.indices[i + ((k + 1) % 3)] ?? 0;
        sum[a] = (sum[a] ?? 0) + (current[b] ?? 0);
        count[a] = (count[a] ?? 0) + 1;
        sum[b] = (sum[b] ?? 0) + (current[a] ?? 0);
        count[b] = (count[b] ?? 0) + 1;
      }
    }
    current = Float32Array.from(sum, (value, v) => value / (count[v] ?? 1));
  }
  return current;
}

/** For every vertex, the vertices it shares a triangle with (some more than once). */
interface Neighbours {
  readonly start: Uint32Array;
  readonly list: Uint32Array;
}

function neighboursOf(mesh: TriMesh): Neighbours {
  const vertices = vertexCount(mesh);
  const start = new Uint32Array(vertices + 1);
  for (const v of mesh.indices) start[v + 1] = (start[v + 1] ?? 0) + 2;
  for (let v = 0; v < vertices; v += 1) start[v + 1] = (start[v + 1] ?? 0) + (start[v] ?? 0);
  const list = new Uint32Array(start[vertices] ?? 0);
  const filled = new Uint32Array(vertices);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const v = mesh.indices[i + k] ?? 0;
      for (const other of [
        mesh.indices[i + ((k + 1) % 3)] ?? 0,
        mesh.indices[i + ((k + 2) % 3)] ?? 0,
      ]) {
        list[(start[v] ?? 0) + (filled[v] ?? 0)] = other;
        filled[v] = (filled[v] ?? 0) + 1;
      }
    }
  }
  return { start, list };
}

/**
 * How far every vertex is from the nearest place of departure, measured along
 * the edges of the mesh. `from` holds the distance at the vertices where the
 * way starts and Infinity at all others; it is filled in and given back.
 */
function distancesOver(mesh: TriMesh, neighbours: Neighbours, from: Float64Array): Float64Array {
  const p = mesh.positions;
  const lengthOf = (a: number, b: number): number =>
    Math.hypot(
      (p[a * 3] ?? 0) - (p[b * 3] ?? 0),
      (p[a * 3 + 1] ?? 0) - (p[b * 3 + 1] ?? 0),
      (p[a * 3 + 2] ?? 0) - (p[b * 3 + 2] ?? 0),
    );
  // A heap of [distance, vertex] with the nearest on top.
  const heap: [number, number][] = [];
  const push = (entry: [number, number]): void => {
    let at = heap.length;
    heap.push(entry);
    while (at > 0) {
      const above = (at - 1) >> 1;
      const other = heap[above];
      if (!other || other[0] <= entry[0]) break;
      heap[at] = other;
      at = above;
    }
    heap[at] = entry;
  };
  const pop = (): [number, number] | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (!last || heap.length === 0) return top;
    let at = 0;
    for (;;) {
      let child = at * 2 + 1;
      if (child >= heap.length) break;
      const right = heap[child + 1];
      if (right && right[0] < (heap[child]?.[0] ?? Infinity)) child += 1;
      const next = heap[child];
      if (!next || next[0] >= last[0]) break;
      heap[at] = next;
      at = child;
    }
    heap[at] = last;
    return top;
  };
  from.forEach((distance, v) => {
    if (distance < Infinity) push([distance, v]);
  });
  for (let entry = pop(); entry; entry = pop()) {
    const [distance, v] = entry;
    if (distance > (from[v] ?? Infinity)) continue;
    for (let i = neighbours.start[v] ?? 0; i < (neighbours.start[v + 1] ?? 0); i += 1) {
      const other = neighbours.list[i] ?? 0;
      const through = distance + lengthOf(v, other);
      if (through < (from[other] ?? Infinity)) {
        from[other] = through;
        push([through, other]);
      }
    }
  }
  return from;
}

/**
 * Averages a number per vertex over the surface around the vertex: over the
 * vertices that are reached through neighbours within 2.5 times `width`
 * (metres), each counted by the area it stands for and by a bell curve of its
 * distance.
 *
 * Averaging with the neighbours alone (`smoothField`) covers a distance that
 * depends on the triangles: a centimetre on a flat shaft, less than a
 * millimetre where a bone has fine relief and its triangles are small. This
 * one covers the same distance everywhere. Where the triangles are larger than
 * that, a vertex has nothing within reach and keeps its number. (Reaching
 * further there was tried: on a facet that is no larger than its triangles the
 * average is then taken over more bone than the facet covers, and means
 * nothing.)
 */
function smoothOver(
  mesh: TriMesh,
  field: ArrayLike<number>,
  areas: ArrayLike<number>,
  neighbours: Neighbours,
  width: number,
): Float32Array {
  const vertices = vertexCount(mesh);
  const p = mesh.positions;
  const result = Float32Array.from(field);
  const reach = (2.5 * width) ** 2;
  /** The vertex whose surroundings a vertex was last collected for. */
  const seenFor = new Int32Array(vertices).fill(-1);
  const queue = new Int32Array(vertices);
  for (let v = 0; v < vertices; v += 1) {
    const x = p[v * 3] ?? 0;
    const y = p[v * 3 + 1] ?? 0;
    const z = p[v * 3 + 2] ?? 0;
    const squaredDistance = (other: number): number =>
      ((p[other * 3] ?? 0) - x) ** 2 +
      ((p[other * 3 + 1] ?? 0) - y) ** 2 +
      ((p[other * 3 + 2] ?? 0) - z) ** 2;
    let sum = 0;
    let weights = 0;
    let head = 0;
    let tail = 0;
    queue[tail] = v;
    tail += 1;
    seenFor[v] = v;
    while (head < tail) {
      const u = queue[head] ?? 0;
      head += 1;
      const weight = (areas[u] ?? 0) * Math.exp(-squaredDistance(u) / (2 * width * width));
      sum += weight * (field[u] ?? 0);
      weights += weight;
      for (let i = neighbours.start[u] ?? 0; i < (neighbours.start[u + 1] ?? 0); i += 1) {
        const other = neighbours.list[i] ?? 0;
        if (seenFor[other] === v) continue;
        seenFor[other] = v;
        if (squaredDistance(other) <= reach) {
          queue[tail] = other;
          tail += 1;
        }
      }
    }
    if (weights > 0) result[v] = sum / weights;
  }
  return result;
}

/** The share of the surface that belongs to each vertex: a third of every triangle around it. */
function vertexAreas(mesh: TriMesh): Float32Array {
  const areas = new Float32Array(vertexCount(mesh));
  for (let face = 0; face < triangleCount(mesh); face += 1) {
    const third = faceNormalAndArea(mesh, face)[3] / 3;
    for (let k = 0; k < 3; k += 1) {
      const v = mesh.indices[face * 3 + k] ?? 0;
      areas[v] = (areas[v] ?? 0) + third;
    }
  }
  return areas;
}

/**
 * Evens out the outline of a surface. `field` says per vertex where the
 * surface is (at most 1). So does the answer, in a measure of its own: 1 at
 * the border, and one more for every millimetre outwards (`OUTLINE_UNIT`).
 *
 * Where a rule decides per vertex (this vertex belongs to another surface,
 * that one lies off the sphere, a third looks away from the partner), the
 * border between "in" and "out" follows the edges of the triangles and every
 * dent of the bone: steps, spikes and slivers. Three things make a line of it.
 *
 * 1. The numbers are replaced by the distance from the border, over the
 *    surface of the bone (less than nothing inside). A distance changes evenly
 *    along a long triangle, so the place where the border crosses it can be
 *    told from its corners; a rule that only says "in" or "out" puts the
 *    border in the middle of every edge, however long.
 * 2. The distances are averaged over the surface around each vertex (see
 *    `smoothOver`). A spike or a sliver is narrow, so nothing in it is far
 *    from the border, and it goes; so does a pinhole. The distance that is
 *    averaged over grows with the surface, so a small facet keeps its shape.
 * 3. Averaging alone would also shrink the surface, and a small facet would
 *    vanish, so the border is then put where the surface is as large as it
 *    was before.
 */
export function evenOutline(
  mesh: TriMesh,
  field: ArrayLike<number>,
  areas: ArrayLike<number> = vertexAreas(mesh),
  neighbours: Neighbours = neighboursOf(mesh),
): Float32Array {
  const vertices = vertexCount(mesh);
  const inside = (v: number): boolean => (field[v] ?? 2) <= 1;
  let wanted = 0;
  let everywhere = true;
  for (let v = 0; v < vertices; v += 1) {
    if (inside(v)) wanted += areas[v] ?? 0;
    else everywhere = false;
  }
  if (wanted === 0) return new Float32Array(vertices).fill(2);
  if (everywhere) return new Float32Array(vertices);

  // 1. The distance from the border. It starts on the edges that the border crosses.
  const p = mesh.positions;
  // Beyond 0 and 2 a number says nothing about where the border runs: a vertex that
  // looks away from the partner has a large one, and would push the border all the
  // way to its neighbours. (Written so that "not a number" counts as far outside.)
  const limited = (v: number): number => {
    const value = field[v] ?? 2;
    return value < 2 ? Math.max(0, value) : 2;
  };
  const distance = new Float64Array(vertices).fill(Infinity);
  for (let v = 0; v < vertices; v += 1) {
    if (!inside(v)) continue;
    const own = limited(v);
    for (let i = neighbours.start[v] ?? 0; i < (neighbours.start[v + 1] ?? 0); i += 1) {
      const other = neighbours.list[i] ?? 0;
      if (inside(other)) continue;
      const length = Math.hypot(
        (p[other * 3] ?? 0) - (p[v * 3] ?? 0),
        (p[other * 3 + 1] ?? 0) - (p[v * 3 + 1] ?? 0),
        (p[other * 3 + 2] ?? 0) - (p[v * 3 + 2] ?? 0),
      );
      // The share of the edge that lies inside.
      const t = (1 - own) / (limited(other) - own);
      distance[v] = Math.min(distance[v] ?? Infinity, t * length);
      distance[other] = Math.min(distance[other] ?? Infinity, (1 - t) * length);
    }
  }
  distancesOver(mesh, neighbours, distance);
  // A piece of the bone that the border does not touch counts as a metre away.
  const signed = Float32Array.from(distance, (value, v) =>
    inside(v) ? -Math.min(value, 1) : Math.min(value, 1),
  );

  // 2. Evened out.
  const width = Math.min(OUTLINE.most, Math.max(OUTLINE.least, OUTLINE.share * Math.sqrt(wanted)));
  const smoothed = smoothOver(mesh, signed, areas, neighbours, width);

  // 3. The border goes where the surface is as large as before.
  const order = Array.from({ length: vertices }, (_, v) => v).sort(
    (a, b) => (smoothed[a] ?? 0) - (smoothed[b] ?? 0),
  );
  let level = 0;
  let covered = 0;
  for (let i = 0; i < order.length; i += 1) {
    covered += areas[order[i] ?? 0] ?? 0;
    if (covered < wanted) continue;
    const here = smoothed[order[i] ?? 0] ?? 0;
    const next = smoothed[order[i + 1] ?? -1] ?? here;
    level = (here + next) / 2;
    break;
  }
  return smoothed.map((value) => (value - level) / OUTLINE_UNIT + 1);
}

/**
 * The part of a mesh where a number given per vertex is at most `threshold`.
 * Triangles that the limit runs through are cut along it, so the border of
 * the part is a smooth line and does not follow the edges of the triangles.
 */
export function cutBelow(mesh: TriMesh, field: ArrayLike<number>, threshold: number): TriMesh {
  const vertices = vertexCount(mesh);
  const positions: number[] = [];
  const normals: number[] = [];
  const light: number[] = [];
  const bend: number[] = [];
  const indices: number[] = [];
  const kept = new Map<number, number>();
  const add = (i: number, j: number, t: number): number => {
    const mix = (
      source: ArrayLike<number> | undefined,
      size: number,
      k: number,
      empty: number,
    ): number => {
      if (!source) return empty;
      const a = source[i * size + k] ?? 0;
      return a + ((source[j * size + k] ?? 0) - a) * t;
    };
    const index = positions.length / 3;
    for (let k = 0; k < 3; k += 1) positions.push(mix(mesh.positions, 3, k, 0));
    const n = [0, 1, 2].map((k) => mix(mesh.normals, 3, k, 0));
    const length = Math.hypot(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0) || 1;
    normals.push((n[0] ?? 0) / length, (n[1] ?? 0) / length, (n[2] ?? 0) / length);
    light.push(mix(mesh.light, 2, 0, 1), mix(mesh.light, 2, 1, 1));
    bend.push(mix(mesh.bend, 1, 0, 0));
    return index;
  };
  /** A vertex of the mesh, or the point of an edge where the limit crosses it. */
  const vertex = (i: number, j = i): number => {
    let t = 0;
    if (i !== j) {
      const fi = field[i] ?? 0;
      const fj = field[j] ?? 0;
      t = fi === fj ? 0 : (threshold - fi) / (fj - fi);
      // A crossing at an end of the edge is that vertex itself.
      if (t <= 1e-6) return vertex(i);
      if (t >= 1 - 1e-6) return vertex(j);
    }
    const key = i <= j ? i * vertices + j : j * vertices + i;
    let index = kept.get(key);
    if (index === undefined) {
      index = add(i, j, t);
      kept.set(key, index);
    }
    return index;
  };
  /** Adds a triangle unless two of its corners are the same point. */
  const triangle = (a: number, b: number, c: number): void => {
    if (a !== b && b !== c && c !== a) indices.push(a, b, c);
  };
  for (let f = 0; f < mesh.indices.length; f += 3) {
    const corner = [mesh.indices[f] ?? 0, mesh.indices[f + 1] ?? 0, mesh.indices[f + 2] ?? 0];
    const inside = corner.map((v) => (field[v] ?? Infinity) <= threshold);
    const count = inside.filter(Boolean).length;
    if (count === 0) continue;
    if (count === 3) {
      triangle(vertex(corner[0] ?? 0), vertex(corner[1] ?? 0), vertex(corner[2] ?? 0));
      continue;
    }
    // Turn the triangle so that corner a is the odd one out; the winding stays.
    const odd = inside.indexOf(count === 1);
    const a = corner[odd] ?? 0;
    const b = corner[(odd + 1) % 3] ?? 0;
    const c = corner[(odd + 2) % 3] ?? 0;
    if (count === 1) triangle(vertex(a), vertex(a, b), vertex(a, c));
    else {
      const ab = vertex(b, a);
      const ac = vertex(c, a);
      triangle(ab, vertex(b), vertex(c));
      triangle(ab, vertex(c), ac);
    }
  }
  // A corner that only touched the limit may have been added without a triangle.
  return subMesh(
    {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals),
      light: new Float32Array(light),
      bend: new Float32Array(bend),
    },
    new Uint32Array(indices),
  );
}

/** Drops loose specks: connected pieces that are small next to the whole mesh. */
function withoutSpecks(mesh: TriMesh): TriMesh {
  const parent = new Int32Array(vertexCount(mesh)).map((_, v) => v);
  const find = (v: number): number => {
    let root = v;
    while ((parent[root] ?? root) !== root) root = parent[root] ?? root;
    while ((parent[v] ?? v) !== root) {
      const next = parent[v] ?? v;
      parent[v] = root;
      v = next;
    }
    return root;
  };
  const faces = triangleCount(mesh);
  for (let face = 0; face < faces; face += 1) {
    const a = find(mesh.indices[face * 3] ?? 0);
    parent[find(mesh.indices[face * 3 + 1] ?? 0)] = a;
    parent[find(mesh.indices[face * 3 + 2] ?? 0)] = a;
  }
  const areaOf = new Map<number, number>();
  let total = 0;
  const areas = new Float32Array(faces);
  for (let face = 0; face < faces; face += 1) {
    const area = faceNormalAndArea(mesh, face)[3];
    areas[face] = area;
    const root = find(mesh.indices[face * 3] ?? 0);
    areaOf.set(root, (areaOf.get(root) ?? 0) + area);
    total += area;
  }
  const keep = (face: number): boolean =>
    (areaOf.get(find(mesh.indices[face * 3] ?? 0)) ?? 0) >= total * 0.06;
  let all = true;
  for (let face = 0; face < faces && all; face += 1) all = keep(face);
  return all ? mesh : subMesh(mesh, selectFaces(mesh, keep));
}

const areaOfMesh = (mesh: TriMesh): number => {
  let area = 0;
  for (let face = 0; face < triangleCount(mesh); face += 1)
    area += faceNormalAndArea(mesh, face)[3];
  return area;
};

/**
 * How far a surface reaches around the place where `field` (the distance to a
 * partner) is smallest. Nothing when the partner is too far away. A surface
 * never swallows its bone: the reach starts at `margin` and is drawn in until
 * the surface is at most `maxArea`.
 */
function reachAroundClosest(
  host: TriMesh,
  field: Float32Array,
  margin: number,
  maxArea: number,
): { nearest: number; reach: number } | null {
  let nearest = Infinity;
  for (const value of field) nearest = Math.min(nearest, value);
  if (!(nearest <= MAX_GAP)) return null;
  let reach = margin;
  for (let round = 0; round < 10; round += 1) {
    if (areaOfMesh(cutBelow(host, field, nearest + reach)) <= maxArea) break;
    reach *= 0.75;
  }
  return { nearest, reach };
}

// --- Round surfaces -------------------------------------------------------------

/**
 * The head of the femur, the head of the humerus and the knuckles are balls,
 * and the whole ball is joint surface, not only the part that the socket
 * covers in the pose of the model. Where the place of contact lies on a
 * sphere, the surface is therefore continued over that sphere for as long as
 * the bone follows it. It ends by itself where the shape leaves the sphere:
 * at the neck of the bone, or at the rim of a socket.
 */
const ROUND = {
  /** Smaller bones (metres across) are round all over; their surfaces are left as found. */
  minHost: 0.04,
  /** A larger sphere is a nearly flat facet, and a flat facet has no continuation. */
  maxRadius: 0.045,
  /** How well the sphere must fit the place of contact (root mean square, share of the radius). */
  fit: 0.04,
  /** How far off the sphere a point may lie and still belong to it (share of the radius). */
  tolerance: 0.05,
  /** The least distance that counts as "off the sphere" (metres). */
  minTolerance: 0.0003,
  /** 1 = the place of contact is a point seen from the centre; less = it wraps around it. */
  maxFocus: 0.97,
  /** The continued surface is at most this many times the place of contact. */
  maxGrowth: 4,
  /**
   * How much further around the centre than the place of contact the surface
   * may go (radians; 0.7 is 40 degrees). The head of the humerus lies on one
   * sphere with its tubercles, which are not joint surface: without this the
   * surface would creep over them.
   */
  further: 0.7,
  /**
   * The outline of the continued surface is a circle around the middle of the
   * part of the sphere that was found. Inside it, a point may lie this many
   * times further off the sphere than while the part was searched: the bone
   * is not an exact sphere, and the outline should not follow every dent.
   */
  loose: 2.5,
  /** The surface never goes further around the centre than this (radians; 2.6 is 150 degrees). */
  maxHalfAngle: 2.6,
} as const;

interface Sphere {
  readonly centre: readonly [number, number, number];
  readonly radius: number;
}

/** Solves a small system of linear equations in place; false when it has no single answer. */
function solve(matrix: Float64Array, rhs: Float64Array, size: number): boolean {
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (
        Math.abs(matrix[row * size + column] ?? 0) > Math.abs(matrix[pivot * size + column] ?? 0)
      ) {
        pivot = row;
      }
    }
    const scale = matrix[pivot * size + column] ?? 0;
    if (Math.abs(scale) < 1e-18) return false;
    if (pivot !== column) {
      for (let k = 0; k < size; k += 1) {
        const held = matrix[column * size + k] ?? 0;
        matrix[column * size + k] = matrix[pivot * size + k] ?? 0;
        matrix[pivot * size + k] = held;
      }
      const held = rhs[column] ?? 0;
      rhs[column] = rhs[pivot] ?? 0;
      rhs[pivot] = held;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = (matrix[row * size + column] ?? 0) / scale;
      if (factor === 0) continue;
      for (let k = column; k < size; k += 1) {
        matrix[row * size + k] =
          (matrix[row * size + k] ?? 0) - factor * (matrix[column * size + k] ?? 0);
      }
      rhs[row] = (rhs[row] ?? 0) - factor * (rhs[column] ?? 0);
    }
  }
  for (let row = 0; row < size; row += 1)
    rhs[row] = (rhs[row] ?? 0) / (matrix[row * size + row] ?? 1);
  return true;
}

/** The sphere that fits the picked vertices best (least squares). */
export function fitSphere(positions: ArrayLike<number>, picked: ArrayLike<number>): Sphere | null {
  const count = picked.length;
  if (count < 8) return null;
  // Measured from the middle of the points, the numbers stay small and the system well behaved.
  const middle = [0, 0, 0];
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      middle[k] = (middle[k] ?? 0) + (positions[(picked[i] ?? 0) * 3 + k] ?? 0) / count;
    }
  }
  // |p|² = 2 c·p + (r² − |c|²): linear in the centre c and in the last term.
  const matrix = new Float64Array(16);
  const rhs = new Float64Array(4);
  const row = [0, 0, 0, 1];
  for (let i = 0; i < count; i += 1) {
    let squared = 0;
    for (let k = 0; k < 3; k += 1) {
      const value = (positions[(picked[i] ?? 0) * 3 + k] ?? 0) - (middle[k] ?? 0);
      row[k] = 2 * value;
      squared += value * value;
    }
    for (let a = 0; a < 4; a += 1) {
      for (let b = 0; b < 4; b += 1) {
        matrix[a * 4 + b] = (matrix[a * 4 + b] ?? 0) + (row[a] ?? 0) * (row[b] ?? 0);
      }
      rhs[a] = (rhs[a] ?? 0) + (row[a] ?? 0) * squared;
    }
  }
  if (!solve(matrix, rhs, 4)) return null;
  const [x = 0, y = 0, z = 0, last = 0] = rhs;
  const squaredRadius = last + x * x + y * y + z * z;
  if (!(squaredRadius > 0)) return null;
  return {
    centre: [x + (middle[0] ?? 0), y + (middle[1] ?? 0), z + (middle[2] ?? 0)],
    radius: Math.sqrt(squaredRadius),
  };
}

/**
 * Continues a surface over the sphere it lies on. `own` says per vertex where
 * the surface is (at most 1). The answer says the same for the continuation,
 * or is nothing when the place of contact is not round. `others` says where
 * the other surfaces of the bone are (at most 1 there): those places are left
 * to them. `most` is the largest area the surface may get (square metres).
 *
 * The continuation is found in two steps. First the part of the sphere the
 * bone really follows is collected, vertex by vertex, starting from the place
 * of contact. Its edge is ragged, because a bone is no exact sphere. The
 * answer is therefore the round cap with the same middle and the same size:
 * joint cartilage ends in a clean line around a head or a socket.
 */
function continuedOverSphere(
  host: TriMesh,
  normals: Float32Array,
  neighbours: Neighbours,
  areas: ArrayLike<number>,
  own: Float32Array,
  others: ArrayLike<number>,
  most: number,
): Float32Array | null {
  const vertices = vertexCount(host);
  const seeds: number[] = [];
  for (let v = 0; v < vertices; v += 1) if ((own[v] ?? 2) <= 1) seeds.push(v);
  const sphere = fitSphere(host.positions, seeds);
  if (!sphere || sphere.radius > ROUND.maxRadius) return null;
  const { centre, radius } = sphere;

  /** Per vertex: how far off the sphere it lies, and how squarely its surface faces the centre line. */
  const measure = (v: number): [number, number, number, number, number] => {
    const x = (host.positions[v * 3] ?? 0) - centre[0];
    const y = (host.positions[v * 3 + 1] ?? 0) - centre[1];
    const z = (host.positions[v * 3 + 2] ?? 0) - centre[2];
    const distance = Math.hypot(x, y, z) || 1;
    const facing =
      ((normals[v * 3] ?? 0) * x + (normals[v * 3 + 1] ?? 0) * y + (normals[v * 3 + 2] ?? 0) * z) /
      distance;
    return [distance - radius, facing, x / distance, y / distance, z / distance];
  };

  let squared = 0;
  let facing = 0;
  const mean = [0, 0, 0];
  for (const v of seeds) {
    const [off, towards, x, y, z] = measure(v);
    squared += off * off;
    facing += towards;
    mean[0] = (mean[0] ?? 0) + x;
    mean[1] = (mean[1] ?? 0) + y;
    mean[2] = (mean[2] ?? 0) + z;
  }
  if (Math.sqrt(squared / seeds.length) > ROUND.fit * radius) return null;
  // A ball looks away from its centre everywhere, a socket towards it. Neither: not round.
  const outward = facing / seeds.length;
  if (Math.abs(outward) < 0.75) return null;
  const length = Math.hypot(mean[0] ?? 0, mean[1] ?? 0, mean[2] ?? 0);
  if (length / seeds.length > ROUND.maxFocus) return null;

  // How far around the centre the place of contact reaches, seen from its middle
  // (nearly all of it: single stray vertices do not count).
  const middle = [(mean[0] ?? 0) / length, (mean[1] ?? 0) / length, (mean[2] ?? 0) / length];
  const turnOf = (x: number, y: number, z: number): number =>
    Math.acos(
      Math.min(1, Math.max(-1, x * (middle[0] ?? 0) + y * (middle[1] ?? 0) + z * (middle[2] ?? 0))),
    );
  const turns = seeds.map((v) => {
    const [, , x, y, z] = measure(v);
    return turnOf(x, y, z);
  });
  turns.sort((a, b) => a - b);
  const widest = (turns[Math.floor(turns.length * 0.95)] ?? 0) + ROUND.further;

  const limit = Math.max(ROUND.minTolerance, ROUND.tolerance * radius);
  const side = Math.sign(outward);
  // 2 minus the number of another surface is at least 1 exactly where that surface is.
  const left = (v: number): number => 2 - (others[v] ?? 2);
  /** Every vertex that is reached from the place of contact over vertices that `belongs` accepts. */
  const reached = (belongs: (v: number) => boolean): number[] => {
    const seen = new Uint8Array(vertices);
    const queue = [...seeds];
    for (const v of seeds) seen[v] = 1;
    // The queue grows while it is walked: every vertex that joins brings its neighbours.
    for (const v of queue) {
      for (let i = neighbours.start[v] ?? 0; i < (neighbours.start[v + 1] ?? 0); i += 1) {
        const other = neighbours.list[i] ?? 0;
        if (seen[other]) continue;
        seen[other] = 1;
        if (belongs(other)) queue.push(other);
      }
    }
    return queue;
  };

  // Step 1. On the sphere, facing the way a sphere does, not too far around it, and free.
  const part = reached((v) => {
    const [off, towards, x, y, z] = measure(v);
    return (
      Math.max(
        Math.abs(off) / limit,
        (0.9 - side * towards) / 0.3,
        turnOf(x, y, z) / widest,
        left(v),
      ) <= 1
    );
  });

  // Step 2. The round cap of the same middle and the same size. Seen from the
  // centre, a cap that reaches the angle t around its middle takes up
  // 2 pi (1 - cos t) of all directions, and has the area 2 pi r² (1 - cos t).
  const axis = [0, 0, 0];
  let directions = 0;
  for (const v of part) {
    const [off, , x, y, z] = measure(v);
    const area = areas[v] ?? 0;
    axis[0] = (axis[0] ?? 0) + area * x;
    axis[1] = (axis[1] ?? 0) + area * y;
    axis[2] = (axis[2] ?? 0) + area * z;
    directions += area / (radius + off) ** 2;
  }
  const axisLength = Math.hypot(axis[0] ?? 0, axis[1] ?? 0, axis[2] ?? 0);
  if (!(axisLength > 0) || !(directions > 0)) return null;
  const aroundOf = (x: number, y: number, z: number): number =>
    Math.acos(
      Math.min(
        1,
        Math.max(-1, (x * (axis[0] ?? 0) + y * (axis[1] ?? 0) + z * (axis[2] ?? 0)) / axisLength),
      ),
    );
  // The surface is never made larger than `most`.
  const half = Math.min(
    ROUND.maxHalfAngle,
    Math.acos(Math.max(-1, 1 - directions / (2 * Math.PI))),
    Math.acos(Math.max(-1, 1 - most / (2 * Math.PI * radius * radius))),
  );
  if (!(half > 0)) return null;
  const capOf = (v: number): number => {
    const [off, towards, x, y, z] = measure(v);
    return Math.max(
      aroundOf(x, y, z) / half,
      Math.abs(off) / (limit * ROUND.loose),
      (0.9 - side * towards) / (0.3 * ROUND.loose),
      left(v),
    );
  };
  const field = new Float32Array(vertices).fill(2);
  for (const v of reached((other) => capOf(other) <= 1)) field[v] = Math.min(2, capOf(v));
  return field;
}

/**
 * Builds the articular surfaces of one level of detail. A surface is the part
 * of its bone that faces a partner and lies within a few millimetres of the
 * place where the two come closest; on a ball or in a socket it is continued
 * over the round shape (see ROUND).
 */
export function buildFeatures(
  meshes: ReadonlyMap<string, TriMesh>,
  specs: readonly FeatureSpec[],
): { features: Map<string, TriMesh>; skipped: string[] } {
  const solids = new Map<string, Solid>();
  const solid = (meshId: string): Solid | undefined => {
    const mesh = meshes.get(meshId);
    if (!mesh) return undefined;
    let found = solids.get(meshId);
    if (!found) solids.set(meshId, (found = solidOf(mesh)));
    return found;
  };
  const features = new Map<string, TriMesh>();
  const skipped: string[] = [];
  const point = new Vector3();
  const target = { point: new Vector3(), distance: 0, faceIndex: 0 };

  const byHost = new Map<string, FeatureSpec[]>();
  for (const spec of specs) {
    const list = byHost.get(spec.hostMeshId);
    if (list) list.push(spec);
    else byHost.set(spec.hostMeshId, [spec]);
  }

  for (const [hostId, hostSpecs] of byHost) {
    const host = meshes.get(hostId);
    const normals = host?.normals;
    if (!host || !normals) {
      skipped.push(...hostSpecs.map((spec) => spec.meshId));
      continue;
    }
    const vertices = vertexCount(host);
    const hostArea = areaOfMesh(host);
    const hostBounds = boundsOf(host);
    const hostSize = diagonalOf(hostBounds);
    // How far past the closest point a surface extends: more on a large bone,
    // whose joints are wide, than on a small one.
    const margin = Math.min(0.006, Math.max(0.0015, 0.1 * hostSize));

    // Step 1. For every surface, a number per vertex of the bone: at most 1 where the surface is.
    const found: { meshId: string; own: Float32Array }[] = [];

    // Surfaces with the same partners share one search.
    const groups = new Map<string, FeatureSpec[]>();
    for (const spec of hostSpecs) {
      const key = [...spec.towardMeshIds].sort().join('|');
      const list = groups.get(key);
      if (list) list.push(spec);
      else groups.set(key, [spec]);
    }

    for (const group of groups.values()) {
      const first = group[0];
      if (!first) continue;
      // The large hinge joints reach further (see WIDE). Looking away from the
      // partner then has to count for as much, or the surface would run up the
      // sides of the bone.
      const reaching = Math.max(
        margin,
        ...group.map(
          (spec) => WIDE.find((rule) => rule.test.test(withoutSide(spec.meshId)))?.margin ?? 0,
        ),
      );
      const away = Math.max(TURNED_AWAY, reaching);
      const search = Math.max(REACH, MAX_GAP + reaching + 0.002);
      const far = search + away;
      // Per vertex: how far the partner is, counting places that look away from it as further.
      const raw = new Float32Array(vertices).fill(far);
      for (const partnerId of first.towardMeshIds) {
        const partner = solid(partnerId);
        if (!partner) continue;
        const { min, max } = partner.bounds;
        for (let v = 0; v < vertices; v += 1) {
          const x = host.positions[v * 3] ?? 0;
          const y = host.positions[v * 3 + 1] ?? 0;
          const z = host.positions[v * 3 + 2] ?? 0;
          if (
            x < min[0] - search ||
            x > max[0] + search ||
            y < min[1] - search ||
            y > max[1] + search ||
            z < min[2] - search ||
            z > max[2] + search
          ) {
            continue;
          }
          point.set(x, y, z);
          const hit = partner.bvh.closestPointToPoint(point, target, 0, search);
          if (!hit) continue;
          const gap = hit.distance;
          let turned = 0;
          if (gap > 1e-7) {
            const towards =
              ((normals[v * 3] ?? 0) * (hit.point.x - x) +
                (normals[v * 3 + 1] ?? 0) * (hit.point.y - y) +
                (normals[v * 3 + 2] ?? 0) * (hit.point.z - z)) /
              gap;
            // Looking at the partner at an angle is fine; from a quarter turn on it is not.
            // Where the two bones touch, the direction means nothing and is left out.
            turned = Math.min(1, Math.max(0, (0.35 - towards) / 0.35)) * Math.min(1, gap / 0.001);
          }
          raw[v] = Math.min(raw[v] ?? far, gap + turned * away);
        }
      }
      const field = smoothField(host, raw, 2);

      // Surfaces that are searched in one part of the bone only (see PLACES).
      const open: FeatureSpec[] = [];
      for (const spec of group) {
        const place = PLACES.find((rule) => rule.test.test(withoutSide(spec.meshId)));
        if (!place) {
          open.push(spec);
          continue;
        }
        const outside = outsideOf(host, hostBounds, place);
        const placed = field.map((value, v) => value + (outside[v] ?? 0));
        const around = reachAroundClosest(host, placed, place.margin, hostArea * MAX_SHARE);
        if (!around) skipped.push(spec.meshId);
        else {
          found.push({
            meshId: spec.meshId,
            own: placed.map((value) => (value - around.nearest) / around.reach),
          });
        }
      }

      const around =
        open.length > 0 ? reachAroundClosest(host, field, reaching, hostArea * MAX_SHARE) : null;
      const firstOpen = open[0];
      if (!around || !firstOpen) {
        skipped.push(...open.map((spec) => spec.meshId));
        continue;
      }
      const whole = field.map((value) => (value - around.nearest) / around.reach);
      if (open.length === 1) {
        found.push({ meshId: firstOpen.meshId, own: whole });
        continue;
      }
      // Several surfaces face the same partner: the vertices are shared out among them.
      const orders = open.map((spec) =>
        ORDER.find((rule) => rule.test.test(withoutSide(spec.meshId))),
      );
      const axis = orders[0]?.axis;
      if (!axis || orders.some((order) => order?.axis !== axis)) {
        found.push({ meshId: firstOpen.meshId, own: whole });
        skipped.push(...open.slice(1).map((spec) => spec.meshId));
        continue;
      }
      const ranks = [...new Set(orders.map((order) => order?.rank ?? 0))].sort((a, b) => a - b);
      const inside: number[] = [];
      for (let v = 0; v < vertices; v += 1) if ((whole[v] ?? 2) <= 1) inside.push(v);
      const values = inside.map((v) =>
        axis === 'absX'
          ? Math.abs(host.positions[v * 3] ?? 0)
          : axis === 'z'
            ? (host.positions[v * 3 + 2] ?? 0)
            : Math.abs(normals[v * 3 + 1] ?? 0) > 0.6
              ? 1
              : 0,
      );
      const assigned = axis === 'upright' ? values : clusters(values, ranks.length);
      const rankOf = new Int8Array(vertices).fill(-1);
      inside.forEach((v, index) => {
        rankOf[v] = assigned[index] ?? 0;
      });
      open.forEach((spec, index) => {
        const rank = ranks.indexOf(orders[index]?.rank ?? 0);
        found.push({
          meshId: spec.meshId,
          own: whole.map((value, v) => (rankOf[v] === -1 || rankOf[v] === rank ? value : 2)),
        });
      });
    }

    // Step 2. Round surfaces are continued, but never into a place that belongs to another one.
    const neighbours = neighboursOf(host);
    const round = hostSize >= ROUND.minHost;
    const areas = vertexAreas(host);
    // Where the surfaces that are finished lie (at most 1 there): no two may overlap.
    const claimed = new Float32Array(vertices).fill(FREE);
    // Per vertex, the two surfaces that are nearest by their place of contact.
    const nearest = new Float32Array(vertices).fill(2);
    const nearestIs = new Int32Array(vertices).fill(-1);
    const second = new Float32Array(vertices).fill(2);
    found.forEach(({ own }, index) => {
      for (let v = 0; v < vertices; v += 1) {
        const value = own[v] ?? 2;
        if (value < (nearest[v] ?? 2)) {
          second[v] = nearest[v] ?? 2;
          nearest[v] = value;
          nearestIs[v] = index;
        } else if (value < (second[v] ?? 2)) {
          second[v] = value;
        }
      }
    });

    found.forEach(({ meshId, own: reached }, index) => {
      // A place within reach of two partners belongs to the surface whose partner is
      // nearer, each measured by its own reach. Otherwise the surface that is finished
      // first would take all of it, and the other would be left with a sliver beyond.
      const own = reached.map((value, v) => {
        const other = (nearestIs[v] === index ? second[v] : nearest[v]) ?? 2;
        return Math.max(value, 1 + value - other);
      });
      let field = own;
      const contact = areaOfMesh(cutBelow(host, own, 1));
      if (round && contact > 0) {
        const most = Math.min(hostArea * MAX_SHARE, contact * ROUND.maxGrowth);
        // Where the other surfaces are: the finished ones, and the places of contact of the rest.
        const others = claimed.map((value, v) =>
          Math.min(value, (nearestIs[v] === index ? second[v] : nearest[v]) ?? 2),
        );
        const continued = continuedOverSphere(host, normals, neighbours, areas, own, others, most);
        if (continued) field = own.map((value, v) => Math.min(value, continued[v] ?? 2));
      }
      // Step 3. A smooth outline, and nothing where a finished surface lies
      // already: `2 - claimed` is at least 1 exactly there, so the two share
      // one border and neither covers the other.
      const even = evenOutline(host, field, areas, neighbours);
      const final = even.map((value, v) => Math.max(value, 2 - (claimed[v] ?? FREE)));
      for (let v = 0; v < vertices; v += 1) {
        claimed[v] = Math.min(claimed[v] ?? FREE, final[v] ?? FREE);
      }
      let patch = cutBelow(host, final, 1);
      if (triangleCount(patch) > 0) patch = withoutSpecks(patch);
      // Less than a square millimetre is no surface.
      if (triangleCount(patch) === 0 || areaOfMesh(patch) < 1e-6) {
        skipped.push(meshId);
        return;
      }
      // Lifted off the bone, in arrays of its own.
      const lifted: TriMesh = {
        positions: patch.positions.slice(),
        indices: patch.indices,
        ...(patch.normals ? { normals: patch.normals } : {}),
        ...(patch.light ? { light: patch.light } : {}),
        ...(patch.bend ? { bend: patch.bend } : {}),
      };
      const up = patch.normals;
      if (up) {
        for (let i = 0; i < lifted.positions.length; i += 1) {
          lifted.positions[i] = (lifted.positions[i] ?? 0) + (up[i] ?? 0) * LIFT;
        }
      }
      features.set(meshId, lifted);
    });
  }
  return { features, skipped };
}
