import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BP3D, loadPartFiles, requiredFiles, skeletonSources } from './bodyparts3d';
import { boundsOf, fromBodyParts3d, parseObj, type TriMesh, vertexCount, weld } from './mesh';
import { BP3D4, loadNamesByFile } from './vesselFiles';

/**
 * Moves what belongs to the skeleton of release 4.0 onto that of release 3.0.
 *
 * Both releases show the same body, but the bones of 4.0 were altered to make
 * room for the organs: the legs are longer, the pelvis is wider, the trunk
 * stands elsewhere (D-34). Every bone is there in both, so the bones say how
 * the space around them has to be moved:
 *
 * 1. Each bone of 4.0 is fitted onto the same bone of 3.0: an affine fit to the
 *    nearest points of its surface, repeated until it rests.
 * 2. That gives some ten thousand pairs of points, before and after.
 * 3. Any other point is moved by the affine map that suits the pairs around it
 *    best, the near ones counting most ("moving least squares").
 *
 * It is a calculation, not anatomy: between the bones a vessel may lie a few
 * millimetres from where it would be. vessels.ts measures that on the vessels
 * which both releases have.
 */

type Vec = [number, number, number];
type Matrix = number[][];

/** Points of a bone that are this far apart are enough to guide the move (metres). */
const SPACING = 0.007;
/** Bones whose fit leaves a tenth of the points further off than this are not trusted. */
const POOR_FIT = 0.003;
/** How many pairs of points decide about one place. */
const NEIGHBOURS = 260;
/** Nearer than this, all pairs count alike: keeps the move smooth beside a bone. */
const SOFT = 0.006;
/** The move is worked out on a grid of this width and read off between its points. */
const GRID = 0.006;

/** Solves `a · x = b` for every column of `b`. */
function solve(a: Matrix, b: Matrix): Matrix {
  const n = a.length;
  const rows = a.map((row, i) => [...row, ...(b[i] ?? [])]);
  const cell = (r: number, c: number): number => rows[r]?.[c] ?? 0;
  for (let i = 0; i < n; i += 1) {
    let pivot = i;
    for (let r = i + 1; r < n; r += 1) {
      if (Math.abs(cell(r, i)) > Math.abs(cell(pivot, i))) pivot = r;
    }
    const swap = rows[i] ?? [];
    rows[i] = rows[pivot] ?? [];
    rows[pivot] = swap;
    for (let r = 0; r < n; r += 1) {
      if (r === i) continue;
      const factor = cell(r, i) / cell(i, i);
      const row = rows[r] ?? [];
      for (let c = i; c < row.length; c += 1) row[c] = (row[c] ?? 0) - factor * cell(i, c);
    }
  }
  return rows.map((row, i) => row.slice(n).map((value) => value / cell(i, i)));
}

/**
 * The affine map that takes `from` to `to` best, as a function. `calm` pulls it
 * towards a plain shift where the points say little about a direction.
 */
export function affineFit(
  from: readonly Vec[],
  to: readonly Vec[],
  weights: readonly number[],
  calm: number,
): (point: Vec) => Vec {
  let sum = 0;
  const a: Vec = [0, 0, 0];
  const b: Vec = [0, 0, 0];
  for (const [i, p] of from.entries()) {
    const w = weights[i] ?? 0;
    const q = to[i] ?? p;
    sum += w;
    for (const k of [0, 1, 2] as const) {
      a[k] += w * p[k];
      b[k] += w * q[k];
    }
  }
  for (const k of [0, 1, 2] as const) {
    a[k] /= sum;
    b[k] /= sum;
  }
  const h = [0, 1, 2].map(() => [0, 0, 0]);
  const r = [0, 1, 2].map(() => [0, 0, 0]);
  for (const [i, p] of from.entries()) {
    const w = (weights[i] ?? 0) / sum;
    const q = to[i] ?? p;
    for (const m of [0, 1, 2] as const) {
      const d = p[m] - a[m];
      const hRow = h[m] ?? [];
      const rRow = r[m] ?? [];
      for (const n of [0, 1, 2] as const) {
        const e = p[n] - a[n];
        hRow[n] = (hRow[n] ?? 0) + w * d * e;
        rRow[n] = (rRow[n] ?? 0) + w * d * (q[n] - b[n] - e);
      }
    }
  }
  for (const [m, row] of h.entries()) row[m] = (row[m] ?? 0) + calm;
  const map = solve(h, r);
  return (point) => {
    const d = [point[0] - a[0], point[1] - a[1], point[2] - a[2]];
    const along = (n: number): number =>
      (d[0] ?? 0) * (map[0]?.[n] ?? 0) +
      (d[1] ?? 0) * (map[1]?.[n] ?? 0) +
      (d[2] ?? 0) * (map[2]?.[n] ?? 0);
    return [
      b[0] + (d[0] ?? 0) + along(0),
      b[1] + (d[1] ?? 0) + along(1),
      b[2] + (d[2] ?? 0) + along(2),
    ];
  };
}

const pointOf = (mesh: TriMesh, v: number): Vec => [
  mesh.positions[v * 3] ?? 0,
  mesh.positions[v * 3 + 1] ?? 0,
  mesh.positions[v * 3 + 2] ?? 0,
];

/** One point of the mesh for every cube of the given width that it touches. */
function thinned(mesh: TriMesh, width: number): Vec[] {
  const seen = new Map<string, Vec>();
  for (let v = 0; v < vertexCount(mesh); v += 1) {
    const p = pointOf(mesh, v);
    const key = p.map((value) => Math.floor(value / width)).join();
    if (!seen.has(key)) seen.set(key, p);
  }
  return [...seen.values()];
}

/** Steps 1 and 2 for one bone. `left`: how far nine in ten of its points lie from the surface. */
export function fitBone(
  source: TriMesh,
  target: TriMesh,
): { from: Vec[]; to: Vec[]; left: number } {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(target.positions, 3));
  geometry.setIndex(new BufferAttribute(target.indices.slice(), 1));
  const bvh = new MeshBVH(geometry);
  const asked = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const a = boundsOf(source);
  const b = boundsOf(target);
  const size = Math.max(...a.max.map((value, k) => value - (a.min[k] ?? 0)));
  const from = thinned(source, Math.min(SPACING, size / 6));
  // It starts where the two boxes lie on each other.
  let now = from.map(
    (p) =>
      p.map((value, k) => {
        const low = a.min[k] ?? 0;
        const share = (value - low) / ((a.max[k] ?? 1) - low);
        return (b.min[k] ?? 0) + share * ((b.max[k] ?? 0) - (b.min[k] ?? 0));
      }) as Vec,
  );
  let distances: number[] = [];
  const nearest = (): Vec[] => {
    distances = [];
    return now.map((p) => {
      bvh.closestPointToPoint(asked.set(...p), hit);
      distances.push(hit.distance);
      return [hit.point.x, hit.point.y, hit.point.z];
    });
  };
  for (let round = 0; round < 25; round += 1) {
    const to = nearest();
    const limit = [...distances].sort((x, y) => x - y)[Math.floor(distances.length * 0.9)] ?? 0;
    // What lies far off may be a part the other bone does not have.
    const weights = distances.map((distance) => (distance <= limit + 0.0005 ? 1 : 0.05));
    now = from.map(affineFit(from, to, weights, 1e-9));
  }
  nearest();
  geometry.dispose();
  distances.sort((x, y) => x - y);
  return { from, to: now, left: distances[Math.floor(distances.length * 0.9)] ?? 0 };
}

const readObj = (directory: string, file: string): TriMesh =>
  weld(fromBodyParts3d(parseObj(readFileSync(join(directory, `${file}.obj`), 'utf8'))));

export interface Warp {
  /** Where a point of release 4.0 lies on the body of release 3.0. */
  readonly point: (point: Vec) => Vec;
  readonly mesh: (mesh: TriMesh) => void;
  /** Bones that were used, and those whose fit was too poor to be used. */
  readonly used: number;
  readonly left: readonly string[];
}

/** Both releases as they are in their files: the shift onto our ground is not in it. */
export function warpFromBones(): Warp {
  const parts = loadPartFiles();
  const bones = requiredFiles(skeletonSources(), parts);
  const byName = new Map([...parts].map(([name, file]) => [name.toLowerCase(), file]));
  const from: Vec[] = [];
  const to: Vec[] = [];
  const left: string[] = [];
  let used = 0;
  for (const [file, names] of loadNamesByFile()) {
    const name = names[0] ?? '';
    const part = byName.get(name.toLowerCase());
    if (!part || !bones.has(part)) continue;
    const fit = fitBone(readObj(BP3D4.objDir, file), readObj(BP3D.objDir, part));
    if (fit.left > POOR_FIT) {
      left.push(name);
      continue;
    }
    from.push(...fit.from);
    to.push(...fit.to);
    used += 1;
  }

  // Step 3. The pairs are looked up in cubes of 3 cm.
  const CUBE = 0.03;
  const cubes = new Map<string, number[]>();
  const cubeOf = (p: Vec): Vec => p.map((value) => Math.floor(value / CUBE)) as Vec;
  for (const [i, p] of from.entries()) {
    const key = cubeOf(p).join();
    const list = cubes.get(key);
    if (list) list.push(i);
    else cubes.set(key, [i]);
  }
  const around = (p: Vec): [index: number, squared: number][] => {
    const [cx, cy, cz] = cubeOf(p);
    for (let reach = 2; ; reach += 1) {
      const found: [number, number][] = [];
      for (let x = cx - reach; x <= cx + reach; x += 1) {
        for (let y = cy - reach; y <= cy + reach; y += 1) {
          for (let z = cz - reach; z <= cz + reach; z += 1) {
            for (const i of cubes.get(`${x},${y},${z}`) ?? []) {
              const q = from[i] ?? p;
              const squared = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
              // Corners of the block are left out: what is taken is a ball.
              if (squared <= (reach * CUBE) ** 2) found.push([i, squared]);
            }
          }
        }
      }
      if (found.length >= NEIGHBOURS || reach > 12) return found;
    }
  };
  const exact = (p: Vec): Vec => {
    const near = around(p);
    // The weight runs out to nothing at the edge of the ball, so that the move has no steps.
    const edge = Math.max(...near.map(([, squared]) => squared)) * 1.0001;
    const weights = near.map(
      ([, squared]) => (1 - squared / edge) ** 2 / (squared + SOFT * SOFT) ** 2,
    );
    const a = near.map(([i]) => from[i] ?? p);
    const b = near.map(([i]) => to[i] ?? p);
    return affineFit(a, b, weights, 4e-5)(p);
  };
  const grid = new Map<string, Vec>();
  const atGrid = (x: number, y: number, z: number): Vec => {
    const key = `${x},${y},${z}`;
    let move = grid.get(key);
    if (!move) {
      const p: Vec = [x * GRID, y * GRID, z * GRID];
      const q = exact(p);
      move = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      grid.set(key, move);
    }
    return move;
  };
  const point = (p: Vec): Vec => {
    const base = p.map((value) => Math.floor(value / GRID)) as Vec;
    const t = p.map((value, k) => value / GRID - (base[k] ?? 0)) as Vec;
    const out: Vec = [...p];
    for (let corner = 0; corner < 8; corner += 1) {
      const [dx, dy, dz] = [corner & 1, (corner >> 1) & 1, corner >> 2];
      const share = (dx ? t[0] : 1 - t[0]) * (dy ? t[1] : 1 - t[1]) * (dz ? t[2] : 1 - t[2]);
      if (share === 0) continue;
      const move = atGrid(base[0] + dx, base[1] + dy, base[2] + dz);
      for (const k of [0, 1, 2] as const) out[k] += share * move[k];
    }
    return out;
  };
  return {
    point,
    mesh: (mesh) => {
      for (let v = 0; v < vertexCount(mesh); v += 1)
        mesh.positions.set(point(pointOf(mesh, v)), v * 3);
    },
    used,
    left,
  };
}
