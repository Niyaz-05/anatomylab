import { useEffect, useState } from 'react';
import { Button } from '@/design-system';
import styles from './Models.module.css';

/** After this long the loader says that the connection may be slow. Ours: the recording shows such a word, not when it comes (INT-132). */
const SLOW_MS = 8000;

export interface ModelLoaderProps {
  name: string;
  /** 0 to 1. */
  progress: number;
  failed: boolean;
  onCancel: () => void;
  onRetry: () => void;
}

/**
 * What stands over the view while a detailed model is fetched (F-23, INT-117,
 * DR-13, DR-46): how far it is, a way out, and a word when it takes long. The
 * model behind it stays as it is until the new one has arrived.
 */
export function ModelLoader({ name, progress, failed, onCancel, onRetry }: ModelLoaderProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
    }, SLOW_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const percent = Math.round(progress * 100);
  return (
    <div className={styles.loader} role={failed ? 'alert' : 'status'}>
      {failed ? (
        <p>{name} could not be loaded.</p>
      ) : (
        <>
          <p>
            Preparing {name}… {percent}%
          </p>
          <progress max={100} value={percent} aria-label={`Loading ${name}`} />
          {slow ? (
            <p className={styles.slow}>This takes longer than usual. The connection may be slow.</p>
          ) : null}
        </>
      )}
      <div className={styles.loaderButtons}>
        {failed ? (
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
