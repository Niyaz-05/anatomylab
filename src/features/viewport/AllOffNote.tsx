import { useVisibilityStore } from '@/stores/visibility';
import styles from './ModelViewport.module.css';

/**
 * What the empty 3D view says while every body system is switched off. The
 * reference shows a line drawing of a figure there, a line that says so and a
 * smaller one that says what to do (ADD-59). The drawing and the words here
 * are our own.
 */
export function AllOffNote() {
  const allOff = useVisibilityStore((store) =>
    Object.values(store.systems).every((system) => !system.enabled),
  );
  return (
    // Always there, also while it has nothing to say: a screen reader
    // announces what changes in a line it already knows, not a line that
    // appears together with its first text.
    <div className={styles.allOffLine} role="status">
      {allOff ? (
        <div className={styles.allOff}>
          <svg
            className={styles.figure}
            viewBox="0 0 64 128"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="3 4"
            aria-hidden="true"
          >
            <circle cx="32" cy="12" r="8.5" />
            <path d="M32 20.5v5.5" />
            <path d="M12 66l3.5-30c.7-5.5 4.5-9 9.5-9h14c5 0 8.8 3.5 9.5 9L52 66" />
            <path d="M23 40v32l-2.5 50" />
            <path d="M41 40v32l2.5 50" />
            <path d="M23 72h18" />
            <path d="M32 78v44" />
          </svg>
          <p className={styles.allOffTitle}>Nothing is switched on</p>
          <p className={styles.allOffHint}>Choose a body system in the bar below to show it.</p>
        </div>
      ) : null}
    </div>
  );
}
