import clsx from 'clsx';
import { Maximize2, Minimize2, X } from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { IconButton } from './IconButton';
import styles from './Sheet.module.css';

export interface SheetProps {
  title: string;
  subtitle?: string | undefined;
  /** Bottom sheet on narrow layouts, side panel on wide ones. */
  placement: 'bottom' | 'side';
  size: 'compact' | 'expanded';
  onSizeChange: (size: 'compact' | 'expanded') => void;
  onClose: () => void;
  /** Shows the button that switches between the two sizes. Default: true. */
  resizable?: boolean;
  /** Extra buttons in the header, before the size and close buttons. */
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Non-modal container for the details of the current selection. The 3D view
 * stays usable while it is open. Escape closes it.
 */
export function Sheet({
  title,
  subtitle,
  placement,
  size,
  onSizeChange,
  onClose,
  resizable = true,
  headerActions,
  children,
  className,
}: SheetProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.stopPropagation();
      onClose();
    }
  };
  const expanded = size === 'expanded';

  return (
    // A region landmark that handles Escape for everything inside it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      className={clsx(styles.sheet, styles[placement], styles[size], className)}
      aria-label={title}
      onKeyDown={onKeyDown}
    >
      <header className={styles.header}>
        <div className={styles.titles}>
          <h2 className={styles.title}>{title}</h2>
          {subtitle ? (
            <p className={styles.subtitle} lang="la">
              {subtitle}
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          {headerActions}
          {resizable ? (
            <IconButton
              label={expanded ? 'Make panel smaller' : 'Make panel larger'}
              icon={expanded ? <Minimize2 /> : <Maximize2 />}
              onClick={() => {
                onSizeChange(expanded ? 'compact' : 'expanded');
              }}
            />
          ) : null}
          <IconButton label="Close" icon={<X />} onClick={onClose} />
        </div>
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
