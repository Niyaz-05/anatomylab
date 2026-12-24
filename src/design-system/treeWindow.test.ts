import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ROW_HEIGHT,
  rowOffsets,
  rowsInView,
  TreeWindowStore,
  WINDOW_STEP,
  windowSegments,
} from './treeWindow';

const ids = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `row-${index}`);

describe('places of the rows of a long list', () => {
  it('adds up the measured heights and a guess for the rest', () => {
    const offsets = rowOffsets(ids(4), new Map([['row-1', 56]]), 36);
    expect(offsets).toEqual([0, 36, 92, 128, 164]);
    expect(rowOffsets([], new Map(), 36)).toEqual([0]);
  });

  it('finds the rows in view and those within the margin', () => {
    // 100 rows of 36: row n begins at 36 n.
    const offsets = rowOffsets(ids(100), new Map(), 36);
    // The view shows 360 to 720 (rows 10 to 19); a margin of 72 adds two rows on each side.
    expect(rowsInView(offsets, 360, 360, 72)).toEqual({ start: 8, end: 22 });
    // A row that is cut by an edge still counts.
    expect(rowsInView(offsets, 370, 360, 0)).toEqual({ start: 10, end: 21 });
    expect(rowsInView(offsets, 0, 360, 72)).toEqual({ start: 0, end: 12 });
  });

  it('never leaves the list: a position past the end counts as the end', () => {
    const offsets = rowOffsets(ids(100), new Map(), 36);
    expect(rowsInView(offsets, 99_999, 360, 0)).toEqual({ start: 90, end: 100 });
    // Nothing measured yet, not even the height of the view: still some rows.
    expect(rowsInView(offsets, 0, 0, 0)).toEqual({ start: 0, end: 1 });
    expect(rowsInView([0], 0, 360, 72)).toEqual({ start: 0, end: 0 });
    // A list that is shorter than the view is in view as a whole.
    expect(rowsInView(rowOffsets(ids(3), new Map(), 36), 500, 360, 0)).toEqual({
      start: 0,
      end: 3,
    });
  });

  it('takes the position in whole steps, also at the end of the list', () => {
    const offsets = rowOffsets(ids(100), new Map(), 36);
    // 370 and 479 both count as 240. From anywhere in that step the tree can
    // show what lies between 240 and 839: rows 6 to 23.
    expect(rowsInView(offsets, 370, 360, 0, 240)).toEqual({ start: 6, end: 24 });
    expect(rowsInView(offsets, 479, 360, 0, 240)).toEqual({ start: 6, end: 24 });
    // The list ends at 3600, so the last place to stand at is 3240. In steps that is 3120.
    const atEnd = rowsInView(offsets, 3360, 360, 0, 240);
    expect(atEnd).toEqual(rowsInView(offsets, 3240, 360, 0, 240));
    expect(atEnd).toEqual({ start: 86, end: 100 });
  });
});

describe('what is drawn of a long list', () => {
  const offsets = rowOffsets(ids(100), new Map(), 36);

  it('draws the rows in view between two gaps that keep the room of the others', () => {
    const segments = windowSegments(offsets, { start: 10, end: 13 }, []);
    expect(segments).toEqual([
      { kind: 'gap', from: 0, height: 360 },
      { kind: 'row', index: 10 },
      { kind: 'row', index: 11 },
      { kind: 'row', index: 12 },
      { kind: 'gap', from: 13, height: 87 * 36 },
    ]);
  });

  it('has no gap where nothing is left out', () => {
    expect(windowSegments(offsets, { start: 0, end: 100 }, [])).toHaveLength(100);
    expect(windowSegments(offsets, { start: 98, end: 100 }, []).at(-1)).toEqual({
      kind: 'row',
      index: 99,
    });
  });

  it('keeps single rows drawn outside the part in view, each in its own place', () => {
    const segments = windowSegments(offsets, { start: 10, end: 12 }, [3, 11, 50, 50, -1, 400]);
    expect(segments).toEqual([
      { kind: 'gap', from: 0, height: 108 },
      { kind: 'row', index: 3 },
      { kind: 'gap', from: 4, height: 216 },
      { kind: 'row', index: 10 },
      { kind: 'row', index: 11 },
      { kind: 'gap', from: 12, height: 38 * 36 },
      { kind: 'row', index: 50 },
      { kind: 'gap', from: 51, height: 49 * 36 },
    ]);
    // The heights of rows and gaps together are the height of the list.
    const gaps = segments.reduce(
      (sum, segment) => sum + (segment.kind === 'gap' ? segment.height : 36),
      0,
    );
    expect(gaps).toBe(3600);
  });
});

describe('the numbers behind the window', () => {
  it('follows the scroller in steps and reports only what changes', () => {
    const store = new TreeWindowStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.getSnapshot()).toMatchObject({ top: 0, height: 0, rowHeight: DEFAULT_ROW_HEIGHT });

    store.setView(10, 500);
    expect(store.getSnapshot()).toMatchObject({ top: 0, height: 500 });
    expect(listener).toHaveBeenCalledTimes(1);
    // Still inside the same step: nothing is drawn again.
    store.setView(WINDOW_STEP - 1, 500);
    expect(listener).toHaveBeenCalledTimes(1);
    store.setView(WINDOW_STEP * 3 + 5, 500);
    expect(store.getSnapshot().top).toBe(WINDOW_STEP * 3);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    store.setView(0, 500);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('looks at a place before the scroller is there', () => {
    const store = new TreeWindowStore();
    const listener = vi.fn();
    store.subscribe(listener);
    // In whole steps, as for the place the scroller reports.
    expect(store.lookAt(WINDOW_STEP * 5 + 34)).toBe(true);
    expect(store.getSnapshot().top).toBe(WINDOW_STEP * 5);
    // Nothing changes, and it says so: no new drawing will follow.
    expect(store.lookAt(WINDOW_STEP * 5 + 100)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.lookAt(-50)).toBe(true);
    expect(store.getSnapshot().top).toBe(0);
  });

  it('takes in measured heights; the lowest stands for the rows not measured', () => {
    const store = new TreeWindowStore();
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.getSnapshot();
    store.measure([
      ['a', 56],
      ['b', 44],
      // A row that has no height has not been laid out: it says nothing.
      ['c', 0],
    ]);
    const after = store.getSnapshot();
    expect(after).not.toBe(before);
    expect([...after.heights]).toEqual([
      ['a', 56],
      ['b', 44],
    ]);
    expect(after.rowHeight).toBe(44);
    // The snapshot handed out earlier is left as it was.
    expect(before.heights.size).toBe(0);

    store.measure([['a', 56]]);
    expect(store.getSnapshot()).toBe(after);
    expect(listener).toHaveBeenCalledTimes(1);
    store.measure([['a', 36]]);
    expect(store.getSnapshot().rowHeight).toBe(36);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
