import { House, Redo2, Undo2 } from 'lucide-react';
import { useMemo } from 'react';
import { Breadcrumb, IconButton } from '@/design-system';
import { breadcrumbOf, table } from '@/features/anatomy/anatomy';
import { actions } from '@/stores/actions';
import { useCameraStore } from '@/stores/camera';
import { useHistoryStore } from '@/stores/history';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import styles from './TopBar.module.css';

const selectCrumb = (id: string): void => {
  actions.select(id, table.require(id).name, { frame: 'structure' });
};

/**
 * Home, Undo, Redo and the path of the selection. As in the research (UI
 * Inventory §1), each button is shown only while it can do something: Home
 * when the view is not the default one, Undo and Redo when there is a step.
 */
export function TopBar() {
  const viewMoved = useCameraStore((state) => !state.isDefault);
  const undoLabel = useHistoryStore((state) => state.past.at(-1)?.label);
  const redoLabel = useHistoryStore((state) => state.future[0]?.label);
  const selectedId = useSelectionStore(selectPrimaryId);
  const crumbs = useMemo(
    () => (selectedId === undefined ? [] : breadcrumbOf(selectedId)),
    [selectedId],
  );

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
      {crumbs.length > 0 ? (
        <Breadcrumb
          label="Location of the selection"
          items={crumbs}
          onSelect={selectCrumb}
          className={styles.crumbs}
        />
      ) : null}
    </header>
  );
}
