import clsx from 'clsx';
import { Minus, Plus } from 'lucide-react';
import { useId } from 'react';
import styles from './Controls.module.css';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Text shown for a value, e.g. "Layer 2 of 5". */
  format?: (value: number) => string;
  decreaseLabel?: string;
  increaseLabel?: string;
  orientation?: 'horizontal' | 'vertical';
  /** "round": two round buttons without a box around them. */
  appearance?: 'boxed' | 'round';
  /** Keeps the value for assistive technology only, where it is written somewhere else. */
  valueHidden?: boolean;
  className?: string;
}

/**
 * A value with a minus and a plus button, e.g. the layer depth of a body
 * system. A button that cannot go further is dimmed and says so, but keeps the
 * keyboard focus: a button that became unusable under the finger of a keyboard
 * user would otherwise drop the focus to the start of the page.
 */
export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = String,
  decreaseLabel = 'Decrease',
  increaseLabel = 'Increase',
  orientation = 'horizontal',
  appearance = 'boxed',
  valueHidden = false,
  className,
}: StepperProps) {
  const id = useId();
  const clamp = (next: number): number => Math.min(max, Math.max(min, next));
  const atMin = value <= min;
  const atMax = value >= max;
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={clsx(
        styles.stepper,
        orientation === 'vertical' && styles.stepperVertical,
        appearance === 'round' && styles.stepperRound,
        className,
      )}
    >
      <span id={id} className={styles.visuallyHidden}>
        {label}
      </span>
      <button
        type="button"
        className={styles.stepButton}
        aria-label={decreaseLabel}
        aria-disabled={atMin || undefined}
        onClick={() => {
          if (!atMin) onChange(clamp(value - step));
        }}
      >
        <Minus aria-hidden="true" />
      </button>
      <output className={valueHidden ? styles.visuallyHidden : styles.stepValue} aria-live="polite">
        {format(value)}
      </output>
      <button
        type="button"
        className={styles.stepButton}
        aria-label={increaseLabel}
        aria-disabled={atMax || undefined}
        onClick={() => {
          if (!atMax) onChange(clamp(value + step));
        }}
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}
