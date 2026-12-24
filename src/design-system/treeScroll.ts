/** Room kept free after the text of a row, for the controls that follow it. */
const ROOM_AFTER_TEXT = 72;
/** Room kept free before the chevron of a row: the line of the level above stays in sight. */
const ROOM_BEFORE_ROW = 12;

/**
 * The part of the scroller in which rows are seen: inside its border and
 * beside its scrollbars. A scrollbar that takes room of its own (the usual
 * kind on Windows) lies inside the box of the scroller, over what would be
 * the last pixels of a row.
 */
function viewOf(scroller: HTMLElement): {
  top: number;
  bottom: number;
  left: number;
  right: number;
  padding: number;
} {
  const box = scroller.getBoundingClientRect();
  const top = box.top + scroller.clientTop;
  const left = box.left + scroller.clientLeft;
  return {
    top,
    bottom: top + scroller.clientHeight,
    left,
    right: left + scroller.clientWidth,
    padding: parseFloat(getComputedStyle(scroller).paddingTop) || 0,
  };
}

/**
 * Where the tree has to stand sideways for a row to be read. It moves only as
 * far as is needed to show where the row begins: a deep row would otherwise
 * lie outside the panel, and a row of the first level brings the tree back.
 */
function leftFor(scroller: HTMLElement, row: HTMLElement, view: ReturnType<typeof viewOf>): number {
  const text = row.querySelector<HTMLElement>('[data-tree-text]');
  if (!text) return scroller.scrollLeft;
  // The row begins with its chevron; a row of the first level has it at the edge of the tree.
  const first = row.firstElementChild ?? text;
  const before = first.getBoundingClientRect().left - ROOM_BEFORE_ROW - view.left;
  const after = text.getBoundingClientRect().right + ROOM_AFTER_TEXT - view.right;
  let left = scroller.scrollLeft;
  if (before < 0) left += before;
  else if (after > 0) left += Math.min(after, before);
  return Math.max(0, left);
}

/**
 * One call for both directions: a second scroll would stop the first while it
 * glides. Without `instantly` no behaviour is given, so the style sheet
 * decides whether the tree glides.
 */
function scrollTo(scroller: HTMLElement, top: number, left: number, instantly: boolean): void {
  scroller.scrollTo(instantly ? { top, left, behavior: 'instant' } : { top, left });
}

/** Puts a row at the top of the tree, and the tree sideways where the row begins. */
export function scrollRowToTop(scroller: HTMLElement, row: HTMLElement, instantly = false): void {
  const view = viewOf(scroller);
  const top = scroller.scrollTop + (row.getBoundingClientRect().top - view.top) - view.padding;
  scrollTo(scroller, top, leftFor(scroller, row, view), instantly);
}

/**
 * Scrolls as little as is needed for a row to be read: all of its height, and
 * sideways where it begins. For the row the keyboard focus moves to; the
 * scrolling a browser does by itself for a focused element never goes
 * sideways here, because every row is as wide as the whole tree.
 */
export function showRow(scroller: HTMLElement, row: HTMLElement, instantly = false): void {
  const view = viewOf(scroller);
  const box = row.getBoundingClientRect();
  let top = scroller.scrollTop;
  if (box.top < view.top + view.padding) top += box.top - view.top - view.padding;
  else if (box.bottom > view.bottom - view.padding) {
    top += box.bottom - view.bottom + view.padding;
  }
  const left = leftFor(scroller, row, view);
  if (top === scroller.scrollTop && left === scroller.scrollLeft) return;
  scrollTo(scroller, top, left, instantly);
}
