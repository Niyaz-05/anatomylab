import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { merge, type TriMesh, vertexCount } from './mesh';

/**
 * How the fibres of a muscle run, worked out from its outline and from the
 * bones it is attached to. The data set holds the outline only; without fibres
 * a muscle looks like red clay.
 *
 * 1. The two ends: the places of the surface that touch the bones of the
 *    origin, and those that touch the bones of the insertion.
 * 2. From one end to the other a value is spread over the surface the way heat
 *    spreads: 0 at the origin, 1 at the insertion. A fibre runs straight up
 *    this slope, so the fibres of a fan-shaped muscle meet at its tip.
 * 3. Every vertex is told where its fibre crosses the middle of the muscle.
 *    That place is the same all along a fibre and different from one fibre to
 *    the next, which is all the shader needs to draw them (surfaceMaterial.ts).
 * 4. How far along its fibre a vertex lies says where the tendon begins.
 *
 * This is an estimate for the drawing, not a measurement, and the documents
 * say so (docs/MODEL_PIPELINE.md, D-91).
 */
export interface Fibres {
  /** Per vertex: where its fibre crosses the middle, in metres. */
  readonly middle: Float32Array;
  /** Per vertex: how far along its fibre it lies, 0 (origin) to 1 (insertion). */
  readonly along: Float32Array;
  /** Per vertex: the length of its fibre, in metres. */
  readonly length: Float32Array;
}

/** What the ends of a muscle lie on; null for an end that reaches no bone. */
export interface Ends {
  readonly origin: readonly TriMesh[];
  readonly insertion: readonly TriMesh[];
  /**
   * The end is the tip of a long tendon: only the furthest places that touch
   * the bone count, not those where the muscle merely lies beside it.
   */
  readonly originIsTip: boolean;
  readonly insertionIsTip: boolean;
}

/** A surface counts as touching a bone within this distance (metres). */
const TOUCH = 0.0025;
/** How much further than the closest place the end of a tendon may reach. */
const TOUCH_SPREAD = 0.0015;
/** The end of a tendon: this much of its last stretch (metres). */
const TIP = 0.008;

interface Graph {
  readonly count: number;
  /** Neighbours of vertex v: `to[from[v]]` up to `to[from[v + 1]]`, with the length and weight of the edge. */
  readonly from: Uint32Array;
  readonly to: Uint32Array;
  readonly length: Float32Array;
  readonly weight: Float32Array;
  /** The triangles at vertex v, in the same way. */
  readonly faceFrom: Uint32Array;
  readonly faces: Uint32Array;
}

function graphOf(mesh: TriMesh): Graph {
  const count = vertexCount(mesh);
  const p = mesh.positions;
  const edges = new Map<number, { length: number; weight: number }>();
  const faceCount = new Uint32Array(count + 1);
  const corner = [0, 0, 0];
  for (let f = 0; f < mesh.indices.length; f += 3) {
    for (let k = 0; k < 3; k += 1) {
      corner[k] = mesh.indices[f + k] ?? 0;
      faceCount[(corner[k] ?? 0) + 1] = (faceCount[(corner[k] ?? 0) + 1] ?? 0) + 1;
    }
    for (let k = 0; k < 3; k += 1) {
      const a = corner[k] ?? 0;
      const b = corner[(k + 1) % 3] ?? 0;
      const c = corner[(k + 2) % 3] ?? 0;
      // The cotangent of the corner opposite the edge: the usual weight for spreading heat.
      let dot = 0;
      let la = 0;
      let lb = 0;
      let edge = 0;
      for (let i = 0; i < 3; i += 1) {
        const u = (p[a * 3 + i] ?? 0) - (p[c * 3 + i] ?? 0);
        const v = (p[b * 3 + i] ?? 0) - (p[c * 3 + i] ?? 0);
        dot += u * v;
        la += u * u;
        lb += v * v;
        edge += (u - v) * (u - v);
      }
      const cross = Math.sqrt(Math.max(1e-24, la * lb - dot * dot));
      const cot = Math.max(-2, Math.min(20, dot / cross));
      const key = a < b ? a * count + b : b * count + a;
      const known = edges.get(key);
      if (known) known.weight += cot / 2;
      else edges.set(key, { length: Math.sqrt(edge), weight: cot / 2 });
    }
  }
  const from = new Uint32Array(count + 1);
  for (const key of edges.keys()) {
    const a = Math.floor(key / count);
    const b = key % count;
    from[a + 1] = (from[a + 1] ?? 0) + 1;
    from[b + 1] = (from[b + 1] ?? 0) + 1;
  }
  for (let v = 0; v < count; v += 1) {
    from[v + 1] = (from[v + 1] ?? 0) + (from[v] ?? 0);
    faceCount[v + 1] = (faceCount[v + 1] ?? 0) + (faceCount[v] ?? 0);
  }
  const at = from.slice();
  const to = new Uint32Array(from[count] ?? 0);
  const length = new Float32Array(to.length);
  const weight = new Float32Array(to.length);
  const put = (a: number, b: number, edge: { length: number; weight: number }): void => {
    const slot = at[a] ?? 0;
    at[a] = slot + 1;
    to[slot] = b;
    length[slot] = Math.max(edge.length, 1e-7);
    // Never negative: the spread values must stay between the two ends.
    weight[slot] = Math.max(edge.weight, 0.02);
  };
  for (const [key, edge] of edges) {
    const a = Math.floor(key / count);
    const b = key % count;
    put(a, b, edge);
    put(b, a, edge);
  }
  const faceAt = faceCount.slice();
  const faces = new Uint32Array(mesh.indices.length);
  for (let i = 0; i < mesh.indices.length; i += 1) {
    const v = mesh.indices[i] ?? 0;
    const slot = faceAt[v] ?? 0;
    faceAt[v] = slot + 1;
    faces[slot] = Math.floor(i / 3);
  }
  return { count, from, to, length, weight, faceFrom: faceCount, faces };
}

/** The number of the connected piece each vertex belongs to, and how many there are. */
function piecesOf(graph: Graph): { piece: Int32Array; pieces: number } {
  const piece = new Int32Array(graph.count).fill(-1);
  let pieces = 0;
  const stack: number[] = [];
  for (let start = 0; start < graph.count; start += 1) {
    if ((piece[start] ?? 0) >= 0) continue;
    piece[start] = pieces;
    stack.push(start);
    for (let v = stack.pop(); v !== undefined; v = stack.pop()) {
      for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
        const n = graph.to[e] ?? 0;
        if ((piece[n] ?? 0) >= 0) continue;
        piece[n] = pieces;
        stack.push(n);
      }
    }
    pieces += 1;
  }
  return { piece, pieces };
}

/** The way over the surface from the nearest of the given vertices to every other one. */
function distancesFrom(graph: Graph, seeds: readonly number[]): Float32Array {
  const distance = new Float32Array(graph.count).fill(Infinity);
  // A heap of [distance, vertex] pairs, kept in two plain arrays.
  const keys: number[] = [];
  const heap: number[] = [];
  const swap = (a: number, b: number): void => {
    [keys[a], keys[b]] = [keys[b] ?? 0, keys[a] ?? 0];
    [heap[a], heap[b]] = [heap[b] ?? 0, heap[a] ?? 0];
  };
  const push = (key: number, vertex: number): void => {
    let at = heap.length;
    keys.push(key);
    heap.push(vertex);
    while (at > 0) {
      const up = (at - 1) >> 1;
      if ((keys[up] ?? 0) <= (keys[at] ?? 0)) break;
      swap(at, up);
      at = up;
    }
  };
  for (const seed of seeds) {
    distance[seed] = 0;
    push(0, seed);
  }
  while (heap.length > 0) {
    const key = keys[0] ?? 0;
    const v = heap[0] ?? 0;
    swap(0, heap.length - 1);
    keys.pop();
    heap.pop();
    for (let at = 0; ;) {
      let least = at;
      for (const child of [at * 2 + 1, at * 2 + 2]) {
        if (child < heap.length && (keys[child] ?? 0) < (keys[least] ?? 0)) least = child;
      }
      if (least === at) break;
      swap(at, least);
      at = least;
    }
    if (key > (distance[v] ?? 0)) continue;
    for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
      const n = graph.to[e] ?? 0;
      // Rounded as the list of distances rounds it: compared unrounded, a vertex could seem to
      // be out of date the moment it was found, and the search would stop there.
      const next = Math.fround(key + (graph.length[e] ?? 0));
      if (next < (distance[n] ?? 0)) {
        distance[n] = next;
        push(next, n);
      }
    }
  }
  return distance;
}

/** How far every vertex is from the nearest of the given meshes. */
function gapTo(mesh: TriMesh, targets: readonly TriMesh[]): Float32Array {
  const gap = new Float32Array(vertexCount(mesh)).fill(Infinity);
  if (targets.length === 0) return gap;
  const all = merge(targets.map(({ positions, indices }) => ({ positions, indices })));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(all.positions, 3));
  geometry.setIndex(new BufferAttribute(all.indices, 1));
  const bvh = new MeshBVH(geometry);
  const point = new Vector3();
  for (let v = 0; v < gap.length; v += 1) {
    point.fromArray(mesh.positions, v * 3);
    // Past three centimetres nobody asks how far it is.
    gap[v] = bvh.closestPointToPoint(point, undefined, 0, 0.03)?.distance ?? Infinity;
  }
  geometry.dispose();
  return gap;
}

const touching = (gap: Float32Array, members: readonly number[]): number[] => {
  let least = Infinity;
  for (const v of members) least = Math.min(least, gap[v] ?? Infinity);
  if (least > 0.012) return [];
  const limit = Math.max(TOUCH, least + TOUCH_SPREAD);
  return members.filter((v) => (gap[v] ?? Infinity) <= limit);
};

/** The furthest of the given vertices, and those within `reach` of it. */
const furthest = (members: readonly number[], distance: Float32Array, reach: number): number[] => {
  let most = 0;
  for (const v of members) {
    const d = distance[v] ?? 0;
    if (d < Infinity) most = Math.max(most, d);
  }
  return members.filter((v) => {
    const d = distance[v] ?? 0;
    return d < Infinity && d >= most - reach;
  });
};

/** Spreads the values 0 and 1 from the two ends over one piece (conjugate gradients). */
function spread(
  graph: Graph,
  members: readonly number[],
  fixed: ReadonlyMap<number, number>,
  value: Float32Array,
): void {
  const free = members.filter((v) => !fixed.has(v));
  for (const [v, at] of fixed) value[v] = at;
  if (free.length === 0) return;
  const residual = new Float64Array(graph.count);
  const step = new Float64Array(graph.count);
  const scaled = new Float64Array(graph.count);
  const diagonal = new Float64Array(graph.count);
  for (const v of free) {
    let sum = 0;
    let total = 0;
    for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
      const w = graph.weight[e] ?? 0;
      total += w;
      sum += w * ((value[graph.to[e] ?? 0] ?? 0) - (value[v] ?? 0));
    }
    diagonal[v] = total || 1;
    residual[v] = sum;
    step[v] = sum / (diagonal[v] ?? 1);
  }
  let energy = 0;
  for (const v of free) energy += (residual[v] ?? 0) * (step[v] ?? 0);
  const first = energy;
  for (let round = 0; round < 1500 && energy > first * 1e-12; round += 1) {
    let bend = 0;
    for (const v of free) {
      let sum = 0;
      for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
        sum += (graph.weight[e] ?? 0) * ((step[v] ?? 0) - (step[graph.to[e] ?? 0] ?? 0));
      }
      scaled[v] = sum;
      bend += sum * (step[v] ?? 0);
    }
    if (bend <= 0) break;
    const size = energy / bend;
    let next = 0;
    for (const v of free) {
      value[v] = (value[v] ?? 0) + size * (step[v] ?? 0);
      const left = (residual[v] ?? 0) - size * (scaled[v] ?? 0);
      residual[v] = left;
      next += (left * left) / (diagonal[v] ?? 1);
    }
    const turn = next / energy;
    energy = next;
    for (const v of free) {
      step[v] = (residual[v] ?? 0) / (diagonal[v] ?? 1) + turn * (step[v] ?? 0);
    }
  }
}

interface Step {
  /** The two vertices of the edge the fibre leaves the triangle through, and where between them. */
  readonly b: number;
  readonly c: number;
  readonly t: number;
  readonly length: number;
  readonly end: readonly [number, number, number];
  readonly value: number;
}

/** The first step of the fibre from vertex `v`, down the slope (`way` -1) or up (`way` 1). */
function stepFrom(
  mesh: TriMesh,
  graph: Graph,
  value: Float32Array,
  v: number,
  way: 1 | -1,
): Step | null {
  const p = mesh.positions;
  const at = (i: number, k: number): number => p[i * 3 + k] ?? 0;
  const own = value[v] ?? 0;
  let best: Step | null = null;
  let steepest = 0;
  for (let s = graph.faceFrom[v] ?? 0; s < (graph.faceFrom[v + 1] ?? 0); s += 1) {
    const f = (graph.faces[s] ?? 0) * 3;
    const corners = [mesh.indices[f] ?? 0, mesh.indices[f + 1] ?? 0, mesh.indices[f + 2] ?? 0];
    const k = corners.indexOf(v);
    const b = corners[(k + 1) % 3] ?? 0;
    const c = corners[(k + 2) % 3] ?? 0;
    const e1 = [at(b, 0) - at(v, 0), at(b, 1) - at(v, 1), at(b, 2) - at(v, 2)] as const;
    const e2 = [at(c, 0) - at(v, 0), at(c, 1) - at(v, 1), at(c, 2) - at(v, 2)] as const;
    const g11 = e1[0] ** 2 + e1[1] ** 2 + e1[2] ** 2;
    const g22 = e2[0] ** 2 + e2[1] ** 2 + e2[2] ** 2;
    const g12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2];
    const area = g11 * g22 - g12 * g12;
    if (area < 1e-22) continue;
    const d1 = (value[b] ?? 0) - own;
    const d2 = (value[c] ?? 0) - own;
    // The slope of the triangle, written with its two edges.
    const x = (way * (g22 * d1 - g12 * d2)) / area;
    const y = (way * (g11 * d2 - g12 * d1)) / area;
    if (x < -1e-9 || y < -1e-9 || x + y <= 0) continue;
    const steepness = Math.sqrt(Math.max(0, x * x * g11 + 2 * x * y * g12 + y * y * g22));
    if (steepness <= steepest) continue;
    const t = Math.max(0, Math.min(1, y / (x + y)));
    const end = [0, 1, 2].map((i) => at(v, i) + (1 - t) * (e1[i] ?? 0) + t * (e2[i] ?? 0));
    steepest = steepness;
    best = {
      b,
      c,
      t,
      length: Math.hypot(
        (end[0] ?? 0) - at(v, 0),
        (end[1] ?? 0) - at(v, 1),
        (end[2] ?? 0) - at(v, 2),
      ),
      end: [end[0] ?? 0, end[1] ?? 0, end[2] ?? 0],
      value: own + (1 - t) * d1 + t * d2,
    };
  }
  // A single edge can be steeper than any triangle beside it: then the fibre follows the edge.
  for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
    const n = graph.to[e] ?? 0;
    const length = graph.length[e] ?? 1;
    const steepness = (way * ((value[n] ?? 0) - own)) / length;
    if (steepness <= steepest) continue;
    steepest = steepness;
    best = { b: n, c: n, t: 0, length, end: [at(n, 0), at(n, 1), at(n, 2)], value: value[n] ?? 0 };
  }
  return best;
}

/**
 * Follows the fibres from every vertex towards the level `goal` and gives what
 * they find there: the length of the way, and the place where they arrive.
 * Vertices are taken in the order in which the fibres pass them, so each one
 * reads what its successors already know.
 */
function follow(
  mesh: TriMesh,
  graph: Graph,
  value: Float32Array,
  members: readonly number[],
  goal: number,
  way: 1 | -1,
  length: Float32Array,
  place: Float32Array | null,
): void {
  const side = members
    .filter((v) => way * (goal - (value[v] ?? 0)) >= 0)
    .sort((a, b) => way * ((value[b] ?? 0) - (value[a] ?? 0)));
  const known = new Uint8Array(graph.count);
  /** Vertices inside an end, from which no fibre leads on. */
  const stuck: number[] = [];
  for (const v of side) {
    const own = value[v] ?? 0;
    const step = way * (goal - own) <= 1e-6 ? null : stepFrom(mesh, graph, value, v, way);
    known[v] = 1;
    if (!step) {
      length[v] = 0;
      if (Math.abs(goal - own) > 1e-6) stuck.push(v);
      if (place) for (let k = 0; k < 3; k += 1) place[v * 3 + k] = mesh.positions[v * 3 + k] ?? 0;
      continue;
    }
    if (way * (step.value - goal) >= 0) {
      // The level lies within this step.
      const share = Math.min(1, Math.abs((goal - own) / (step.value - own || 1)));
      length[v] = share * step.length;
      if (place) {
        for (let k = 0; k < 3; k += 1) {
          const start = mesh.positions[v * 3 + k] ?? 0;
          place[v * 3 + k] = start + share * ((step.end[k] ?? 0) - start);
        }
      }
      continue;
    }
    // Between the two ends of the edge; one of them may not be known yet.
    let wb = 1 - step.t;
    let wc = step.t;
    if (!known[step.b]) wb = 0;
    if (!known[step.c]) wc = 0;
    const sum = wb + wc;
    if (sum <= 0) {
      const other = known[step.b] ? step.b : known[step.c] ? step.c : -1;
      length[v] = step.length + (other >= 0 ? (length[other] ?? 0) : 0);
      if (place) {
        for (let k = 0; k < 3; k += 1) {
          place[v * 3 + k] = other >= 0 ? (place[other * 3 + k] ?? 0) : (step.end[k] ?? 0);
        }
      }
      continue;
    }
    length[v] = step.length + (wb * (length[step.b] ?? 0) + wc * (length[step.c] ?? 0)) / sum;
    if (place) {
      for (let k = 0; k < 3; k += 1) {
        place[v * 3 + k] =
          (wb * (place[step.b * 3 + k] ?? 0) + wc * (place[step.c * 3 + k] ?? 0)) / sum;
      }
    }
  }
  // The fibres that begin at the rim of an end are carried on into it, so that
  // the drawing does not stop there.
  for (const v of stuck) known[v] = 0;
  if (place) carryInto(graph, stuck, known, place, 3);
}

/**
 * Gives the vertices inside an end, which no fibre leaves, the values of the
 * fibres at its rim: from the rim inwards, one ring at a time.
 */
function carryInto(
  graph: Graph,
  inside: readonly number[],
  known: Uint8Array,
  values: Float32Array,
  size: number,
): void {
  let left = inside;
  while (left.length > 0) {
    const ring: [vertex: number, own: number[]][] = [];
    const rest: number[] = [];
    for (const v of left) {
      const sum = new Array<number>(size).fill(0);
      let n = 0;
      for (let e = graph.from[v] ?? 0; e < (graph.from[v + 1] ?? 0); e += 1) {
        const to = graph.to[e] ?? 0;
        if (!known[to]) continue;
        n += 1;
        for (let k = 0; k < size; k += 1) sum[k] = (sum[k] ?? 0) + (values[to * size + k] ?? 0);
      }
      if (n === 0) rest.push(v);
      else ring.push([v, sum.map((value) => value / n)]);
    }
    if (ring.length === 0) break;
    for (const [v, own] of ring) {
      known[v] = 1;
      values.set(own, v * size);
    }
    left = rest;
  }
}

/** The two ends of one connected piece of a muscle, as vertices of its mesh. */
interface PieceEnds {
  /** All the vertices of the piece. */
  readonly members: readonly number[];
  readonly start: readonly number[];
  readonly finish: readonly number[];
}

/** Finds the ends of every piece of a muscle: where it touches the bones it is attached to. */
function endsOfPieces(mesh: TriMesh, graph: Graph, ends: Ends): PieceEnds[] {
  const { piece, pieces } = piecesOf(graph);
  const originGap = gapTo(mesh, ends.origin);
  const insertionGaps = ends.insertion.map((target) => gapTo(mesh, [target]));
  const originGaps = ends.originIsTip ? ends.origin.map((target) => gapTo(mesh, [target])) : [];
  const membersOf: number[][] = Array.from({ length: pieces }, () => []);
  for (let v = 0; v < graph.count; v += 1) membersOf[piece[v] ?? 0]?.push(v);

  return membersOf.map((members) => {
    const reach = (distance: Float32Array): number => {
      let most = 0;
      for (const v of members) {
        const d = distance[v] ?? 0;
        if (d < Infinity) most = Math.max(most, d);
      }
      return most;
    };
    let start = touching(originGap, members);
    let finish = insertionGaps.flatMap((gap) => touching(gap, members));
    // An end that reaches no bone lies furthest from the other one.
    if (start.length === 0 && finish.length === 0) {
      const any = distancesFrom(graph, [members[0] ?? 0]);
      start = furthest(members, any, reach(any) * 0.05);
    }
    if (finish.length === 0) {
      const from = distancesFrom(graph, start);
      finish = furthest(members, from, reach(from) * 0.08);
    } else if (start.length === 0) {
      const from = distancesFrom(graph, finish);
      start = furthest(members, from, reach(from) * 0.08);
    }
    if (ends.insertionIsTip) {
      const from = distancesFrom(graph, start);
      const tips = insertionGaps.flatMap((gap) => {
        const near = touching(gap, members);
        return near.length === 0 ? [] : furthest(near, from, TIP);
      });
      if (tips.length > 0) finish = tips;
    }
    if (ends.originIsTip) {
      const from = distancesFrom(graph, finish);
      const tips = originGaps.flatMap((gap) => {
        const near = touching(gap, members);
        return near.length === 0 ? [] : furthest(near, from, TIP);
      });
      if (tips.length > 0) start = tips;
    }
    return { members, start, finish };
  });
}

/**
 * The vertices of a muscle that lie on its origin and on its insertion. An end
 * that reaches no bone is where the muscle stops.
 */
export function endsOf(mesh: TriMesh, ends: Ends): { origin: number[]; insertion: number[] } {
  const found = endsOfPieces(mesh, graphOf(mesh), ends);
  return {
    origin: found.flatMap(({ start }) => [...start]),
    insertion: found.flatMap(({ finish }) => [...finish]),
  };
}

/** The fibres of a muscle that runs from one end to the other. */
export function fibresOf(mesh: TriMesh, ends: Ends): Fibres {
  const graph = graphOf(mesh);
  const middle = new Float32Array(graph.count * 3);
  const along = new Float32Array(graph.count);
  const length = new Float32Array(graph.count);
  const value = new Float32Array(graph.count).fill(0.5);
  const down = new Float32Array(graph.count);
  const up = new Float32Array(graph.count);

  for (const { members, start, finish } of endsOfPieces(mesh, graph, ends)) {
    const fixed = new Map<number, number>();
    for (const v of start) fixed.set(v, 0);
    // Where both ends touch the same place, the insertion is the smaller one and wins.
    for (const v of finish) if (!fixed.has(v) || finish.length < start.length) fixed.set(v, 1);
    spread(graph, members, fixed, value);
    follow(mesh, graph, value, members, 0, -1, down, null);
    follow(mesh, graph, value, members, 1, 1, up, null);
    follow(mesh, graph, value, members, 0.5, -1, new Float32Array(graph.count), middle);
    // The other half of the muscle, up to the middle, without touching the first.
    const lower = members.filter((v) => (value[v] ?? 0) < 0.5);
    follow(mesh, graph, value, lower, 0.5, 1, new Float32Array(graph.count), middle);
    const known = new Uint8Array(graph.count);
    const inside: number[] = [];
    for (const v of members) {
      const total = (down[v] ?? 0) + (up[v] ?? 0);
      length[v] = total;
      along[v] = total > 0 ? (down[v] ?? 0) / total : (value[v] ?? 0);
      if (total > 0) known[v] = 1;
      else inside.push(v);
    }
    // Without a length, the very end of a tendon would be taken for red muscle.
    carryInto(graph, inside, known, length, 1);
  }
  return {
    middle: evened(graph, middle, 3),
    along: evened(graph, along, 1),
    length: evened(graph, length, 1),
  };
}

/** The fibres of a ring, such as the muscle round the mouth: circles about an axis. */
export function ringFibres(mesh: TriMesh, axis: 'y' | 'z'): Fibres {
  const count = vertexCount(mesh);
  const middle = new Float32Array(count * 3);
  const p = mesh.positions;
  let x = 0;
  let other = 0;
  const across = axis === 'z' ? 1 : 2;
  const depth = axis === 'z' ? 2 : 1;
  for (let v = 0; v < count; v += 1) {
    x += (p[v * 3] ?? 0) / count;
    other += (p[v * 3 + across] ?? 0) / count;
  }
  let width = 0;
  let height = 0;
  for (let v = 0; v < count; v += 1) {
    width = Math.max(width, Math.abs((p[v * 3] ?? 0) - x));
    height = Math.max(height, Math.abs((p[v * 3 + across] ?? 0) - other));
  }
  for (let v = 0; v < count; v += 1) {
    // An oval: the shorter half-axis is stretched to the longer one.
    const dx = ((p[v * 3] ?? 0) - x) / (width || 1);
    const dy = ((p[v * 3 + across] ?? 0) - other) / (height || 1);
    middle[v * 3] = Math.hypot(dx, dy) * Math.max(width, height);
    middle[v * 3 + 2] = p[v * 3 + depth] ?? 0;
  }
  return {
    middle,
    along: new Float32Array(count).fill(0.5),
    length: new Float32Array(count).fill(2 * Math.max(width, height)),
  };
}

/** Takes the jumps between neighbouring fibres out: two passes over the neighbours. */
function evened(graph: Graph, values: Float32Array, size: number): Float32Array {
  let current = values;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(current.length);
    for (let v = 0; v < graph.count; v += 1) {
      const first = graph.from[v] ?? 0;
      const last = graph.from[v + 1] ?? 0;
      for (let k = 0; k < size; k += 1) {
        let sum = 0;
        for (let e = first; e < last; e += 1) sum += current[(graph.to[e] ?? 0) * size + k] ?? 0;
        const own = current[v * size + k] ?? 0;
        next[v * size + k] = last === first ? own : 0.5 * own + (0.5 * sum) / (last - first);
      }
    }
    current = next;
  }
  return current;
}
