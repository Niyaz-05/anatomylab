import { useMemo } from 'react';
import { Button } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { arteriesOf } from '@/features/anatomy/supplyFile';
import { type SupplyPath, useStudyStore } from '@/stores/study';
import { SUPPLY_PATHS, supplyPicture } from './arteries';
import styles from './Study.module.css';
import { StudyFrame } from './StudyFrame';
import { Thumbnail } from './Thumbnail';
import { useMuscleSide } from './useAttachments';

/** Side of the picture on a card of the viewer, in CSS pixels. */
const PICTURE = 88;

function PathCard({
  node,
  path,
  name,
  chosen,
}: {
  node: AnatomyNode;
  path: SupplyPath;
  name: string;
  chosen: boolean;
}) {
  const meshIds = useMemo(() => supplyPicture(node, path), [node, path]);
  const direction = useMuscleSide(node);
  return (
    <li>
      <button
        type="button"
        className={styles.card}
        aria-current={chosen ? 'true' : undefined}
        onClick={() => {
          useStudyStore.getState().choosePath(path);
        }}
      >
        <Thumbnail meshIds={meshIds} direction={direction} size={PICTURE} />
        <span>{name}</span>
      </button>
    </li>
  );
}

/**
 * The viewer of the arteries of a muscle (F-53, DR-50, INT-172; `16_09`): two
 * cards at the left and under them the list ARTERIAL SUPPLY.
 *
 * Ours (not observed): an artery the data set lacks is named too and marked,
 * so that the list does not look complete when the picture is not; and the
 * button that makes the muscle translucent, because most arteries run under it.
 */
export function ArteryViewer({
  node,
  path,
  bare,
}: {
  node: AnatomyNode;
  path: SupplyPath;
  bare: boolean;
}) {
  const arteries = arteriesOf(node.id);
  const incomplete = arteries.some((artery) => artery.node === undefined);
  const name = SUPPLY_PATHS.find(({ id }) => id === path)?.name ?? node.name;
  return (
    <StudyFrame
      kind="arteries"
      title={`Arteries: ${node.name}`}
      name={name}
      closeLabel="Close Arteries"
      columnHead={<p className={styles.modeName}>Arteries</p>}
      columnFoot={
        <>
          <Button
            size="sm"
            pressed={bare}
            className={styles.footAction}
            onClick={() => {
              useStudyStore.getState().setBare(!bare);
            }}
          >
            See through the muscle
          </Button>
          <p className={styles.computed}>
            {incomplete ? 'The model does not have every artery of this muscle. ' : ''}
            The list has not been checked by an anatomist.
          </p>
        </>
      }
    >
      <ul className={styles.cards} aria-label={`Views of the arteries of ${node.name}`}>
        {SUPPLY_PATHS.map((entry) => (
          <PathCard
            key={entry.id}
            node={node}
            path={entry.id}
            name={entry.name}
            chosen={entry.id === path}
          />
        ))}
      </ul>
      <section className={styles.supply} aria-labelledby="arterial-supply">
        <h3 id="arterial-supply">Arterial supply</h3>
        <ul>
          {arteries.map((artery) => (
            <li key={artery.name} data-missing={artery.node === undefined ? 'true' : undefined}>
              {artery.name}
              {artery.node === undefined ? <span> (not in the model)</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </StudyFrame>
  );
}
