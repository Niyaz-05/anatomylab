import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Tabs as RadixTabs } from 'radix-ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import styles from './Tabs.module.css';

export interface TabItem {
  id: string;
  label: string;
}

export interface TabsProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem[];
  value: string;
  onValueChange: (id: string) => void;
  orientation?: 'horizontal' | 'vertical';
  /**
   * "automatic": moving the focus with the arrow keys switches the tab.
   * "manual": the arrow keys only move the focus; Enter or Space switches.
   */
  activation?: 'automatic' | 'manual';
  /** `TabPanel` elements, one per tab. */
  children: ReactNode;
  className?: string;
}

/**
 * Tabs with visible overflow. When the list is wider than its container it
 * scrolls, and a chevron appears on each side that has more tabs: the user can
 * always see that tabs exist beyond the edge (the reference cut them off).
 * Arrow keys move between tabs and bring the focused tab into view.
 */
export function Tabs({
  label,
  tabs,
  value,
  onValueChange,
  orientation = 'horizontal',
  activation = 'automatic',
  children,
  className,
}: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ start: false, end: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = (): void => {
      const start = list.scrollLeft > 1;
      const end = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
      setOverflow((previous) =>
        previous.start === start && previous.end === end ? previous : { start, end },
      );
    };
    // The observer reports once on start, which gives the first measurement.
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', measure);
    };
  }, [tabs]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-state="active"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const scrollByPage = (direction: 1 | -1): void => {
    const list = listRef.current;
    list?.scrollBy({ left: direction * list.clientWidth * 0.7 });
  };

  const horizontal = orientation === 'horizontal';

  return (
    <RadixTabs.Root
      value={value}
      onValueChange={onValueChange}
      orientation={orientation}
      activationMode={activation}
      className={clsx(styles.root, styles[orientation], className)}
    >
      <div className={styles.bar}>
        {horizontal && overflow.start ? (
          <button
            type="button"
            className={clsx(styles.scroll, styles.scrollStart)}
            onClick={() => {
              scrollByPage(-1);
            }}
            tabIndex={-1}
            aria-label="Show earlier tabs"
          >
            <ChevronLeft aria-hidden="true" />
          </button>
        ) : null}
        <RadixTabs.List ref={listRef} aria-label={label} className={styles.list}>
          {tabs.map((tab) => (
            <RadixTabs.Trigger key={tab.id} value={tab.id} className={styles.tab}>
              {tab.label}
            </RadixTabs.Trigger>
          ))}
        </RadixTabs.List>
        {horizontal && overflow.end ? (
          <button
            type="button"
            className={clsx(styles.scroll, styles.scrollEnd)}
            onClick={() => {
              scrollByPage(1);
            }}
            tabIndex={-1}
            aria-label="Show more tabs"
          >
            <ChevronRight aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {children}
    </RadixTabs.Root>
  );
}

export interface TabPanelProps {
  id: string;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ id, children, className }: TabPanelProps) {
  return (
    <RadixTabs.Content value={id} className={clsx(styles.panel, className)}>
      {children}
    </RadixTabs.Content>
  );
}
