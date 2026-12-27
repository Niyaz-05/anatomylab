/**
 * A cut through the model at one height (F-21). The reference cuts its 3D
 * model open and shows the cut flat (ADD-82); so does this. Here the cut is
 * worked out with numbers instead of by the graphics chip: every triangle
 * that crosses the level gives a short line, the lines of one mesh enclose
 * its cut, and the enclosed area is filled row by row. Nothing has to be
 * joined into loops for that, so a mesh with a small flaw still gives a
 * picture.
 *
 * This file knows nothing of a page or of three.js: it works on plain numbers.
 */

/** The lines in which one mesh crosses a level: x and z of both ends, in metres. */
export interface SectionOutline {
  readonly meshId: string;
  /** x1, z1, x2, z2 for every line. */
  readonly segments: Float32Array;
}

/**
 * The lines in which the triangles of a mesh cross the plane y = `level`.
 * `positions` holds x, y, z of every vertex; `index` three vertices for every
 * triangle, or null when the vertices are already in that order.
 *
 * Every line runs the same way round: from the place where the border of its
 * triangle comes up through the level to the place where it goes down. So the
 * outside of the mesh is always on the same side of a line, and pieces of one
 * mesh that overlap can be told from a hollow in it (see `fillOutline`).
 */
export function cutAtLevel(
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  level: number,
): Float32Array {
  const corners = index ? index.length : positions.length / 3;
  const out: number[] = [];
  /** Where the side from a corner below the level to one above it crosses the level. */
  const crossing = (below: number, above: number): readonly [number, number] => {
    // Always worked out from below to above: two triangles that share a side
    // then get the very same numbers for it, and their lines meet exactly.
    const low = (positions[below + 1] ?? 0) - level;
    const high = (positions[above + 1] ?? 0) - level;
    const t = high === low ? 0 : low / (low - high);
    const x = positions[below] ?? 0;
    const z = positions[below + 2] ?? 0;
    return [x + t * ((positions[above] ?? 0) - x), z + t * ((positions[above + 2] ?? 0) - z)];
  };
  // A corner exactly on the level counts as just above it, so that every
  // triangle is either crossed in two places or not at all.
  const isAbove = (corner: number): boolean => (positions[corner + 1] ?? 0) - level >= 0;
  for (let corner = 0; corner + 2 < corners; corner += 3) {
    const a = (index ? (index[corner] ?? 0) : corner) * 3;
    const b = (index ? (index[corner + 1] ?? 0) : corner + 1) * 3;
    const c = (index ? (index[corner + 2] ?? 0) : corner + 2) * 3;
    const upA = isAbove(a);
    const upB = isAbove(b);
    const upC = isAbove(c);
    if (upA === upB && upB === upC) continue;
    // One corner is alone on its side of the level. Going round the triangle,
    // the border passes the level just before it and just after it.
    const [before, alone, after, up] =
      upB === upC ? [c, a, b, upA] : upA === upC ? [a, b, c, upB] : [b, c, a, upC];
    const rise = up ? crossing(before, alone) : crossing(alone, after);
    const fall = up ? crossing(after, alone) : crossing(alone, before);
    out.push(rise[0], rise[1], fall[0], fall[1]);
  }
  return Float32Array.from(out);
}

/**
 * Closes the outline of a mesh that is open where it is cut: a rib cartilage
 * ends in an open mouth at the breastbone. Where a line begins at a place no
 * other line ends at, the outline has a loose end; every loose end is joined
 * to the nearest loose beginning by a straight line.
 */
export function closeOutline(segments: Float32Array): Float32Array {
  const balance = new Map<string, { x: number; z: number; count: number }>();
  const note = (x: number, z: number, by: number): void => {
    const key = `${x},${z}`;
    const place = balance.get(key);
    if (place) place.count += by;
    else balance.set(key, { x, z, count: by });
  };
  for (let i = 0; i + 3 < segments.length; i += 4) {
    note(segments[i] ?? 0, segments[i + 1] ?? 0, 1);
    note(segments[i + 2] ?? 0, segments[i + 3] ?? 0, -1);
  }
  const beginnings: { x: number; z: number }[] = [];
  const ends: { x: number; z: number }[] = [];
  for (const { x, z, count } of balance.values()) {
    for (let i = 0; i < count; i += 1) beginnings.push({ x, z });
    for (let i = 0; i > count; i -= 1) ends.push({ x, z });
  }
  if (ends.length === 0 || beginnings.length === 0) return segments;
  const joints: number[] = [];
  for (const end of ends) {
    let nearest = -1;
    let least = Infinity;
    beginnings.forEach((beginning, i) => {
      const distance = Math.hypot(beginning.x - end.x, beginning.z - end.z);
      if (distance < least) {
        least = distance;
        nearest = i;
      }
    });
    const [beginning] = nearest < 0 ? [] : beginnings.splice(nearest, 1);
    if (beginning) joints.push(end.x, end.z, beginning.x, beginning.z);
  }
  return Float32Array.from([...segments, ...joints]);
}

/** The box round some lines of a cut: least and greatest x and z. Null for no lines. */
export interface SectionBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function boxOfSegments(segments: Float32Array): SectionBox | null {
  if (segments.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i + 1 < segments.length; i += 2) {
    const x = segments[i] ?? 0;
    const z = segments[i + 1] ?? 0;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

const gapBetween = (a: SectionBox, b: SectionBox): number =>
  Math.hypot(
    Math.max(0, a.minX - b.maxX, b.minX - a.maxX),
    Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ),
  );

/**
 * The part of the body a cut belongs to: beginning with the given meshes,
 * every mesh whose cut lies within `gap` metres of one already taken. A cut
 * through the shin takes the two bones of that leg and leaves the other leg
 * out; a cut through the head takes the whole ring of the skull.
 */
export function linkedOutlines(
  outlines: readonly SectionOutline[],
  from: ReadonlySet<string>,
  gap: number,
): SectionOutline[] {
  const boxes = outlines.map((outline) => boxOfSegments(outline.segments));
  const taken = outlines.map((outline) => from.has(outline.meshId));
  let grew = true;
  while (grew) {
    grew = false;
    for (let i = 0; i < outlines.length; i += 1) {
      const box = boxes[i];
      if (taken[i] || !box) continue;
      for (let j = 0; j < outlines.length; j += 1) {
        const other = boxes[j];
        if (taken[j] && other && gapBetween(box, other) <= gap) {
          taken[i] = true;
          grew = true;
          break;
        }
      }
    }
  }
  return outlines.filter((_, i) => taken[i] && boxes[i] !== null);
}

/** Where a cut is drawn: which part of the plane the picture shows, and how large. */
export interface SectionFrame {
  /** The x at the left edge of the picture and the z at its top edge, in metres. */
  readonly left: number;
  readonly top: number;
  /** Pixels for one metre. */
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The frame that shows `box` in a picture of the given size, with a margin
 * (a share of the picture) round it. The cut is seen from below with the front
 * of the body at the top, as a scan is read (ADD-82): x runs to the right of
 * the picture, which is the body's left, and z runs up.
 */
export function frameFor(
  box: SectionBox,
  width: number,
  height: number,
  margin = 0.08,
): SectionFrame {
  const spanX = Math.max(box.maxX - box.minX, 1e-6);
  const spanZ = Math.max(box.maxZ - box.minZ, 1e-6);
  const scale = Math.min((width * (1 - 2 * margin)) / spanX, (height * (1 - 2 * margin)) / spanZ);
  return {
    left: (box.minX + box.maxX) / 2 - width / 2 / scale,
    top: (box.minZ + box.maxZ) / 2 + height / 2 / scale,
    scale,
    width,
    height,
  };
}

/** What the lines of one mesh enclose, as a mask for the part of the picture it takes up. */
export interface FilledOutline {
  /** The place of the mask in the picture, in pixels. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** 1 for every pixel inside, row by row. */
  readonly mask: Uint8Array;
}

/**
 * Fills what the lines of one mesh enclose. Along a row every line that is
 * crossed counts one up or one down, by the way it runs, and the row is inside
 * where the count is not zero. So pieces of one mesh that overlap (the parts of
 * the breastbone do) are filled as one, and a hollow, whose outline runs the
 * other way round, stays empty. Null when nothing of it lies in the picture.
 */
export function fillOutline(segments: Float32Array, frame: SectionFrame): FilledOutline | null {
  const box = boxOfSegments(segments);
  if (!box) return null;
  const { scale } = frame;
  // Only the part of the picture round the outline is worked on.
  const x = Math.max(0, Math.floor((box.minX - frame.left) * scale));
  const y = Math.max(0, Math.floor((frame.top - box.maxZ) * scale));
  const width = Math.min(frame.width, Math.ceil((box.maxX - frame.left) * scale)) - x;
  const height = Math.min(frame.height, Math.ceil((frame.top - box.minZ) * scale)) - y;
  if (width <= 0 || height <= 0) return null;
  const left = frame.left + x / scale;
  const top = frame.top - y / scale;
  const mask = new Uint8Array(width * height);
  const rows: { x: number; way: 1 | -1 }[][] = Array.from({ length: height }, () => []);
  for (let i = 0; i + 3 < segments.length; i += 4) {
    const x1 = ((segments[i] ?? 0) - left) * scale;
    const y1 = (top - (segments[i + 1] ?? 0)) * scale;
    const x2 = ((segments[i + 2] ?? 0) - left) * scale;
    const y2 = (top - (segments[i + 3] ?? 0)) * scale;
    if (y1 === y2) continue;
    const low = Math.min(y1, y2);
    const high = Math.max(y1, y2);
    // The rows whose middle lies between the two ends: the upper end counts, the lower one does not.
    const first = Math.max(0, Math.ceil(low - 0.5));
    const last = Math.min(height - 1, Math.ceil(high - 0.5) - 1);
    for (let row = first; row <= last; row += 1) {
      const t = (row + 0.5 - y1) / (y2 - y1);
      rows[row]?.push({ x: x1 + t * (x2 - x1), way: y2 > y1 ? 1 : -1 });
    }
  }
  for (let row = 0; row < height; row += 1) {
    const crossings = rows[row];
    if (!crossings || crossings.length < 2) continue;
    crossings.sort((a, b) => a.x - b.x);
    let count = 0;
    for (let k = 0; k + 1 < crossings.length; k += 1) {
      count += crossings[k]?.way ?? 0;
      if (count === 0) continue;
      const from = Math.max(0, Math.ceil((crossings[k]?.x ?? 0) - 0.5));
      const to = Math.min(width - 1, Math.ceil((crossings[k + 1]?.x ?? 0) - 0.5) - 1);
      for (let at = from; at <= to; at += 1) mask[row * width + at] = 1;
    }
  }
  return { x, y, width, height, mask };
}

/**
 * The lines of an outline that have something filled on one side only: the
 * rim of the cut. Lines inside a filled area, where pieces of one mesh overlap,
 * are left out.
 */
export function rimOf(
  segments: Float32Array,
  filled: FilledOutline,
  frame: SectionFrame,
): Float32Array {
  const rim: number[] = [];
  const isFilled = (x: number, z: number): boolean => {
    const column = Math.floor((x - frame.left) * frame.scale) - filled.x;
    const row = Math.floor((frame.top - z) * frame.scale) - filled.y;
    if (column < 0 || row < 0 || column >= filled.width || row >= filled.height) return false;
    return filled.mask[row * filled.width + column] === 1;
  };
  /** How far beside a line to look: a little more than a pixel. */
  const step = 1.5 / frame.scale;
  for (let i = 0; i + 3 < segments.length; i += 4) {
    const x1 = segments[i] ?? 0;
    const z1 = segments[i + 1] ?? 0;
    const x2 = segments[i + 2] ?? 0;
    const z2 = segments[i + 3] ?? 0;
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (length === 0) continue;
    const acrossX = (-(z2 - z1) / length) * step;
    const acrossZ = ((x2 - x1) / length) * step;
    const x = (x1 + x2) / 2;
    const z = (z1 + z2) / 2;
    if (isFilled(x + acrossX, z + acrossZ) && isFilled(x - acrossX, z - acrossZ)) continue;
    rim.push(x1, z1, x2, z2);
  }
  return Float32Array.from(rim);
}

/**
 * The heights of the slices of a structure, from the top down: `count` levels
 * spread evenly over its height, none at its very ends.
 */
export function sliceLevels(minY: number, maxY: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => maxY - ((i + 0.5) / count) * (maxY - minY));
}
