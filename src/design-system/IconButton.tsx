import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name. Shown under the icon when `showLabel` is set, otherwise as a tooltip. */
  label: string;
  icon: ReactNode;
  showLabel?: boolean;
  /** Second line under the label, e.g. the state of a system ("Off", "Bone"). */
  caption?: string;
  /** Makes the button a toggle and reports its state to assistive technology. */
  pressed?: boolean;
  /** Text for a small dot badge, e.g. "Some structures are hidden". */
  badge?: string;
  size?: 'md' | 'lg';
}

export function IconButton({
  label,
  icon,
  showLabel = false,
  caption,
  pressed,
  badge,
  size = 'md',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const name = [label, caption, badge].filter(Boolean).join(', ');
  return (
    <button
      type={type}
      className={clsx(styles.button, styles[size], showLabel && styles.stacked, className)}
      aria-label={name}
      aria-pressed={pressed}
      title={showLabel ? undefined : label}
      {...rest}
    >
      <span className={styles.icon} aria-hidden="true">
        {icon}
        {badge ? <span className={styles.badge} data-testid="badge" /> : null}
      </span>
      {showLabel ? (
        <span className={styles.text} aria-hidden="true">
          {caption ? <span className={styles.caption}>{caption}</span> : null}
          <span className={styles.label}>{label}</span>
        </span>
      ) : null}
    </button>
  );
}
