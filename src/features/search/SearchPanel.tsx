import { ListTree } from 'lucide-react';
import { Button, Panel } from '@/design-system';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useUiStore } from '@/stores/ui';
import styles from './SearchPanel.module.css';

export function SearchPanel() {
  const close = useUiStore((state) => state.closePanel);
  const togglePanel = useUiStore((state) => state.togglePanel);
  return (
    <Panel title="Search" onClose={close} closeOnEscape={false} findOpener={PANEL_BUTTON.search}>
      <div className={styles.body}>
        <PlannedNote phase={6}>
          Searching all content is not built yet. The structures of this model can be searched in
          the Anatomy Tree.
        </PlannedNote>
        <div className={styles.action}>
          <Button
            iconStart={<ListTree />}
            onClick={() => {
              togglePanel('tree');
            }}
          >
            Search in the Anatomy Tree
          </Button>
        </div>
      </div>
    </Panel>
  );
}
