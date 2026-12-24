import { describe, expect, it } from 'vitest';
import { parsePartList, requiredFiles, skeletonSources } from './bodyparts3d';
import {
  buildFeatures,
  cutBelow,
  evenOutline,
  fitSphere,
  movedCopy,
  raised,
  splitCostalArch,
  splitHipBone,
  splitSacrum,
} from './derive';
import {
  bendOf,
  boundsOf,
  compensate,
  computeNormals,
  fromBodyParts3d,
  measure,
  merge,
  parseObj,
  relaxCreases,
  simplifierReady,
  simplify,
  subdivide,
  toLimit,
  translate,
  type TriMesh,
  triangleCount,
  vertexCount,
  weld,
  withoutFragments,
} from './mesh';
import { distancesFromSurface, fidelityOf } from './fidelity';
import { bakeLight } from './light';
import { originOf } from './sources';

const TETRAHEDRON = `# comment
v 0 0 0
v 1 0 0
v 0 1 0
v 0 0 1
vn 0 0 1
f 1//1 3//1 2//1
f 1//1 2//1 4//1
f 2//1 3//1 4//1
f 3//1 1//1 4//1
`;

/** How many triangles meet at each edge: 2 everywhere means a closed surface. */
function edgeUse(mesh: TriMesh): number[] {
  const use = new Map<string, number>();
  for (let f = 0; f < mesh.indices.length; f += 3) {
    for (let k = 0; k < 3; k += 1) {
      const a = mesh.indices[f + k] ?? 0;
      const b = mesh.indices[f + ((k + 1) % 3)] ?? 0;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      use.set(key, (use.get(key) ?? 0) + 1);
    }
  }
  return [...use.values()];
}

/** A flat square of n x n cells in the plane y = 0. */
function grid(n: number): TriMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let z = 0; z <= n; z += 1) for (let x = 0; x <= n; x += 1) positions.push(x / n, 0, z / n);
  for (let z = 0; z < n; z += 1) {
    for (let x = 0; x < n; x += 1) {
      const a = z * (n + 1) + x;
      indices.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** Twelve points on a sphere of radius 1 with twenty triangles between them. */
function icosahedron(): TriMesh {
  const t = (1 + Math.sqrt(5)) / 2;
  const points = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].flatMap((point) => point.map((value) => value / Math.hypot(1, t)));
  const faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ].flat();
  return { positions: new Float32Array(points), indices: new Uint32Array(faces) };
}

const radiusOf = (mesh: TriMesh, vertex: number): number =>
  Math.hypot(
    mesh.positions[vertex * 3] ?? 0,
    mesh.positions[vertex * 3 + 1] ?? 0,
    mesh.positions[vertex * 3 + 2] ?? 0,
  );

/** A square sheet of `cells` x `cells` cells of 1 mm whose height follows `heightAt` (metres). */
function sheet(cells: number, heightAt: (x: number) => number): TriMesh {
  const mesh = grid(cells);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = (mesh.positions[i] ?? 0) * cells * 0.001;
    mesh.positions[i] = x;
    mesh.positions[i + 2] = (mesh.positions[i + 2] ?? 0) * cells * 0.001;
    mesh.positions[i + 1] = heightAt(x);
  }
  return mesh;
}

describe('reading the source files', () => {
  it('reads vertices and faces, with or without normals, and turns polygons into triangles', () => {
    const mesh = parseObj(TETRAHEDRON);
    expect(vertexCount(mesh)).toBe(4);
    expect(triangleCount(mesh)).toBe(4);
    expect([...mesh.indices.slice(0, 3)]).toEqual([0, 2, 1]);
    const quad = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n');
    expect([...quad.indices]).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it('turns the source frame into ours without mirroring', () => {
    // Source: millimetres, +X left, +Y back, +Z up.
    const source = parseObj('v 100 0 0\nv 0 -200 0\nv 0 0 1700\nf 1 2 3\n');
    const mesh = fromBodyParts3d(source);
    expect([...mesh.positions].map((value) => Number(value.toFixed(3)) + 0)).toEqual([
      0.1, 0, 0, 0, 0, 0.2, 0, 1.7, 0,
    ]);
    // The triangle still faces the same way: its normal is the source normal, turned
    // like the points (x, y, z) -> (x, z, -y).
    const before = computeNormals(source);
    const after = computeNormals(mesh);
    expect(after[0]).toBeCloseTo(before[0] ?? 0, 5);
    expect(after[1]).toBeCloseTo(before[2] ?? 0, 5);
    expect(after[2]).toBeCloseTo(-(before[1] ?? 0), 5);
  });

  it('joins vertices at the same place and drops triangles without area', () => {
    const doubled = merge([parseObj(TETRAHEDRON), parseObj(TETRAHEDRON)]);
    const welded = weld(doubled);
    expect(vertexCount(welded)).toBe(4);
    expect(triangleCount(welded)).toBe(4);
    const sliver = weld(parseObj('v 0 0 0\nv 1 0 0\nv 1 0 0\nf 1 2 3\n'));
    expect(triangleCount(sliver)).toBe(0);
  });

  it('leaves out a loose speck beside a bone and keeps the bone as it was', () => {
    const bone = ball(0.02, 2);
    // A speck of a millimetre, three millimetres off the surface, and a lone triangle.
    const speck = ball(0.0005, 0);
    translate(speck, 0.0235, 0, 0);
    const lone: TriMesh = {
      positions: new Float32Array([0, 0.03, 0, 0.0001, 0.03, 0, 0, 0.0301, 0]),
      indices: new Uint32Array([0, 1, 2]),
    };

    const cleaned = withoutFragments(merge([speck, bone, lone]));

    expect(cleaned.pieces).toBe(2);
    expect(cleaned.triangles).toBe(20 + 1);
    expect(triangleCount(cleaned.mesh)).toBe(triangleCount(bone));
    expect(vertexCount(cleaned.mesh)).toBe(vertexCount(bone));
    expect(edgeUse(cleaned.mesh).every((count) => count === 2)).toBe(true);
    // Nothing of the bone moved: it is as large as before, and where it was.
    expect(boundsOf(cleaned.mesh)).toEqual(boundsOf(bone));
  });

  it('keeps every piece of a bone that comes in several real pieces', () => {
    // Like the sternum: three parts, the smallest a quarter of the largest.
    const upper = ball(0.04, 1);
    const middle = ball(0.025, 1);
    const lower = ball(0.01, 1);
    translate(middle, 0, -0.08, 0);
    translate(lower, 0, -0.13, 0);
    const sternum = merge([upper, middle, lower]);

    const cleaned = withoutFragments(sternum);

    expect(cleaned.mesh).toBe(sternum);
    expect(cleaned.pieces).toBe(0);
    expect(cleaned.triangles).toBe(0);
    // What counts as a fragment is a share of the largest piece.
    expect(withoutFragments(sternum, 0.3).pieces).toBe(1);
  });
});

describe('refining and simplifying', () => {
  it('splits every triangle into four and keeps a closed surface closed', () => {
    const coarse = parseObj(TETRAHEDRON);
    const fine = subdivide(coarse);
    expect(triangleCount(fine)).toBe(16);
    expect(vertexCount(fine)).toBe(4 + 6);
    expect(edgeUse(fine).every((count) => count === 2)).toBe(true);
    // Smoothing pulls the corners in.
    const before = boundsOf(coarse);
    const after = boundsOf(fine);
    expect(after.max[0]).toBeLessThan(before.max[0]);
  });

  it('leaves a flat sheet flat and keeps its border in place', () => {
    const fine = subdivide(subdivide(grid(3)));
    const bounds = boundsOf(fine);
    expect(bounds.min[1]).toBeCloseTo(0, 6);
    expect(bounds.max[1]).toBeCloseTo(0, 6);
    expect(bounds.min[0]).toBeGreaterThanOrEqual(0);
    expect(bounds.max[0]).toBeLessThanOrEqual(1);
    expect(measure(fine).area).toBeGreaterThan(0.9);
  });

  it('removes triangles a flat surface does not need and keeps the rest of the data', async () => {
    await simplifierReady();
    const fine = subdivide(subdivide(grid(6)));
    fine.normals = computeNormals(fine);
    fine.light = new Float32Array(vertexCount(fine) * 2).fill(0.5);
    const simple = simplify(fine, 0.001);
    expect(triangleCount(simple)).toBeLessThan(triangleCount(fine) / 4);
    expect(simple.normals?.length).toBe(simple.positions.length);
    expect(simple.light?.length).toBe(vertexCount(simple) * 2);
    expect(Math.abs(simple.normals?.[1] ?? 0)).toBeCloseTo(1, 5);
  });
});

describe('keeping the shape of the source', () => {
  it('lets the smooth surface pass through the source vertices instead of inside them', () => {
    const source = icosahedron();
    const plain = toLimit(subdivide(subdivide(source)));
    const once = toLimit(subdivide(subdivide(compensate(source))));
    const kept = toLimit(subdivide(subdivide(compensate(source, 3))));
    for (let vertex = 0; vertex < 12; vertex += 1) {
      // Plain subdivision pulls each corner a quarter of the way to the centre.
      expect(radiusOf(plain, vertex)).toBeLessThan(0.8);
      // One round, as the build uses, brings back most of it; three nearly all.
      expect(radiusOf(once, vertex)).toBeGreaterThan(0.9);
      expect(radiusOf(once, vertex)).toBeLessThan(1.01);
      expect(radiusOf(kept, vertex)).toBeGreaterThan(0.98);
      expect(radiusOf(kept, vertex)).toBeLessThan(1.01);
    }
    // Still a closed surface of the same make.
    expect(triangleCount(kept)).toBe(20 * 16);
    expect(edgeUse(kept).every((count) => count === 2)).toBe(true);
  });

  it('does not move a vertex further than its edges are long', () => {
    // One corner of a flat sheet pulled far out: a spike no smooth surface can follow.
    const spiky = sheet(6, () => 0);
    const middle = 3 * 7 + 3;
    spiky.positions[middle * 3 + 1] = 0.05;
    const control = compensate(spiky, 8);
    const moved = (control.positions[middle * 3 + 1] ?? 0) - 0.05;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.05);
  });

  it('restores a ridge in full but deepens a groove only a little', () => {
    // The same fold of a sheet, once standing up and once pressed in.
    const fold =
      (sign: number) =>
      (x: number): number =>
        sign * Math.max(0, 0.003 - Math.abs(x - 0.01));
    const middle = 10 * 21 + 10;
    const heightOf = (mesh: TriMesh): number => mesh.positions[middle * 3 + 1] ?? 0;

    const ridge = compensate(sheet(20, fold(1)));
    const groove = compensate(sheet(20, fold(-1)));
    const raised = heightOf(ridge) - 0.003;
    const lowered = -0.003 - heightOf(groove);

    expect(raised).toBeGreaterThan(0.0001);
    expect(lowered).toBeGreaterThan(0);
    // A groove that was deepened as far as a ridge is raised folds over at a sharp crease.
    expect(lowered).toBeLessThan(raised * 0.3);
  });
});

describe('sharp creases', () => {
  const DEGREES = Math.PI / 180;
  const OPTIONS = { from: 10 * DEGREES, to: 25 * DEGREES, most: 0.00075 };
  const middle = 10 * 21 + 10;
  const heightOf = (mesh: TriMesh, vertex = middle): number => mesh.positions[vertex * 3 + 1] ?? 0;
  /** A sheet of 20 mm folded along its middle by 45 degrees on each side. */
  const fold = (sign: number): TriMesh => sheet(20, (x) => sign * Math.abs(x - 0.01));

  it('raises the bottom of a sharp crease, but no further than it is told', () => {
    const creased = fold(1);
    const { mesh, moved } = relaxCreases(creased, OPTIONS);

    expect(moved).toBeGreaterThan(0);
    expect(heightOf(mesh)).toBeGreaterThan(heightOf(creased) + 0.0003);
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const distance = Math.hypot(
        (mesh.positions[i] ?? 0) - (creased.positions[i] ?? 0),
        (mesh.positions[i + 1] ?? 0) - (creased.positions[i + 1] ?? 0),
        (mesh.positions[i + 2] ?? 0) - (creased.positions[i + 2] ?? 0),
      );
      expect(distance).toBeLessThanOrEqual(OPTIONS.most * 1.001);
    }
    // The border of an open sheet stays where it is.
    expect(heightOf(mesh, 10)).toBe(heightOf(creased, 10));
  });

  it('leaves a ridge, a gentle hollow and a flat sheet alone', () => {
    const ridge = fold(-1);
    const hollow = sheet(20, (x) => 0.02 - Math.sqrt(0.02 ** 2 - (x - 0.01) ** 2));
    const flat = sheet(20, () => 0);

    for (const mesh of [ridge, hollow, flat]) {
      const relaxed = relaxCreases(mesh, OPTIONS);
      expect(relaxed.moved).toBe(0);
      expect(relaxed.mesh).toBe(mesh);
    }
  });
});

describe('ridges and grooves', () => {
  const ridge =
    (sign: number) =>
    (x: number): number => {
      const dx = x - 0.02;
      const r = 0.002;
      return Math.abs(dx) < 0.0015
        ? sign * (Math.sqrt(r * r - dx * dx) - Math.sqrt(r * r - 0.0015 ** 2))
        : 0;
    };
  const middleRow = (cells: number, column: number): number => (cells / 2) * (cells + 1) + column;

  it('marks the crest of a ridge as positive and flat ground as nothing', () => {
    const mesh = sheet(40, ridge(1));
    mesh.normals = computeNormals(mesh);
    const bend = bendOf(mesh);
    expect(bend[middleRow(40, 20)]).toBeGreaterThan(0.3);
    expect(Math.abs(bend[middleRow(40, 6)] ?? 1)).toBeLessThan(0.03);
  });

  it('marks the bottom of a groove as negative', () => {
    const mesh = sheet(40, ridge(-1));
    mesh.normals = computeNormals(mesh);
    expect(bendOf(mesh)[middleRow(40, 20)]).toBeLessThan(-0.3);
  });

  it('finds nothing on an evenly rounded surface, whatever its size', () => {
    const ball = subdivide(subdivide(subdivide(icosahedron())));
    // A sphere of 5 mm radius: as round as the end of a finger bone.
    for (let v = 0; v < vertexCount(ball); v += 1) {
      const radius = radiusOf(ball, v);
      for (let k = 0; k < 3; k += 1) {
        ball.positions[v * 3 + k] = ((ball.positions[v * 3 + k] ?? 0) / radius) * 0.005;
      }
    }
    ball.normals = computeNormals(ball);
    const bend = bendOf(ball);
    expect(Math.max(...Array.from(bend, Math.abs))).toBeLessThan(0.05);
  });
});

describe('cutting a part out of a mesh', () => {
  it('cuts along the limit, through the triangles', () => {
    const mesh = grid(4);
    mesh.normals = computeNormals(mesh);
    mesh.light = new Float32Array(vertexCount(mesh) * 2).fill(0.5);
    const field = Float32Array.from(
      { length: vertexCount(mesh) },
      (_, v) => mesh.positions[v * 3] ?? 0,
    );
    for (const limit of [0.3, 0.5, 0.9]) {
      const part = cutBelow(mesh, field, limit);
      expect(measure(part).area).toBeCloseTo(limit, 5);
      expect(boundsOf(part).max[0]).toBeCloseTo(limit, 5);
      // The triangles still face the same way, and the other data came along.
      expect(
        Math.min(
          ...Array.from(
            { length: vertexCount(part) },
            (_, v) => computeNormals(part)[v * 3 + 1] ?? 0,
          ),
        ),
      ).toBeGreaterThan(0.99);
      expect(part.light?.length).toBe(vertexCount(part) * 2);
      expect(part.bend?.length).toBe(vertexCount(part));
    }
  });

  it('gives nothing when the whole mesh is beyond the limit, and all of it when none is', () => {
    const mesh = grid(3);
    const field = new Float32Array(vertexCount(mesh)).fill(1);
    expect(triangleCount(cutBelow(mesh, field, 0.5))).toBe(0);
    expect(triangleCount(cutBelow(mesh, field, 2))).toBe(triangleCount(mesh));
  });
});

/** A ball of `radius` metres around the origin, made of 20 x 4^steps triangles. */
function ball(radius: number, steps: number): TriMesh {
  let mesh = icosahedron();
  for (let step = 0; step < steps; step += 1) {
    mesh = subdivide(mesh);
    for (let v = 0; v < vertexCount(mesh); v += 1) {
      const length = radiusOf(mesh, v);
      for (let k = 0; k < 3; k += 1)
        mesh.positions[v * 3 + k] = (mesh.positions[v * 3 + k] ?? 0) / length;
    }
  }
  for (let i = 0; i < mesh.positions.length; i += 1)
    mesh.positions[i] = (mesh.positions[i] ?? 0) * radius;
  return mesh;
}

/** A small square plate of `size` metres, lying flat at height `y`. */
function plate(size: number, y: number): TriMesh {
  const mesh = grid(4);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    mesh.positions[i] = ((mesh.positions[i] ?? 0) - 0.5) * size;
    mesh.positions[i + 1] = y;
    mesh.positions[i + 2] = ((mesh.positions[i + 2] ?? 0) - 0.5) * size;
  }
  return mesh;
}

/** An upright open tube around the line x = `x`, z = 0, from y = 0 to `length`. */
function tube(radius: number, length: number, x: number): TriMesh {
  const around = 16;
  const rings = 80;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    for (let k = 0; k < around; k += 1) {
      const angle = (k / around) * 2 * Math.PI;
      positions.push(
        x + radius * Math.cos(angle),
        (ring / rings) * length,
        radius * Math.sin(angle),
      );
    }
  }
  for (let ring = 0; ring < rings; ring += 1) {
    for (let k = 0; k < around; k += 1) {
      const a = ring * around + k;
      const b = ring * around + ((k + 1) % around);
      indices.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const mesh: TriMesh = {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
  };
  mesh.normals = computeNormals(mesh);
  return mesh;
}

describe('the outline of a surface', () => {
  const CELLS = 60;
  const MIDDLE = (CELLS / 2) * 0.001;
  /** A flat sheet of 60 mm with a round surface in its middle, decided vertex by vertex. */
  const flat = sheet(CELLS, () => 0);
  const fromMiddle = (mesh: TriMesh, v: number): number =>
    Math.hypot((mesh.positions[v * 3] ?? 0) - MIDDLE, (mesh.positions[v * 3 + 2] ?? 0) - MIDDLE);
  const disc = (radius: number): Float32Array =>
    Float32Array.from({ length: vertexCount(flat) }, (_, v) =>
      fromMiddle(flat, v) <= radius ? 0 : 2,
    );
  const areaOf = (mesh: TriMesh): number => {
    let area = 0;
    for (let f = 0; f < mesh.indices.length; f += 3) {
      const [a = 0, b = 0, c = 0] = mesh.indices.subarray(f, f + 3);
      const ux = (mesh.positions[b * 3] ?? 0) - (mesh.positions[a * 3] ?? 0);
      const uz = (mesh.positions[b * 3 + 2] ?? 0) - (mesh.positions[a * 3 + 2] ?? 0);
      const vx = (mesh.positions[c * 3] ?? 0) - (mesh.positions[a * 3] ?? 0);
      const vz = (mesh.positions[c * 3 + 2] ?? 0) - (mesh.positions[a * 3 + 2] ?? 0);
      area += Math.abs(ux * vz - uz * vx) / 2;
    }
    return area;
  };
  /** How far the border of a piece strays from a circle around the middle (metres). */
  const unevenness = (mesh: TriMesh): number => {
    const use = new Map<string, number>();
    for (let f = 0; f < mesh.indices.length; f += 3) {
      for (let k = 0; k < 3; k += 1) {
        const a = mesh.indices[f + k] ?? 0;
        const b = mesh.indices[f + ((k + 1) % 3)] ?? 0;
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        use.set(key, (use.get(key) ?? 0) + 1);
      }
    }
    const radii = [...use]
      .filter(([, count]) => count === 1)
      .flatMap(([key]) => key.split(',').map((v) => fromMiddle(mesh, Number(v))));
    const mean = radii.reduce((sum, value) => sum + value, 0) / radii.length;
    return Math.sqrt(radii.reduce((sum, value) => sum + (value - mean) ** 2, 0) / radii.length);
  };

  it('turns a border that follows the triangles into a smooth line around the same area', () => {
    const stepped = cutBelow(flat, disc(0.0153), 1);
    const even = cutBelow(flat, evenOutline(flat, disc(0.0153)), 1);

    expect(unevenness(stepped)).toBeGreaterThan(0.0002);
    expect(unevenness(even)).toBeLessThan(unevenness(stepped) * 0.5);
    expect(areaOf(even) / areaOf(stepped)).toBeGreaterThan(0.93);
    expect(areaOf(even) / areaOf(stepped)).toBeLessThan(1.07);
  });

  it('keeps a facet of a few vertices instead of smoothing it away', () => {
    const small = cutBelow(flat, disc(0.0016), 1);
    const even = cutBelow(flat, evenOutline(flat, disc(0.0016)), 1);

    expect(triangleCount(small)).toBeGreaterThan(0);
    expect(areaOf(even) / areaOf(small)).toBeGreaterThan(0.6);
    expect(areaOf(even) / areaOf(small)).toBeLessThan(1.6);
  });

  it('leaves a bone without the surface as it is', () => {
    const nothing = evenOutline(flat, new Float32Array(vertexCount(flat)).fill(5));

    expect(triangleCount(cutBelow(flat, nothing, 1))).toBe(0);
  });

  it('drops a spike and closes a pinhole', () => {
    // The disc again, with a spike one vertex wide that sticks 6 mm out of it, and
    // with one vertex missing 5 mm from its middle.
    const spiked = disc(0.0153);
    for (let v = 0; v < vertexCount(flat); v += 1) {
      const x = (flat.positions[v * 3] ?? 0) - MIDDLE;
      const z = (flat.positions[v * 3 + 2] ?? 0) - MIDDLE;
      if (Math.abs(z) > 1e-6) continue;
      if (x > 0.015 && x < 0.0215) spiked[v] = 0;
      if (Math.abs(x + 0.005) < 1e-6) spiked[v] = 2;
    }
    const stepped = cutBelow(flat, spiked, 1);
    const even = cutBelow(flat, evenOutline(flat, spiked), 1);
    const plain = cutBelow(flat, evenOutline(flat, disc(0.0153)), 1);

    // Both show in the border of the stepped piece; the evened piece is the disc again.
    expect(unevenness(stepped)).toBeGreaterThan(0.0015);
    expect(unevenness(even)).toBeLessThan(0.0003);
    expect(areaOf(even) / areaOf(plain)).toBeGreaterThan(0.97);
    expect(areaOf(even) / areaOf(plain)).toBeLessThan(1.03);
  });

  it('keeps the border near the surface on a long triangle', () => {
    // A sheet of 10 mm in cells of 1 mm, and one point 10 mm beyond its right edge,
    // joined to that edge by long, thin triangles.
    const fine = sheet(10, () => 0);
    const apex = vertexCount(fine);
    const mesh: TriMesh = {
      positions: Float32Array.from([...fine.positions, 0.02, 0, 0.005]),
      indices: Uint32Array.from([
        ...fine.indices,
        ...Array.from({ length: 10 }, (_, z) => [z * 11 + 10, (z + 1) * 11 + 10, apex]).flat(),
      ]),
    };
    // The surface is the sheet without its right edge, and three vertices of that edge.
    const field = Float32Array.from({ length: apex + 1 }, (_, v) => {
      const row = Math.floor(v / 11);
      return v !== apex && (v % 11 < 10 || (row >= 4 && row <= 6)) ? 0 : 2;
    });
    const beyondTheEdge = (part: TriMesh): number => boundsOf(part).max[0] - 0.01;

    // Deciding vertex by vertex puts the border in the middle of every edge: 5 mm out.
    expect(beyondTheEdge(cutBelow(mesh, field, 1))).toBeCloseTo(0.005, 4);
    // The three vertices are at most a millimetre and a half from the border beside
    // them, and the border passes them at about that distance.
    expect(beyondTheEdge(cutBelow(mesh, evenOutline(mesh, field), 1))).toBeLessThan(0.0025);
  });
});

describe('round shapes', () => {
  it('finds the sphere a cap of points lies on', () => {
    const mesh = ball(0.02, 3);
    const centre = [0.1, 0.2, -0.3];
    for (let i = 0; i < mesh.positions.length; i += 1) {
      mesh.positions[i] = (mesh.positions[i] ?? 0) + (centre[i % 3] ?? 0);
    }
    // Only the vertices of the top quarter: the fit must not need the whole ball.
    const cap: number[] = [];
    for (let v = 0; v < vertexCount(mesh); v += 1) {
      if ((mesh.positions[v * 3 + 1] ?? 0) > 0.2 + 0.01) cap.push(v);
    }
    const sphere = fitSphere(mesh.positions, cap);
    expect(sphere?.radius).toBeCloseTo(0.02, 6);
    centre.forEach((value, k) => expect(sphere?.centre[k]).toBeCloseTo(value, 6));
  });

  it('has no answer for points in a plane or for too few points', () => {
    const flat = grid(4);
    expect(fitSphere(flat.positions, [0, 1, 2])).toBeNull();
    const all = Array.from({ length: vertexCount(flat) }, (_, v) => v);
    const sphere = fitSphere(flat.positions, all);
    // Either no sphere at all, or one so large that it is no ball.
    expect(sphere === null || sphere.radius > 100).toBe(true);
  });
});

describe('articular surfaces', () => {
  const RADIUS = 0.02;
  const capArea = (halfAngle: number): number =>
    2 * Math.PI * RADIUS * RADIUS * (1 - Math.cos((halfAngle / 180) * Math.PI));

  /** A ball on a neck: below 0.4 radius under the middle, the shape leaves the sphere. */
  function ballOnNeck(): TriMesh {
    const mesh = ball(RADIUS, 4);
    for (let v = 0; v < vertexCount(mesh); v += 1) {
      const y = mesh.positions[v * 3 + 1] ?? 0;
      const below = (-0.4 * RADIUS - y) / (0.6 * RADIUS);
      if (below <= 0) continue;
      mesh.positions[v * 3] = (mesh.positions[v * 3] ?? 0) * (1 - 0.5 * below);
      mesh.positions[v * 3 + 1] = -0.4 * RADIUS - below * 3 * RADIUS;
      mesh.positions[v * 3 + 2] = (mesh.positions[v * 3 + 2] ?? 0) * (1 - 0.5 * below);
    }
    mesh.normals = computeNormals(mesh);
    return mesh;
  }

  it('continues the surface of a ball over the whole ball, not only where the partner is', () => {
    const meshes = new Map([
      ['bone.ball', ballOnNeck()],
      ['bone.plate', plate(0.016, RADIUS + 0.001)],
    ]);
    const { features, skipped } = buildFeatures(meshes, [
      { meshId: 'feature.ball.head', hostMeshId: 'bone.ball', towardMeshIds: ['bone.plate'] },
    ]);
    expect(skipped).toEqual([]);
    const head = features.get('feature.ball.head');
    if (!head) throw new Error('no surface');
    const area = measure(head).area;
    // Closeness alone reaches about 45 degrees from the top. The ball carries the surface
    // 40 degrees further, and no further: the neck below is not part of the sphere.
    expect(area).toBeGreaterThan(capArea(75));
    expect(area).toBeLessThan(capArea(95));
    expect(boundsOf(head).min[1]).toBeGreaterThan(-0.4 * RADIUS);
    // The surface floats just above the bone.
    expect(boundsOf(head).max[1]).toBeGreaterThan(RADIUS);
    expect(boundsOf(head).max[1]).toBeLessThan(RADIUS + 0.0005);
  });

  it('keeps a surface on a flat place to the neighbourhood of the partner', () => {
    const ground = sheet(40, () => 0);
    for (let i = 0; i < ground.positions.length; i += 3) {
      ground.positions[i] = (ground.positions[i] ?? 0) - 0.02;
      ground.positions[i + 2] = (ground.positions[i + 2] ?? 0) - 0.02;
    }
    // The sheet faces down (see `grid`); the partner lies under it.
    ground.normals = computeNormals(ground);
    const facing = ground.normals[1] ?? 0;
    const meshes = new Map([
      ['bone.ground', ground],
      ['bone.plate', plate(0.008, facing > 0 ? 0.002 : -0.002)],
    ]);
    const { features } = buildFeatures(meshes, [
      { meshId: 'feature.ground.facet', hostMeshId: 'bone.ground', towardMeshIds: ['bone.plate'] },
    ]);
    const area = measure(features.get('feature.ground.facet') ?? grid(1)).area;
    expect(area).toBeGreaterThan(0.00015);
    expect(area).toBeLessThan(0.00045);
  });

  it('gives a place within reach of two partners to the nearer one', () => {
    const ground = sheet(40, () => 0);
    for (let i = 0; i < ground.positions.length; i += 3) {
      ground.positions[i] = (ground.positions[i] ?? 0) - 0.02;
      ground.positions[i + 2] = (ground.positions[i + 2] ?? 0) - 0.02;
    }
    ground.normals = computeNormals(ground);
    const y = (ground.normals[1] ?? 0) > 0 ? 0.002 : -0.002;
    // Two plates of 12 mm side by side, 2 mm apart: each reaches well past the other's edge.
    const beside = (shift: number): TriMesh => {
      const mesh = plate(0.012, y);
      for (let i = 0; i < mesh.positions.length; i += 3) {
        mesh.positions[i] = (mesh.positions[i] ?? 0) + shift;
      }
      return mesh;
    };
    const meshes = new Map([
      ['bone.ground', ground],
      ['bone.one', beside(-0.007)],
      ['bone.other', beside(0.007)],
    ]);
    const { features } = buildFeatures(meshes, [
      { meshId: 'feature.ground.one', hostMeshId: 'bone.ground', towardMeshIds: ['bone.one'] },
      { meshId: 'feature.ground.other', hostMeshId: 'bone.ground', towardMeshIds: ['bone.other'] },
    ]);
    const one = features.get('feature.ground.one') ?? grid(1);
    const other = features.get('feature.ground.other') ?? grid(1);
    // They meet in the middle between the plates, and neither is the larger for being first.
    expect(boundsOf(one).max[0]).toBeLessThan(0.0015);
    expect(boundsOf(other).min[0]).toBeGreaterThan(-0.0015);
    expect(measure(one).area / measure(other).area).toBeGreaterThan(0.85);
    expect(measure(one).area / measure(other).area).toBeLessThan(1.18);
  });

  it('finds the joints of two bones that lie side by side at the ends of the bone only', () => {
    const length = 0.24;
    const meshes = new Map([
      ['bone.radius.left', tube(0.006, length, 0)],
      ['bone.ulna.left', tube(0.006, length, 0.014)],
    ]);
    const { features, skipped } = buildFeatures(meshes, [
      {
        meshId: 'feature.radius.ulnar-notch.left',
        hostMeshId: 'bone.radius.left',
        towardMeshIds: ['bone.ulna.left'],
      },
      {
        meshId: 'feature.radius.articular-circumference-of-head.left',
        hostMeshId: 'bone.radius.left',
        towardMeshIds: ['bone.ulna.left'],
      },
    ]);
    expect(skipped).toEqual([]);
    const lower = boundsOf(features.get('feature.radius.ulnar-notch.left') ?? grid(1));
    const upper = boundsOf(
      features.get('feature.radius.articular-circumference-of-head.left') ?? grid(1),
    );
    // The two tubes are 2 mm apart from end to end, yet each surface stays at its end.
    expect(lower.min[1]).toBeCloseTo(0, 3);
    expect(lower.max[1]).toBeLessThan(0.08 * length + 0.004);
    expect(upper.max[1]).toBeCloseTo(length, 3);
    expect(upper.min[1]).toBeGreaterThan(length - 0.1 * length - 0.004);
  });

  it('lifts a borrowed surface along its normals', () => {
    const mesh = grid(2);
    mesh.normals = computeNormals(mesh);
    const direction = mesh.normals[1] ?? 0;
    const lifted = raised(mesh, 0.001);
    expect(lifted.positions[1]).toBeCloseTo(direction * 0.001, 6);
    expect(mesh.positions[1]).toBe(0);
  });
});

/**
 * A flat comb in the plane z = 0, in cells of 1 mm: an upright spine of 4 x 60 mm
 * with three teeth of 26 x 4 mm to its right, at the heights 0, 20 and 40 mm.
 * `spur` adds a short fourth tooth at 30 mm that ends in nothing.
 */
function comb(spur = false): TriMesh {
  const inside = (x: number, y: number): boolean =>
    (x < 4 && y < 60) ||
    (x < 30 && [0, 20, 40].some((from) => y >= from && y < from + 4)) ||
    (spur && x < 8 && y >= 30 && y < 32);
  const known = new Map<string, number>();
  const positions: number[] = [];
  const indices: number[] = [];
  const vertex = (x: number, y: number): number => {
    const key = `${x},${y}`;
    let index = known.get(key);
    if (index === undefined) {
      index = positions.length / 3;
      positions.push(x * 0.001, y * 0.001, 0);
      known.set(key, index);
    }
    return index;
  };
  for (let y = 0; y < 60; y += 1) {
    for (let x = 0; x < 30; x += 1) {
      if (!inside(x, y)) continue;
      const a = vertex(x, y);
      const c = vertex(x + 1, y + 1);
      indices.push(a, vertex(x + 1, y), c, a, c, vertex(x, y + 1));
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** One small triangle that begins 1 mm to the right of the point (x, y), given in millimetres. */
const beside = (x: number, y: number): TriMesh => ({
  positions: new Float32Array(
    [x + 1, y - 1, 0, x + 1, y + 1, 0, x + 2, y, 0].map((value) => value * 0.001),
  ),
  indices: new Uint32Array([0, 1, 2]),
});

/** One small triangle 1 mm above the upper end of the spine of the comb. */
const aboveTheComb = (): TriMesh => ({
  positions: new Float32Array([1, 61, 0, 3, 61, 0, 2, 62, 0].map((value) => value * 0.001)),
  indices: new Uint32Array([0, 1, 2]),
});

describe('meshes the source does not contain', () => {
  it('cuts the cartilage of the eighth to tenth ribs where one joins the next', () => {
    // The teeth of the comb are the three cartilages, each ending at its rib; the spine
    // is where they run into one another, and its upper end meets the seventh cartilage.
    const piece = comb();
    const before = { positions: piece.positions.slice(), indices: piece.indices.slice() };
    const { eighth, ninth, tenth } = splitCostalArch(
      piece,
      [beside(30, 42), beside(30, 22), beside(30, 2)],
      aboveTheComb(),
    );
    expect(triangleCount(eighth) + triangleCount(ninth) + triangleCount(tenth)).toBe(
      triangleCount(piece),
    );
    // Every one has its own tooth, out to the rib.
    for (const part of [eighth, ninth, tenth]) expect(boundsOf(part).max[0]).toBeCloseTo(0.03, 6);
    // The tenth ends where it meets the ninth, the ninth where it meets the eighth,
    // and the eighth runs on to the seventh cartilage.
    expect(boundsOf(tenth).min[1]).toBe(0);
    expect(boundsOf(tenth).max[1]).toBeLessThan(0.0225);
    expect(boundsOf(ninth).min[1]).toBeGreaterThan(0.0175);
    expect(boundsOf(ninth).max[1]).toBeLessThan(0.0425);
    expect(boundsOf(eighth).min[1]).toBeGreaterThan(0.0375);
    expect(boundsOf(eighth).max[1]).toBeCloseTo(0.06, 6);
    expect(piece.positions).toEqual(before.positions);
    expect(piece.indices).toEqual(before.indices);
  });

  it('gives a bump on a rib cartilage to the cartilage it sits on', () => {
    const ribs = [beside(30, 42), beside(30, 22), beside(30, 2)] as const;
    const plain = splitCostalArch(comb(), ribs, aboveTheComb());
    const piece = comb(true);
    const { eighth, ninth, tenth } = splitCostalArch(piece, ribs, aboveTheComb());
    expect(triangleCount(eighth) + triangleCount(ninth) + triangleCount(tenth)).toBe(
      triangleCount(piece),
    );
    // The spur at 30 to 32 mm ends at no rib. It lies between the two joins of the
    // ninth cartilage, which gets its 4 x 2 cells (16 triangles); the others stay as they were.
    expect(triangleCount(ninth)).toBe(triangleCount(plain.ninth) + 16);
    expect(triangleCount(eighth)).toBe(triangleCount(plain.eighth));
    expect(triangleCount(tenth)).toBe(triangleCount(plain.tenth));
  });

  it('gives every triangle of a hip bone to exactly one of its three bones', () => {
    const blob = subdivide(subdivide(parseObj(TETRAHEDRON)));
    const parts = splitHipBone(blob, [0.25, 0.25, 0.25]);
    const total =
      triangleCount(parts.ilium) + triangleCount(parts.ischium) + triangleCount(parts.pubis);
    expect(total).toBe(triangleCount(blob));
    expect(triangleCount(parts.ilium)).toBeGreaterThan(0);
  });

  it('cuts the coccyx off the lower end of the sacrum', () => {
    const piece = subdivide(subdivide(parseObj(TETRAHEDRON)));
    const { sacrum, coccyx } = splitSacrum(piece);
    expect(triangleCount(sacrum) + triangleCount(coccyx)).toBe(triangleCount(piece));
    expect(boundsOf(coccyx).max[1]).toBeLessThan(boundsOf(sacrum).max[1]);
  });

  it('makes a moved, smaller copy for a stand-in', () => {
    const mesh = parseObj(TETRAHEDRON);
    const copy = movedCopy(mesh, [2, 0, 0], 0.5);
    const bounds = boundsOf(copy);
    expect(bounds.min[0]).toBeCloseTo(2.25, 5);
    expect(bounds.max[0]).toBeCloseTo(2.75, 5);
    expect(mesh.positions[3]).toBe(1);
  });
});

describe('light stored in the vertices', () => {
  /** A ball of the given radius; `inward` turns its surface to face its own centre. */
  function ball(radius: number, inward: boolean): TriMesh {
    let mesh = icosahedron();
    for (let round = 0; round < 3; round += 1) mesh = subdivide(mesh);
    for (let v = 0; v < vertexCount(mesh); v += 1) {
      const length = radiusOf(mesh, v);
      for (let k = 0; k < 3; k += 1) {
        mesh.positions[v * 3 + k] = ((mesh.positions[v * 3 + k] ?? 0) / length) * radius;
      }
    }
    if (inward) {
      for (let f = 0; f < mesh.indices.length; f += 3) {
        const held = mesh.indices[f + 1] ?? 0;
        mesh.indices[f + 1] = mesh.indices[f + 2] ?? 0;
        mesh.indices[f + 2] = held;
      }
    }
    mesh.normals = computeNormals(mesh);
    return mesh;
  }
  const OPTIONS = {
    rays: 32,
    selfReach: 0.03,
    sceneReach: 0.09,
    enclosureReach: 0.3,
    creaseReach: 0.004,
  };
  const mean = (mesh: TriMesh, channel: 0 | 1): number => {
    let sum = 0;
    for (let v = 0; v < vertexCount(mesh); v += 1) sum += mesh.light?.[v * 2 + channel] ?? 0;
    return sum / vertexCount(mesh);
  };

  it('leaves a surface that nothing stands in front of fully lit', () => {
    const outside = ball(0.1, false);

    bakeLight([outside], OPTIONS);

    expect(mean(outside, 0)).toBeGreaterThan(0.98);
    expect(mean(outside, 1)).toBeGreaterThan(0.98);
  });

  it('darkens the inside of a closed cavity, however far away its walls are', () => {
    // The wall opposite is 0.2 m away: further than shade reaches, yet no light gets in.
    const outside = ball(0.105, false);
    const inside = ball(0.1, true);

    bakeLight([outside, inside], OPTIONS);

    expect(mean(inside, 1)).toBeLessThan(0.3);
    // Counting only the mesh itself, the far wall is too far away to matter.
    expect(mean(inside, 0)).toBeGreaterThan(0.9);
    expect(mean(outside, 1)).toBeGreaterThan(0.98);
  });

  it('does not shade the bottom of a crease of the surface itself, but still a nearby other bone', () => {
    // A sheet of 40 mm with a notch 1.5 mm deep and 3 mm wide along its middle.
    const notched = (): TriMesh => {
      const mesh = sheet(40, (x) => -Math.max(0, 0.0015 - Math.abs(x - 0.02)));
      mesh.normals = computeNormals(mesh);
      return mesh;
    };
    const bottom = 20 * 41 + 20;
    const without = notched();
    const withRule = notched();

    bakeLight([without], { ...OPTIONS, creaseReach: 0 });
    bakeLight([withRule], OPTIONS);

    // Much of what the bottom of the notch sees is its own two sides, a millimetre away.
    const shade = 1 - (without.light?.[bottom * 2] ?? 1);
    const shadeWithRule = 1 - (withRule.light?.[bottom * 2] ?? 0);
    expect(shade).toBeGreaterThan(0.15);
    expect(shadeWithRule).toBeLessThan(shade * 0.4);

    // Another mesh one millimetre above a flat sheet shades it as before.
    const ground = sheet(40, () => 0);
    ground.normals = computeNormals(ground);
    const cover = sheet(40, () => 0.001);
    cover.normals = computeNormals(cover);
    bakeLight([ground, cover], OPTIONS);
    expect(ground.light?.[bottom * 2 + 1] ?? 1).toBeLessThan(0.2);
  });

  it('keeps a hollow that is open on one side as it was', () => {
    // The inside of a bowl: the lower half of a ball, open at the top.
    const whole = ball(0.1, true);
    const keep: number[] = [];
    for (let f = 0; f < whole.indices.length; f += 3) {
      const corners = [0, 1, 2].map((k) => whole.indices[f + k] ?? 0);
      if (corners.every((v) => (whole.positions[v * 3 + 1] ?? 0) <= 0)) keep.push(...corners);
    }
    const bowl: TriMesh = { ...whole, indices: new Uint32Array(keep) };

    bakeLight([bowl], OPTIONS);

    // Its lowest point sees the whole opening.
    let lowest = 0;
    for (let v = 1; v < vertexCount(bowl); v += 1) {
      if ((bowl.positions[v * 3 + 1] ?? 0) < (bowl.positions[lowest * 3 + 1] ?? 0)) lowest = v;
    }
    expect(bowl.light?.[lowest * 2 + 1] ?? 0).toBeGreaterThan(0.8);
  });
});

describe('how far the source lies from a finished surface', () => {
  it('measures to the nearest point of the surface, not to its nearest vertex', () => {
    // A small plate one millimetre above a large one, whose vertices are 5 cm apart.
    const source = plate(0.05, 0.001);
    const surface = plate(0.2, 0);

    const distances = distancesFromSurface(source, surface);

    expect(distances).toHaveLength(vertexCount(source));
    for (const distance of distances) expect(distance).toBeCloseTo(0.001, 6);
  });

  it('leaves the mesh it measures against as it was', () => {
    const surface = ball(0.02, 2);
    const before = Array.from(surface.indices);
    distancesFromSurface(ball(0.021, 1), surface);
    expect(Array.from(surface.indices)).toEqual(before);
  });

  it('sums up several parts in millimetres and names the part that is furthest off', () => {
    const result = fidelityOf([
      // The corners of a coarse ball lie on the sphere a finer ball follows more closely.
      { key: 'ball', source: ball(0.02, 1), surface: ball(0.02, 3) },
      { key: 'plate', source: plate(0.05, 0.002), surface: plate(0.2, 0) },
    ]);

    expect(result.vertices).toBe(42 + 25);
    expect(result.furthest).toBeCloseTo(2, 3);
    expect(result.furthestIn).toBe('plate');
    // More than half of the vertices are those of the ball, which lie almost on the surface.
    expect(result.median).toBeLessThan(0.05);
    expect(result.mean).toBeGreaterThan(0.7);
    expect(result.mean).toBeLessThan(0.8);
    expect(result.within99).toBeCloseTo(2, 3);
  });
});

describe('where each mesh comes from', () => {
  it('names the BodyParts3D part of ordinary bones, digits, ribs and teeth', () => {
    expect(originOf('bone.femur.left')).toEqual({ kind: 'parts', names: ['left femur'] });
    expect(originOf('bone.thoracic-vertebra-7')).toEqual({
      kind: 'parts',
      names: ['seventh thoracic vertebra'],
    });
    expect(originOf('bone.rib-12.right')).toEqual({ kind: 'parts', names: ['right twelfth rib'] });
    expect(originOf('bone.proximal-phalanx-of-great-toe.left')).toEqual({
      kind: 'parts',
      names: ['proximal phalanx of left big toe'],
    });
    expect(originOf('tooth.mandibular-canine.right')).toEqual({
      kind: 'parts',
      names: ['right lower secondary canine tooth'],
    });
    expect(originOf('cartilage.costal-cartilage-3.left')).toEqual({
      kind: 'parts',
      names: ['left third costal cartilage'],
    });
  });

  it('takes the cartilages of the eighth to tenth ribs out of one part per side', () => {
    expect(originOf('cartilage.costal-cartilage-8.left')).toEqual({
      kind: 'region',
      of: 'left costal cartilage',
      region: 'eighth',
    });
    expect(originOf('cartilage.costal-cartilage-10.right')).toEqual({
      kind: 'region',
      of: 'right costal cartilage',
      region: 'tenth',
    });
    // The eleventh and twelfth ribs end free.
    expect(originOf('cartilage.costal-cartilage-11.left')).toBeUndefined();
  });

  it('reads the list of parts: the name of a part gives the name of its file', () => {
    const files = parsePartList(
      '"id"\ten\nFMA24474\tright femur\r\nBP24\tleft costal cartilage\n\n',
    );
    expect([...files]).toEqual([
      ['right femur', 'FMA24474'],
      ['left costal cartilage', 'BP24'],
    ]);
  });

  it('names every file a set of meshes needs once, and fails on a part the list lacks', () => {
    const files = new Map([
      ['right hip bone', 'FMA16586'],
      ['manubrium', 'FMA7486'],
      ['body of sternum', 'FMA7487'],
      ['xiphoid process', 'FMA7488'],
    ]);
    const sourceOf = (
      meshId: string,
    ): { meshId: string; origin: NonNullable<ReturnType<typeof originOf>> } => {
      const origin = originOf(meshId);
      if (!origin) throw new Error(`No origin for ${meshId}`);
      return { meshId, origin };
    };
    const needed = requiredFiles(
      ['bone.ilium.right', 'bone.ischium.right', 'bone.pubis.right', 'bone.sternum'].map(sourceOf),
      files,
    );
    expect([...needed].sort()).toEqual(['FMA16586', 'FMA7486', 'FMA7487', 'FMA7488']);
    // Stand-ins need no file.
    expect(requiredFiles([sourceOf('bone.stapes.left')], files).size).toBe(0);
    expect(() => requiredFiles([sourceOf('bone.femur.left')], files)).toThrow(/left femur/);
  });

  it('says which meshes are cut out of a larger part and which are stand-ins', () => {
    expect(originOf('bone.ilium.right')).toEqual({
      kind: 'region',
      of: 'right hip bone',
      region: 'ilium',
    });
    expect(originOf('bone.coccyx')).toEqual({ kind: 'region', of: 'sacrum', region: 'coccyx' });
    expect(originOf('bone.stapes.left')).toEqual({ kind: 'generated', shape: 'stapes' });
    expect(originOf('tooth.maxillary-third-molar.left')).toEqual({
      kind: 'copy',
      of: 'tooth.maxillary-second-molar.left',
    });
    expect(originOf('bone.unknown')).toBeUndefined();
  });

  it('knows a source for every bone, tooth and cartilage of the hierarchy', () => {
    const sources = skeletonSources();
    expect(sources.length).toBe(210 + 32 + 20);
    const standIns = sources.filter(
      (source) => source.origin.kind === 'copy' || source.origin.kind === 'generated',
    );
    expect(standIns.map((source) => source.meshId).sort()).toEqual(
      [
        ...['incus', 'malleus', 'stapes'].flatMap((bone) => [
          `bone.${bone}.left`,
          `bone.${bone}.right`,
        ]),
        ...['mandibular', 'maxillary'].flatMap((jaw) => [
          `tooth.${jaw}-third-molar.left`,
          `tooth.${jaw}-third-molar.right`,
        ]),
      ].sort(),
    );
  });
});
