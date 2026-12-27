import { useEffect, useMemo, useRef, useState } from 'react';
import { TabList, TabPanel, TabsRoot } from '@/design-system';
import { TAB_LABELS } from '@/domain/content/tabs';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useNodeContent } from '@/features/anatomy/content';
import { type RegionFamily, useStudyStore } from '@/stores/study';
import { paintOf, type Region, regionMeshIds, regionsOf } from './regions';
import styles from './Study.module.css';
import { StudyFrame } from './StudyFrame';
import { Thumbnail } from './Thumbnail';
import { FROM_THE_FRONT } from './views';

/** Side of the picture on a card of the viewer, in CSS pixels. */
const PICTURE = 88;
/** What is left free above the chosen card when the list is moved to it. */
const CARD_GAP = 8;

const choose = (regionId: string): void => {
  useStudyStore.getState().chooseRegion(regionId);
};

function RegionCard({
  node,
  regions,
  region,
  meshIds,
  chosen,
}: {
  node: AnatomyNode;
  regions: readonly Region[];
  region: Region;
  meshIds: readonly string[];
  chosen: boolean;
}) {
  const paint = useMemo(() => paintOf(node, regions, region.id), [node, regions, region.id]);
  return (
    <li>
      <button
        type="button"
        className={styles.card}
        aria-current={chosen ? 'true' : undefined}
        onClick={() => {
          choose(region.id);
        }}
      >
        <Thumbnail meshIds={meshIds} direction={FROM_THE_FRONT} size={PICTURE} paint={paint} />
        <span>{region.name}</span>
      </button>
    </li>
  );
}

/**
 * The viewer of one list of a bone (F-16, F-18; `08_04`, `14_19`): the bone by
 * itself with the places of the list marked on it and the chosen one in the
 * colour of the selection. At the left the list as cards, and behind a second
 * tab what is written about the chosen place.
 */
export function RegionViewer({
  node,
  family,
  regionId,
}: {
  node: AnatomyNode;
  family: RegionFamily;
  regionId: string;
}) {
  const state = useNodeContent(node);
  const [tab, setTab] = useState('list');
  const enlarged = useStudyStore((store) => store.enlarged);
  const listRef = useRef<HTMLUListElement>(null);
  const content = state.status === 'ready' ? state.content : undefined;
  const regions = useMemo(() => regionsOf(node, content, family), [node, content, family]);
  const meshIds = useMemo(() => regionMeshIds(node, regions), [node, regions]);
  const chosen = regions.find((region) => region.id === regionId);
  const label = TAB_LABELS[family];
  const ready = regions.length > 0;

  // A long list is moved so that the chosen card stands at its top (ADD-81),
  // also when it comes back from behind the text or an enlarged picture.
  useEffect(() => {
    const card = listRef.current?.querySelector('[aria-current="true"]');
    const column = listRef.current?.closest('[data-column]');
    if (!ready || enlarged || tab !== 'list' || !card || !column) return;
    const above = card.getBoundingClientRect().top - column.getBoundingClientRect().top;
    column.scrollTop += above - CARD_GAP;
  }, [ready, enlarged, tab]);

  return (
    <TabsRoot value={tab} onValueChange={setTab} bare>
      <StudyFrame
        kind="regions"
        title={`${label}: ${node.name}`}
        name={chosen?.name ?? node.name}
        subtitle={chosen?.latinName ? `(${chosen.latinName})` : undefined}
        closeLabel={`Close ${label}`}
        columnHead={
          <TabList
            label={`${label} of ${node.name}`}
            tabs={[
              { id: 'list', label },
              { id: 'description', label: 'Description' },
            ]}
            even
          />
        }
        columnFoot={
          <p className={styles.computed}>
            Where a place lies is worked out from the shape of the bone. It is approximate.
          </p>
        }
      >
        <TabPanel id="list" focusable={false}>
          <ul ref={listRef} className={styles.cards} aria-label={`${label} of ${node.name}`}>
            {regions.map((region) => (
              <RegionCard
                key={region.id}
                node={node}
                regions={regions}
                region={region}
                meshIds={meshIds}
                chosen={region.id === regionId}
              />
            ))}
          </ul>
        </TabPanel>
        <TabPanel id="description">
          <div className={styles.regionText}>
            {content?.sample ? (
              <p className={styles.sample}>
                Sample text written for development. It will be replaced by reviewed content.
              </p>
            ) : null}
            <p>{chosen?.text ?? 'Nothing has been written about this place yet.'}</p>
          </div>
        </TabPanel>
      </StudyFrame>
    </TabsRoot>
  );
}
