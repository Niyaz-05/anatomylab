import { ShapeUtils, Vector2 } from 'three';
import { bendOf, computeNormals, merge, type TriMesh, withoutFragments } from './mesh';

/**
 * A block of bone tissue, many times larger than life: the first detailed
 * model (D-81). It is a drawing in three dimensions, made of formulas in this
 * file: how bone is built is textbook knowledge, the arrangement, the numbers
 * and the shapes are our own. Nothing is measured from a real piece of bone,
 * and the app says so.
 *
 * The block is cut from the wall of a long bone. Its right side is the outer
 * surface of the bone with the periosteum, partly rolled back; its left side
 * is the spongy bone inside. The front is a flat cut that opens some of the
 * osteons along their axis. One metre of the model stands for about three
 * millimetres of bone; the vessels are drawn too thick, so that they are seen.
 */

const HALF_DEPTH = 0.42;
const BOTTOM = 0.32;
const TOP = 1.06;
/** The axis of the bone lies at x = AXIS, z = 0; radii are measured from it. */
const AXIS = -1.02;
const OUTER = 1.34;
const INNER = 0.92;
const MARROW = 0.66;
/** Thickness of the lamellae that run round the whole bone, outside and inside. */
const OUTER_RINGS = 0.062;
const INNER_RINGS = 0.045;
const CANAL = 0.0135;

/** A repeatable source of chance: the same model comes out of every build. */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = readonly [number, number, number];
interface Corner {
  readonly at: Point;
  /** Left out: worked out from the triangles of the patch. */
  readonly normal?: Point;
  /** -1 a groove, 1 a crest: drawn a little darker or lighter. */
  readonly bend?: number;
}

/** A sheet of (columns + 1) x (rows + 1) corners. Its front is where u x v points. */
function sheet(columns: number, rows: number, corner: (u: number, v: number) => Corner): TriMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const bend: number[] = [];
  const indices: number[] = [];
  let given = true;
  for (let j = 0; j <= rows; j += 1) {
    for (let i = 0; i <= columns; i += 1) {
      const { at, normal, bend: bent } = corner(i / columns, j / rows);
      positions.push(...at);
      if (normal) normals.push(...normal);
      else given = false;
      bend.push(bent ?? 0);
    }
  }
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < columns; i += 1) {
      const a = j * (columns + 1) + i;
      const b = a + 1;
      const c = a + columns + 1;
      indices.push(a, b, c + 1, a, c + 1, c);
    }
  }
  const mesh: TriMesh = {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    bend: new Float32Array(bend),
  };
  mesh.normals = given ? new Float32Array(normals) : computeNormals(mesh);
  return mesh;
}

/** Puts pieces together without joining their corners, so that edges stay sharp. */
export function together(pieces: readonly TriMesh[]): TriMesh {
  const all = merge(pieces.map(({ positions, indices }) => ({ positions, indices })));
  const count = all.positions.length / 3;
  all.normals = new Float32Array(count * 3);
  all.bend = new Float32Array(count);
  let at = 0;
  for (const piece of pieces) {
    all.normals.set(piece.normals ?? computeNormals(piece), at * 3);
    if (piece.bend) all.bend.set(piece.bend, at);
    at += piece.positions.length / 3;
  }
  return all;
}

/** Turns the front of a mesh to the other side. */
function reversed(mesh: TriMesh): TriMesh {
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const swap = mesh.indices[i + 1] ?? 0;
    mesh.indices[i + 1] = mesh.indices[i + 2] ?? 0;
    mesh.indices[i + 2] = swap;
  }
  if (mesh.normals)
    for (let i = 0; i < mesh.normals.length; i += 1) mesh.normals[i] = -(mesh.normals[i] ?? 0);
  return mesh;
}

/** x on the circle of a radius round the axis of the bone, at a depth. */
const onArc = (radius: number, z: number): number => AXIS + Math.sqrt(radius * radius - z * z);

interface Osteon {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Cut open along its axis by the front of the block. */
  readonly open: boolean;
  /** How far each lamella, from the inside out, stands out of the block. */
  readonly rises: readonly number[];
}

const LAMELLAE = 6;

/** Where the osteons stand: three rows from the inside to the outside of the bone. */
function placeOsteons(random: () => number): Osteon[] {
  const osteons: Osteon[] = [];
  const from = INNER + INNER_RINGS;
  const width = OUTER - OUTER_RINGS - from;
  const step = 0.1045;
  for (let row = 0; row < 3; row += 1) {
    const middle = from + (width * (row + 0.5)) / 3;
    for (let j = 0; ; j += 1) {
      const z = HALF_DEPTH - (j + (row === 1 ? 0.5 : 0)) * step;
      if (z < -HALF_DEPTH + 0.052) break;
      const open = row !== 1 && j === 0;
      const shift = open ? 0 : (random() - 0.5) * 0.006;
      const radius = 0.0425 + random() * 0.0048;
      osteons.push({
        x: onArc(middle, z) + (random() - 0.5) * 0.008,
        z: z + shift,
        radius,
        open,
        rises: Array.from({ length: LAMELLAE }, (_, k) => (k % 2 === 0 ? 0.0016 : -0.0016)),
      });
    }
  }
  // One osteon is drawn out of the block like a telescope, and two stand out whole.
  const pick = (x: number, z: number): number => {
    let best = -1;
    let nearest = Infinity;
    osteons.forEach((osteon, i) => {
      const distance = osteon.open ? Infinity : (osteon.x - x) ** 2 + (osteon.z - z) ** 2;
      if (distance < nearest) {
        nearest = distance;
        best = i;
      }
    });
    return best;
  };
  const rise = (at: number, rises: (k: number) => number): void => {
    const osteon = osteons[at];
    if (osteon) osteons[at] = { ...osteon, rises: osteon.rises.map((_, k) => rises(k)) };
  };
  rise(pick(0.13, 0.16), (k) => 0.34 - k * 0.058);
  rise(pick(0.03, -0.14), (k) => 0.13 + (k % 2 === 0 ? 0.0016 : -0.0016));
  return osteons;
}

/**
 * One lamella: a tube with a rounded rim. Where it stands free, fine ridges run
 * round it as a screw, one way in one lamella and the other way in the next:
 * so its fibres run.
 */
function lamella(osteon: Osteon, k: number): TriMesh[] {
  const gap = 0.0008;
  const thickness = (osteon.radius - CANAL) / LAMELLAE;
  const inner = CANAL + k * thickness + gap / 2;
  const outer = CANAL + (k + 1) * thickness - gap / 2;
  const top = TOP + (osteon.rises[k] ?? 0);
  const free = top > TOP + 0.02;
  const round = 0.0016;
  const turn = osteon.open ? Math.PI : Math.PI * 2;
  // An open osteon shows its half behind the cut; the angle runs from +x over the back to -x.
  const place = (radius: number, angle: number, y: number): Point => [
    osteon.x + Math.cos(angle) * radius,
    y,
    osteon.z - Math.sin(angle) * radius,
  ];
  const side = (
    radius: number,
    sign: 1 | -1,
    from: number,
    to: number,
    fibres: boolean,
  ): TriMesh => {
    const columns = Math.round(
      (fibres ? 110 : 36) * (turn / (Math.PI * 2)) * (radius / 0.03 + 0.4),
    );
    // Inside the block a straight wall needs no steps; where it is cut open, light falls on it.
    const rows = fibres
      ? Math.round((to - from) / 0.0022)
      : osteon.open || to > TOP + 0.02
        ? Math.round((to - from) / 0.05)
        : 1;
    const way = k % 2 === 0 ? 1 : -1;
    const mesh = sheet(columns, rows, (u, v) => {
      const angle = u * turn;
      const y = from + (to - from) * v;
      return {
        at: place(radius, angle, y),
        normal: [Math.cos(angle) * sign, 0, -Math.sin(angle) * sign],
        bend: fibres ? Math.sin((angle * radius * way + y * 0.55) * 760) * 0.55 : 0,
      };
    });
    return sign === 1 ? mesh : reversedOnly(mesh);
  };
  const columns = Math.round(64 * (turn / (Math.PI * 2)));
  const rim = sheet(columns, 6, (u, v) => {
    const angle = u * turn;
    // Over the rim from the outside to the inside: a quarter circle, the flat top, a quarter circle.
    const s = v * 6;
    const bow =
      s <= 2 ? (s / 2) * (Math.PI / 2) : s >= 4 ? ((6 - s) / 2) * (Math.PI / 2) : Math.PI / 2;
    const outward = s <= 3 ? 1 : -1;
    const edge = s <= 3 ? outer - round : inner + round;
    const radius = edge + outward * Math.cos(bow) * round;
    const y = top - round + Math.sin(bow) * round;
    return {
      at: place(radius, angle, y),
      normal: [
        Math.cos(angle) * Math.cos(bow) * outward,
        Math.sin(bow),
        -Math.sin(angle) * Math.cos(bow) * outward,
      ],
      bend: s === 3 || s === 2 || s === 4 ? 0.15 : -0.7,
    };
  });
  const pieces = [rim];
  // What the next lamella out covers is never seen: it gets no fibres.
  const next = osteon.rises[k + 1];
  const covered = Math.max(TOP - 0.01, TOP + (next ?? 0) - 0.006);
  const step = free ? Math.min(covered, top - round) : top - round;
  pieces.push(side(outer, 1, BOTTOM, step, false), side(inner, -1, BOTTOM, top - round, false));
  if (step < top - round) pieces.push(side(outer, 1, step, top - round, true));
  if (osteon.open) {
    // The cut faces. Every second lamella lies a hair deeper, so that each is told from the next.
    const z = osteon.z - (k % 2 === 0 ? 0 : 0.0014);
    for (const sign of [1, -1]) {
      const face = sheet(3, 60, (u, v) => ({
        at: [
          osteon.x +
            sign * (sign === 1 ? inner + (outer - inner) * u : outer - (outer - inner) * u),
          BOTTOM + (top - round - BOTTOM) * v,
          z,
        ],
        normal: [0, 0, 1],
        bend: u === 0 || u === 1 ? -0.75 : 0.1,
      }));
      pieces.push(face);
    }
  }
  return pieces;
}

/** Turns the triangles only: the normals were given for the side that is seen. */
function reversedOnly(mesh: TriMesh): TriMesh {
  const { normals } = mesh;
  delete mesh.normals;
  const turned = reversed(mesh);
  if (normals) turned.normals = normals;
  return turned;
}

/** Halves long edges until none is longer than `limit`. Neighbours stay joined. */
function refined(mesh: TriMesh, limit: number): TriMesh {
  const positions = [...mesh.positions];
  let indices = [...mesh.indices];
  for (let pass = 0; pass < 14; pass += 1) {
    const middles = new Map<string, number>();
    const next: number[] = [];
    let changed = false;
    const length = (a: number, b: number): number =>
      Math.hypot(
        (positions[a * 3] ?? 0) - (positions[b * 3] ?? 0),
        (positions[a * 3 + 1] ?? 0) - (positions[b * 3 + 1] ?? 0),
        (positions[a * 3 + 2] ?? 0) - (positions[b * 3 + 2] ?? 0),
      );
    const middle = (a: number, b: number): number => {
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      let at = middles.get(key);
      if (at === undefined) {
        at = positions.length / 3;
        for (let c = 0; c < 3; c += 1) {
          positions.push(((positions[a * 3 + c] ?? 0) + (positions[b * 3 + c] ?? 0)) / 2);
        }
        middles.set(key, at);
      }
      return at;
    };
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] ?? 0;
      const b = indices[i + 1] ?? 0;
      const c = indices[i + 2] ?? 0;
      const ab = length(a, b) > limit ? middle(a, b) : -1;
      const bc = length(b, c) > limit ? middle(b, c) : -1;
      const ca = length(c, a) > limit ? middle(c, a) : -1;
      if (ab < 0 && bc < 0 && ca < 0) {
        next.push(a, b, c);
        continue;
      }
      changed = true;
      if (ab >= 0 && bc >= 0 && ca >= 0) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (ab >= 0 && bc >= 0) next.push(a, ab, bc, ab, b, bc, a, bc, c);
      else if (bc >= 0 && ca >= 0) next.push(b, bc, ca, bc, c, ca, b, ca, a);
      else if (ca >= 0 && ab >= 0) next.push(c, ca, ab, ca, a, ab, c, ab, b);
      else if (ab >= 0) next.push(a, ab, c, ab, b, c);
      else if (bc >= 0) next.push(b, bc, a, bc, c, a);
      else next.push(c, ca, b, ca, a, b);
    }
    indices = next;
    if (!changed) break;
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/**
 * What lies between the osteons: remains of older ones. Their curved layers
 * are drawn as shallow grooves on the cut surfaces.
 */
function interstitial(osteons: readonly Osteon[], random: () => number): TriMesh {
  const play = 0.0012;
  const outside = OUTER - OUTER_RINGS - 0.0006;
  const inside = INNER + INNER_RINGS + 0.0006;
  const outline: Vector2[] = [];
  const open = osteons.filter((osteon) => osteon.open).sort((a, b) => a.x - b.x);
  outline.push(new Vector2(onArc(inside, HALF_DEPTH), HALF_DEPTH));
  const walls: Vector2[][] = [];
  let start = outline[0] ?? new Vector2();
  for (const osteon of open) {
    const radius = osteon.radius + play / 2;
    const notch: Vector2[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const angle = Math.PI * (1 - i / 24);
      notch.push(
        new Vector2(osteon.x + Math.cos(angle) * radius, HALF_DEPTH - Math.sin(angle) * radius),
      );
    }
    walls.push([start, notch[0] ?? start], notch);
    outline.push(...notch);
    start = notch.at(-1) ?? start;
  }
  const arc = (radius: number, from: number, to: number): Vector2[] =>
    Array.from({ length: 41 }, (_, i) => {
      const z = from + ((to - from) * i) / 40;
      return new Vector2(onArc(radius, z), z);
    });
  const outerArc = arc(outside, HALF_DEPTH, -HALF_DEPTH);
  const innerArc = arc(inside, -HALF_DEPTH, HALF_DEPTH);
  walls.push([start, outerArc[0] ?? start], outerArc);
  walls.push([outerArc.at(-1) ?? start, innerArc[0] ?? start], innerArc);
  outline.push(...outerArc, ...innerArc.slice(0, -1));
  const holes = osteons
    .filter((osteon) => !osteon.open)
    .map((osteon) =>
      Array.from({ length: 48 }, (_, i) => {
        const angle = (i / 48) * Math.PI * 2;
        return new Vector2(
          osteon.x + Math.cos(angle) * (osteon.radius + play / 2),
          osteon.z + Math.sin(angle) * (osteon.radius + play / 2),
        );
      }),
    );
  const corners = [outline, ...holes].flat();
  const flat: TriMesh = {
    positions: new Float32Array(corners.flatMap(({ x, y }) => [x, 0, y])),
    indices: new Uint32Array(ShapeUtils.triangulateShape(outline, holes).flat()),
  };

  // The middles of the older osteons whose remains these are.
  const older = Array.from({ length: 60 }, () => ({
    x: AXIS + INNER + random() * (OUTER - INNER),
    z: (random() * 2 - 1) * HALF_DEPTH,
  }));
  const groove = (x: number, z: number): number => {
    let nearest = Infinity;
    for (const old of older) nearest = Math.min(nearest, Math.hypot(x - old.x, z - old.z));
    return Math.sin(nearest * 640);
  };
  const lid = (y: number, up: boolean): TriMesh => {
    const mesh = refined(flat, up ? 0.0054 : 0.05);
    const count = mesh.positions.length / 3;
    const bend = new Float32Array(count);
    for (let v = 0; v < count; v += 1) {
      const wave = up ? groove(mesh.positions[v * 3] ?? 0, mesh.positions[v * 3 + 2] ?? 0) : 0;
      mesh.positions[v * 3 + 1] = y + wave * 0.0005;
      bend[v] = wave * 0.55;
    }
    mesh.bend = bend;
    const normals = computeNormals(mesh);
    mesh.normals = normals;
    // Which way round the triangles come out depends on the outline.
    const upward = (normals[1] ?? 0) > 0;
    return upward === up ? mesh : reversed(mesh);
  };
  const wall = (path: readonly Vector2[]): TriMesh => {
    const lengths = [0];
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1] ?? path[0];
      const b = path[i];
      lengths.push((lengths.at(-1) ?? 0) + (a && b ? a.distanceTo(b) : 0));
    }
    const total = lengths.at(-1) ?? 0;
    const at = (u: number): Vector2 => {
      const want = u * total;
      let i = 1;
      while (i < path.length - 1 && (lengths[i] ?? 0) < want) i += 1;
      const a = path[i - 1] ?? new Vector2();
      const b = path[i] ?? a;
      const from = lengths[i - 1] ?? 0;
      const span = (lengths[i] ?? 0) - from;
      return a.clone().lerp(b, span > 0 ? (want - from) / span : 0);
    };
    const front = path.length === 2 && Math.abs((path[0]?.y ?? 0) - HALF_DEPTH) < 1e-6;
    const columns = Math.max(1, Math.round(total / (front ? 0.004 : 0.012)));
    return sheet(columns, front ? 60 : 16, (u, v) => {
      const point = at(u);
      return {
        at: [point.x, BOTTOM + (TOP - 0.004 - BOTTOM) * v, point.y],
        bend: front ? Math.sin(point.x * 900) * 0.5 : 0,
      };
    });
  };
  const holeWalls = osteons
    .filter((osteon) => !osteon.open)
    .map((osteon) =>
      sheet(36, 1, (u, v) => {
        const angle = -u * Math.PI * 2;
        const radius = osteon.radius + play / 2;
        return {
          at: [
            osteon.x + Math.cos(angle) * radius,
            BOTTOM + (TOP - 0.004 - BOTTOM) * v,
            osteon.z + Math.sin(angle) * radius,
          ],
          normal: [-Math.cos(angle), 0, -Math.sin(angle)],
        };
      }),
    );
  return together([
    lid(TOP - 0.004, true),
    lid(BOTTOM, false),
    ...walls.map((path) => wall(path)),
    ...holeWalls,
  ]);
}

/** Layers that run round the whole bone, each a curved board from the bottom to the top of the block. */
function rings(from: number, to: number, layers: number, top: (layer: number) => number): TriMesh {
  const pieces: TriMesh[] = [];
  const gap = 0.0009;
  for (let layer = 0; layer < layers; layer += 1) {
    const inner = from + ((to - from) * layer) / layers + gap / 2;
    const outer = from + ((to - from) * (layer + 1)) / layers - gap / 2;
    const height = top(layer);
    const deep = HALF_DEPTH - (layer % 2 === 0 ? 0 : 0.0014);
    const point = (radius: number, z: number, y: number): Point => [onArc(radius, z), y, z];
    const across = (radius: number, z: number): Point => {
      const x = onArc(radius, z) - AXIS;
      return [x / radius, 0, z / radius];
    };
    pieces.push(
      // Outside and inside.
      sheet(70, 20, (u, v) => {
        const z = deep - 2 * deep * u;
        return { at: point(outer, z, BOTTOM + (height - BOTTOM) * v), normal: across(outer, z) };
      }),
      sheet(70, 20, (u, v) => {
        const z = -deep + 2 * deep * u;
        const [nx, , nz] = across(inner, z);
        return { at: point(inner, z, BOTTOM + (height - BOTTOM) * v), normal: [-nx, 0, -nz] };
      }),
      // The top, with its edges a little darker.
      sheet(90, 4, (u, v) => ({
        at: point(outer + (inner - outer) * v, deep - 2 * deep * u, height),
        normal: [0, 1, 0],
        bend: v === 0 || v === 1 ? -0.7 : 0.12,
      })),
      reversedOnly(
        sheet(70, 2, (u, v) => ({
          at: point(outer + (inner - outer) * v, deep - 2 * deep * u, BOTTOM),
          normal: [0, -1, 0],
        })),
      ),
      // The two cut faces.
      sheet(4, 60, (u, v) => ({
        at: point(inner + (outer - inner) * u, deep, BOTTOM + (height - BOTTOM) * v),
        normal: [0, 0, 1],
        bend: u === 0 || u === 1 ? -0.7 : 0.12,
      })),
      reversedOnly(
        sheet(3, 20, (u, v) => ({
          at: point(inner + (outer - inner) * u, -deep, BOTTOM + (height - BOTTOM) * v),
          normal: [0, 0, -1],
        })),
      ),
    );
  }
  return together(pieces);
}

/**
 * A layer of the periosteum, rolled back at the upper corner in front. The
 * sheet is rolled round a slanting line: what lies past the line runs round a
 * cylinder and then goes on flat, back over the sheet.
 */
function peeled(near: number, far: number, line: { z: number; y: number; roll: number }): TriMesh {
  // The direction in which the corner is rolled: down and to the back.
  const along: readonly [number, number] = [-0.62, -0.785];
  const middle = (near + far) / 2;
  const half = (far - near) / 2;
  const height = TOP + 0.004 - BOTTOM;
  const place = (z: number, y: number, side: number): Corner => {
    // How far past the line this spot lies, measured towards the corner.
    const past = -((z - line.z) * along[0] + (y - line.y) * along[1]);
    if (past <= 0) {
      const radius = OUTER + middle + side * half;
      const x = Math.sqrt(radius * radius - z * z);
      return { at: [AXIS + x, y, z] };
    }
    const angle = Math.min(past / line.roll, Math.PI * 1.12);
    const rest = past - angle * line.roll;
    const forth = Math.sin(angle) * line.roll + Math.cos(angle) * rest;
    const out = (1 - Math.cos(angle)) * line.roll + Math.sin(angle) * rest;
    const offset = side * half;
    const moved = forth - Math.sin(angle) * offset - past;
    const radius = OUTER + middle + out + Math.cos(angle) * offset;
    const newZ = z - along[0] * moved;
    const newY = y - along[1] * moved;
    return { at: [AXIS + Math.sqrt(radius * radius - newZ * newZ), newY, newZ] };
  };
  const columns = 150;
  const rows = 130;
  const weave = (u: number, v: number): number =>
    Math.sin(v * 210 + Math.sin(u * 9) * 3) * 0.3 + Math.sin(u * 160 + v * 30) * 0.18;
  // The weave is on the side that is seen; the back shows only where the sheet is rolled.
  const face = (side: 1 | -1): TriMesh =>
    sheet(side === 1 ? columns : 90, side === 1 ? rows : 80, (u, v) => ({
      ...place(
        side === 1 ? HALF_DEPTH - 2 * HALF_DEPTH * u : -HALF_DEPTH + 2 * HALF_DEPTH * u,
        BOTTOM + height * v,
        side,
      ),
      bend: weave(side === 1 ? u : 1 - u, v),
    }));
  const edge = (spot: (t: number) => readonly [number, number], flip: boolean): TriMesh => {
    const strip = sheet(150, 1, (u, v) => {
      const [z, y] = spot(u);
      return place(z, y, v * 2 - 1);
    });
    return flip ? reversed(strip) : strip;
  };
  return together([
    face(1),
    face(-1),
    edge((t) => [HALF_DEPTH, BOTTOM + height * t], true),
    edge((t) => [-HALF_DEPTH, BOTTOM + height * t], false),
    edge((t) => [HALF_DEPTH - 2 * HALF_DEPTH * t, TOP + 0.004], true),
    edge((t) => [HALF_DEPTH - 2 * HALF_DEPTH * t, BOTTOM], false),
  ]);
}

/** A tube along a line of points, with round ends. */
function tube(points: readonly Point[], radius: number, sides = 14): TriMesh {
  const at = (i: number): Point => points[Math.min(points.length - 1, Math.max(0, i))] ?? [0, 0, 0];
  const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = (a: Point): Point => {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
  };
  const cross = (a: Point, b: Point): Point => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const caps = 4;
  // The rings: a half ball at each end, and one ring at every point between.
  const stations: { centre: Point; size: number; tilt: number; way: Point }[] = [];
  const count = points.length;
  for (let c = 0; c < caps; c += 1) {
    const bow = (c / caps) * (Math.PI / 2);
    const way = unit(minus(at(1), at(0)));
    const back = -Math.cos(bow) * radius;
    stations.push({
      centre: [at(0)[0] + way[0] * back, at(0)[1] + way[1] * back, at(0)[2] + way[2] * back],
      size: Math.sin(bow) * radius,
      tilt: -Math.cos(bow),
      way,
    });
  }
  for (let i = 0; i < count; i += 1) {
    stations.push({ centre: at(i), size: radius, tilt: 0, way: unit(minus(at(i + 1), at(i - 1))) });
  }
  for (let c = caps - 1; c >= 0; c -= 1) {
    const bow = (c / caps) * (Math.PI / 2);
    const way = unit(minus(at(count - 1), at(count - 2)));
    const on = Math.cos(bow) * radius;
    const end = at(count - 1);
    stations.push({
      centre: [end[0] + way[0] * on, end[1] + way[1] * on, end[2] + way[2] * on],
      size: Math.sin(bow) * radius,
      tilt: Math.cos(bow),
      way,
    });
  }
  // The rings are turned from one to the next with as little twist as possible.
  let across: Point = unit(cross(stations[0]?.way ?? [0, 1, 0], [0.31, 0.12, 0.94]));
  const frames = stations.map(({ way }) => {
    const beside = unit(cross(way, across));
    across = unit(cross(beside, way));
    return { u: across, v: beside };
  });
  return sheet(sides, stations.length - 1, (s, t) => {
    const i = Math.round(t * (stations.length - 1));
    const station = stations[i];
    const frame = frames[i];
    if (!station || !frame) throw new Error('No ring here');
    const angle = s * Math.PI * 2;
    const level = Math.sqrt(1 - station.tilt * station.tilt);
    const outward: Point = [
      frame.u[0] * Math.cos(angle) + frame.v[0] * Math.sin(angle),
      frame.u[1] * Math.cos(angle) + frame.v[1] * Math.sin(angle),
      frame.u[2] * Math.cos(angle) + frame.v[2] * Math.sin(angle),
    ];
    const { centre, size, tilt, way } = station;
    return {
      at: [
        centre[0] + outward[0] * size,
        centre[1] + outward[1] * size,
        centre[2] + outward[2] * size,
      ],
      normal: [
        outward[0] * level + way[0] * tilt,
        outward[1] * level + way[1] * tilt,
        outward[2] * level + way[2] * tilt,
      ],
    };
  });
}

/** Vessels and a nerve in every central canal, and across from one canal to the next. */
function vessels(
  osteons: readonly Osteon[],
  random: () => number,
): { arteries: TriMesh; veins: TriMesh; nerves: TriMesh } {
  const arteries: TriMesh[] = [];
  const veins: TriMesh[] = [];
  const nerves: TriMesh[] = [];
  const upright = (
    osteon: Osteon,
    dx: number,
    dz: number,
    from: number,
    to: number,
    sway: number,
    phase: number,
  ): Point[] =>
    Array.from({ length: 34 }, (_, i) => {
      const t = i / 33;
      const y = from + (to - from) * t;
      // Inside the canal there is no room to sway; above it there is.
      const free = Math.max(0, y - TOP - Math.max(...osteon.rises)) * 2.2 + sway;
      return [
        osteon.x + dx + Math.sin(y * 21 + phase) * free * 0.35,
        y,
        osteon.z + dz + Math.cos(y * 17 + phase) * free * 0.35,
      ];
    });
  osteons.forEach((osteon) => {
    const tall = Math.max(...osteon.rises);
    const above = TOP + tall;
    const back = osteon.open ? -0.0062 : 0;
    const phase = random() * 6;
    arteries.push(
      tube(
        upright(
          osteon,
          0.0056,
          back,
          BOTTOM - 0.02 - random() * 0.04,
          above + 0.02 + random() * 0.05,
          0.001,
          phase,
        ),
        0.0047,
      ),
    );
    veins.push(
      tube(
        upright(
          osteon,
          -0.0056,
          back,
          BOTTOM - 0.02 - random() * 0.04,
          above + 0.015 + random() * 0.045,
          0.001,
          phase + 1,
        ),
        0.0054,
      ),
    );
    nerves.push(
      tube(
        upright(
          osteon,
          0.0002,
          back + (osteon.open ? 0.006 : 0.0085),
          BOTTOM - 0.01,
          above + 0.01 + random() * 0.03,
          0.0006,
          phase + 2,
        ),
        0.0021,
        10,
      ),
    );
  });
  // On the cut in front, vessels run across: from the surface of the bone into
  // the first canal and on to the next (the perforating canals).
  const open = osteons.filter((osteon) => osteon.open).sort((a, b) => b.x - a.x);
  const [first, second] = open;
  if (first && second) {
    const bridge = (y: number, fromX: number, toX: number, lift: number): Point[] =>
      Array.from({ length: 30 }, (_, i) => {
        const t = i / 29;
        return [
          fromX + (toX - fromX) * t,
          y + Math.sin(t * Math.PI) * lift + Math.sin(t * 13) * 0.002,
          HALF_DEPTH - 0.001,
        ];
      });
    const surface = onArc(OUTER, HALF_DEPTH) + 0.05;
    arteries.push(
      tube(bridge(0.83, surface, first.x + 0.006, 0.018), 0.0046),
      tube(bridge(0.62, first.x + 0.006, second.x + 0.006, 0.02), 0.0042),
    );
    veins.push(
      tube(bridge(0.808, surface - 0.004, first.x - 0.004, 0.018), 0.0052),
      tube(bridge(0.598, first.x - 0.004, second.x - 0.006, 0.02), 0.0048),
    );
    nerves.push(tube(bridge(0.8195, surface - 0.01, first.x, 0.018), 0.002, 10));
  }
  // The osteon that is drawn out: its vessels divide above it.
  const tallest = [...osteons].sort((a, b) => Math.max(...b.rises) - Math.max(...a.rises))[0];
  if (tallest) {
    const root: Point = [tallest.x, TOP + Math.max(...tallest.rises) + 0.005, tallest.z];
    const branch = (dx: number, dy: number, dz: number, start: number): Point[] =>
      Array.from({ length: 18 }, (_, i) => {
        const t = i / 17;
        return [
          root[0] + start + dx * t * t,
          root[1] + dy * t + 0.01 * Math.sin(t * 5),
          root[2] + dz * t * t,
        ];
      });
    arteries.push(
      tube(branch(0.075, 0.12, 0.02, 0.0056), 0.0036),
      tube(branch(0.02, 0.135, -0.06, 0.0056), 0.0032),
    );
    veins.push(
      tube(branch(-0.07, 0.11, 0.03, -0.0056), 0.0042),
      tube(branch(-0.025, 0.13, -0.055, -0.0056), 0.0036),
    );
  }
  return { arteries: together(arteries), veins: together(veins), nerves: together(nerves) };
}

/** A small flattened ball: the hollow a bone cell lies in. */
function lens(at: Point, long: Point, size: readonly [number, number, number], up: Point): TriMesh {
  const third: Point = [
    long[1] * up[2] - long[2] * up[1],
    long[2] * up[0] - long[0] * up[2],
    long[0] * up[1] - long[1] * up[0],
  ];
  return sheet(7, 4, (u, v) => {
    const around = u * Math.PI * 2;
    const down = v * Math.PI;
    const a = Math.sin(down) * Math.cos(around);
    const b = Math.sin(down) * Math.sin(around);
    const c = -Math.cos(down);
    const point = (k: 0 | 1 | 2): number =>
      (at[k] ?? 0) + long[k] * a * size[0] + third[k] * b * size[1] + up[k] * c * size[2];
    const normal = (k: 0 | 1 | 2): number =>
      (long[k] * a) / size[0] + (third[k] * b) / size[1] + (up[k] * c) / size[2];
    const n: Point = [normal(0), normal(1), normal(2)];
    const length = Math.hypot(...n) || 1;
    return {
      at: [point(0), point(1), point(2)],
      normal: [n[0] / length, n[1] / length, n[2] / length],
      bend: -0.4,
    };
  });
}

/** The hollows of the bone cells, where a cut has opened them: between the lamellae. */
function lacunae(osteons: readonly Osteon[], random: () => number): TriMesh {
  const pieces: TriMesh[] = [];
  const size = [0.0034, 0.0013, 0.0009] as const;
  for (const osteon of osteons) {
    const thickness = (osteon.radius - CANAL) / LAMELLAE;
    for (let k = 1; k < LAMELLAE; k += 1) {
      // They lie on the lower of the two lamellae that meet here.
      const radius = CANAL + k * thickness + 0.0008;
      const y = TOP + Math.min(osteon.rises[k] ?? 0, osteon.rises[k - 1] ?? 0) + 0.0004;
      const count = Math.round((radius * Math.PI * 2) / 0.021);
      const start = random() * 6;
      for (let i = 0; i < count; i += 1) {
        const angle = start + ((i + random() * 0.5) / count) * Math.PI * 2;
        if (osteon.open && Math.sin(angle) > -0.06) continue;
        pieces.push(
          lens(
            [osteon.x + Math.cos(angle) * radius, y, osteon.z + Math.sin(angle) * radius],
            [-Math.sin(angle), 0, Math.cos(angle)],
            size,
            [0, 1, 0],
          ),
        );
      }
      if (!osteon.open) continue;
      for (const sign of [1, -1]) {
        for (
          let y0 = BOTTOM + 0.02 + random() * 0.03;
          y0 < TOP - 0.02;
          y0 += 0.022 + random() * 0.02
        ) {
          pieces.push(
            lens(
              [osteon.x + sign * (CANAL + k * thickness), y0, HALF_DEPTH - 0.0002],
              [0, 1, 0],
              size,
              [0, 0, 1],
            ),
          );
        }
      }
    }
  }
  return together(pieces);
}

/**
 * The spongy bone: rods and small plates between the points of an uneven grid,
 * melted into each other. It is worked out as a field of distances and turned
 * into a surface cell by cell.
 */
function spongy(random: () => number): TriMesh {
  const cell = 0.0061;
  const pitch = 0.088;
  const from = MARROW;
  const to = INNER + 0.012;
  const top = TOP - 0.055;
  interface Node {
    readonly at: Point;
  }
  const nodes: Node[] = [];
  const spread = 0.62;
  for (let y = BOTTOM - pitch; y < top + pitch; y += pitch) {
    for (let z = -HALF_DEPTH - pitch; z < HALF_DEPTH + pitch; z += pitch) {
      for (let r = from; r < to + pitch; r += pitch) {
        const depth = z + (random() - 0.5) * pitch * spread;
        const radius = r + (random() - 0.5) * pitch * spread;
        nodes.push({
          at: [
            onArc(Math.max(radius, Math.abs(depth) + 0.01), depth),
            y + (random() - 0.5) * pitch * spread,
            depth,
          ],
        });
      }
    }
  }
  const apart = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  interface Rod {
    readonly a: Point;
    readonly b: Point;
    readonly c?: Point;
    readonly size: number;
  }
  const rods: Rod[] = [];
  const known = new Set<string>();
  nodes.forEach((node, i) => {
    const near = nodes
      .map((other, j) => ({ j, distance: apart(node.at, other.at) }))
      .filter(({ j }) => j !== i)
      .sort((p, q) => p.distance - q.distance)
      .slice(0, 5);
    near.slice(0, 4).forEach(({ j, distance }) => {
      const key = i < j ? `${i}/${j}` : `${j}/${i}`;
      const other = nodes[j];
      if (!other || known.has(key) || distance > pitch * 1.75) return;
      known.add(key);
      rods.push({ a: node.at, b: other.at, size: 0.0085 + random() * 0.0055 });
    });
    const [p, q] = near;
    if (p && q && random() < 0.42) {
      const b = nodes[p.j];
      const c = nodes[q.j];
      if (b && c) rods.push({ a: node.at, b: b.at, c: c.at, size: 0.0055 + random() * 0.0025 });
    }
  });

  const low: Point = [onArc(from, HALF_DEPTH) - 0.03, BOTTOM - 0.02, -HALF_DEPTH - 0.02];
  const high: Point = [AXIS + to + 0.02, top + 0.03, HALF_DEPTH + 0.02];
  const nx = Math.ceil((high[0] - low[0]) / cell);
  const ny = Math.ceil((high[1] - low[1]) / cell);
  const nz = Math.ceil((high[2] - low[2]) / cell);
  const field = new Float32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(1);
  const index = (i: number, j: number, k: number): number => i + (nx + 1) * (j + (ny + 1) * k);
  const melt = 0.012;
  const soft = (a: number, b: number): number => {
    const h = Math.max(melt - Math.abs(a - b), 0) / melt;
    return Math.min(a, b) - (h * h * melt) / 4;
  };
  const toRod = (p: Point, { a, b, c, size }: Rod): number => {
    if (c) return toTriangle(p, a, b, c) - size;
    const ab: Point = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap: Point = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const t = Math.min(
      1,
      Math.max(
        0,
        (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2),
      ),
    );
    // Thinner in the middle than where the rods meet.
    const waist = 1 - 0.3 * (1 - (2 * t - 1) ** 2);
    return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - size * waist;
  };
  for (const rod of rods) {
    const points = rod.c ? [rod.a, rod.b, rod.c] : [rod.a, rod.b];
    const reach = rod.size + melt + cell;
    const range = (axis: 0 | 1 | 2, count: number): [number, number] => [
      Math.max(0, Math.floor((Math.min(...points.map((p) => p[axis])) - reach - low[axis]) / cell)),
      Math.min(
        count,
        Math.ceil((Math.max(...points.map((p) => p[axis])) + reach - low[axis]) / cell),
      ),
    ];
    const [i0, i1] = range(0, nx);
    const [j0, j1] = range(1, ny);
    const [k0, k1] = range(2, nz);
    for (let k = k0; k <= k1; k += 1) {
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          const distance = toRod([low[0] + i * cell, low[1] + j * cell, low[2] + k * cell], rod);
          if (distance > reach) continue;
          const at = index(i, j, k);
          field[at] = soft(field[at] ?? 1, distance);
        }
      }
    }
  }
  // The block ends in flat cuts, and the spongy bone ends where the compact bone begins.
  for (let k = 0; k <= nz; k += 1) {
    const z = low[2] + k * cell;
    for (let j = 0; j <= ny; j += 1) {
      const y = low[1] + j * cell;
      for (let i = 0; i <= nx; i += 1) {
        const x = low[0] + i * cell;
        const radius = Math.hypot(x - AXIS, z);
        const at = index(i, j, k);
        field[at] = Math.max(
          field[at] ?? 1,
          Math.abs(z) - HALF_DEPTH + 0.0005,
          y - top - Math.sin(x * 40 + z * 31) * 0.012,
          BOTTOM - y,
          radius - to,
          from - 0.012 - radius,
        );
      }
    }
  }
  // Where the block ends, a rod can lose its hold and float in the air: such crumbs are left out.
  const net = surfaceOf(field, [nx, ny, nz], low, cell);
  const held = withoutFragments({ positions: net.positions, indices: net.indices }, 0.4).mesh;
  return { ...held, normals: computeNormals(held), bend: bendOf(held) };
}

/** The distance from a point to a triangle. */
function toTriangle(p: Point, a: Point, b: Point, c: Point): number {
  const sub = (u: Point, v: Point): Point => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u: Point, v: Point): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  const reach = (q: Point): number => Math.hypot(...sub(p, q));
  const mix = (u: Point, v: Point, t: number): Point => [
    u[0] + (v[0] - u[0]) * t,
    u[1] + (v[1] - u[1]) * t,
    u[2] + (v[2] - u[2]) * t,
  ];
  if (d1 <= 0 && d2 <= 0) return reach(a);
  const bp = sub(p, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return reach(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return reach(mix(a, b, d1 / (d1 - d3)));
  const cp = sub(p, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return reach(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return reach(mix(a, c, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    return reach(mix(b, c, (d4 - d3) / (d4 - d3 + (d5 - d6))));
  }
  const total = va + vb + vc;
  return reach([
    a[0] + (ab[0] * vb + ac[0] * vc) / total,
    a[1] + (ab[1] * vb + ac[1] * vc) / total,
    a[2] + (ab[2] * vb + ac[2] * vc) / total,
  ]);
}

/**
 * The surface where a field is zero, one corner for every cell it passes
 * through ("surface nets"). The front is the side where the field is positive.
 */
export function surfaceOf(
  field: Float32Array,
  [nx, ny, nz]: readonly [number, number, number],
  low: Point,
  cell: number,
): TriMesh {
  const index = (i: number, j: number, k: number): number => i + (nx + 1) * (j + (ny + 1) * k);
  const corners = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const positions: number[] = [];
  for (let k = 0; k < nz; k += 1) {
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        let inside = 0;
        for (let c = 0; c < 8; c += 1) {
          if ((field[index(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] ?? 1) < 0) inside += 1;
        }
        if (inside === 0 || inside === 8) continue;
        const sum = [0, 0, 0];
        let crossings = 0;
        for (let c = 0; c < 8; c += 1) {
          for (let axis = 0; axis < 3; axis += 1) {
            if (c & (1 << axis)) continue;
            const d = c | (1 << axis);
            const a = field[index(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] ?? 1;
            const b = field[index(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))] ?? 1;
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            for (let e = 0; e < 3; e += 1) {
              const start = (c >> e) & 1;
              sum[e] = (sum[e] ?? 0) + (e === axis ? t : start);
            }
            crossings += 1;
          }
        }
        corners[index(i, j, k)] = positions.length / 3;
        positions.push(
          low[0] + (i + (sum[0] ?? 0) / crossings) * cell,
          low[1] + (j + (sum[1] ?? 0) / crossings) * cell,
          low[2] + (k + (sum[2] ?? 0) / crossings) * cell,
        );
      }
    }
  }
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  const at = (i: number, j: number, k: number): number => corners[index(i, j, k)] ?? -1;
  for (let k = 1; k < nz; k += 1) {
    for (let j = 1; j < ny; j += 1) {
      for (let i = 1; i < nx; i += 1) {
        const here = (field[index(i, j, k)] ?? 1) < 0;
        if (here !== (field[index(i + 1, j, k)] ?? 1) < 0) {
          quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), !here);
        }
        if (here !== (field[index(i, j + 1, k)] ?? 1) < 0) {
          quad(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), !here);
        }
        if (here !== (field[index(i, j, k + 1)] ?? 1) < 0) {
          quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), !here);
        }
      }
    }
  }
  const mesh: TriMesh = {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
  };
  mesh.normals = computeNormals(mesh);
  return mesh;
}

/** Every mesh of the model by its ID (content-src names them). */
export function boneTissue(): Map<string, TriMesh> {
  const random = chance(20261228);
  const osteons = placeOsteons(random);
  const { arteries, veins, nerves } = vessels(osteons, random);
  return new Map<string, TriMesh>([
    ['tissue.fibrous-layer', peeled(0.0135, 0.0265, { z: 0.1, y: 0.86, roll: 0.062 })],
    ['tissue.cellular-layer', peeled(0.003, 0.0115, { z: 0.23, y: 0.95, roll: 0.045 })],
    [
      'tissue.outer-circumferential-lamellae',
      rings(OUTER - OUTER_RINGS, OUTER, 5, (layer) => TOP - 0.003 - layer * 0.0035),
    ],
    [
      'tissue.inner-circumferential-lamellae',
      rings(INNER, INNER + INNER_RINGS, 4, (layer) => TOP - 0.006 - (3 - layer) * 0.006),
    ],
    ['tissue.interstitial-lamellae', interstitial(osteons, random)],
    [
      'tissue.concentric-lamellae',
      together(
        osteons.flatMap((osteon) =>
          Array.from({ length: LAMELLAE }, (_, k) => lamella(osteon, k)).flat(),
        ),
      ),
    ],
    ['tissue.osteocyte-lacunae', lacunae(osteons, random)],
    ['tissue.trabeculae', spongy(random)],
    ['tissue.arterioles', arteries],
    ['tissue.venules', veins],
    ['tissue.nerve-fibres', nerves],
  ]);
}
