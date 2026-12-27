import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Tools.module.css';

export interface RoundButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  /** Given: the button is one of several ways, and this says whether it is the one in use. */
  pressed?: boolean;
  children: ReactNode;
}

/** A round button that lies over the view: a way of a tool, or something to do with a line. */
export function RoundButton({ label, pressed, className, children, ...rest }: RoundButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={clsx(styles.round, className)}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
    >
      {children}
    </button>
  );
}
