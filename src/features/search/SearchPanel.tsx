import { ListTree } from 'lucide-react';
import { Button, Panel } from '@/design-system';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { useUiStore } from '@/stores/ui';
import styles from './SearchPanel.module.css';

export function SearchPanel() {
  const close = useUiStore((state) => state.closePanel);
  const togglePanel = useUiStore((state) => state.togglePanel);
  return (
    <Panel title="Search" onClose={close}>
      <div className={styles.body}>
        <PlannedNote phase={2}>
          Search is not built yet. Searching the model comes in Phase 2 and searching all content in
          Phase 6.
        </PlannedNote>
        <div className={styles.action}>
          <Button
            iconStart={<ListTree />}
            onClick={() => {
              togglePanel('tree');
            }}
          >
            Browse the Anatomy Tree
          </Button>
        </div>
      </div>
    </Panel>
  );
}
