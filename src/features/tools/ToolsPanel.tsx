import { Panel } from '@/design-system';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useUiStore } from '@/stores/ui';
import { ToolGroups } from './ToolGroups';
import styles from './Tools.module.css';

/** The panel beside the side bar in which a tool is chosen. */
export function ToolsPanel() {
  const close = useUiStore((state) => state.closePanel);
  return (
    <Panel
      title="Tools"
      onClose={close}
      closeOnEscape={false}
      findOpener={PANEL_BUTTON.tools}
      className={styles.panel ?? ''}
    >
      <div className={styles.panelBody}>
        <ToolGroups active={null} />
      </div>
    </Panel>
  );
}
