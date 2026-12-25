import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type MouseEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Marked } from './Marked';
import type { TextRange } from './textRanges';
import styles from './Tree.module.css';
import { scrollRowToTop, showRow } from './treeScroll';
import {
  rowOffsets,
  type RowRange,
  rowsInView,
  TreeWindowStore,
  WINDOW_FROM_ROWS,
  WINDOW_MARGIN,
  WINDOW_STEP,
  windowSegments,
  type WindowSnapshot,
} from './treeWindow';

/** One visible row. The caller flattens its data; collapsed children are simply not passed. */
export interface TreeRow {
  id: string;
  label: string;
  /** 0 for top-level rows. */
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  /** Position among its siblings (1-based) and their number, for screen readers. */
  posInSet?: number;
  setSize?: number;
  /** Dimmed style, e.g. for a hidden structure or a system that is not available. */
  muted?: boolean;
  /** Pieces of the label to print in bold, e.g. what a search found. */
  marks?: readonly TextRange[] | undefined;
  /** Small text after the label. */
  hint?: string | undefined;
  /** A second line under the label, e.g. another name by which a search found the row. */
  note?: string | undefined;
  noteMarks?: readonly TextRange[] | undefined;
  /** Shows the controls of the row all the time, not only on hover or selection. */
  actionsShown?: boolean;
}

/** What a caller can ask of the tree from outside. */
export interface TreeHandle {
  /**
   * Moves the keyboard focus to a row, if it is listed. The tree scrolls as
   * far as the row needs to be read, unless `scroll` is false: for a row that
   * the tree is taking to its top just then (`scrollToId`), where a second
   * scroll would stop the first while it glides.
   */
  focusRow: (id: string, options?: { scroll?: boolean }) => void;
  /** The element of a row, e.g. to attach a menu to one of its controls. */
  rowElement: (id: string) => HTMLElement | null;
}

export interface TreeProps {
  /** Accessible name of the tree. */
  label: string;
  rows: readonly TreeRow[];
  selectedId?: string | undefined;
  onSelect: (id: string) => void;
  onToggle: (id: string, expanded: boolean) => void;
  /**
   * Controls that follow the label of a row (eye toggle, menu). They are
   * outside the tab order: the keyboard reaches what they do through
   * `onRowMenu`. Shown on hover, on the selected row and on rows that ask for it.
   */
  renderActions?: ((row: TreeRow) => ReactNode) | undefined;
  /** The Menu key or Shift+F10 on a row. */
  onRowMenu?: ((id: string) => void) | undefined;
  /**
   * The row to bring to the top of the tree. The tree scrolls when this
   * changes to a row that is listed, and once when the tree appears; it does
   * not scroll when the rows change around it.
   */
  scrollToId?: string | undefined;
  ref?: Ref<TreeHandle> | undefined;
  className?: string | undefined;
}

const TYPEAHEAD_RESET_MS = 600;
/** How long after the menu key a menu of the browser is taken to come from that key. */
const MENU_KEY_WINDOW_MS = 1000;

/**
 * Why the tree goes to a row: to give it the keyboard focus and show it, to
 * put it at the top, or to give it the focus where it is ("hold").
 */
type Purpose = 'focus' | 'top' | 'hold';

interface RowViewProps {
  row: TreeRow;
  index: number;
  selected: boolean;
  tabbable: boolean;
  idBase: string;
  renderActions: TreeProps['renderActions'];
  register: (id: string, element: HTMLElement | null) => void;
  onRowClick: (event: MouseEvent<HTMLDivElement>, row: TreeRow) => void;
  onRowKeyDown: (event: KeyboardEvent<HTMLDivElement>, index: number) => void;
  onRowContextMenu: (event: MouseEvent<HTMLDivElement>) => void;
  onRowFocus: (id: string) => void;
}

/**
 * One row. Kept apart and remembered, so that moving the focus or the
 * selection redraws two rows and not the whole tree.
 */
const RowView = memo(function RowView({
  row,
  index,
  selected,
  tabbable,
  idBase,
  renderActions,
  register,
  onRowClick,
  onRowKeyDown,
  onRowContextMenu,
  onRowFocus,
}: RowViewProps) {
  const labelId = `${idBase}-label-${row.id}`;
  const noteId = `${idBase}-note-${row.id}`;
  const hintId = `${idBase}-hint-${row.id}`;
  // Named by the text it shows: its label, its second line and its hint. Who
  // speaks to the computer says what stands there, so all of it belongs to
  // the name (WCAG 2.5.3). The controls of the row do not.
  const nameIds = [labelId, row.note ? noteId : undefined, row.hint ? hintId : undefined]
    .filter((id) => id !== undefined)
    .join(' ');
  return (
    <div
      ref={(element) => {
        register(row.id, element);
      }}
      role="treeitem"
      aria-labelledby={nameIds}
      aria-level={row.depth + 1}
      aria-expanded={row.hasChildren ? row.expanded : undefined}
      aria-selected={selected}
      aria-posinset={row.posInSet}
      aria-setsize={row.setSize}
      tabIndex={tabbable ? 0 : -1}
      className={clsx(styles.row, row.muted && styles.muted, row.actionsShown && styles.shown)}
      style={{ '--tree-depth': row.depth } as CSSProperties}
      onClick={(event) => {
        onRowClick(event, row);
      }}
      onMouseDown={(event) => {
        // The controls of a row are outside the tab order. A press on one must
        // not take the keyboard focus out of the rows, where the arrow keys
        // work: the focus goes to the row the control belongs to.
        if ((event.target as HTMLElement).closest('[data-tree-actions]')) {
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
        }
      }}
      onKeyDown={(event) => {
        onRowKeyDown(event, index);
      }}
      onContextMenu={onRowContextMenu}
      onFocus={() => {
        onRowFocus(row.id);
      }}
    >
      <span
        className={clsx(styles.toggle, row.expanded && styles.open)}
        data-tree-toggle={row.hasChildren ? '' : undefined}
        aria-hidden="true"
      >
        {row.hasChildren ? <ChevronRight /> : null}
      </span>
      <span className={styles.text} data-tree-text="">
        <span id={labelId} className={styles.label}>
          <Marked text={row.label} ranges={row.marks} />
        </span>
        {/* The spaces keep the parts of the text apart for whoever reads the
            row as one text; between the items of a flex box they take no room. */}
        {row.note ? (
          <>
            {' '}
            <span id={noteId} className={styles.note}>
              <Marked text={row.note} ranges={row.noteMarks} />
            </span>
          </>
        ) : null}
      </span>
      {row.hint ? (
        <>
          {' '}
          <span id={hintId} className={styles.hint}>
            {row.hint}
          </span>
        </>
      ) : null}
      {renderActions ? (
        <span className={styles.actions} data-tree-actions="">
          {renderActions(row)}
        </span>
      ) : null}
    </div>
  );
});

const noWindow = (): WindowSnapshot | null => null;

/**
 * Where the tree has to look for a row that is not drawn: at the row itself
 * when it is to stand at the top or lies above the rows that are drawn, else
 * so that the row is the last one in view.
 */
function placeOf(
  offsets: readonly number[],
  range: RowRange,
  index: number,
  purpose: Purpose,
  viewHeight: number,
): number {
  const top = offsets[index] ?? 0;
  const bottom = offsets[index + 1] ?? top;
  return purpose === 'top' || index < range.start ? top : bottom - viewHeight;
}

/** Does what the tree went to a row for. */
function arrive(box: HTMLElement, row: HTMLElement, purpose: Purpose, instantly: boolean): void {
  if (purpose === 'top') {
    scrollRowToTop(box, row, instantly);
    return;
  }
  // The tree scrolls by its own rule, which also looks sideways.
  row.focus({ preventScroll: true });
  if (purpose === 'focus') showRow(box, row, instantly);
}

/**
 * Keyboard-navigable tree (WAI-ARIA tree pattern) over a flat list of visible
 * rows. Long labels wrap, and deep rows make the tree scroll sideways.
 *
 * Keys: Up/Down move, Right expands or enters, Left collapses or goes to the
 * parent, Home/End jump, Enter or Space selects, letters jump to the next row
 * that starts with them, the Menu key or Shift+F10 asks for the row's menu.
 *
 * A long list is drawn only around the part in view (`treeWindow.ts`); the
 * rows that are left out keep their room. The row with the keyboard focus and
 * the selected row stay drawn wherever they are.
 */
export function Tree({
  label,
  rows,
  selectedId,
  onSelect,
  onToggle,
  renderActions,
  onRowMenu,
  scrollToId,
  ref,
  className,
}: TreeProps) {
  const idBase = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Keeps a list that is drawn in part as wide as it has been.
  const keeper = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  const typeahead = useRef({ text: '', time: 0 });
  // When the menu of a row was last asked for from the keyboard.
  const menuKeyAt = useRef(Number.NEGATIVE_INFINITY);
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);

  const indexById = useMemo(() => new Map(rows.map((row, index) => [row.id, index])), [rows]);

  // Exactly one row is in the tab order: the focused one, else the selected one, else the first.
  const has = (id: string | undefined): id is string => id !== undefined && indexById.has(id);
  const tabbableId = has(focusedId) ? focusedId : has(selectedId) ? selectedId : rows[0]?.id;

  // What is drawn of a long list. A short one is drawn whole and has no window.
  const [store] = useState(() => new TreeWindowStore());
  const windowed = rows.length > WINDOW_FROM_ROWS;
  const snapshot = useSyncExternalStore(store.subscribe, windowed ? store.getSnapshot : noWindow);
  // Taken apart, so that scrolling alone does not add the heights up again.
  const heights = snapshot?.heights;
  const rowHeight = snapshot?.rowHeight;
  const offsets = useMemo(
    () =>
      heights && rowHeight !== undefined
        ? rowOffsets(
            rows.map((row) => row.id),
            heights,
            rowHeight,
          )
        : null,
    [rows, heights, rowHeight],
  );
  const range: RowRange | null =
    offsets && snapshot
      ? rowsInView(offsets, snapshot.top, snapshot.height, WINDOW_MARGIN, WINDOW_STEP)
      : null;
  const segments =
    offsets && range
      ? windowSegments(
          offsets,
          range,
          [tabbableId, selectedId].map((id) => (id === undefined ? -1 : (indexById.get(id) ?? -1))),
        )
      : null;

  // What an event or a narrow effect needs to know of the latest drawing.
  const latest = useRef({ indexById, offsets, range, viewHeight: 0 });
  // A row to go to that was not drawn when it was asked for.
  const pending = useRef<{ id: string; purpose: Purpose; tries: number } | null>(null);
  // The widest the list has been while it showed the same rows.
  const widest = useRef<{ rows: readonly TreeRow[] | null; width: number }>({
    rows: null,
    width: 0,
  });

  const register = useCallback((id: string, element: HTMLElement | null): void => {
    if (element) elements.current.set(id, element);
    else elements.current.delete(id);
  }, []);

  const goTo = useCallback(
    (id: string, purpose: Purpose): void => {
      const box = scroller.current;
      const now = latest.current;
      const index = now.indexById.get(id);
      if (!box || index === undefined) return;
      const row = elements.current.get(id);
      const inPlace = !now.range || (index >= now.range.start && index < now.range.end);
      // A row that is to keep its place needs no neighbours drawn around it.
      if (row && (inPlace || purpose === 'hold')) {
        arrive(box, row, purpose, false);
        return;
      }
      if (!now.offsets || !now.range) return;
      // The row is not drawn, or drawn without its neighbours. The rows around
      // the place the tree will stand at are drawn first; then the tree goes there.
      const place = placeOf(now.offsets, now.range, index, purpose, now.viewHeight);
      if (store.lookAt(place)) pending.current = { id, purpose, tries: 0 };
      // Nothing changed, so no drawing will follow. A row that is already
      // being gone to stays so (asked twice in a row); any other is given up.
      else if (pending.current?.id !== id) pending.current = null;
    },
    [store],
  );

  useImperativeHandle(
    ref,
    () => ({
      focusRow: (id, options) => {
        goTo(id, options?.scroll === false ? 'hold' : 'focus');
      },
      rowElement: (id) => elements.current.get(id) ?? null,
    }),
    [goTo],
  );

  // After every drawing: note what was drawn, and finish what waited for it.
  useLayoutEffect(() => {
    const box = scroller.current;
    latest.current = { indexById, offsets, range, viewHeight: box?.clientHeight ?? 0 };
    const tree = list.current;
    if (!box || !tree) return;
    // The exact height, not one rounded to whole pixels: the room kept for a
    // row that is no longer drawn must be the room it took. Measured also
    // while the list is short and drawn whole: when it grows beyond that, the
    // rows above the view keep the room they had, and nothing in view moves.
    store.measure(
      [...elements.current].map(
        ([id, element]) => [id, element.getBoundingClientRect().height] as const,
      ),
    );
    const wide = keeper.current;
    if (!windowed || !wide) {
      pending.current = null;
      // A list that is drawn whole keeps no width, and the next long one
      // begins anew: it gets a new element to keep it with.
      widest.current = { rows: null, width: 0 };
      return;
    }

    // A list drawn in part is only as wide as the rows that are drawn. It must
    // not become narrower while it is scrolled sideways: the tree would jump
    // back. An element without height keeps the width; the tree itself is left
    // alone, because a browser that holds the rows in view still while rows
    // above them change stops doing so when the size of the tree is set anew.
    // The width is forgotten when the list changes and the tree stands at its
    // left edge.
    if (widest.current.rows !== rows && box.scrollLeft === 0) {
      widest.current = { rows, width: 0 };
      wide.style.width = '0px';
    }
    // Only a tree that is wider than the panel has the width of its rows.
    if (box.scrollWidth > box.clientWidth && tree.offsetWidth > widest.current.width) {
      widest.current.width = tree.offsetWidth;
      wide.style.width = `${tree.offsetWidth}px`;
    }

    const jump = pending.current;
    // Only a drawing that shows the numbers as they are now can be gone by:
    // if they have changed since (the rows were just measured, or this effect
    // runs a second time for an older drawing), the next drawing will do it.
    if (!jump || snapshot !== store.getSnapshot()) return;
    pending.current = null;
    const index = indexById.get(jump.id);
    if (index !== undefined && offsets && range) {
      const row = elements.current.get(jump.id);
      if (row && index >= range.start && index < range.end) {
        // Far away: the tree goes there at once, with no glide through the list.
        arrive(box, row, jump.purpose, true);
        store.setView(box.scrollTop, box.clientHeight);
        return;
      }
      // Still not drawn with its neighbours: the places of the rows have
      // changed since the row was asked for. Once more from the places as
      // they are now.
      const place = placeOf(offsets, range, index, jump.purpose, box.clientHeight);
      if (jump.tries < 2 && store.lookAt(place)) {
        pending.current = { ...jump, tries: jump.tries + 1 };
        return;
      }
    }
    // Given up: the row is no longer listed, or it could not be reached. The
    // tree draws the rows of the place it stands at, not of the place it
    // looked at for the row.
    store.setView(box.scrollTop, box.clientHeight);
  });

  // The part in view, as the scroller reports it.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const read = (): void => {
      store.setView(box.scrollTop, box.clientHeight);
    };
    read();
    box.addEventListener('scroll', read, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(read);
    observer?.observe(box);
    return () => {
      box.removeEventListener('scroll', read);
      observer?.disconnect();
    };
  }, [store]);

  useLayoutEffect(() => {
    if (scrollToId !== undefined) goTo(scrollToId, 'top');
  }, [scrollToId, goTo]);

  const onRowFocus = useCallback(
    (id: string): void => {
      setFocusedId(id);
      // The Tab key or assistive technology can give the focus to a row that
      // is kept drawn far from the rows in view, at a place that is only
      // worked out. Left to the browser, the tree would glide towards that
      // place, which moves while the rows on the way are drawn and measured,
      // and stop short of the row. The tree goes there itself, at once.
      const { indexById: places, range: drawn } = latest.current;
      const index = places.get(id);
      if (drawn && index !== undefined && (index < drawn.start || index >= drawn.end)) {
        goTo(id, 'focus');
      }
    },
    [goTo],
  );

  const onRowKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, index: number): void => {
      const row = rows[index];
      if (!row || event.target !== event.currentTarget) return;
      // With Alt, Ctrl or the command key these keys belong to the browser:
      // Alt+Left is "Back".
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const focusRow = (target: TreeRow | undefined): void => {
        if (target) goTo(target.id, 'focus');
      };
      const typed = typeahead.current;
      const typing = typed.text !== '' && event.timeStamp - typed.time <= TYPEAHEAD_RESET_MS;
      /** Goes to the row that the typed text names. Answers whether there is one. */
      const typeAhead = (key: string): boolean => {
        typed.text = typing ? typed.text + key : key;
        typed.time = event.timeStamp;
        const text = typed.text.toLowerCase();
        const first = text.charAt(0);
        // One letter, typed once or again and again, steps on through the rows
        // that begin with it. A text that grows stays on the row it has
        // reached for as long as that row fits it.
        const oneLetter = [...text].every((letter) => letter === first);
        const needle = oneLetter ? first : text;
        const from = oneLetter ? index + 1 : index;
        const match = [...rows.slice(from), ...rows.slice(0, from)].find((item) =>
          item.label.toLowerCase().startsWith(needle),
        );
        focusRow(match);
        return match !== undefined;
      };
      let handled = true;
      switch (event.key) {
        case 'ArrowDown':
          focusRow(rows[index + 1]);
          break;
        case 'ArrowUp':
          focusRow(rows[index - 1]);
          break;
        case 'Home':
          focusRow(rows[0]);
          break;
        case 'End':
          focusRow(rows.at(-1));
          break;
        case 'ArrowRight':
          if (row.hasChildren && !row.expanded) onToggle(row.id, true);
          else if (row.hasChildren) focusRow(rows[index + 1]);
          break;
        case 'ArrowLeft':
          if (row.hasChildren && row.expanded) onToggle(row.id, false);
          else {
            // The parent is the nearest earlier row that is one level up.
            for (let i = index - 1; i >= 0; i -= 1) {
              const candidate = rows[i];
              if (candidate && candidate.depth < row.depth) {
                focusRow(candidate);
                break;
              }
            }
          }
          break;
        case 'Enter':
          onSelect(row.id);
          break;
        case ' ':
          // A space belongs to a text that is being typed ("bones of"); else it selects.
          if (typing) typeAhead(' ');
          else onSelect(row.id);
          break;
        case 'ContextMenu':
        case 'F10':
          if (onRowMenu && (event.key === 'ContextMenu' || event.shiftKey)) {
            menuKeyAt.current = event.timeStamp;
            onRowMenu(row.id);
          } else handled = false;
          break;
        default:
          handled = event.key.length === 1 && typeAhead(event.key);
      }
      if (handled) event.preventDefault();
    },
    [rows, onSelect, onToggle, onRowMenu, goTo],
  );

  // The keys that ask for the menu of a row make the browser open a menu of
  // its own as well, which would lie over it. A click with the right button
  // is left to the browser.
  const onRowContextMenu = useCallback((event: MouseEvent<HTMLDivElement>): void => {
    if (event.timeStamp - menuKeyAt.current < MENU_KEY_WINDOW_MS) event.preventDefault();
  }, []);

  const onRowClick = useCallback(
    (event: MouseEvent<HTMLDivElement>, row: TreeRow): void => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-tree-actions]')) return;
      if (target.closest('[data-tree-toggle]')) onToggle(row.id, !row.expanded);
      else onSelect(row.id);
    },
    [onSelect, onToggle],
  );

  const draw = (row: TreeRow | undefined, index: number): ReactNode =>
    row ? (
      <RowView
        key={`row ${row.id}`}
        row={row}
        index={index}
        selected={row.id === selectedId}
        tabbable={row.id === tabbableId}
        idBase={idBase}
        renderActions={renderActions}
        register={register}
        onRowClick={onRowClick}
        onRowKeyDown={onRowKeyDown}
        onRowContextMenu={onRowContextMenu}
        onRowFocus={onRowFocus}
      />
    ) : null;

  return (
    <div ref={scroller} className={clsx(styles.scroller, className)}>
      <div
        ref={list}
        role="tree"
        aria-label={label}
        className={styles.tree}
        // How many rows the tree lists, drawn or not.
        data-row-count={rows.length}
      >
        {segments ? <div ref={keeper} className={styles.keeper} aria-hidden="true" /> : null}
        {segments
          ? segments.map((segment) =>
              segment.kind === 'gap' ? (
                <div
                  key={`gap ${segment.from}`}
                  className={styles.gap}
                  style={{ height: segment.height }}
                  data-tree-gap=""
                  aria-hidden="true"
                />
              ) : (
                draw(rows[segment.index], segment.index)
              ),
            )
          : rows.map(draw)}
      </div>
    </div>
  );
}
