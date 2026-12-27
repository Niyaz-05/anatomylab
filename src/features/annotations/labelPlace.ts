import type { LabelSide } from '@/stores/annotations';
import type { CameraPose } from '@/stores/camera';

/**
 * Where the card of a label stands (F-34, D-73). Read from the reference
 * (ADD-90): beside the point that was clicked, about 110 pixels to its left
 * or 150 to its right, and about 130 above it; for a point near the top, at
 * the top of the view. A short level piece of line leaves the card, then the
 * line runs straight to the point.
 */
export const CARD_WIDTH = 176;
/** A card with one line of name and one of Latin. A longer name makes it taller; the line leaves it here. */
export const CARD_LINE = 18;
const GAP: Readonly<Record<LabelSide, number>> = { left: 110, right: 150 };
const RISE = 130;
const STUB = 14;
/** The card and the button on its corner stay clear of the edges of the view, and at its top of the banner. */
const EDGE = 12;

export interface LabelPlace {
  /** The top left corner of the card, in CSS pixels from the top left corner of the view. */
  readonly x: number;
  readonly y: number;
  /** The line: the edge of the card, the end of the level piece, the point. */
  readonly line: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
}

export function placeLabel(
  point: { readonly x: number; readonly y: number },
  side: LabelSide,
  view: { readonly free: number; readonly height: number },
  top: number,
): LabelPlace {
  const wanted = side === 'left' ? point.x - GAP.left - CARD_WIDTH : point.x + GAP.right;
  const x = Math.max(EDGE, Math.min(view.free - CARD_WIDTH - EDGE, wanted));
  const y = Math.max(top, Math.min(view.height - 2 * CARD_LINE - EDGE, point.y - RISE));
  // In a narrow window the card may have been pushed over its point: the line
  // then leaves the side that looks at the point.
  const leavesRight =
    side === 'left' ? x + CARD_WIDTH <= point.x || x >= point.x : x >= point.x ? false : true;
  const edge = leavesRight ? x + CARD_WIDTH : x;
  const middle = y + CARD_LINE;
  return {
    x,
    y,
    line: [
      [edge, middle],
      [edge + (leavesRight ? STUB : -STUB), middle],
      [point.x, point.y],
    ],
  };
}

/** Whether the view stands where it stood when a label was made: to less than what can be seen. */
export function isSameView(a: CameraPose, b: CameraPose): boolean {
  const reach = Math.hypot(
    a.position[0] - a.target[0],
    a.position[1] - a.target[1],
    a.position[2] - a.target[2],
  );
  const close = (p: CameraPose['position'], q: CameraPose['position']): boolean =>
    Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < reach * 0.002;
  return close(a.position, b.position) && close(a.target, b.target);
}
