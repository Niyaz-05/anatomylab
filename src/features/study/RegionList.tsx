import { useMemo } from 'react';
import { TAB_LABELS } from '@/domain/content/tabs';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useNodeContent } from '@/features/anatomy/content';
import { type RegionFamily, useStudyStore } from '@/stores/study';
import { openStudy, recentRow } from './open';
import { paintOf, type Region, regionMeshIds, regionsOf } from './regions';
import styles from './Study.module.css';
import { Thumbnail } from './Thumbnail';
import { FROM_THE_FRONT } from './views';

/** Side of the small picture of a row, in CSS pixels. */
const PICTURE = 40;

function RegionRow({
  node,
  regions,
  region,
  meshIds,
  recent,
}: {
  node: AnatomyNode;
  regions: readonly Region[];
  region: Region;
  meshIds: readonly string[];
  recent: boolean;
}) {
  const paint = useMemo(() => paintOf(node, regions, region.id), [node, regions, region.id]);
  return (
    <li>
      <button
        type="button"
        className={styles.regionRow}
        data-region={region.id}
        data-recent={recent ? 'true' : undefined}
        onClick={() => {
          openStudy(
            { kind: 'regions', nodeId: node.id, family: region.family, regionId: region.id },
            recentRow,
          );
        }}
      >
        <Thumbnail meshIds={meshIds} direction={FROM_THE_FRONT} size={PICTURE} paint={paint} />
        <span>{region.name}</span>
      </button>
    </li>
  );
}

/**
 * One of the lists of a bone in the selection sheet: its parts, surfaces,
 * landmarks, sutures or measuring points (F-16 to F-20). A row shows the bone
 * with the place marked on it, and its name; a click opens the viewer of the
 * list with that place chosen (INT-049, INT-145). The row the viewer was last
 * opened from keeps a frame (ADD-81).
 *
 * Seen for Parts and Landmarks. That the rows of the other three lists open
 * the same kind of viewer is our reading: nothing was clicked there (INT-050).
 */
export function RegionList({ node, family }: { node: AnatomyNode; family: RegionFamily }) {
  const state = useNodeContent(node);
  const recentId = useStudyStore(({ recent }) =>
    recent && 'regionId' in recent ? recent.regionId : null,
  );
  const content = state.status === 'ready' ? state.content : undefined;
  const regions = useMemo(() => regionsOf(node, content, family), [node, content, family]);
  const meshIds = useMemo(() => regionMeshIds(node, regions), [node, regions]);

  if (state.status === 'loading') {
    return (
      <p className={styles.note} role="status">
        Loading the list…
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p className={styles.note} role="alert">
        The list could not be loaded.
      </p>
    );
  }
  if (regions.length === 0) return <p className={styles.note}>Nothing is listed here yet.</p>;
  return (
    <ul className={styles.regionRows} aria-label={`${TAB_LABELS[family]} of ${node.name}`}>
      {regions.map((region) => (
        <RegionRow
          key={region.id}
          node={node}
          regions={regions}
          region={region}
          meshIds={meshIds}
          recent={region.id === recentId}
        />
      ))}
    </ul>
  );
}
