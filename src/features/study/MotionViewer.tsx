import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useReducedMotion } from '@/features/settings/useReducedMotion';
import { useStudyStore } from '@/stores/study';
import type { MotionItem } from './motion';
import { MotionPlayer } from './MotionPlayer';
import styles from './Study.module.css';
import { StudyFrame } from './StudyFrame';
import { Thumbnail } from './Thumbnail';
import { useMotions } from './useMotions';

/** Side of the picture on a card of the viewer, in CSS pixels. */
const PICTURE = 88;

function MotionCard({ item, chosen }: { item: MotionItem; chosen: boolean }) {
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
        className={styles.card}
        aria-current={chosen ? 'true' : undefined}
        onClick={() => {
          useStudyStore.getState().chooseMotion(item.id);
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

/**
 * The viewer of the movements of a muscle (F-51, DR-51, INT-162; `15_15`,
 * `15_16`): the muscle on the skeleton, the joint going through the movement,
 * at the left the list, and under the picture the angle and the range.
 *
 * In the reference every movement is fetched first, with a percentage and
 * CANCEL (INT-163). Ours is worked out from the model that is already there,
 * so there is nothing to wait for and nothing to give up.
 */
export function MotionViewer({ node, motionId }: { node: AnatomyNode; motionId: string }) {
  const state = useMotions(node);
  const calm = useReducedMotion();
  const items = state.status === 'ready' ? state.items : [];
  const chosen = items.find(({ id }) => id === motionId);
  return (
    <StudyFrame
      kind="motion"
      title={`Motion: ${node.name}`}
      name={node.name}
      closeLabel="Close Motion"
      columnHead={<p className={styles.modeName}>Motion</p>}
      columnFoot={
        <p className={styles.computed}>
          The movement is worked out from the model. It shows how the muscle pulls, not how far a
          person can move.
        </p>
      }
      pictureFoot={
        chosen ? (
          <>
            <MotionPlayer key={chosen.id} item={chosen} calm={calm} />
            <p className={styles.range}>
              <strong>Range of Motion:</strong> {chosen.motion.readout} {chosen.motion.range}
              {chosen.motion.note ? <span> {chosen.motion.note}</span> : null}
            </p>
          </>
        ) : null
      }
    >
      {state.status === 'error' ? (
        <p className={styles.note} role="alert">
          The list could not be loaded.
        </p>
      ) : null}
      <ul className={styles.cards} aria-label={`Movements of ${node.name}`}>
        {items.map((item) => (
          <MotionCard key={item.id} item={item} chosen={item.id === motionId} />
        ))}
      </ul>
    </StudyFrame>
  );
}
