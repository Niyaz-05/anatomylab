import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { type SupplyPath, useStudyStore } from '@/stores/study';
import { SUPPLY_PATHS, supplyPicture } from './arteries';
import { openStudy, recentRow } from './open';
import styles from './Study.module.css';
import { Thumbnail } from './Thumbnail';
import { useMuscleSide } from './useAttachments';

/** Side of the small picture of a row, in CSS pixels. */
const PICTURE = 40;

function PathRow({
  node,
  path,
  name,
  recent,
}: {
  node: AnatomyNode;
  path: SupplyPath;
  name: string;
  recent: boolean;
}) {
  const meshIds = useMemo(() => supplyPicture(node, path), [node, path]);
  const direction = useMuscleSide(node);
  return (
    <li>
      <button
        type="button"
        className={styles.regionRow}
        data-path={path}
        data-recent={recent ? 'true' : undefined}
        onClick={() => {
          openStudy({ kind: 'arteries', nodeId: node.id, path, bare: false }, recentRow);
        }}
      >
        <Thumbnail meshIds={meshIds} direction={direction} size={PICTURE} />
        <span>{name}</span>
      </button>
    </li>
  );
}

/** The section Arteries of a muscle: the two ways to look at what feeds it (F-53, INT-172). */
export function ArteryList({ node }: { node: AnatomyNode }) {
  const recentPath = useStudyStore(({ recent }) =>
    recent && 'path' in recent && recent.nodeId === node.id ? recent.path : null,
  );
  return (
    <ul className={styles.regionRows} aria-label={`Arterial supply of ${node.name}`}>
      {SUPPLY_PATHS.map(({ id, name }) => (
        <PathRow key={id} node={node} path={id} name={name} recent={id === recentPath} />
      ))}
    </ul>
  );
}
