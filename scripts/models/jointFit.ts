import { Matrix3, Vector3 } from 'three';
import type { TriMesh } from './mesh';

/**
 * Finds where a joint turns from the shape of its surfaces. A surface that
 * slides on another round an axis is a surface of revolution about it, and
 * every line that stands upright on such a surface meets the axis. The axis is
 * the line that most of them come nearest to.
 */

export interface AxisLine {
  readonly point: Vector3;
  readonly direction: Vector3;
}

/** The normals of a mesh at its vertices, weighted by the size of the triangles. */
function normalsOf(mesh: TriMesh): Vector3[] {
  const at = (v: number): Vector3 => new Vector3().fromArray(mesh.positions, v * 3);
  const normals = Array.from({ length: mesh.positions.length / 3 }, () => new Vector3());
  for (let f = 0; f < mesh.indices.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => mesh.indices[f + k] ?? 0) as [number, number, number];
    const face = at(b)
      .sub(at(a))
      .cross(at(c).sub(at(a)));
    for (const v of [a, b, c]) normals[v]?.add(face);
  }
  return normals.map((normal) => normal.normalize());
}

/** The eigenvector of a symmetric matrix that belongs to its smallest eigenvalue. */
function smallestOf(matrix: Matrix3): Vector3 {
  // A little is added so that the matrix can be inverted even when the fit is perfect.
  const [a = 0, , , , e = 0, , , , i = 0] = matrix.elements;
  const lift = Math.max(1e-18, (a + e + i) * 1e-9);
  const inverse = matrix.clone();
  inverse.elements[0] += lift;
  inverse.elements[4] += lift;
  inverse.elements[8] += lift;
  inverse.invert();
  let best = new Vector3(1, 0.3, 0.2).normalize();
  for (let step = 0; step < 200; step += 1) best = best.applyMatrix3(inverse).normalize();
  return best;
}

const outer = (sum: Matrix3, u: Vector3, v: Vector3): void => {
  const [ux, uy, uz] = u.toArray();
  const [vx, vy, vz] = v.toArray();
  const add = [
    ux * vx, uy * vx, uz * vx,
    ux * vy, uy * vy, uz * vy,
    ux * vz, uy * vz, uz * vz,
  ]; // prettier-ignore
  add.forEach((value, i) => {
    sum.elements[i] = (sum.elements[i] ?? 0) + value;
  });
};

const zero = (): Matrix3 => new Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0);

/** The axis of the surfaces. */
export function axisOf(meshes: readonly TriMesh[]): AxisLine {
  const samples = meshes.flatMap((mesh) =>
    normalsOf(mesh).flatMap((normal, v) => {
      const position = new Vector3().fromArray(mesh.positions, v * 3);
      return [{ position, normal }];
    }),
  );
  const middle = new Vector3();
  for (const { position } of samples) middle.add(position);
  middle.divideScalar(Math.max(1, samples.length));
  // A line that meets the axis (c, m) has n·m + (p × n)·c = 0.
  const nn = zero();
  const nq = zero();
  const qq = zero();
  for (const { position, normal } of samples) {
    const moment = position.clone().sub(middle).cross(normal);
    outer(nn, normal, normal);
    outer(nq, normal, moment);
    outer(qq, moment, moment);
  }
  const back = nn.clone().invert().multiply(nq);
  const left = nq.clone().transpose().multiply(back);
  const rest = qq.clone();
  left.elements.forEach((value, i) => {
    rest.elements[i] = (rest.elements[i] ?? 0) - value;
  });
  const direction = smallestOf(rest);
  const moment = direction.clone().applyMatrix3(back).negate();
  // The place of the axis nearest to the middle of the surfaces.
  const point = direction.clone().cross(moment).divideScalar(direction.lengthSq()).add(middle);
  return { point, direction };
}

/**
 * The middle of the ball that the surfaces are a part of. `use` picks the
 * places that count, by the way the surface looks there.
 */
export function ballOf(
  meshes: readonly TriMesh[],
  use: (normal: Vector3) => boolean = () => true,
): { centre: Vector3; radius: number } {
  const points = meshes.flatMap((mesh) =>
    normalsOf(mesh).flatMap((normal, v) =>
      use(normal) ? [new Vector3().fromArray(mesh.positions, v * 3)] : [],
    ),
  );
  const middle = new Vector3();
  for (const point of points) middle.add(point);
  middle.divideScalar(points.length);
  const square = points.reduce((sum, point) => sum + point.distanceToSquared(middle), 0);
  const mean = square / points.length;
  const matrix = zero();
  const side = new Vector3();
  for (const point of points) {
    const away = point.clone().sub(middle);
    outer(matrix, away, away);
    side.addScaledVector(away, (away.lengthSq() - mean) / 2);
  }
  const centre = side.applyMatrix3(matrix.invert()).add(middle);
  const radius = points.reduce((sum, point) => sum + point.distanceTo(centre), 0) / points.length;
  return { centre, radius };
}
