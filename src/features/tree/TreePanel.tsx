import { useMemo } from 'react';
import { Panel, Tree } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { actions } from '@/stores/actions';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useUiStore } from '@/stores/ui';
import { buildTreeRows } from './treeRows';
import styles from './TreePanel.module.css';

const select = (id: string): void => {
  actions.select(id, table.require(id).name, { frame: 'structure' });
};

/**
 * The hierarchy as a tree. Which rows are open is kept while the panel is
 * closed (INT-006). Search, the eye toggle and the row menu belong to Phase 2.
 */
export function TreePanel() {
  const expandedIds = useUiStore((state) => state.expandedTreeIds);
  const setExpanded = useUiStore((state) => state.setTreeExpanded);
  const close = useUiStore((state) => state.closePanel);
  const selectedId = useSelectionStore(selectPrimaryId);
  const rows = useMemo(() => buildTreeRows(expandedIds), [expandedIds]);

  return (
    <Panel title="Anatomy Tree" onClose={close}>
      <Tree
        label="Structures"
        rows={rows}
        selectedId={selectedId}
        onSelect={select}
        onToggle={setExpanded}
        className={styles.tree}
      />
      <div className={styles.footer}>
        <PlannedNote phase={2}>Search, show/hide per row and the row menu.</PlannedNote>
      </div>
    </Panel>
  );
}
