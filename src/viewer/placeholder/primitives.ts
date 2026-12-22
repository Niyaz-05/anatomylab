import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Euler,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Small geometry kit for the placeholder skeleton. Every function returns an
 * indexed geometry with exactly two attributes, `position` and `normal`, so
 * that any parts can be merged into one mesh.
 */

export type P3 = readonly [number, number, number];

const vec = (p: P3): Vector3 => new Vector3(p[0], p[1], p[2]);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function withTrivialIndex(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const index = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) index[i] = i;
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** An ellipsoid. `rotation` is an XYZ Euler rotation in radians, applied about the centre. */
export function ellipsoid(
  center: P3,
  radii: P3,
  rotation: P3 = [0, 0, 0],
  detail = 10,
): BufferGeometry {
  const geometry = new SphereGeometry(1, detail + 4, detail);
  geometry.deleteAttribute('uv');
  // applyMatrix4 also transforms the normals correctly, so the shading stays smooth.
  const matrix = new Matrix4().compose(
    vec(center),
    new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2])),
    vec(radii),
  );
  geometry.applyMatrix4(matrix);
  return geometry;
}

/** A flat disc (a squashed ellipsoid) lying on a surface: `normal` is the surface normal. */
export function disc(center: Vector3, normal: Vector3, radius: number): BufferGeometry {
  const geometry = new SphereGeometry(1, 12, 6);
  geometry.deleteAttribute('uv');
  const matrix = new Matrix4().compose(
    center,
    new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
    new Vector3(radius, radius, radius * 0.22),
  );
  geometry.applyMatrix4(matrix);
  return geometry;
}

/** A ring lying in the horizontal plane, e.g. the first cervical vertebra. */
export function ring(
  center: P3,
  radius: number,
  thickness: number,
  depthScale = 1,
): BufferGeometry {
  const geometry = new TorusGeometry(radius, thickness, 8, 24);
  geometry.deleteAttribute('uv');
  geometry.applyMatrix4(
    new Matrix4().compose(
      vec(center),
      new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)),
      // The torus lies in its local XY plane; after the rotation local Y is world Z.
      new Vector3(1, depthScale, 1),
    ),
  );
  return geometry;
}

export interface TubeStation {
  readonly at: P3;
  /** One radius, or [across, along]: `across` is measured along `up x tangent`. */
  readonly r: number | readonly [number, number];
}

export interface TubeOptions {
  /** Vertices around the tube. */
  readonly radial?: number;
  /** Rings between two stations. */
  readonly perSegment?: number;
  /** Reference direction that fixes how an elliptical cross-section is turned. */
  readonly up?: P3;
  /** How far the end caps bulge, as a fraction of the end radius. */
  readonly capBulge?: number;
}

const radiiOf = (station: TubeStation): readonly [number, number] =>
  typeof station.r === 'number' ? [station.r, station.r] : station.r;

/**
 * A tube that passes through every station, with the cross-section blending
 * from one station to the next. Used for long bones, ribs and processes.
 */
export function tube(stations: readonly TubeStation[], options: TubeOptions = {}): BufferGeometry {
  if (stations.length < 2) throw new Error('A tube needs at least two stations');
  const radial = options.radial ?? 10;
  const perSegment = options.perSegment ?? 4;
  const up = vec(options.up ?? [0, 0, 1]);
  const capBulge = options.capBulge ?? 0.5;

  const curve = new CatmullRomCurve3(
    stations.map((station) => vec(station.at)),
    false,
    'centripetal',
  );
  const rings = (stations.length - 1) * perSegment + 1;
  const positions: number[] = [];
  const indices: number[] = [];
  const point = new Vector3();
  const tangent = new Vector3();
  const across = new Vector3();
  const along = new Vector3();
  const firstTangent = new Vector3();
  const lastTangent = new Vector3();
  const lastSegment = stations.length - 2;

  for (let i = 0; i < rings; i += 1) {
    const t = i / (rings - 1);
    curve.getPoint(t, point);
    curve.getTangent(t, tangent);
    if (i === 0) firstTangent.copy(tangent);
    if (i === rings - 1) lastTangent.copy(tangent);

    const position = t * (stations.length - 1);
    const segment = Math.min(Math.floor(position), lastSegment);
    const from = stations[segment];
    const to = stations[segment + 1];
    if (!from || !to) throw new Error('Tube station out of range');
    const local = position - segment;
    const blend = local * local * (3 - 2 * local);
    const [fromAcross, fromAlong] = radiiOf(from);
    const [toAcross, toAlong] = radiiOf(to);
    const radiusAcross = lerp(fromAcross, toAcross, blend);
    const radiusAlong = lerp(fromAlong, toAlong, blend);

    across.crossVectors(up, tangent);
    if (across.lengthSq() < 1e-8) across.crossVectors(new Vector3(1, 0, 0), tangent);
    across.normalize();
    along.crossVectors(tangent, across).normalize();

    for (let j = 0; j < radial; j += 1) {
      const angle = (j / radial) * Math.PI * 2;
      const a = Math.cos(angle) * radiusAcross;
      const b = Math.sin(angle) * radiusAlong;
      positions.push(
        point.x + across.x * a + along.x * b,
        point.y + across.y * a + along.y * b,
        point.z + across.z * a + along.z * b,
      );
    }
  }

  for (let i = 0; i < rings - 1; i += 1) {
    for (let j = 0; j < radial; j += 1) {
      const next = (j + 1) % radial;
      const a = i * radial + j;
      const b = i * radial + next;
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  // End caps: one centre vertex each, pushed outwards a little for a rounded end.
  const first = stations[0];
  const last = stations[stations.length - 1];
  if (!first || !last) throw new Error('Tube station out of range');
  const startBulge = Math.min(...radiiOf(first)) * capBulge;
  const endBulge = Math.min(...radiiOf(last)) * capBulge;
  const start = vec(first.at).addScaledVector(firstTangent, -startBulge);
  const end = vec(last.at).addScaledVector(lastTangent, endBulge);
  const startIndex = positions.length / 3;
  positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
  const endIndex = startIndex + 1;
  const lastRing = (rings - 1) * radial;
  for (let j = 0; j < radial; j += 1) {
    const next = (j + 1) % radial;
    indices.push(startIndex, next, j);
    indices.push(endIndex, lastRing + j, lastRing + next);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A flat plate through the given corners (a convex outline), e.g. the blade of the scapula. */
export function plate(corners: readonly P3[], thickness: number): BufferGeometry {
  if (corners.length < 3) throw new Error('A plate needs at least three corners');
  const points = corners.map(vec);
  const [p0, p1, p2] = points;
  if (!p0 || !p1 || !p2) throw new Error('A plate needs at least three corners');
  const normal = new Vector3()
    .crossVectors(new Vector3().subVectors(p1, p0), new Vector3().subVectors(p2, p0))
    .normalize();
  const front = points.map((p) => p.clone().addScaledVector(normal, thickness / 2));
  const back = points.map((p) => p.clone().addScaledVector(normal, -thickness / 2));
  const positions: number[] = [];
  const triangle = (a: Vector3, b: Vector3, c: Vector3): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  const corner = (list: readonly Vector3[], index: number): Vector3 => {
    const value = list[index % list.length];
    if (!value) throw new Error('Plate corner out of range');
    return value;
  };
  for (let i = 1; i < points.length - 1; i += 1) {
    triangle(corner(front, 0), corner(front, i), corner(front, i + 1));
    triangle(corner(back, 0), corner(back, i + 1), corner(back, i));
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = corner(front, i);
    const b = corner(front, i + 1);
    const c = corner(back, i);
    const d = corner(back, i + 1);
    triangle(a, c, b);
    triangle(b, c, d);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return withTrivialIndex(geometry);
}

/**
 * Cuts the surface of one ellipsoid into named patches. `classify` receives
 * the direction of each triangle (unit vector from the centre, before scaling)
 * and returns the name of its patch, or undefined to leave a hole.
 */
export function ellipsoidPatches(
  center: P3,
  radii: P3,
  classify: (direction: Vector3) => string | undefined,
  widthSegments = 48,
  heightSegments = 32,
): Map<string, BufferGeometry> {
  const sphere = new SphereGeometry(1, widthSegments, heightSegments).toNonIndexed();
  const unit = sphere.getAttribute('position');
  const buckets = new Map<string, { positions: number[]; normals: number[] }>();
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const centroid = new Vector3();
  const normal = new Vector3();

  for (let i = 0; i < unit.count; i += 3) {
    corners.forEach((corner, k) => corner.fromBufferAttribute(unit, i + k));
    centroid.copy(corners[0]).add(corners[1]).add(corners[2]).normalize();
    const name = classify(centroid);
    if (name === undefined) continue;
    let bucket = buckets.get(name);
    if (!bucket) {
      bucket = { positions: [], normals: [] };
      buckets.set(name, bucket);
    }
    for (const corner of corners) {
      bucket.positions.push(
        center[0] + corner.x * radii[0],
        center[1] + corner.y * radii[1],
        center[2] + corner.z * radii[2],
      );
      // Normal of an ellipsoid: the unit direction divided by the radii.
      normal.set(corner.x / radii[0], corner.y / radii[1], corner.z / radii[2]).normalize();
      bucket.normals.push(normal.x, normal.y, normal.z);
    }
  }
  sphere.dispose();

  const patches = new Map<string, BufferGeometry>();
  for (const [name, bucket] of buckets) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(bucket.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(bucket.normals), 3));
    patches.set(name, withTrivialIndex(geometry));
  }
  return patches;
}

/** Joins parts into one geometry. The parts are disposed. */
export function merge(parts: readonly BufferGeometry[]): BufferGeometry {
  const [only] = parts;
  if (parts.length === 1 && only) return only;
  const merged = mergeGeometries([...parts], false);
  for (const part of parts) part.dispose();
  return merged;
}

/** The same shape on the other side of the body: x is negated and the faces are turned round. */
export function mirrorX(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  for (const name of ['position', 'normal'] as const) {
    const attribute = geometry.getAttribute(name);
    for (let i = 0; i < attribute.count; i += 1) attribute.setX(i, -attribute.getX(i));
    attribute.needsUpdate = true;
  }
  const index = geometry.getIndex();
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
    index.needsUpdate = true;
  }
  return geometry;
}
