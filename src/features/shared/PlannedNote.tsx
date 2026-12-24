import type { ReactNode } from 'react';
import styles from './PlannedNote.module.css';

export interface PlannedNoteProps {
  /** Roadmap phase that delivers the feature. Without it the note says that this is not decided. */
  phase?: number;
  children: ReactNode;
}

/** Marks a part of the screen whose feature belongs to a later phase of the roadmap. */
export function PlannedNote({ phase, children }: PlannedNoteProps) {
  return (
    <div className={styles.note}>
      <span className={styles.tag}>
        {phase === undefined ? 'Not decided yet' : `Planned · Phase ${phase}`}
      </span>
      <p>{children}</p>
    </div>
  );
}
