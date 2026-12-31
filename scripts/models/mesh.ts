import { MeshoptSimplifier } from 'meshoptimizer';

/**
 * A triangle mesh as the model build works with it: metres, +Y up, the body
 * faces +Z and +X is the body's left (docs/ASSET_SPEC.md).
 */
export interface TriMesh {
  positions: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  /**
   * Two numbers per vertex between 0 (dark) and 1 (open): how much of the sky
   * the vertex sees past its own mesh, and past the whole skeleton.
   */
  light?: Float32Array;
  /**
   * One number per vertex: how the surface bends there compared with its
   * surroundings, from -1 (the bottom of a groove) through 0 to 1 (the crest of
   * a ridge).
   */
  bend?: Float32Array;
  /**
   * Muscles only, four numbers per vertex: the place where its fibre crosses the
   * middle of the muscle (x, y, z, in metres), and how far it lies inside the
   * tendon: from -2 (the red part) through 0 (the seam) to 2 (tendon). See fibres.ts.
   */
  fibre?: Float32Array;
}

export const vertexCount = (mesh: TriMesh): number => mesh.positions.length / 3;
export const triangleCount = (mesh: TriMesh): number => mesh.indices.length / 3;

/** Reads the vertices and faces of a Wavefront OBJ file; polygons become triangle fans. */
export function parseObj(text: string): TriMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) {
      const parts = line.trim().split(/\s+/);
      positions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (line.startsWith('f ')) {
      const parts = line.trim().split(/\s+/);
      const corner = (text_: string | undefined): number => {
        const index = Number.parseInt(text_ ?? '', 10);
        return index < 0 ? positions.length / 3 + index : index - 1;
      };
      const first = corner(parts[1]);
      for (let k = 2; k + 1 < parts.length; k += 1) {
        indices.push(first, corner(parts[k]), corner(parts[k + 1]));
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** Puts several meshes into one. Normals and light values are kept when all have them. */
export function merge(meshes: readonly TriMesh[]): TriMesh {
  const vertices = meshes.reduce((sum, mesh) => sum + vertexCount(mesh), 0);
  const positions = new Float32Array(vertices * 3);
  const indices = new Uint32Array(meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0));
  const withNormals = meshes.every((mesh) => mesh.normals);
  const withLight = meshes.every((mesh) => mesh.light);
  const withBend = meshes.every((mesh) => mesh.bend);
  const normals = withNormals ? new Float32Array(vertices * 3) : undefined;
  const light = withLight ? new Float32Array(vertices * 2) : undefined;
  const bend = withBend ? new Float32Array(vertices) : undefined;
  let vertexAt = 0;
  let indexAt = 0;
  for (const mesh of meshes) {
    positions.set(mesh.positions, vertexAt * 3);
    if (normals && mesh.normals) normals.set(mesh.normals, vertexAt * 3);
    if (light && mesh.light) light.set(mesh.light, vertexAt * 2);
    if (bend && mesh.bend) bend.set(mesh.bend, vertexAt);
    for (let i = 0; i < mesh.indices.length; i += 1) {
      indices[indexAt + i] = (mesh.indices[i] ?? 0) + vertexAt;
    }
    vertexAt += vertexCount(mesh);
    indexAt += mesh.indices.length;
  }
  return {
    positions,
    indices,
    ...(normals ? { normals } : {}),
    ...(light ? { light } : {}),
    ...(bend ? { bend } : {}),
  };
}

/**
 * BodyParts3D: millimetres, +X left, +Y towards the back, +Z up.
 * Ours: metres, +X left, +Y up, +Z towards the front. This is a rotation, so
 * the triangles keep their winding.
 */
export function fromBodyParts3d(mesh: TriMesh): TriMesh {
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (mesh.positions[i] ?? 0) * 0.001;
    positions[i + 1] = (mesh.positions[i + 2] ?? 0) * 0.001;
    positions[i + 2] = -(mesh.positions[i + 1] ?? 0) * 0.001;
  }
  return { positions, indices: mesh.indices };
}

export function translate(mesh: TriMesh, dx: number, dy: number, dz: number): void {
  for (let i = 0; i < mesh.positions.length; i += 3) {
    mesh.positions[i] = (mesh.positions[i] ?? 0) + dx;
    mesh.positions[i + 1] = (mesh.positions[i + 1] ?? 0) + dy;
    mesh.positions[i + 2] = (mesh.positions[i + 2] ?? 0) + dz;
  }
}

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export function boundsOf(meshes: TriMesh | readonly TriMesh[]): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const mesh of Array.isArray(meshes) ? (meshes as readonly TriMesh[]) : [meshes as TriMesh]) {
    for (let i = 0; i < mesh.positions.length; i += 1) {
      const value = mesh.positions[i] ?? 0;
      const axis = (i % 3) as 0 | 1 | 2;
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  }
  return { min, max };
}

export const centreOf = (bounds: Bounds): [number, number, number] => [
  (bounds.min[0] + bounds.max[0]) / 2,
  (bounds.min[1] + bounds.max[1]) / 2,
  (bounds.min[2] + bounds.max[2]) / 2,
];

export const diagonalOf = (bounds: Bounds): number =>
  Math.hypot(
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
    bounds.max[2] - bounds.min[2],
  );

/** Surface area and mean edge length. */
export function measure(mesh: TriMesh): { area: number; meanEdge: number } {
  const p = mesh.positions;
  let area = 0;
  let edges = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = (mesh.indices[i] ?? 0) * 3;
    const b = (mesh.indices[i + 1] ?? 0) * 3;
    const c = (mesh.indices[i + 2] ?? 0) * 3;
    const ux = (p[b] ?? 0) - (p[a] ?? 0);
    const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
    const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
    const vx = (p[c] ?? 0) - (p[a] ?? 0);
    const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
    const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    edges +=
      Math.hypot(ux, uy, uz) + Math.hypot(vx, vy, vz) + Math.hypot(vx - ux, vy - uy, vz - uz);
  }
  return { area, meanEdge: edges / Math.max(1, mesh.indices.length) };
}

/** Joins vertices that lie at the same place and drops triangles without area. */
export function weld(mesh: TriMesh, tolerance = 1e-6): TriMesh {
  const remap = new Uint32Array(vertexCount(mesh));
  const seen = new Map<string, number>();
  const kept: number[] = [];
  for (let v = 0; v < remap.length; v += 1) {
    const key = `${Math.round((mesh.positions[v * 3] ?? 0) / tolerance)},${Math.round(
      (mesh.positions[v * 3 + 1] ?? 0) / tolerance,
    )},${Math.round((mesh.positions[v * 3 + 2] ?? 0) / tolerance)}`;
    let index = seen.get(key);
    if (index === undefined) {
      index = kept.length;
      seen.set(key, index);
      kept.push(v);
    }
    remap[v] = index;
  }
  const positions = new Float32Array(kept.length * 3);
  kept.forEach((v, index) => {
    positions[index * 3] = mesh.positions[v * 3] ?? 0;
    positions[index * 3 + 1] = mesh.positions[v * 3 + 1] ?? 0;
    positions[index * 3 + 2] = mesh.positions[v * 3 + 2] ?? 0;
  });
  const indices: number[] = [];
  const faces = new Set<string>();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = remap[mesh.indices[i] ?? 0] ?? 0;
    const b = remap[mesh.indices[i + 1] ?? 0] ?? 0;
    const c = remap[mesh.indices[i + 2] ?? 0] ?? 0;
    if (a === b || b === c || c === a) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (faces.has(key)) continue;
    faces.add(key);
    indices.push(a, b, c);
  }
  return { positions, indices: new Uint32Array(indices) };
}

/**
 * Which connected piece each vertex belongs to, named by one vertex of the
 * piece. Give the mesh welded: pieces count as one where they share a vertex.
 */
export function pieceOfVertex(mesh: TriMesh): Uint32Array {
  const vertices = vertexCount(mesh);
  const parent = new Uint32Array(vertices);
  for (let v = 0; v < vertices; v += 1) parent[v] = v;
  const rootOf = (vertex: number): number => {
    let root = vertex;
    while ((parent[root] ?? root) !== root) root = parent[root] ?? root;
    // Point everything on the way straight at the root, so the next search is short.
    let at = vertex;
    while (at !== root) {
      const next = parent[at] ?? root;
      parent[at] = root;
      at = next;
    }
    return root;
  };
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = rootOf(mesh.indices[i] ?? 0);
    parent[rootOf(mesh.indices[i + 1] ?? 0)] = a;
    parent[rootOf(mesh.indices[i + 2] ?? 0)] = a;
  }
  for (let v = 0; v < vertices; v += 1) parent[v] = rootOf(v);
  return parent;
}

/**
 * Leaves out the loose fragments of a part: separate pieces of a few triangles
 * that float beside a bone or lie inside it. They are left over from making the
 * data set and are not anatomy: beside a parietal bone of twenty centimetres
 * lies one of three millimetres, beside a rib cartilage one of a twentieth of a
 * millimetre. Drawn, they are specks in the air next to the bone.
 *
 * A piece stays when it is at least `share` of the size of the largest piece,
 * so a bone that the data set gives in several real pieces (the sternum) keeps
 * them all. Give the mesh welded: pieces count as one where they share a vertex.
 * A mesh without fragments is returned as it is.
 */
export function withoutFragments(
  mesh: TriMesh,
  share = 0.05,
): { mesh: TriMesh; pieces: number; triangles: number } {
  const vertices = vertexCount(mesh);
  const roots = pieceOfVertex(mesh);
  const rootOf = (vertex: number): number => roots[vertex] ?? 0;

  // The size of each piece: the diagonal of the box around its vertices.
  const boxes = new Map<number, Bounds>();
  for (const vertex of mesh.indices) {
    const root = rootOf(vertex);
    let box = boxes.get(root);
    if (!box) {
      box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
      boxes.set(root, box);
    }
    for (const axis of [0, 1, 2] as const) {
      const value = mesh.positions[vertex * 3 + axis] ?? 0;
      if (value < box.min[axis]) box.min[axis] = value;
      if (value > box.max[axis]) box.max[axis] = value;
    }
  }
  if (boxes.size < 2) return { mesh, pieces: 0, triangles: 0 };
  let largest = 0;
  for (const box of boxes.values()) largest = Math.max(largest, diagonalOf(box));
  const loose = new Set<number>();
  for (const [root, box] of boxes) if (diagonalOf(box) < share * largest) loose.add(root);
  if (loose.size === 0) return { mesh, pieces: 0, triangles: 0 };

  // Keep the other triangles, and of the vertices only those they use.
  const renumbered = new Int32Array(vertices).fill(-1);
  const positions: number[] = [];
  const indices: number[] = [];
  let dropped = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    if (loose.has(rootOf(mesh.indices[i] ?? 0))) {
      dropped += 1;
      continue;
    }
    for (let k = 0; k < 3; k += 1) {
      const vertex = mesh.indices[i + k] ?? 0;
      let index = renumbered[vertex] ?? -1;
      if (index < 0) {
        index = positions.length / 3;
        renumbered[vertex] = index;
        positions.push(
          mesh.positions[vertex * 3] ?? 0,
          mesh.positions[vertex * 3 + 1] ?? 0,
          mesh.positions[vertex * 3 + 2] ?? 0,
        );
      }
      indices.push(index);
    }
  }
  return {
    mesh: { positions: new Float32Array(positions), indices: new Uint32Array(indices) },
    pieces: loose.size,
    triangles: dropped,
  };
}

// --- Subdivision ---------------------------------------------------------------

/** The edges of a mesh, and what the smoothing rules need to know about each vertex. */
interface Topology {
  readonly vertices: number;
  readonly edges: number;
  /** Two vertex numbers per edge. */
  readonly ends: Uint32Array;
  /** The third corner of the first two triangles at an edge; -1 where there is none. */
  readonly opposite: Int32Array;
  /** How many triangles meet at an edge. */
  readonly faces: Uint8Array;
  /** Per triangle corner k: the edge from corner k to corner k + 1. */
  readonly ofFace: Uint32Array;
  /** Per vertex: its number of neighbours, and how many of its edges are open borders. */
  readonly valence: Uint32Array;
  readonly border: Uint8Array;
  /** 1 for a vertex on an edge that more than two triangles share: it is never moved. */
  readonly fixed: Uint8Array;
}

function topologyOf(mesh: TriMesh): Topology {
  const vertices = vertexCount(mesh);
  const edgeIndex = new Map<number, number>();
  const ends: number[] = [];
  const opposite: number[] = [];
  const faces: number[] = [];
  const ofFace = new Uint32Array(mesh.indices.length);
  for (let f = 0; f < mesh.indices.length; f += 3) {
    for (let k = 0; k < 3; k += 1) {
      const a = mesh.indices[f + k] ?? 0;
      const b = mesh.indices[f + ((k + 1) % 3)] ?? 0;
      const third = mesh.indices[f + ((k + 2) % 3)] ?? 0;
      const key = a < b ? a * vertices + b : b * vertices + a;
      let edge = edgeIndex.get(key);
      if (edge === undefined) {
        edge = faces.length;
        edgeIndex.set(key, edge);
        ends.push(a, b);
        opposite.push(third, -1);
        faces.push(1);
      } else {
        if (faces[edge] === 1) opposite[edge * 2 + 1] = third;
        faces[edge] = Math.min(255, (faces[edge] ?? 0) + 1);
      }
      ofFace[f + k] = edge;
    }
  }
  const valence = new Uint32Array(vertices);
  const border = new Uint8Array(vertices);
  const fixed = new Uint8Array(vertices);
  for (let edge = 0; edge < faces.length; edge += 1) {
    for (const v of [ends[edge * 2] ?? 0, ends[edge * 2 + 1] ?? 0]) {
      valence[v] = (valence[v] ?? 0) + 1;
      if (faces[edge] === 1) border[v] = Math.min(255, (border[v] ?? 0) + 1);
      else if ((faces[edge] ?? 0) > 2) fixed[v] = 1;
    }
  }
  return {
    vertices,
    edges: faces.length,
    ends: Uint32Array.from(ends),
    opposite: Int32Array.from(opposite),
    faces: Uint8Array.from(faces),
    ofFace,
    valence,
    border,
    fixed,
  };
}

/** Per vertex: the sum of its neighbours, and the sum of its neighbours along open borders. */
function neighbourSums(
  p: ArrayLike<number>,
  topology: Topology,
): { all: Float64Array; border: Float64Array } {
  const all = new Float64Array(topology.vertices * 3);
  const border = new Float64Array(topology.vertices * 3);
  for (let edge = 0; edge < topology.edges; edge += 1) {
    const a = (topology.ends[edge * 2] ?? 0) * 3;
    const b = (topology.ends[edge * 2 + 1] ?? 0) * 3;
    const open = topology.faces[edge] === 1;
    for (let axis = 0; axis < 3; axis += 1) {
      const pa = p[a + axis] ?? 0;
      const pb = p[b + axis] ?? 0;
      all[a + axis] = (all[a + axis] ?? 0) + pb;
      all[b + axis] = (all[b + axis] ?? 0) + pa;
      if (open) {
        border[a + axis] = (border[a + axis] ?? 0) + pb;
        border[b + axis] = (border[b + axis] ?? 0) + pa;
      }
    }
  }
  return { all, border };
}

/**
 * A smoothing rule: the weight of each neighbour of a vertex inside the
 * surface (it depends on their number), and of each of the two neighbours of
 * a vertex on an open border. The vertex itself gets the rest.
 */
interface Rule {
  readonly inside: (neighbours: number) => number;
  readonly onBorder: number;
}

/** Where a vertex goes in one step of Loop subdivision (weights after Warren). */
const STEP: Rule = { inside: (n) => (n === 3 ? 3 / 16 : 3 / (8 * n)), onBorder: 1 / 8 };
/** Where a vertex ends up after infinitely many steps: its place on the smooth surface. */
const LIMIT: Rule = { inside: (n) => (n === 3 ? 1 / 5 : 1 / (2 * n)), onBorder: 1 / 6 };

/** Applies a smoothing rule to every vertex; `out` receives three numbers per vertex. */
function smoothed(
  p: ArrayLike<number>,
  topology: Topology,
  rule: Rule,
  out: Float32Array | Float64Array,
): void {
  const sums = neighbourSums(p, topology);
  for (let v = 0; v < topology.vertices; v += 1) {
    const n = topology.valence[v] ?? 0;
    const open = topology.border[v] ?? 0;
    for (let axis = 0; axis < 3; axis += 1) {
      const own = p[v * 3 + axis] ?? 0;
      let value = own;
      if (topology.fixed[v] || n < 3) value = own;
      else if (open === 2) {
        value = (1 - 2 * rule.onBorder) * own + rule.onBorder * (sums.border[v * 3 + axis] ?? 0);
      } else if (open === 0) {
        const weight = rule.inside(n);
        value = (1 - n * weight) * own + weight * (sums.all[v * 3 + axis] ?? 0);
      }
      out[v * 3 + axis] = value;
    }
  }
}

/**
 * One step of Loop subdivision: every triangle becomes four and the surface
 * is smoothed. Open borders and edges shared by more than two triangles keep
 * their shape (their new points are plain midpoints).
 */
export function subdivide(mesh: TriMesh): TriMesh {
  const topology = topologyOf(mesh);
  const { vertices, edges } = topology;
  const p = mesh.positions;
  const positions = new Float32Array((vertices + edges) * 3);
  smoothed(p, topology, STEP, positions);
  for (let edge = 0; edge < edges; edge += 1) {
    const a = (topology.ends[edge * 2] ?? 0) * 3;
    const b = (topology.ends[edge * 2 + 1] ?? 0) * 3;
    const o0 = (topology.opposite[edge * 2] ?? 0) * 3;
    const o1 = topology.opposite[edge * 2 + 1] ?? -1;
    const inside = topology.faces[edge] === 2 && o1 >= 0;
    for (let axis = 0; axis < 3; axis += 1) {
      const pa = p[a + axis] ?? 0;
      const pb = p[b + axis] ?? 0;
      positions[(vertices + edge) * 3 + axis] = inside
        ? 0.375 * (pa + pb) + 0.125 * ((p[o0 + axis] ?? 0) + (p[o1 * 3 + axis] ?? 0))
        : 0.5 * (pa + pb);
    }
  }
  const indices = new Uint32Array(mesh.indices.length * 4);
  for (let f = 0; f < mesh.indices.length; f += 3) {
    const a = mesh.indices[f] ?? 0;
    const b = mesh.indices[f + 1] ?? 0;
    const c = mesh.indices[f + 2] ?? 0;
    const ab = vertices + (topology.ofFace[f] ?? 0);
    const bc = vertices + (topology.ofFace[f + 1] ?? 0);
    const ca = vertices + (topology.ofFace[f + 2] ?? 0);
    indices.set([a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca], f * 4);
  }
  return { positions, indices };
}

/**
 * Loop subdivision alone pulls every vertex about halfway towards its
 * neighbours: ridges lose height and thin plates get thinner, which a coarse
 * source cannot afford. This moves the vertices outwards beforehand, so that
 * the smooth surface passes (nearly) through the places where the source
 * vertices are. Each round removes more of the difference, and each also
 * sharpens whatever is uneven in the source, so the build uses one (see
 * COMPENSATION_ROUNDS in build.ts). No vertex moves further than three
 * quarters of the length of its edges.
 *
 * Only what stands out is restored in full. Where the surface would have to be
 * pushed into the bone (the bottom of a groove, a crease between two parts of
 * a bone), only the share `inward` of the way is gone: a crease of the coarse
 * source is an angle between a few large triangles, and deepening it until the
 * smooth surface reaches its bottom folds the surface over itself. Such a fold
 * shows as a crack with a lip, which no bone has. A groove that is a little
 * shallower and rounder than in the source is the smaller fault.
 */
export function compensate(mesh: TriMesh, rounds = 1, inward = 0.25): TriMesh {
  const topology = topologyOf(mesh);
  const source = mesh.positions;
  const normals = computeNormals(mesh);
  const control = Float64Array.from(source);
  const limit = new Float64Array(source.length);
  // The mean length of the edges at each vertex.
  const reach = new Float64Array(topology.vertices);
  for (let edge = 0; edge < topology.edges; edge += 1) {
    const a = topology.ends[edge * 2] ?? 0;
    const b = topology.ends[edge * 2 + 1] ?? 0;
    const length = Math.hypot(
      (source[a * 3] ?? 0) - (source[b * 3] ?? 0),
      (source[a * 3 + 1] ?? 0) - (source[b * 3 + 1] ?? 0),
      (source[a * 3 + 2] ?? 0) - (source[b * 3 + 2] ?? 0),
    );
    reach[a] = (reach[a] ?? 0) + length;
    reach[b] = (reach[b] ?? 0) + length;
  }
  for (let v = 0; v < topology.vertices; v += 1) {
    reach[v] = (0.75 * (reach[v] ?? 0)) / Math.max(1, topology.valence[v] ?? 0);
  }
  for (let round = 0; round < rounds; round += 1) {
    smoothed(control, topology, LIMIT, limit);
    for (let v = 0; v < topology.vertices; v += 1) {
      const at = v * 3;
      // The new place is the old one plus what the surface still misses the source
      // by; measured from the source, that is the old place minus the surface.
      let dx = (control[at] ?? 0) - (limit[at] ?? 0);
      let dy = (control[at + 1] ?? 0) - (limit[at + 1] ?? 0);
      let dz = (control[at + 2] ?? 0) - (limit[at + 2] ?? 0);
      const into =
        dx * (normals[at] ?? 0) + dy * (normals[at + 1] ?? 0) + dz * (normals[at + 2] ?? 0) < 0;
      const moved = Math.hypot(dx, dy, dz);
      const most = (reach[v] ?? 0) * (into ? inward : 1);
      const share = into ? inward : 1;
      const scale = moved * share > most && moved > 0 ? most / moved : share;
      dx *= scale;
      dy *= scale;
      dz *= scale;
      control[at] = (source[at] ?? 0) + dx;
      control[at + 1] = (source[at + 1] ?? 0) + dy;
      control[at + 2] = (source[at + 2] ?? 0) + dz;
    }
  }
  return { positions: Float32Array.from(control), indices: mesh.indices };
}

/** Moves every vertex to its place on the smooth surface that subdivision converges to. */
export function toLimit(mesh: TriMesh): TriMesh {
  const positions = new Float32Array(mesh.positions.length);
  smoothed(mesh.positions, topologyOf(mesh), LIMIT, positions);
  return { positions, indices: mesh.indices };
}

/**
 * Evens out sharp creases. The source has, on some bones, a crease where two
 * parts of the bone meet (around the head of the humerus, for example): a
 * wavering line of triangles that meet at a sharp angle. Refining keeps it,
 * and shading then draws it as a dark, jagged line that looks like a crack in
 * the bone. A real bone has a shallow groove there at most.
 *
 * Every vertex at a concave edge sharper than `from` (radians between the two
 * triangles; in full from `to`) and its surroundings are moved towards the
 * middle of their neighbours, a few times over. Nothing moves further than
 * `most` (metres), so the shape of the bone stays what the source says: this
 * takes the edge off a crease, it does not remove a groove.
 */
export function relaxCreases(
  mesh: TriMesh,
  options: { from: number; to: number; most: number; rounds?: number },
): { mesh: TriMesh; moved: number } {
  const topology = topologyOf(mesh);
  const source = mesh.positions;
  const weight = new Float32Array(topology.vertices);
  const at = (v: number, axis: number): number => source[v * 3 + axis] ?? 0;
  const cross = (o: number, a: number, b: number): [number, number, number] => {
    const ux = at(a, 0) - at(o, 0);
    const uy = at(a, 1) - at(o, 1);
    const uz = at(a, 2) - at(o, 2);
    const vx = at(b, 0) - at(o, 0);
    const vy = at(b, 1) - at(o, 1);
    const vz = at(b, 2) - at(o, 2);
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  for (let edge = 0; edge < topology.edges; edge += 1) {
    if (topology.faces[edge] !== 2) continue;
    const a = topology.ends[edge * 2] ?? 0;
    const b = topology.ends[edge * 2 + 1] ?? 0;
    const c = topology.opposite[edge * 2] ?? -1;
    const d = topology.opposite[edge * 2 + 1] ?? -1;
    if (c < 0 || d < 0) continue;
    // The triangle that named the edge first runs a, b, c; the other one b, a, d.
    const first = cross(a, b, c);
    const second = cross(b, a, d);
    const lengths = Math.hypot(...first) * Math.hypot(...second);
    if (!(lengths > 0)) continue;
    // Concave: the far corner of the second triangle stands in front of the first.
    const front =
      (at(d, 0) - at(a, 0)) * first[0] +
      (at(d, 1) - at(a, 1)) * first[1] +
      (at(d, 2) - at(a, 2)) * first[2];
    if (front <= 0) continue;
    const cosine = (first[0] * second[0] + first[1] * second[1] + first[2] * second[2]) / lengths;
    const angle = Math.acos(Math.max(-1, Math.min(1, cosine)));
    const t = Math.max(0, Math.min(1, (angle - options.from) / (options.to - options.from)));
    const sharp = t * t * (3 - 2 * t);
    weight[a] = Math.max(weight[a] ?? 0, sharp);
    weight[b] = Math.max(weight[b] ?? 0, sharp);
  }
  // The surroundings take part, less with every step away: the lip of a crease
  // has to come down as its bottom comes up.
  for (let step = 0; step < 3; step += 1) {
    const spread = Float32Array.from(weight);
    for (let edge = 0; edge < topology.edges; edge += 1) {
      const a = topology.ends[edge * 2] ?? 0;
      const b = topology.ends[edge * 2 + 1] ?? 0;
      spread[a] = Math.max(spread[a] ?? 0, 0.7 * (weight[b] ?? 0));
      spread[b] = Math.max(spread[b] ?? 0, 0.7 * (weight[a] ?? 0));
    }
    weight.set(spread);
  }
  let touched = 0;
  for (let v = 0; v < topology.vertices; v += 1) {
    if (topology.border[v] || topology.fixed[v] || (topology.valence[v] ?? 0) < 3) weight[v] = 0;
    if ((weight[v] ?? 0) > 0) touched += 1;
  }
  if (touched === 0) return { mesh, moved: 0 };

  const positions = Float64Array.from(source);
  for (let round = 0; round < (options.rounds ?? 12); round += 1) {
    const sums = neighbourSums(positions, topology).all;
    for (let v = 0; v < topology.vertices; v += 1) {
      const w = weight[v] ?? 0;
      if (w === 0) continue;
      const n = topology.valence[v] ?? 1;
      let dx = 0;
      let dy = 0;
      let dz = 0;
      for (let axis = 0; axis < 3; axis += 1) {
        const i = v * 3 + axis;
        const next = (positions[i] ?? 0) + 0.5 * w * ((sums[i] ?? 0) / n - (positions[i] ?? 0));
        const delta = next - (source[i] ?? 0);
        if (axis === 0) dx = delta;
        else if (axis === 1) dy = delta;
        else dz = delta;
      }
      const length = Math.hypot(dx, dy, dz);
      const scale = length > options.most ? options.most / length : 1;
      positions[v * 3] = (source[v * 3] ?? 0) + dx * scale;
      positions[v * 3 + 1] = (source[v * 3 + 1] ?? 0) + dy * scale;
      positions[v * 3 + 2] = (source[v * 3 + 2] ?? 0) + dz * scale;
    }
  }
  return {
    mesh: { positions: Float32Array.from(positions), indices: mesh.indices },
    moved: touched,
  };
}

/**
 * How the surface bends at each vertex compared with its surroundings: the
 * mean curvature there minus the mean curvature of the neighbourhood (about
 * `radius` metres around). A ridge or a rim gives a positive number, a groove
 * or a pit a negative one, and an evenly rounded or flat surface gives zero
 * whatever its size. The result is scaled so that a ridge as sharp as a
 * cylinder of 2 mm radius reaches 1.
 */
export function bendOf(mesh: TriMesh, radius = 0.004): Float32Array {
  const topology = topologyOf(mesh);
  const p = mesh.positions;
  const normals = mesh.normals ?? computeNormals(mesh);
  const sums = neighbourSums(p, topology);
  // Per vertex: the sum of the squared lengths of its edges.
  const squares = new Float64Array(topology.vertices);
  let meanEdge = 0;
  for (let edge = 0; edge < topology.edges; edge += 1) {
    const a = topology.ends[edge * 2] ?? 0;
    const b = topology.ends[edge * 2 + 1] ?? 0;
    const length = Math.hypot(
      (p[a * 3] ?? 0) - (p[b * 3] ?? 0),
      (p[a * 3 + 1] ?? 0) - (p[b * 3 + 1] ?? 0),
      (p[a * 3 + 2] ?? 0) - (p[b * 3 + 2] ?? 0),
    );
    squares[a] = (squares[a] ?? 0) + length * length;
    squares[b] = (squares[b] ?? 0) + length * length;
    meanEdge += length;
  }
  meanEdge /= Math.max(1, topology.edges);
  // Mean curvature: on a surface of mean curvature H, a vertex stands above the
  // centre of its neighbours by H / 2 times the mean of the squared edge lengths.
  let curvature: Float64Array = new Float64Array(topology.vertices);
  for (let v = 0; v < topology.vertices; v += 1) {
    const n = topology.valence[v] ?? 0;
    const square = (squares[v] ?? 0) / Math.max(1, n);
    if (n < 3 || topology.border[v] || topology.fixed[v] || square <= 0) continue;
    const above =
      ((p[v * 3] ?? 0) - (sums.all[v * 3] ?? 0) / n) * (normals[v * 3] ?? 0) +
      ((p[v * 3 + 1] ?? 0) - (sums.all[v * 3 + 1] ?? 0) / n) * (normals[v * 3 + 1] ?? 0) +
      ((p[v * 3 + 2] ?? 0) - (sums.all[v * 3 + 2] ?? 0) / n) * (normals[v * 3 + 2] ?? 0);
    curvature[v] = (2 * above) / square;
  }
  const average = (values: Float64Array): Float64Array => {
    const next = new Float64Array(values.length);
    const count = new Float64Array(values.length);
    for (let edge = 0; edge < topology.edges; edge += 1) {
      const a = topology.ends[edge * 2] ?? 0;
      const b = topology.ends[edge * 2 + 1] ?? 0;
      next[a] = (next[a] ?? 0) + (values[b] ?? 0);
      next[b] = (next[b] ?? 0) + (values[a] ?? 0);
      count[a] = (count[a] ?? 0) + 1;
      count[b] = (count[b] ?? 0) + 1;
    }
    for (let v = 0; v < values.length; v += 1) {
      next[v] = ((values[v] ?? 0) + (next[v] ?? 0)) / (1 + (count[v] ?? 0));
    }
    return next;
  };
  // One pass takes the noise of single vertices out.
  curvature = average(curvature);
  // Averaging k times spreads a value over about sqrt(k) edges.
  const passes = Math.max(2, Math.min(60, Math.round((radius / Math.max(meanEdge, 1e-6)) ** 2)));
  let surroundings: Float64Array = curvature;
  for (let pass = 0; pass < passes; pass += 1) surroundings = average(surroundings);
  const bend = new Float32Array(topology.vertices);
  // A cylinder of 2 mm radius has a mean curvature of 250 per metre.
  for (let v = 0; v < bend.length; v += 1) {
    bend[v] = Math.max(-1, Math.min(1, ((curvature[v] ?? 0) - (surroundings[v] ?? 0)) / 250));
  }
  return bend;
}

/** Smooth normals: each triangle counts at a corner in proportion to its angle there. */
export function computeNormals(mesh: TriMesh): Float32Array {
  const p = mesh.positions;
  const normals = new Float32Array(p.length);
  const corner = [0, 0, 0];
  for (let f = 0; f < mesh.indices.length; f += 3) {
    corner[0] = (mesh.indices[f] ?? 0) * 3;
    corner[1] = (mesh.indices[f + 1] ?? 0) * 3;
    corner[2] = (mesh.indices[f + 2] ?? 0) * 3;
    for (let k = 0; k < 3; k += 1) {
      const a = corner[k] ?? 0;
      const b = corner[(k + 1) % 3] ?? 0;
      const c = corner[(k + 2) % 3] ?? 0;
      const ux = (p[b] ?? 0) - (p[a] ?? 0);
      const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
      const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
      const vx = (p[c] ?? 0) - (p[a] ?? 0);
      const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
      const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz);
      const lu = Math.hypot(ux, uy, uz);
      const lv = Math.hypot(vx, vy, vz);
      if (length === 0 || lu === 0 || lv === 0) continue;
      const cos = Math.min(1, Math.max(-1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
      const weight = Math.acos(cos) / length;
      normals[a] = (normals[a] ?? 0) + nx * weight;
      normals[a + 1] = (normals[a + 1] ?? 0) + ny * weight;
      normals[a + 2] = (normals[a + 2] ?? 0) + nz * weight;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0) || 1;
    normals[i] = (normals[i] ?? 0) / length;
    normals[i + 1] = (normals[i + 1] ?? 0) / length;
    normals[i + 2] = (normals[i + 2] ?? 0) / length;
  }
  return normals;
}

/** A mesh made of the given triangles of another, without the vertices they do not use. */
export function subMesh(mesh: TriMesh, indices: Uint32Array): TriMesh {
  const remap = new Int32Array(vertexCount(mesh)).fill(-1);
  const kept: number[] = [];
  const out = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i += 1) {
    const v = indices[i] ?? 0;
    let index = remap[v] ?? -1;
    if (index < 0) {
      index = kept.length;
      remap[v] = index;
      kept.push(v);
    }
    out[i] = index;
  }
  const pick = (source: Float32Array, size: number): Float32Array => {
    const target = new Float32Array(kept.length * size);
    for (let i = 0; i < kept.length; i += 1) {
      for (let k = 0; k < size; k += 1)
        target[i * size + k] = source[(kept[i] ?? 0) * size + k] ?? 0;
    }
    return target;
  };
  return {
    positions: pick(mesh.positions, 3),
    indices: out,
    ...(mesh.normals ? { normals: pick(mesh.normals, 3) } : {}),
    ...(mesh.light ? { light: pick(mesh.light, 2) } : {}),
    ...(mesh.bend ? { bend: pick(mesh.bend, 1) } : {}),
    ...(mesh.fibre ? { fibre: pick(mesh.fibre, 4) } : {}),
  };
}

/** The triangles of a mesh for which `keep` says yes. */
export function selectFaces(mesh: TriMesh, keep: (face: number) => boolean): Uint32Array {
  const out: number[] = [];
  for (let f = 0; f < mesh.indices.length / 3; f += 1) {
    if (keep(f)) {
      out.push(
        mesh.indices[f * 3] ?? 0,
        mesh.indices[f * 3 + 1] ?? 0,
        mesh.indices[f * 3 + 2] ?? 0,
      );
    }
  }
  return new Uint32Array(out);
}

export function faceCentre(mesh: TriMesh, face: number): [number, number, number] {
  const p = mesh.positions;
  const a = (mesh.indices[face * 3] ?? 0) * 3;
  const b = (mesh.indices[face * 3 + 1] ?? 0) * 3;
  const c = (mesh.indices[face * 3 + 2] ?? 0) * 3;
  return [
    ((p[a] ?? 0) + (p[b] ?? 0) + (p[c] ?? 0)) / 3,
    ((p[a + 1] ?? 0) + (p[b + 1] ?? 0) + (p[c + 1] ?? 0)) / 3,
    ((p[a + 2] ?? 0) + (p[b + 2] ?? 0) + (p[c + 2] ?? 0)) / 3,
  ];
}

/**
 * Removes triangles as long as the surface stays within `error` metres of the
 * original. Vertices are not moved, so normals and light values stay valid.
 */
export function simplify(mesh: TriMesh, error: number): TriMesh {
  if (mesh.indices.length <= 60) return mesh;
  const [indices] = MeshoptSimplifier.simplify(mesh.indices, mesh.positions, 3, 0, error, [
    'ErrorAbsolute',
  ]);
  if (indices.length < 12 || indices.length >= mesh.indices.length) return mesh;
  return subMesh(mesh, indices);
}

/**
 * How much a change of what a vertex carries counts, in metres: a normal turned
 * by a quarter of its length costs as much as a shift of half a millimetre.
 */
const CARRIED = { normal: 0.002, bend: 0.002, light: 0.001 } as const;

/**
 * Like `simplify`, for a mesh whose vertices carry something that has to stay:
 * sharp edges, grooves that are only drawn, baked light. Vertices are left out,
 * never moved or joined, so the ones that stay keep all they carry.
 */
export function simplifyCarrying(mesh: TriMesh, error: number): TriMesh {
  const { normals, bend, light } = mesh;
  if (!normals || !bend || !light) throw new Error('The mesh carries no normals, bend and light');
  const count = vertexCount(mesh);
  const carried = new Float32Array(count * 6);
  for (let v = 0; v < count; v += 1) {
    for (let k = 0; k < 3; k += 1) carried[v * 6 + k] = normals[v * 3 + k] ?? 0;
    carried[v * 6 + 3] = bend[v] ?? 0;
    carried[v * 6 + 4] = light[v * 2] ?? 0;
    carried[v * 6 + 5] = light[v * 2 + 1] ?? 0;
  }
  const { normal, bend: bent, light: lit } = CARRIED;
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    mesh.indices,
    mesh.positions,
    3,
    carried,
    6,
    [normal, normal, normal, bent, lit, lit],
    null,
    0,
    error,
    ['ErrorAbsolute'],
  );
  return indices.length < 12 ? mesh : subMesh(mesh, indices);
}

export const simplifierReady = (): Promise<void> => MeshoptSimplifier.ready;
