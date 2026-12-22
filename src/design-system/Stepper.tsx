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
  className?: string;
}

/** A value with a minus and a plus button, e.g. the layer depth of a body system. */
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
  className,
}: StepperProps) {
  const id = useId();
  const clamp = (next: number): number => Math.min(max, Math.max(min, next));
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={clsx(
        styles.stepper,
        orientation === 'vertical' && styles.stepperVertical,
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
        disabled={value <= min}
        onClick={() => {
          onChange(clamp(value - step));
        }}
      >
        <Minus aria-hidden="true" />
      </button>
      <output className={styles.stepValue} aria-live="polite">
        {format(value)}
      </output>
      <button
        type="button"
        className={styles.stepButton}
        aria-label={increaseLabel}
        disabled={value >= max}
        onClick={() => {
          onChange(clamp(value + step));
        }}
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}
