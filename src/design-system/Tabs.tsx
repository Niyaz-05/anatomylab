import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Tabs as RadixTabs } from 'radix-ui';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import styles from './Tabs.module.css';

export interface TabItem {
  id: string;
  label: string;
  /** A small picture for the tab: above the label in a row of tabs, before it in a column. */
  icon?: ReactNode;
}

type Orientation = 'horizontal' | 'vertical';

/** What the list needs to know from the root it belongs to. */
const TabsContext = createContext<{ orientation: Orientation; value: string }>({
  orientation: 'horizontal',
  value: '',
});

export interface TabsRootProps {
  value: string;
  onValueChange: (id: string) => void;
  orientation?: Orientation | undefined;
  /**
   * "automatic": moving the focus with the arrow keys switches the tab.
   * "manual": the arrow keys only move the focus; Enter or Space switches.
   */
  activation?: 'automatic' | 'manual' | undefined;
  /**
   * Leaves the layout to the caller: the root takes no box of its own, so the
   * list and the panels can sit in different parts of a container.
   */
  bare?: boolean;
  /** A `TabList` and `TabPanel` elements, anywhere below. */
  children: ReactNode;
  className?: string | undefined;
}

/**
 * Connects a `TabList` with its `TabPanel` elements. Use `Tabs` when the list
 * sits directly above or beside the panels; use this when they are apart.
 */
export function TabsRoot({
  value,
  onValueChange,
  orientation = 'horizontal',
  activation = 'automatic',
  bare = false,
  children,
  className,
}: TabsRootProps) {
  const context = useMemo(() => ({ orientation, value }), [orientation, value]);
  return (
    <RadixTabs.Root
      value={value}
      onValueChange={onValueChange}
      orientation={orientation}
      activationMode={activation}
      className={clsx(bare ? styles.bare : styles.root, styles[orientation], className)}
    >
      <TabsContext value={context}>{children}</TabsContext>
    </RadixTabs.Root>
  );
}

export interface TabListProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem[];
  /** Takes the free height of the column it is in and scrolls inside it. */
  fill?: boolean;
  /** The tabs share the width of the row equally, e.g. two views of one list. */
  even?: boolean;
  className?: string | undefined;
}

/**
 * The row or column of tabs. A horizontal list that is wider than its
 * container scrolls, and a chevron appears on each side that has more tabs:
 * the user can always see that tabs exist beyond the edge (the reference cut
 * them off). Arrow keys move between tabs and bring the focused tab into view.
 */
export function TabList({ label, tabs, fill = false, even = false, className }: TabListProps) {
  const { orientation, value } = useContext(TabsContext);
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
  const withIcons = tabs.some((tab) => tab.icon !== undefined);

  return (
    <div
      className={clsx(
        styles.bar,
        fill && styles.fill,
        even && styles.even,
        withIcons && styles.icons,
        className,
      )}
    >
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
            {withIcons ? (
              <span className={styles.icon} aria-hidden="true">
                {tab.icon}
              </span>
            ) : null}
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
  );
}

export interface TabsProps extends Omit<TabsRootProps, 'bare'> {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem[];
  /** `TabPanel` elements, one per tab. */
  children: ReactNode;
}

/**
 * Tabs with the list directly above the panels (horizontal) or beside them
 * (vertical).
 */
export function Tabs({ label, tabs, children, ...root }: TabsProps) {
  return (
    <TabsRoot {...root}>
      <TabList label={label} tabs={tabs} />
      {children}
    </TabsRoot>
  );
}

export interface TabPanelProps {
  id: string;
  /**
   * The panel is a stop for the Tab key, so that a panel of plain text can be
   * reached and scrolled. Default: true. Switch it off for a panel whose
   * content is itself such a stop.
   */
  focusable?: boolean;
  children: ReactNode;
  className?: string | undefined;
}

export function TabPanel({ id, focusable = true, children, className }: TabPanelProps) {
  return (
    <RadixTabs.Content
      value={id}
      tabIndex={focusable ? 0 : -1}
      className={clsx(styles.panel, className)}
    >
      {children}
    </RadixTabs.Content>
  );
}
