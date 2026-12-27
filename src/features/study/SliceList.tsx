import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { useStudyStore } from '@/stores/study';
import { openStudy, recentRow } from './open';
import { SectionCanvas } from './SectionCanvas';
import { sliceLevelsOf } from './slices';
import { SlicesNote } from './SlicesNote';
import styles from './Study.module.css';

/** Side of the small picture of a row, in CSS pixels. */
const PICTURE = 40;

/**
 * The Slices section of the selection sheet (F-21, `06_17`, `14_33`): "Slice 1"
 * to "Slice n", each with a small picture of its cut. A click opens Slices
 * Mode at that slice.
 */
export function SliceList({ node }: { node: AnatomyNode }) {
  const handle = useViewerAccess((access) => access.handle);
  const revision = useViewerAccess((access) => access.revision);
  const recentSlice = useStudyStore(({ recent }) =>
    recent?.nodeId === node.id && 'slice' in recent ? recent.slice : null,
  );
  // The heights follow the model the view has; `revision` says when it has changed.
  const levels = useMemo(
    () => (handle ? sliceLevelsOf(handle, node) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [handle, node, revision],
  );
  if (levels.length === 0) return <SlicesNote />;
  return (
    <ol className={styles.regionRows} aria-label={`Slices of ${node.name}`}>
      {levels.map((level, slice) => (
        <li key={level}>
          <button
            type="button"
            className={styles.regionRow}
            data-slice={slice}
            data-recent={slice === recentSlice ? 'true' : undefined}
            onClick={() => {
              openStudy({ kind: 'slices', nodeId: node.id, slice }, recentRow);
            }}
          >
            <SectionCanvas node={node} level={level} size={PICTURE} />
            <span>Slice {slice + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
