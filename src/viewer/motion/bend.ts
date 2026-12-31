import { Matrix4, Quaternion, Vector3 } from 'three';
import type { JointAxis, MuscleCourse, Vec3Tuple } from '../types';

/**
 * How a muscle follows a joint that turns (F-51, DR-51). The model has one
 * stiff mesh for each muscle, so its shape in every position of the joint is
 * worked out here. Ours, and a drawing: nothing of it is measured on a body.
 *
 * Three ways, because muscles pass a joint in different ways:
 *
 * - `hinge`: a muscle that runs along the limb past the joint (the biceps at
 *   the elbow). It is taken as a band along a line from its origin past the
 *   joint to its insertion. The joint moves the line; the band slides along
 *   it, gets shorter or longer, and thicker or thinner so that its volume stays.
 * - `turn`: a muscle whose end moves round the joint (the deltoid, the
 *   supinator). Every place of it turns about the axis, the more the nearer it
 *   is to the end that moves.
 * - `pull`: a broad muscle of the trunk whose end is on the limb (the latissimus,
 *   the pectoralis). Its end goes with the bone and draws the rest after it, the
 *   less the nearer that is to the trunk. Turned about the joint as a whole, it
 *   would swing out behind the back.
 */

/** Rounding of the line where it passes the joint, at most, in metres. */
const ROUNDING = 0.06;
/** Places on the line. */
const STEPS = 48;
/** Slices in which the middle of a muscle is looked for. */
const SLICES = 24;
/** How much thicker or thinner a muscle gets at most. */
const THICKEST = 1.35;
const THINNEST = 0.82;
/** What lies so near to the insertion of a muscle that is pulled goes with the bone, in metres. */
const AROUND_THE_END = 0.01;

/** One muscle, ready to be put into any position. */
export interface Bend {
  /** Writes the shape for a turn of the joint by `angle` radians from how the model stands. */
  readonly write: (angle: number, positions: Float32Array, normals: Float32Array) => void;
}

const smooth = (value: number): number => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

/** Turns about an axis that need not pass through the middle of the world. */
export function turnAbout(axis: JointAxis, angle: number, target = new Matrix4()): Matrix4 {
  const direction = new Vector3(...axis.direction).normalize();
  const point = new Vector3(...axis.point);
  target.makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(direction, angle));
  const moved = point.clone().applyMatrix4(target);
  return target.setPosition(point.sub(moved));
}

const nearest = (points: readonly number[], x: number, y: number, z: number): number => {
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length; i += 3) {
    const dx = (points[i] ?? 0) - x;
    const dy = (points[i + 1] ?? 0) - y;
    const dz = (points[i + 2] ?? 0) - z;
    least = Math.min(least, dx * dx + dy * dy + dz * dz);
  }
  return Math.sqrt(least);
};

const middleOf = (points: readonly number[]): Vector3 => {
  const sum = new Vector3();
  for (let i = 0; i < points.length; i += 3) {
    sum.x += points[i] ?? 0;
    sum.y += points[i + 1] ?? 0;
    sum.z += points[i + 2] ?? 0;
  }
  return sum.multiplyScalar(3 / Math.max(3, points.length));
};

function turnBend(
  rest: { positions: Float32Array; normals: Float32Array },
  axis: JointAxis,
  course: MuscleCourse,
): Bend {
  const count = rest.positions.length / 3;
  const share = new Float32Array(count);
  const [begin, end] = course.along;
  // Where only the tail moves, the origin may run along the bone right down to the joint (the
  // thigh). What counts there is how far down the muscle a place lies, and what reaches past the
  // insertion goes with it altogether.
  const origin = middleOf(course.still);
  const down = middleOf(course.moving).sub(origin);
  const reach = Math.max(1e-9, down.lengthSq());
  for (let v = 0; v < count; v += 1) {
    const x = rest.positions[v * 3] ?? 0;
    const y = rest.positions[v * 3 + 1] ?? 0;
    const z = rest.positions[v * 3 + 2] ?? 0;
    let along: number;
    if (begin > 0) {
      along = ((x - origin.x) * down.x + (y - origin.y) * down.y + (z - origin.z) * down.z) / reach;
    } else {
      const still = nearest(course.still, x, y, z);
      const moving = nearest(course.moving, x, y, z);
      along = still / Math.max(1e-6, still + moving);
    }
    share[v] = smooth((along - begin) / Math.max(1e-6, end - begin)) * course.share;
  }
  const direction = new Vector3(...axis.direction).normalize();
  const point = new Vector3(...axis.point);
  const turn = new Quaternion();
  const at = new Vector3();
  return {
    write(angle, positions, normals) {
      for (let v = 0; v < count; v += 1) {
        turn.setFromAxisAngle(direction, angle * (share[v] ?? 0));
        at.fromArray(rest.positions, v * 3)
          .sub(point)
          .applyQuaternion(turn)
          .add(point)
          .toArray(positions, v * 3);
        at.fromArray(rest.normals, v * 3)
          .applyQuaternion(turn)
          .toArray(normals, v * 3);
      }
    },
  };
}

function pullBend(
  rest: { positions: Float32Array; normals: Float32Array },
  axis: JointAxis,
  course: MuscleCourse,
): Bend {
  const count = rest.positions.length / 3;
  const hold = middleOf(course.moving);
  const at = new Vector3();
  let size = 0;
  for (let i = 0; i < course.moving.length; i += 3) {
    size = Math.max(size, at.fromArray(course.moving, i).distanceTo(hold));
  }
  size += AROUND_THE_END;
  const share = new Float32Array(count);
  // How much of the turn a place makes itself: what lies on the bone all of it.
  const twist = new Float32Array(count);
  /** The place near the end of the muscle whose way each vertex follows. */
  const leads = new Float32Array(count * 3);
  for (let v = 0; v < count; v += 1) {
    at.fromArray(rest.positions, v * 3);
    const still = nearest(course.still, at.x, at.y, at.z);
    const moving = nearest(course.moving, at.x, at.y, at.z);
    share[v] = smooth(still / Math.max(1e-6, still + moving)) * course.share;
    at.sub(hold);
    const away = at.length();
    twist[v] = (share[v] ?? 0) * Math.min(1, size / Math.max(1e-6, away));
    at.clampLength(0, size)
      .add(hold)
      .toArray(leads, v * 3);
  }
  const direction = new Vector3(...axis.direction).normalize();
  const turn = new Quaternion();
  const matrix = new Matrix4();
  const lead = new Vector3();
  return {
    write(angle, positions, normals) {
      turnAbout(axis, angle, matrix);
      for (let v = 0; v < count; v += 1) {
        lead.fromArray(leads, v * 3);
        at.copy(lead).applyMatrix4(matrix).sub(lead);
        lead
          .fromArray(rest.positions, v * 3)
          .addScaledVector(at, share[v] ?? 0)
          .toArray(positions, v * 3);
        turn.setFromAxisAngle(direction, angle * (twist[v] ?? 0));
        at.fromArray(rest.normals, v * 3)
          .applyQuaternion(turn)
          .toArray(normals, v * 3);
      }
    },
  };
}

/** Places at equal steps along a line, with the way the line runs there. */
interface Line {
  readonly points: Vector3[];
  readonly length: number;
}

/** From `a` past `via` to `b`, rounded where it passes. */
function lineOf(a: Vector3, via: Vector3, b: Vector3): Line {
  const cut = Math.min(ROUNDING, 0.6 * a.distanceTo(via), 0.6 * b.distanceTo(via));
  const enter = via.clone().add(a.clone().sub(via).setLength(cut));
  const leave = via.clone().add(b.clone().sub(via).setLength(cut));
  const dense: Vector3[] = [a.clone()];
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    dense.push(
      enter
        .clone()
        .multiplyScalar((1 - t) * (1 - t))
        .addScaledVector(via, 2 * t * (1 - t))
        .addScaledVector(leave, t * t),
    );
  }
  dense.push(b.clone());
  const lengths = [0];
  for (let i = 1; i < dense.length; i += 1) {
    lengths.push((lengths[i - 1] ?? 0) + (dense[i]?.distanceTo(dense[i - 1] ?? a) ?? 0));
  }
  const length = lengths.at(-1) ?? 0;
  const points: Vector3[] = [];
  let segment = 1;
  for (let i = 0; i <= STEPS; i += 1) {
    const wanted = (length * i) / STEPS;
    while (segment < dense.length - 1 && (lengths[segment] ?? 0) < wanted) segment += 1;
    const from = lengths[segment - 1] ?? 0;
    const to = lengths[segment] ?? 0;
    const t = to > from ? (wanted - from) / (to - from) : 0;
    points.push((dense[segment - 1] ?? a).clone().lerp(dense[segment] ?? b, Math.min(1, t)));
  }
  return { points, length };
}

/**
 * How things lie at each place of a line: along it, across it and to the side.
 * The side is taken from the axis of the joint, which does not move, so the
 * muscle does not roll over when the line bends.
 */
function framesOf(line: Line, direction: Vector3): Quaternion[] {
  const matrix = new Matrix4();
  return line.points.map((_, i) => {
    const before = line.points[Math.max(0, i - 1)] ?? new Vector3();
    const after = line.points[Math.min(line.points.length - 1, i + 1)] ?? new Vector3();
    const along = after.clone().sub(before).normalize();
    const side = direction.clone().addScaledVector(along, -direction.dot(along)).normalize();
    matrix.makeBasis(along, side, new Vector3().crossVectors(along, side));
    return new Quaternion().setFromRotationMatrix(matrix);
  });
}

/** Where the line of a muscle passes the joint: the middle of the slice that lies nearest to its axis. */
function passageOf(positions: Float32Array, from: Vector3, to: Vector3, axis: JointAxis): Vector3 {
  const along = to.clone().sub(from);
  const reach = along.lengthSq();
  const sums = Array.from({ length: SLICES }, () => ({ sum: new Vector3(), count: 0 }));
  const at = new Vector3();
  for (let v = 0; v < positions.length; v += 3) {
    at.fromArray(positions, v);
    const t = at.clone().sub(from).dot(along) / reach;
    const slice = sums[Math.floor(t * SLICES)];
    if (!slice) continue;
    slice.sum.add(at);
    slice.count += 1;
  }
  const direction = new Vector3(...axis.direction).normalize();
  const point = new Vector3(...axis.point);
  let best = from.clone().lerp(to, 0.5);
  let least = Number.POSITIVE_INFINITY;
  sums.forEach(({ sum, count }, i) => {
    if (count === 0 || i === 0 || i === SLICES - 1) return;
    const middle = sum.divideScalar(count);
    const away = middle.clone().sub(point);
    away.addScaledVector(direction, -away.dot(direction));
    if (away.length() < least) {
      least = away.length();
      best = middle;
    }
  });
  return best;
}

function hingeBend(
  rest: { positions: Float32Array; normals: Float32Array },
  axis: JointAxis,
  course: MuscleCourse,
): Bend {
  const count = rest.positions.length / 3;
  const from = middleOf(course.still);
  const to = middleOf(course.moving);
  const via = passageOf(rest.positions, from, to, axis);
  const direction = new Vector3(...axis.direction).normalize();
  const line = lineOf(from, via, to);
  const frames = framesOf(line, direction).map((frame) => frame.invert());

  // Every vertex: how far along the line, and where it lies beside it.
  const along = new Float32Array(count);
  const beside = new Float32Array(count * 3);
  const straight = new Float32Array(count * 3);
  const at = new Vector3();
  const place = new Vector3();
  const frame = new Quaternion();
  const other = new Quaternion();
  const read = (points: readonly Vector3[], turns: readonly Quaternion[], step: number): void => {
    const low = Math.min(STEPS - 1, Math.floor(step));
    const t = step - low;
    place.copy(points[low] ?? from).lerp(points[low + 1] ?? to, t);
    frame.copy(turns[low] ?? other).slerp(turns[low + 1] ?? other, t);
  };
  const section = new Vector3();
  for (let v = 0; v < count; v += 1) {
    at.fromArray(rest.positions, v * 3);
    let best = 0;
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < STEPS; i += 1) {
      const a = line.points[i] ?? from;
      const b = line.points[i + 1] ?? to;
      section.subVectors(b, a);
      const t = Math.max(
        0,
        Math.min(1, place.subVectors(at, a).dot(section) / Math.max(1e-12, section.lengthSq())),
      );
      const away = place.copy(a).addScaledVector(section, t).distanceToSquared(at);
      if (away < least) {
        least = away;
        best = i + t;
      }
    }
    along[v] = best;
    read(line.points, frames, best);
    at.sub(place)
      .applyQuaternion(frame)
      .toArray(beside, v * 3);
    at.fromArray(rest.normals, v * 3)
      .applyQuaternion(frame)
      .toArray(straight, v * 3);
  }

  return {
    write(angle, positions, normals) {
      const turned = angle * course.share;
      const movedVia = via.clone().applyMatrix4(turnAbout(axis, turned / 2));
      const movedTo = to.clone().applyMatrix4(turnAbout(axis, turned));
      const now = lineOf(from, movedVia, movedTo);
      const turns = framesOf(now, direction);
      const swell = Math.max(
        THINNEST,
        Math.min(THICKEST, Math.sqrt(line.length / Math.max(1e-6, now.length))),
      );
      for (let v = 0; v < count; v += 1) {
        const step = along[v] ?? 0;
        read(now.points, turns, step);
        // The belly swells; the ends stay as broad as the places they lie on.
        const wide = 1 + (swell - 1) * Math.sin((Math.PI * step) / STEPS);
        at.fromArray(beside, v * 3);
        at.y *= wide;
        at.z *= wide;
        at.applyQuaternion(frame)
          .add(place)
          .toArray(positions, v * 3);
        at.fromArray(straight, v * 3)
          .applyQuaternion(frame)
          .toArray(normals, v * 3);
      }
    },
  };
}

export function bendOf(
  rest: { positions: Float32Array; normals: Float32Array },
  axis: JointAxis,
  course: MuscleCourse,
): Bend {
  if (course.passes === 'hinge') return hingeBend(rest, axis, course);
  return course.passes === 'pull' ? pullBend(rest, axis, course) : turnBend(rest, axis, course);
}

/** Where a point fixed to a part that turns goes to. */
export const movedPoint = (point: Vec3Tuple, axis: JointAxis, angle: number): Vec3Tuple =>
  new Vector3(...point).applyMatrix4(turnAbout(axis, angle)).toArray();
