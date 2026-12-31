import { useMemo, useState } from 'react';
import { Button, TabList, TabPanel, TabsRoot } from '@/design-system';
import { TAB_LABELS } from '@/domain/content/tabs';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useStudyStore } from '@/stores/study';
import { type AttachmentItem, attachmentPaint, pictureMeshIds } from './attachments';
import styles from './Study.module.css';
import { StudyFrame } from './StudyFrame';
import { Thumbnail } from './Thumbnail';
import { useAttachments } from './useAttachments';

/** Side of the picture on a card of the viewer, in CSS pixels. */
const PICTURE = 88;

function AttachmentCard({ item, chosen }: { item: AttachmentItem; chosen: boolean }) {
  const paint = useMemo(() => attachmentPaint(item), [item]);
  const meshIds = useMemo(() => pictureMeshIds(item), [item]);
  return (
    <li>
      <button
        type="button"
        className={styles.card}
        aria-current={chosen ? 'true' : undefined}
        onClick={() => {
          useStudyStore.getState().choosePlace(item.id);
        }}
      >
        <Thumbnail meshIds={meshIds} direction={item.placeDirection} size={PICTURE} paint={paint} />
        <span>{item.name}</span>
      </button>
    </li>
  );
}

/**
 * The viewer of origin and insertion (F-52, DR-50, INT-164; `15_20` to
 * `15_22`): the muscle on the skeleton with the chosen end marked, at the left
 * the list of its origins and insertions, and behind a second tab one sentence
 * about the place.
 *
 * Ours (not observed): the button that takes the muscle away, so that a place
 * it covers can be seen, and the line that says the places are an estimate.
 */
export function AttachmentViewer({
  node,
  placeId,
  bare,
}: {
  node: AnatomyNode;
  placeId: string;
  bare: boolean;
}) {
  const state = useAttachments(node);
  const [tab, setTab] = useState('list');
  const items = state.status === 'ready' ? state.items : undefined;
  const chosen = items?.find((item) => item.id === placeId);
  const label = TAB_LABELS.attachments;
  const measured = chosen !== undefined && chosen.places.length > 0;

  return (
    <TabsRoot value={tab} onValueChange={setTab} bare>
      <StudyFrame
        kind="attachments"
        title={`${label}: ${node.name}`}
        name={chosen?.name ?? node.name}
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
          <>
            <Button
              size="sm"
              pressed={bare}
              className={styles.footAction}
              onClick={() => {
                useStudyStore.getState().setBare(!bare);
              }}
            >
              Bones only
            </Button>
            <p className={styles.computed}>
              {chosen && !measured
                ? 'This end reaches no bone of the model, so nothing is marked.'
                : 'Where the muscle is attached is worked out from the model. It is approximate.'}
            </p>
          </>
        }
      >
        <TabPanel id="list" focusable={false}>
          {state.status === 'error' ? (
            <p className={styles.note} role="alert">
              The list could not be loaded.
            </p>
          ) : null}
          <ul className={styles.cards} aria-label={`Origin and insertion of ${node.name}`}>
            {(items ?? []).map((item) => (
              <AttachmentCard key={item.id} item={item} chosen={item.id === placeId} />
            ))}
          </ul>
        </TabPanel>
        <TabPanel id="description">
          <div className={styles.regionText}>
            <p className={styles.sample}>
              Sample text written for development. It will be replaced by reviewed content.
            </p>
            <p>{chosen?.text ?? 'Nothing has been written about this place yet.'}</p>
          </div>
        </TabPanel>
      </StudyFrame>
    </TabsRoot>
  );
}
