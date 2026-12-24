import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import styles from './Breadcrumb.module.css';

export interface BreadcrumbItem {
  id: string;
  label: string;
}

export interface BreadcrumbProps {
  /** Accessible name of the navigation landmark. */
  label: string;
  items: readonly BreadcrumbItem[];
  /**
   * The item that is the current place. Default: the last one. It may be an
   * earlier one: the path then goes on beyond the place the user stepped back to.
   */
  currentId?: string | undefined;
  onSelect: (id: string) => void;
  className?: string;
}

/**
 * A path of levels, each one a button; the current level is marked. When the
 * path is wider than the space, it scrolls so that the current level is in
 * view; the other levels remain reachable by keyboard and by scrolling.
 */
export function Breadcrumb({ label, items, currentId, onSelect, className }: BreadcrumbProps) {
  const list = useRef<HTMLOListElement>(null);
  const current = currentId ?? items.at(-1)?.id;

  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const crumb = element.querySelector<HTMLElement>('[aria-current]');
    if (!crumb || crumb.parentElement === element.lastElementChild) {
      // The usual case: the end of the path is the current place.
      element.scrollLeft = element.scrollWidth;
      return;
    }
    const view = element.getBoundingClientRect();
    const box = crumb.getBoundingClientRect();
    if (box.left < view.left) element.scrollLeft += box.left - view.left;
    else if (box.right > view.right) element.scrollLeft += box.right - view.right;
  }, [items, current]);

  return (
    <nav aria-label={label} className={clsx(styles.nav, className)}>
      <ol ref={list} className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={styles.item}>
            <button
              type="button"
              className={styles.crumb}
              aria-current={item.id === current ? 'location' : undefined}
              onClick={() => {
                onSelect(item.id);
              }}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
