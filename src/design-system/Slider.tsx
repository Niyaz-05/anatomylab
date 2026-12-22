import clsx from 'clsx';
import { Slider as RadixSlider } from 'radix-ui';
import { useId } from 'react';
import styles from './Controls.module.css';

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Called continuously while dragging. */
  onValueChange: (value: number) => void;
  /** Called once when the drag ends: the moment to record an undo step. */
  onValueCommit?: (value: number) => void;
  /** Formats the number shown next to the label. */
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
}

/** Single-thumb slider with a visible label and value. Arrow keys, Home and End work. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onValueChange,
  onValueCommit,
  format = String,
  disabled = false,
  className,
}: SliderProps) {
  const id = useId();
  return (
    <div className={clsx(styles.slider, className)}>
      <div className={styles.sliderHead}>
        <span id={id} className={styles.controlLabel}>
          {label}
        </span>
        <output className={styles.value}>{format(value)}</output>
      </div>
      <RadixSlider.Root
        className={styles.sliderRoot}
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={([next]) => {
          if (next !== undefined) onValueChange(next);
        }}
        onValueCommit={([next]) => {
          if (next !== undefined) onValueCommit?.(next);
        }}
      >
        <RadixSlider.Track className={styles.sliderTrack}>
          <RadixSlider.Range className={styles.sliderRange} />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          className={styles.sliderThumb}
          aria-labelledby={id}
          aria-valuetext={format(value)}
        />
      </RadixSlider.Root>
    </div>
  );
}
