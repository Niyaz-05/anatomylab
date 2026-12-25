import clsx from 'clsx';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './IconButton.module.css';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name. Shown under the icon when `showLabel` is set, otherwise as a tooltip. */
  label: string;
  icon: ReactNode;
  showLabel?: boolean;
  /**
   * Second line, shown above the label, e.g. the state of a system ("Off", "Bone").
   * It follows the label in the markup, so that the accessible name
   * ("Skeletal, Bone") begins with the visible label (WCAG 2.5.3).
   */
  caption?: string;
  /** Makes the button a toggle and reports its state to assistive technology. */
  pressed?: boolean;
  /** Text for a small dot badge, e.g. "some structures are hidden". */
  badge?: string;
  /** A sign to draw as the badge, in place of the dot. */
  badgeIcon?: ReactNode;
  size?: 'md' | 'lg';
  /**
   * Render the single child element (for example a router link) with the
   * look and content of the button, instead of a `<button>`.
   */
  asChild?: boolean;
}

export function IconButton({
  label,
  icon,
  showLabel = false,
  caption,
  pressed,
  badge,
  badgeIcon,
  size = 'md',
  asChild = false,
  className,
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  const name = [label, caption, badge].filter(Boolean).join(', ');
  const shared = {
    className: clsx(styles.button, styles[size], showLabel && styles.stacked, className),
    'aria-label': name,
    'aria-pressed': pressed,
    title: showLabel ? undefined : label,
    ...rest,
  };
  const content = (
    <>
      <span className={styles.icon} aria-hidden="true">
        {icon}
        {badge ? (
          <span
            className={clsx(styles.badge, badgeIcon ? styles.badgeSign : undefined)}
            data-testid="badge"
          >
            {badgeIcon}
          </span>
        ) : null}
      </span>
      {showLabel ? (
        <span className={styles.text} aria-hidden="true">
          <span className={styles.label}>{label}</span>
          {caption ? (
            <>
              {' '}
              <span className={styles.caption}>{caption}</span>
            </>
          ) : null}
        </span>
      ) : null}
    </>
  );
  if (asChild) {
    return (
      <Slot.Root {...shared}>
        {content}
        <Slot.Slottable>{children}</Slot.Slottable>
      </Slot.Root>
    );
  }
  return (
    <button type={type} {...shared}>
      {content}
    </button>
  );
}
