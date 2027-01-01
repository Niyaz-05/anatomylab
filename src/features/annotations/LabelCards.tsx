import { Ellipsis, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { QuickFacts } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { table } from '@/features/anatomy/anatomy';
import { useNodeContent } from '@/features/anatomy/content';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { actions } from '@/stores/actions';
import { type Label, useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import styles from './Annotations.module.css';
import { CARD_WIDTH, isSameView, type LabelPlace, placeLabel } from './labelPlace';
import type { LayerSize } from './useLayerSize';

/** Cards keep clear of the banner of a tool; they stay where they are when it goes. */
const TOP = 52;

/**
 * Which labels belong to the view as it stands. The 3D view tells of every
 * change; the cards are drawn anew only when the answer is another one.
 */
function useLabelsInView(labels: readonly Label[]): ReadonlySet<string> {
  const handle = useViewerAccess((state) => state.handle);
  const [key, setKey] = useState('');
  useEffect(() => {
    if (!handle || labels.length === 0) return;
    const look = (): void => {
      const pose = handle.pose();
      setKey(
        labels
          .filter((label) => isSameView(label.pose, pose))
          .map((label) => label.id)
          .join(' '),
      );
    };
    look();
    return handle.onViewChange(look);
  }, [handle, labels]);
  return new Set(key.split(' '));
}

/** The one fact that says most, where a structure has Quick Facts and no text. */
function inShort(facts: QuickFacts | undefined): string | undefined {
  if (facts?.supplies) return `Supplies: ${facts.supplies}`;
  if (facts?.drains) return `Drains: ${facts.drains}`;
  return facts?.action ?? facts?.role;
}

/** The text of the description, opened inside the card (ADD-91). */
function CardText({ node }: { node: AnatomyNode }) {
  const state = useNodeContent(node);
  const summary =
    state.status === 'ready'
      ? (state.content?.description?.summary ??
        inShort(state.content?.description?.quickFacts) ??
        'No description has been written for this structure yet.')
      : state.status === 'error'
        ? 'The description could not be loaded.'
        : 'Loading the description…';
  return <p className={styles.cardText}>{summary}</p>;
}

function LabelCard({
  label,
  node,
  place,
  state,
}: {
  label: Label;
  node: AnatomyNode;
  place: LabelPlace;
  /** "bright": the last one made or chosen. "dim": made in another view. */
  state: 'bright' | 'grey' | 'dim';
}) {
  const inTool = useToolsStore((tools) => tools.active !== null);
  const [open, setOpen] = useState(false);
  const bright = state === 'bright';
  return (
    <div
      className={styles.card}
      style={{ left: place.x, top: place.y, width: CARD_WIDTH }}
      data-state={state}
      role="group"
      aria-label={`Label: ${node.name}`}
    >
      <button
        type="button"
        className={styles.cardName}
        aria-pressed={bright}
        title={state === 'dim' ? 'Go back to the view of this label' : undefined}
        onClick={() => {
          actions.chooseLabel(label, node.name);
        }}
      >
        <strong>{node.name}</strong>
        {node.latinName ? <em lang="la">({node.latinName})</em> : null}
      </button>
      {bright && open && !inTool ? <CardText node={node} /> : null}
      {bright && !inTool ? (
        <button
          type="button"
          className={styles.cardMore}
          aria-label="Description"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <Ellipsis aria-hidden="true" />
        </button>
      ) : null}
      {bright ? (
        <button
          type="button"
          className={styles.cardClose}
          aria-label={`Remove the label ${node.name}`}
          onClick={() => {
            actions.removeLabel(label.id, node.name);
          }}
        >
          <X aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * The labels (F-34, D-73). Each belongs to the view it was made in: its card
 * stands beside its point as seen from there. In another view the cards stay
 * where they are, dim and without their lines (ADD-91).
 */
export function LabelCards({ view }: { view: LayerSize }) {
  const labels = useAnnotationsStore((state) => state.labels);
  const activeId = useAnnotationsStore((state) => state.activeLabelId);
  const handle = useViewerAccess((state) => state.handle);
  const inView = useLabelsInView(labels);
  if (!handle || view.width === 0) return null;
  const cards = labels.flatMap((label) => {
    const node = table.get(label.nodeId);
    const point = handle.project(label.point, label.pose);
    if (!node || !point) return [];
    const state = !inView.has(label.id) ? 'dim' : label.id === activeId ? 'bright' : 'grey';
    return [{ label, node, state, place: placeLabel(point, label.side, view, TOP) } as const];
  });
  return (
    <>
      <svg className={styles.leaders} aria-hidden="true">
        {cards.map(({ label, state, place }) =>
          state === 'dim' ? null : (
            <polyline
              key={label.id}
              data-state={state}
              points={place.line.map(([x, y]) => `${x},${y}`).join(' ')}
            />
          ),
        )}
      </svg>
      {cards.map(({ label, node, state, place }) => (
        <LabelCard key={label.id} label={label} node={node} state={state} place={place} />
      ))}
    </>
  );
}
