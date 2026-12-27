import { useState } from 'react';
import { INK_COLOURS, INK_WIDTHS, type InkChoice } from '@/stores/tools';
import styles from './Tools.module.css';

/**
 * The round swatch of a pen (ADD-94). It opens a dark strip: six colours to
 * its left, four widths to its right and an upright slider above it, for how
 * much shows through the line (what the slider does was not tried: our design).
 */
export function InkPicker({
  ink,
  onChange,
}: {
  ink: InkChoice;
  onChange: (ink: InkChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const colour = INK_COLOURS.find(({ value }) => value === ink.colour);
  const swatch = (
    <button
      type="button"
      className={styles.swatch}
      aria-expanded={open}
      aria-label={`Colour and width: ${colour?.name ?? 'own colour'}, ${ink.width} pixels`}
      title="Colour and width"
      onClick={() => {
        setOpen(!open);
      }}
    >
      <span style={{ background: ink.colour, opacity: ink.opacity }} />
    </button>
  );
  if (!open) return swatch;
  return (
    <div className={styles.ink}>
      <label className={styles.strength}>
        <span className="visually-hidden">Strength of the line</span>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.round(ink.opacity * 100)}
          aria-valuetext={`${Math.round(ink.opacity * 100)} %`}
          onChange={(event) => {
            onChange({ ...ink, opacity: Number(event.target.value) / 100 });
          }}
        />
      </label>
      <div className={styles.inkRow}>
        <div className={styles.inkGroup} role="group" aria-label="Colour">
          {INK_COLOURS.map(({ name, value }) => (
            <button
              key={value}
              type="button"
              className={styles.colour}
              aria-label={name}
              aria-pressed={ink.colour === value}
              title={name}
              onClick={() => {
                onChange({ ...ink, colour: value });
              }}
            >
              <span style={{ background: value }} />
            </button>
          ))}
        </div>
        {swatch}
        <div className={styles.inkGroup} role="group" aria-label="Width">
          {INK_WIDTHS.map((width) => (
            <button
              key={width}
              type="button"
              className={styles.colour}
              aria-label={`${width} pixels`}
              aria-pressed={ink.width === width}
              title={`${width} pixels`}
              onClick={() => {
                onChange({ ...ink, width });
              }}
            >
              <span className={styles.dot} style={{ width, height: width }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
