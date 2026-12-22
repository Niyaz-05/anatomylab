import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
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
  onSelect: (id: string) => void;
  className?: string;
}

/**
 * Path from the body system down to the current selection. Every level is a
 * button. When the path is wider than the space, the start is cut off and the
 * current item stays visible; earlier levels remain reachable by keyboard and
 * by scrolling.
 */
export function Breadcrumb({ label, items, onSelect, className }: BreadcrumbProps) {
  const list = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    const element = list.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [items]);

  return (
    <nav aria-label={label} className={clsx(styles.nav, className)}>
      <ol ref={list} className={styles.list}>
        {items.map((item, index) => (
          <li key={item.id} className={styles.item}>
            {index > 0 ? <ChevronRight className={styles.separator} aria-hidden="true" /> : null}
            <button
              type="button"
              className={styles.crumb}
              aria-current={index === items.length - 1 ? 'location' : undefined}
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
