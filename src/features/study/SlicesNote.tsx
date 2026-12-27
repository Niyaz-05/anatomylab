import { useViewerAccess } from '@/features/viewport/viewerAccess';
import styles from './Study.module.css';

/** Stands in place of the slices while there is no model to cut, and says whether one is coming. */
export function SlicesNote() {
  const unavailable = useViewerAccess((access) => access.unavailable);
  return (
    <p className={styles.note} role="status">
      {unavailable
        ? 'There are no slices: the model is not loaded.'
        : 'The slices are being prepared…'}
    </p>
  );
}
