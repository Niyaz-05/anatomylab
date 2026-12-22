import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { type KeyboardEvent, type MouseEvent, type ReactNode, useRef, useState } from 'react';
import styles from './Tree.module.css';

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
  /** Bold label, e.g. for a row that matches the search text. */
  strong?: boolean;
  /** Small text after the label. */
  hint?: string | undefined;
}

export interface TreeProps {
  /** Accessible name of the tree. */
  label: string;
  rows: readonly TreeRow[];
  selectedId?: string | undefined;
  onSelect: (id: string) => void;
  onToggle: (id: string, expanded: boolean) => void;
  /** Trailing controls of a row (eye toggle, menu). Rendered outside the tab order. */
  renderActions?: (row: TreeRow) => ReactNode;
  className?: string;
}

const TYPEAHEAD_RESET_MS = 600;

/**
 * Keyboard-navigable tree (WAI-ARIA tree pattern) over a flat list of visible
 * rows, so it can be virtualised later without changing its interface.
 *
 * Keys: Up/Down move, Right expands or enters, Left collapses or goes to the
 * parent, Home/End jump, Enter or Space selects, letters jump to the next row
 * that starts with them.
 */
export function Tree({
  label,
  rows,
  selectedId,
  onSelect,
  onToggle,
  renderActions,
  className,
}: TreeProps) {
  const elements = useRef(new Map<string, HTMLElement>());
  const typeahead = useRef({ text: '', time: 0 });
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);

  // Exactly one row is in the tab order: the focused one, else the selected one, else the first.
  const has = (id: string | undefined): id is string =>
    id !== undefined && rows.some((row) => row.id === id);
  const tabbableId = has(focusedId) ? focusedId : has(selectedId) ? selectedId : rows[0]?.id;

  const focusRow = (row: TreeRow | undefined): void => {
    if (row) elements.current.get(row.id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number): void => {
    const row = rows[index];
    if (!row || event.target !== event.currentTarget) return;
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
      case ' ':
        onSelect(row.id);
        break;
      default:
        handled = false;
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const now = event.timeStamp;
          const state = typeahead.current;
          state.text = now - state.time > TYPEAHEAD_RESET_MS ? event.key : state.text + event.key;
          state.time = now;
          const needle = state.text.toLowerCase();
          const ordered = [...rows.slice(index + 1), ...rows.slice(0, index + 1)];
          const match = ordered.find((item) => item.label.toLowerCase().startsWith(needle));
          if (match) {
            focusRow(match);
            handled = true;
          }
        }
    }
    if (handled) event.preventDefault();
  };

  const onClick = (event: MouseEvent<HTMLDivElement>, row: TreeRow): void => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-tree-actions]')) return;
    if (target.closest('[data-tree-toggle]')) onToggle(row.id, !row.expanded);
    else onSelect(row.id);
  };

  return (
    <div role="tree" aria-label={label} className={clsx(styles.tree, className)}>
      {rows.map((row, index) => (
        <div
          key={row.id}
          ref={(element) => {
            if (element) elements.current.set(row.id, element);
            else elements.current.delete(row.id);
          }}
          role="treeitem"
          aria-level={row.depth + 1}
          aria-expanded={row.hasChildren ? row.expanded : undefined}
          aria-selected={row.id === selectedId}
          aria-posinset={row.posInSet}
          aria-setsize={row.setSize}
          tabIndex={row.id === tabbableId ? 0 : -1}
          className={clsx(styles.row, row.muted && styles.muted)}
          style={{ paddingInlineStart: `calc(var(--space-2) + ${row.depth} * var(--space-4))` }}
          onClick={(event) => {
            onClick(event, row);
          }}
          onKeyDown={(event) => {
            onKeyDown(event, index);
          }}
          onFocus={() => {
            setFocusedId(row.id);
          }}
        >
          <span
            className={clsx(styles.toggle, row.expanded && styles.open)}
            data-tree-toggle={row.hasChildren ? '' : undefined}
            aria-hidden="true"
          >
            {row.hasChildren ? <ChevronRight /> : null}
          </span>
          <span className={clsx(styles.label, row.strong && styles.strong)}>{row.label}</span>
          {row.hint ? <span className={styles.hint}>{row.hint}</span> : null}
          {renderActions ? (
            <span className={styles.actions} data-tree-actions="">
              {renderActions(row)}
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
