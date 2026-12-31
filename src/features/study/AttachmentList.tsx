import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useStudyStore } from '@/stores/study';
import { type AttachmentItem, attachmentPaint, pictureMeshIds } from './attachments';
import { openStudy, recentRow } from './open';
import styles from './Study.module.css';
import { Thumbnail } from './Thumbnail';
import { useAttachments } from './useAttachments';

/** Side of the small picture of a row, in CSS pixels. */
const PICTURE = 40;

function AttachmentRow({
  node,
  item,
  recent,
}: {
  node: AnatomyNode;
  item: AttachmentItem;
  recent: boolean;
}) {
  const paint = useMemo(() => attachmentPaint(item), [item]);
  const meshIds = useMemo(() => pictureMeshIds(item), [item]);
  return (
    <li>
      <button
        type="button"
        className={styles.regionRow}
        data-place={item.id}
        data-recent={recent ? 'true' : undefined}
        onClick={() => {
          openStudy(
            { kind: 'attachments', nodeId: node.id, placeId: item.id, bare: false },
            recentRow,
          );
        }}
      >
        <Thumbnail meshIds={meshIds} direction={item.placeDirection} size={PICTURE} paint={paint} />
        <span>{item.name}</span>
      </button>
    </li>
  );
}

/**
 * The section O/I of a muscle: where it begins and where it ends (F-52,
 * INT-164). A row shows the bones of the place with the place painted on
 * them; a click opens the viewer.
 */
export function AttachmentList({ node }: { node: AnatomyNode }) {
  const state = useAttachments(node);
  const recentId = useStudyStore(({ recent }) =>
    recent && 'placeId' in recent ? recent.placeId : null,
  );
  const items = state.status === 'ready' ? state.items : undefined;
  if (state.status === 'error') {
    return (
      <p className={styles.note} role="alert">
        The list could not be loaded.
      </p>
    );
  }
  if (!items) {
    return (
      <p className={styles.note} role="status">
        Loading the list…
      </p>
    );
  }
  return (
    <ul className={styles.regionRows} aria-label={`Origin and insertion of ${node.name}`}>
      {items.map((item) => (
        <AttachmentRow key={item.id} node={node} item={item} recent={item.id === recentId} />
      ))}
    </ul>
  );
}
