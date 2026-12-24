// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { scrollRowToTop, showRow } from './treeScroll';

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const rect = ({ left, top, width, height }: Box): DOMRect =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

interface Scene {
  /** Where the chevron of the row begins and where its text ends, on screen. */
  chevronLeft: number;
  textRight: number;
  rowTop: number;
  rowHeight?: number;
  /** How far the tree is scrolled already. */
  scrollTop?: number;
  scrollLeft?: number;
  /** Width of a scrollbar that takes room of its own. */
  scrollbar?: number;
}

/**
 * A tree in a panel of 300 by 400 at (100, 50), with 4 pixels of padding.
 * jsdom lays nothing out, so the places are given here.
 */
function scene({
  chevronLeft,
  textRight,
  rowTop,
  rowHeight = 36,
  scrollTop = 0,
  scrollLeft = 0,
  scrollbar = 0,
}: Scene) {
  const scroller = document.createElement('div');
  const row = document.createElement('div');
  const chevron = document.createElement('span');
  const text = document.createElement('span');
  text.setAttribute('data-tree-text', '');
  row.append(chevron, text);
  scroller.append(row);
  scroller.style.paddingTop = '4px';
  document.body.append(scroller);

  scroller.getBoundingClientRect = () => rect({ left: 100, top: 50, width: 300, height: 400 });
  Object.defineProperty(scroller, 'clientWidth', { value: 300 - scrollbar });
  Object.defineProperty(scroller, 'clientHeight', { value: 400 - scrollbar });
  scroller.scrollTop = scrollTop;
  scroller.scrollLeft = scrollLeft;
  row.getBoundingClientRect = () => rect({ left: 100, top: rowTop, width: 900, height: rowHeight });
  chevron.getBoundingClientRect = () =>
    rect({ left: chevronLeft, top: rowTop, width: 24, height: 24 });
  text.getBoundingClientRect = () =>
    rect({ left: chevronLeft + 28, top: rowTop, width: textRight - chevronLeft - 28, height: 20 });

  const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
  scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
  return { scroller, row, scrollTo };
}

describe('putting a row at the top of the tree', () => {
  it('scrolls down to the row and leaves the padding of the tree above it', () => {
    const { scroller, row, scrollTo } = scene({ chevronLeft: 120, textRight: 250, rowTop: 250 });
    scrollRowToTop(scroller, row);
    // The row is 200 below the top of the tree; 4 of that is padding.
    expect(scrollTo).toHaveBeenCalledWith({ top: 196, left: 0 });
  });

  it('moves sideways only as far as the end of the row needs', () => {
    // The text ends at 380; with the room for its controls that is 452, 52 past the edge (400).
    const { scroller, row, scrollTo } = scene({ chevronLeft: 220, textRight: 380, rowTop: 54 });
    scrollRowToTop(scroller, row);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 52 });
  });

  it('never moves the beginning of the row out of sight', () => {
    // The row needs 252 more to the right, but its chevron is only 60 from the edge.
    const { scroller, row, scrollTo } = scene({ chevronLeft: 172, textRight: 580, rowTop: 54 });
    scrollRowToTop(scroller, row);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 60 });
  });

  it('comes back for a row that begins left of the part in view', () => {
    // Scrolled 150 to the right; a row of the first level begins 142 left of the edge.
    const { scroller, row, scrollTo } = scene({
      chevronLeft: -42,
      textRight: 60,
      rowTop: 54,
      scrollLeft: 150,
    });
    scrollRowToTop(scroller, row);
    // 142 to its chevron and 12 of room before it: back to the very left.
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0 });
  });

  it('counts a scrollbar that takes room as outside the part in view', () => {
    const plain = scene({ chevronLeft: 220, textRight: 320, rowTop: 54 });
    scrollRowToTop(plain.scroller, plain.row);
    expect(plain.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0 });

    // The same row with a scrollbar of 16: its controls would lie under the bar.
    const barred = scene({ chevronLeft: 220, textRight: 320, rowTop: 54, scrollbar: 16 });
    scrollRowToTop(barred.scroller, barred.row);
    expect(barred.scrollTo).toHaveBeenCalledWith({ top: 0, left: 8 });
  });

  it('goes at once when asked to, whatever the style sheet says', () => {
    const { scroller, row, scrollTo } = scene({ chevronLeft: 120, textRight: 250, rowTop: 250 });
    scrollRowToTop(scroller, row, true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 196, left: 0, behavior: 'instant' });
  });
});

describe('showing the row the keyboard focus moves to', () => {
  it('does not scroll for a row that can be read where it is', () => {
    const { scroller, row, scrollTo } = scene({ chevronLeft: 120, textRight: 250, rowTop: 200 });
    showRow(scroller, row);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls a row below the part in view up to its lower edge', () => {
    // The part in view ends at 450; the row ends at 476. With the padding: 30 down.
    const { scroller, row, scrollTo } = scene({
      chevronLeft: 120,
      textRight: 250,
      rowTop: 440,
      scrollTop: 100,
    });
    showRow(scroller, row);
    expect(scrollTo).toHaveBeenCalledWith({ top: 130, left: 0 });
  });

  it('scrolls a row above the part in view down to its upper edge', () => {
    const { scroller, row, scrollTo } = scene({
      chevronLeft: 120,
      textRight: 250,
      rowTop: 20,
      scrollTop: 100,
    });
    showRow(scroller, row);
    // The row begins 30 above the tree, and the padding is kept free: 34 up.
    expect(scrollTo).toHaveBeenCalledWith({ top: 66, left: 0 });
  });

  it('brings the tree back sideways for a row that begins out of sight', () => {
    const { scroller, row, scrollTo } = scene({
      chevronLeft: 60,
      textRight: 200,
      rowTop: 200,
      scrollLeft: 150,
    });
    showRow(scroller, row);
    // The chevron is 40 left of the edge; with 12 of room before it: 52 back.
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 98 });
  });
});
