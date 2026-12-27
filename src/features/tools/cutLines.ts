import type { CutReach } from '@/stores/tools';
import type { CutPiece } from '@/stores/visibility';
import { type PicturePoint, simplified, type ViewerHandle } from '@/viewer';

/** What the Cut tool works out from the lines drawn on the view (F-35, D-74). */

export interface CutLine {
  readonly from: PicturePoint;
  readonly to: PicturePoint;
}

/** A line shorter than this, in CSS pixels, was a click. */
export const LEAST_LINE = 12;

export const lengthOf = ({ from, to }: CutLine): number => Math.hypot(to.x - from.x, to.y - from.y);

const middleOf = ({ from, to }: CutLine): PicturePoint => ({
  x: (from.x + to.x) / 2,
  y: (from.y + to.y) / 2,
});

/** How far apart the places along a line are at which the view is asked what is there. */
const STEP = 4;

/**
 * The one structure a line cuts: the last one it crossed (ADD-87). Followed
 * back from the end of the line, it is the first that is met; a structure
 * behind others counts only when nothing in front was crossed.
 */
export function lastCrossed(
  handle: ViewerHandle,
  line: CutLine,
  crossed: readonly string[],
): string | undefined {
  const among = new Set(crossed);
  const steps = Math.max(1, Math.ceil(lengthOf(line) / STEP));
  for (let i = steps; i >= 0; i -= 1) {
    const t = i / steps;
    const meshId = handle.surfaceAt({
      x: line.from.x + (line.to.x - line.from.x) * t,
      y: line.from.y + (line.to.y - line.from.y) * t,
    })?.hostMeshId;
    if (meshId !== undefined && among.has(meshId)) return meshId;
  }
  return crossed.at(-1);
}

/** The meshes a line cuts: everything it crosses, or the last one. */
export function meshesOfLine(handle: ViewerHandle, line: CutLine, reach: CutReach): string[] {
  const crossed = handle.crossedBy(line.from, line.to);
  if (reach === 'all') return crossed;
  const last = lastCrossed(handle, line, crossed);
  return last === undefined ? [] : [last];
}

/** What a line takes away on the side of a place. */
export function sideOfLine(
  handle: ViewerHandle,
  { from, to }: CutLine,
  toward: PicturePoint,
): CutPiece | null {
  const plane = handle.planeOf(from, to, toward);
  return plane ? { type: 'planes', planes: [plane] } : null;
}

/** What lies between two lines. */
export function betweenLines(
  handle: ViewerHandle,
  first: CutLine,
  second: CutLine,
): CutPiece | null {
  const a = handle.planeOf(first.from, first.to, middleOf(second));
  const b = handle.planeOf(second.from, second.to, middleOf(first));
  return a && b ? { type: 'planes', planes: [a, b] } : null;
}

/** The four corners between two lines, in order round it whichever way each line was drawn. */
export function patchBetween(first: CutLine, second: CutLine): PicturePoint[] {
  const across = (a: PicturePoint, b: PicturePoint): number => Math.hypot(a.x - b.x, a.y - b.y);
  const straight = across(first.to, second.to) + across(first.from, second.from);
  const crossed = across(first.to, second.from) + across(first.from, second.to);
  return straight <= crossed
    ? [first.from, first.to, second.to, second.from]
    : [first.from, first.to, second.from, second.to];
}

/** The outline of a loop without the places that add nothing to it. Null when it encloses nothing. */
export function outlineOf(drawn: readonly PicturePoint[]): PicturePoint[] | null {
  const outline = simplified(
    drawn.map(({ x, y }) => [x, y] as const),
    1,
  ).map(([x, y]) => ({ x, y }));
  if (outline.length < 3) return null;
  let doubleArea = 0;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length] ?? a;
    doubleArea += a.x * b.y - b.x * a.y;
  });
  return Math.abs(doubleArea) / 2 < LEAST_LINE * LEAST_LINE ? null : outline;
}

/** The meshes a loop cuts: everything under it, or what is front-most in it (our design for the single sheet). */
export function meshesOfLoop(
  handle: ViewerHandle,
  outline: readonly PicturePoint[],
  reach: CutReach,
): string[] {
  const under = handle.under(outline);
  if (reach === 'all' || under.length < 2) return under;
  const among = new Set(under);
  const middle = {
    x: outline.reduce((sum, at) => sum + at.x, 0) / outline.length,
    y: outline.reduce((sum, at) => sum + at.y, 0) / outline.length,
  };
  // From the middle of the loop outwards to its corners.
  for (const share of [0, 0.3, 0.6, 0.9]) {
    for (const corner of share === 0 ? [middle] : outline) {
      const meshId = handle.surfaceAt({
        x: middle.x + (corner.x - middle.x) * share,
        y: middle.y + (corner.y - middle.y) * share,
      })?.hostMeshId;
      if (meshId !== undefined && among.has(meshId)) return [meshId];
    }
  }
  return under.slice(0, 1);
}

/** How far the two buttons stand from the line. */
const ASIDE = 30;

/** A button with scissors: where it stands, and a place on the side of the line it takes away. */
export interface ScissorPlace {
  readonly at: PicturePoint;
  readonly toward: PicturePoint;
}

/**
 * Where the two buttons with the scissors stand: at the end of the line, one
 * on each side of it (ADD-87), inside the part of the view that is free.
 */
export function scissorPlaces(
  line: CutLine,
  free: {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
  },
): [ScissorPlace, ScissorPlace] {
  const length = lengthOf(line) || 1;
  const across = { x: -(line.to.y - line.from.y) / length, y: (line.to.x - line.from.x) / length };
  // Pushed back as a pair, so that they stay apart. The side each stands for
  // is asked of the line itself: a button that was pushed may lie across it.
  const end = {
    x: Math.min(free.right - ASIDE - 24, Math.max(free.left + ASIDE + 24, line.to.x)),
    y: Math.min(free.bottom - ASIDE - 24, Math.max(free.top + ASIDE + 24, line.to.y)),
  };
  const beside = (from: PicturePoint, by: number): PicturePoint => ({
    x: from.x + across.x * by,
    y: from.y + across.y * by,
  });
  return [
    { at: beside(end, ASIDE), toward: beside(line.to, ASIDE) },
    { at: beside(end, -ASIDE), toward: beside(line.to, -ASIDE) },
  ];
}
