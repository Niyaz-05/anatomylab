import { useEffect, useRef } from 'react';
import { table } from '@/features/anatomy/anatomy';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { actions } from '@/stores/actions';
import { type LabelSide, newId, useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import type { PicturePoint } from '@/viewer';
import { RoundButton } from './RoundButton';
import { ToolFrame } from './ToolFrame';
import styles from './Tools.module.css';
import { usePointerTool } from './usePointerTool';

/** How far a press may travel and still be a click, in CSS pixels. */
const CLICK_REACH = 6;

/** Puts a label on what is under a place of the view. */
function labelAt(at: PicturePoint): void {
  const { handle } = useViewerAccess.getState();
  const found = handle?.surfaceAt(at);
  const node = found ? table.nodeForMesh(found.meshId) : undefined;
  if (!handle || !found || !node) return;
  actions.addLabel(
    {
      id: newId('label'),
      nodeId: node.id,
      point: found.point,
      side: useToolsStore.getState().labelSide,
      pose: handle.pose(),
    },
    node.name,
  );
}

const SIDES: readonly { side: LabelSide; label: string; shape: string }[] = [
  { side: 'left', label: 'Card to the left of the point', shape: 'M3 7h10l5 5-5 5H3z' },
  { side: 'right', label: 'Card to the right of the point', shape: 'M21 7H11l-5 5 5 5h10z' },
];

/**
 * Labels (F-34, D-73): a click on a structure puts a card with its name beside
 * it. The two round buttons choose the side the card stands on (ADD-90).
 *
 * From the keyboard (our design): with the focus on the 3D view, where the
 * arrow keys turn it, Enter labels what is in the middle of the view; a small
 * cross marks that place.
 */
export function LabelsTool() {
  const side = useToolsStore((state) => state.labelSide);
  const any = useAnnotationsStore((state) => state.labels.length > 0);
  const pressed = useRef<PicturePoint | null>(null);
  usePointerTool({
    down: (at) => {
      pressed.current = at;
    },
    move: () => undefined,
    up: (at) => {
      const from = pressed.current;
      pressed.current = null;
      if (from && Math.hypot(at.x - from.x, at.y - from.y) <= CLICK_REACH) labelAt(from);
    },
    cancel: () => {
      pressed.current = null;
    },
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const { target } = event;
      if (event.key !== 'Enter' || event.repeat || !(target instanceof HTMLElement)) return;
      if (target.getAttribute('role') !== 'application') return;
      const size = useViewerAccess.getState().handle?.size();
      if (size) labelAt({ x: size.width / 2, y: size.height / 2 });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <ToolFrame
      title="Labels"
      clear={
        any
          ? {
              label: 'Clear labels',
              onClear: () => {
                actions.annotate('Clear the labels', { labels: [] });
              },
            }
          : undefined
      }
      overlay={<span className={styles.middleMark} aria-hidden="true" />}
      options={SIDES.map((choice) => (
        <RoundButton
          key={choice.side}
          label={choice.label}
          pressed={side === choice.side}
          onClick={() => {
            useToolsStore.getState().set({ labelSide: choice.side });
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={choice.shape} fill="none" stroke="currentColor" strokeLinejoin="round" />
          </svg>
        </RoundButton>
      ))}
    >
      <p>
        Click a structure to label it.
        <span className="visually-hidden">
          {' '}
          With the keyboard: move to the 3D view, turn it with the arrow keys and press Enter to
          label what is in the middle.
        </span>
      </p>
    </ToolFrame>
  );
}
