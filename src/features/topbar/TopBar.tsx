import { House, Redo2, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Breadcrumb, IconButton } from '@/design-system';
import { breadcrumbOf } from '@/features/anatomy/anatomy';
import { chooseNode } from '@/features/anatomy/choose';
import { actions } from '@/stores/actions';
import { posesEqual, useCameraStore } from '@/stores/camera';
import { useHistoryStore } from '@/stores/history';
import { useSceneStore } from '@/stores/scene';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useVisibilityStore } from '@/stores/visibility';
import styles from './TopBar.module.css';
import { trailEndFor } from './trail';

/**
 * Home, Undo, Redo and the path of the selection. As in the research (UI
 * Inventory §1), each button is shown only while it can do something: Home
 * when the view is not the default one, Undo and Redo when there is a step.
 * The level of the path that is selected is marked. While a tool is in use
 * the path is away (ADD-85).
 */
export function TopBar({ pathHidden = false }: { pathHidden?: boolean }) {
  // Home leads to the view of the whole body, of the region that is shown, or of
  // the detailed model.
  const pose = useCameraStore((state) => state.pose);
  const modelHome = useSceneStore((state) => state.home);
  const regionHome = useVisibilityStore((state) => state.region?.home);
  const viewMoved = !posesEqual(pose, regionHome ?? modelHome);
  const undoLabel = useHistoryStore((state) => state.past.at(-1)?.label);
  const redoLabel = useHistoryStore((state) => state.future[0]?.label);
  const selectedId = useSelectionStore(selectPrimaryId);
  // The path can reach beyond the selection: see `trailEndFor`. It is worked
  // out from the selection while drawing, so it is never one step behind.
  const [trailEnd, setTrailEnd] = useState<string | undefined>(undefined);
  const end = trailEndFor(selectedId, trailEnd);
  if (end !== trailEnd) setTrailEnd(end);
  const crumbs = useMemo(() => (end === undefined ? [] : breadcrumbOf(end)), [end]);

  return (
    <header className={styles.bar}>
      <div className={styles.controls}>
        {viewMoved ? (
          <IconButton
            label="Home"
            showLabel
            icon={<House />}
            title="Back to the front view"
            onClick={() => {
              actions.home();
            }}
          />
        ) : null}
        {undoLabel !== undefined ? (
          <IconButton
            label="Undo"
            showLabel
            icon={<Undo2 />}
            title={`Undo: ${undoLabel} (Ctrl+Z)`}
            onClick={() => {
              actions.undo();
            }}
          />
        ) : null}
        {redoLabel !== undefined ? (
          <IconButton
            label="Redo"
            showLabel
            icon={<Redo2 />}
            title={`Redo: ${redoLabel} (Ctrl+Y)`}
            onClick={() => {
              actions.redo();
            }}
          />
        ) : null}
      </div>
      {crumbs.length > 0 && !pathHidden ? (
        <Breadcrumb
          label="Location of the selection"
          items={crumbs}
          currentId={selectedId}
          onSelect={chooseNode}
          className={styles.crumbs}
        />
      ) : null}
    </header>
  );
}
