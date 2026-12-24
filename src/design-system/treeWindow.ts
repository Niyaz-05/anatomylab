/**
 * Drawing a long list of rows only around the part that is in view.
 *
 * A row has no fixed height (a long name runs on to a second line), so the
 * place of a row is worked out from the heights measured so far and a guess
 * for the others. Nothing here touches the page: the tree measures and
 * scrolls, this file keeps the numbers.
 */

/** Lists up to this many rows are drawn whole; a longer one only around the part in view. */
export const WINDOW_FROM_ROWS = 100;
/** How far above and below the part in view rows are kept drawn, in pixels. */
export const WINDOW_MARGIN = 720;
/** The part in view is followed in steps of this many pixels, not pixel by pixel. */
export const WINDOW_STEP = 240;
/** The height taken for a row before any row has been measured: one line of text. */
export const DEFAULT_ROW_HEIGHT = 36;

/** Rows `start` up to, not including, `end`. */
export interface RowRange {
  start: number;
  end: number;
}

/** One piece of what is drawn: a row, or the room of the rows that are left out. */
export type TreeSegment =
  { kind: 'row'; index: number } | { kind: 'gap'; from: number; height: number };

/** What the tree knows about its own layout at one moment. Never changed, only replaced. */
export interface WindowSnapshot {
  /** Where the part in view begins, in pixels from the top of the list. */
  top: number;
  /** Height of the part in view. */
  height: number;
  /** Measured heights by row id. */
  heights: ReadonlyMap<string, number>;
  /** The height taken for a row that has not been measured. */
  rowHeight: number;
}

/**
 * Where each row begins. One entry more than there are rows: the last one is
 * the height of the whole list.
 */
export function rowOffsets(
  ids: readonly string[],
  heights: ReadonlyMap<string, number>,
  rowHeight: number,
): number[] {
  const offsets = new Array<number>(ids.length + 1);
  let top = 0;
  ids.forEach((id, index) => {
    offsets[index] = top;
    top += heights.get(id) ?? rowHeight;
  });
  offsets[ids.length] = top;
  return offsets;
}

/** The first index from `low` on whose offset is not below `value`. */
function firstAtOrAfter(offsets: readonly number[], value: number, low: number): number {
  let from = low;
  let to = offsets.length - 1;
  while (from < to) {
    const middle = (from + to) >> 1;
    if ((offsets[middle] ?? 0) < value) from = middle + 1;
    else to = middle;
  }
  return from;
}

/**
 * The rows that lie in the part in view or within `margin` of it. A position
 * past the end of the list (the list has just become shorter) counts as its
 * end.
 *
 * The position is taken in whole steps of `step`, also at the end of the
 * list: a tree that has gone to its last rows then draws the rows it drew to
 * get there, and none above them that it has not measured. The rows of the
 * whole step are counted in, wherever in the step the tree stands.
 */
export function rowsInView(
  offsets: readonly number[],
  top: number,
  height: number,
  margin: number,
  step = 1,
): RowRange {
  const count = offsets.length - 1;
  if (count <= 0) return { start: 0, end: 0 };
  const total = offsets[count] ?? 0;
  const from = Math.floor(Math.max(0, Math.min(top, total - height)) / step) * step;
  // The first row that ends below the upper edge, and the first that begins below the lower one.
  const start = Math.max(0, firstAtOrAfter(offsets, from - margin + 1, 1) - 1);
  const end = firstAtOrAfter(offsets, from + (step - 1) + height + margin, start + 1);
  return { start: Math.min(start, count - 1), end: Math.max(end, Math.min(start, count - 1) + 1) };
}

/**
 * The rows to draw, in order, with a gap wherever rows are left out. `kept`
 * are rows that stay drawn wherever they are, e.g. the one with the keyboard
 * focus: a row that is taken away loses the focus.
 */
export function windowSegments(
  offsets: readonly number[],
  range: RowRange,
  kept: readonly number[],
): TreeSegment[] {
  const count = offsets.length - 1;
  const outside = [...new Set(kept)]
    .filter((index) => index >= 0 && index < count && (index < range.start || index >= range.end))
    .sort((a, b) => a - b);
  const segments: TreeSegment[] = [];
  let next = 0;
  const gapUpTo = (index: number): void => {
    if (index > next) {
      segments.push({
        kind: 'gap',
        from: next,
        height: (offsets[index] ?? 0) - (offsets[next] ?? 0),
      });
    }
  };
  const row = (index: number): void => {
    gapUpTo(index);
    segments.push({ kind: 'row', index });
    next = index + 1;
  };
  outside.filter((index) => index < range.start).forEach(row);
  for (let index = range.start; index < range.end; index += 1) row(index);
  outside.filter((index) => index >= range.end).forEach(row);
  gapUpTo(count);
  return segments;
}

const NO_HEIGHTS: ReadonlyMap<string, number> = new Map();

/** A position in whole steps, never before the beginning of the list. */
const inSteps = (top: number): number => Math.max(0, Math.floor(top / WINDOW_STEP) * WINDOW_STEP);

/**
 * The numbers the window is worked out from, kept outside React: they change
 * on scrolling and after measuring, and the tree is drawn again only when
 * they do. Used through `useSyncExternalStore`.
 */
export class TreeWindowStore {
  private snapshot: WindowSnapshot = {
    top: 0,
    height: 0,
    heights: NO_HEIGHTS,
    rowHeight: DEFAULT_ROW_HEIGHT,
  };
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): WindowSnapshot => this.snapshot;

  private replace(next: WindowSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  /** What the scroller shows, as it reports it. Small movements change nothing. */
  setView(scrollTop: number, height: number): void {
    const top = inSteps(scrollTop);
    if (top === this.snapshot.top && height === this.snapshot.height) return;
    this.replace({ ...this.snapshot, top, height });
  }

  /**
   * Draws the rows around a place the scroller is about to be moved to, so
   * that the row to go to exists by the time the scroller moves. Answers
   * whether anything changed: if not, no new drawing will follow.
   */
  lookAt(top: number): boolean {
    const place = inSteps(top);
    if (place === this.snapshot.top) return false;
    this.replace({ ...this.snapshot, top: place });
    return true;
  }

  /** Takes in the heights of the rows that are drawn. */
  measure(rows: Iterable<readonly [string, number]>): void {
    let heights: Map<string, number> | undefined;
    for (const [id, height] of rows) {
      if (height <= 0 || this.snapshot.heights.get(id) === height) continue;
      heights ??= new Map(this.snapshot.heights);
      heights.set(id, height);
    }
    if (!heights) return;
    // A row of one line is the lowest there is: it stands for the rows not measured yet.
    let rowHeight = Number.POSITIVE_INFINITY;
    for (const height of heights.values()) rowHeight = Math.min(rowHeight, height);
    this.replace({ ...this.snapshot, heights, rowHeight });
  }
}
