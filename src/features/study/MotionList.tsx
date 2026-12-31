import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useStudyStore } from '@/stores/study';
import type { MotionItem } from './motion';
import { openStudy, recentRow } from './open';
import styles from './Study.module.css';
import { Thumbnail } from './Thumbnail';
import { useMotions } from './useMotions';

/** Side of the small picture of a row, in CSS pixels. */
const PICTURE = 40;

function MotionRow({
  node,
  item,
  recent,
}: {
  node: AnatomyNode;
  item: MotionItem;
  recent: boolean;
}) {
  // The picture shows the joint half of the way.
  const motion = useMemo(
    () => ({
      motion: item.stage,
      angle: item.turnFor((item.motion.from + item.motion.to) / 2),
    }),
    [item],
  );
  return (
    <li>
      <button
        type="button"
        className={styles.regionRow}
        data-motion={item.id}
        data-recent={recent ? 'true' : undefined}
        onClick={() => {
          openStudy({ kind: 'motion', nodeId: node.id, motionId: item.id }, recentRow);
        }}
      >
        <Thumbnail
          meshIds={item.pictureMeshIds}
          direction={item.direction}
          size={PICTURE}
          motion={motion}
        />
        <span>{item.name}</span>
      </button>
    </li>
  );
}

/** The section Motion of a muscle: the movements it makes (F-51, INT-162, `15_11`). */
export function MotionList({ node }: { node: AnatomyNode }) {
  const state = useMotions(node);
  const recentId = useStudyStore(({ recent }) =>
    recent && 'motionId' in recent ? recent.motionId : null,
  );
  if (state.status === 'error') {
    return (
      <p className={styles.note} role="alert">
        The list could not be loaded.
      </p>
    );
  }
  if (state.status === 'loading') {
    return (
      <p className={styles.note} role="status">
        Loading the list…
      </p>
    );
  }
  return (
    <ul className={styles.regionRows} aria-label={`Movements of ${node.name}`}>
      {state.items.map((item) => (
        <MotionRow key={item.id} node={node} item={item} recent={item.id === recentId} />
      ))}
    </ul>
  );
}
