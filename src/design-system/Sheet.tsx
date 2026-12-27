import clsx from 'clsx';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef } from 'react';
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
  /**
   * Moves the keyboard focus to the container when it appears and back to where
   * it was when it goes. For a panel that a button opens; not for one that just
   * accompanies what the user is doing elsewhere. Default: false.
   */
  takesFocus?: boolean;
  /**
   * With `takesFocus`: the element inside that gets the focus instead of the
   * container, e.g. a search field the user is expected to type into at once.
   */
  initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  /**
   * With `takesFocus`: finds the control the focus goes to when the sheet
   * closes and where the focus was before is not known, or is gone. A sheet
   * that comes back with a whole screen has not been opened by a control.
   */
  findOpener?: (() => HTMLElement | null) | undefined;
  /**
   * Escape closes the sheet. Default: true. Switch it off where a screen has
   * its own rule for Escape and closes the sheet itself.
   */
  closeOnEscape?: boolean;
  /** Extra buttons in the header, before the size and close buttons. */
  headerActions?: ReactNode;
  /**
   * A second column beside the content of a side sheet, e.g. the section that
   * was chosen from a list in the first column. The sheet grows by its width.
   * A bottom sheet has no second column and ignores this.
   */
  aside?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * Non-modal container for the details of the current selection. The 3D view
 * stays usable while it is open. Escape closes it, unless that is switched off.
 */
export function Sheet({
  title,
  subtitle,
  placement,
  size,
  onSizeChange,
  onClose,
  resizable = true,
  takesFocus = false,
  initialFocusRef,
  findOpener,
  closeOnEscape = true,
  headerActions,
  aside,
  children,
  className,
}: SheetProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (closeOnEscape && event.key === 'Escape' && !event.defaultPrevented) {
      event.stopPropagation();
      onClose();
    }
  };
  const expanded = size === 'expanded';
  const split = placement === 'side' && aside !== undefined && aside !== null && aside !== false;
  const container = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!takesFocus || !element) return;
    const { activeElement } = document;
    const opener =
      activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : null;
    (initialFocusRef?.current ?? element).focus({ preventScroll: true });
    return () => {
      // Give the focus back only if it was still here (it is on the body once
      // the focused control has been removed). The user may have moved on.
      const active = document.activeElement;
      const lost = active === null || active === document.body || element.contains(active);
      if (!lost) return;
      const target = opener?.isConnected ? opener : findOpener?.();
      target?.focus({ preventScroll: true });
    };
  }, [takesFocus, initialFocusRef, findOpener]);

  return (
    // A region landmark that handles Escape for everything inside it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      ref={container}
      className={clsx(
        styles.sheet,
        styles[placement],
        styles[size],
        split && styles.split,
        className,
      )}
      aria-label={title}
      tabIndex={takesFocus ? -1 : undefined}
      onKeyDown={onKeyDown}
    >
      <div className={styles.main}>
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
      </div>
      {split ? <div className={styles.aside}>{aside}</div> : null}
    </section>
  );
}
