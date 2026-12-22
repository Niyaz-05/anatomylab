import { useMemo } from 'react';
import { Sheet, TabPanel, Tabs } from '@/design-system';
import { TAB_LABELS, type TabId } from '@/domain/content/tabs';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { tabsOf } from '@/features/anatomy/anatomy';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { actions } from '@/stores/actions';
import { DEFAULT_TAB, useUiStore } from '@/stores/ui';
import { DescriptionTab } from './DescriptionTab';
import { SelectionActions } from './SelectionActions';
import styles from './Selection.module.css';

/** Roadmap phase that builds each tab that has no view yet. */
const TAB_PHASE: Readonly<Partial<Record<TabId, number>>> = {
  isolate: 4,
  parts: 4,
  surfaces: 4,
  landmarks: 4,
  sutures: 4,
  craniometrics: 4,
  slices: 4,
  models: 6,
  treatments: 6,
  conditions: 6,
  exercises: 6,
  stretches: 6,
};

const closeSheet = (): void => {
  actions.clearSelection();
};

export interface SelectionSheetProps {
  node: AnatomyNode;
  /** Bottom sheet on narrow windows, panel on the left on wide ones (DR-29). */
  placement: 'bottom' | 'side';
}

/**
 * Details of the selected structure. Small, it lists the sections the
 * structure has; choosing one makes it larger and shows that section
 * (INT-019, INT-027). Which sections exist is decided by the content (DR-05).
 */
export function SelectionSheet({ node, placement }: SelectionSheetProps) {
  const size = useUiStore((state) => state.sheetSize);
  const activeTab = useUiStore((state) => state.activeTab);
  const setSize = useUiStore((state) => state.setSheetSize);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const tabIds = useMemo(() => tabsOf(node), [node]);
  const tabs = useMemo(() => tabIds.map((id) => ({ id, label: TAB_LABELS[id] })), [tabIds]);

  const expanded = size === 'expanded';
  const shown = tabIds.find((id) => id === activeTab) ?? DEFAULT_TAB;
  const phase = TAB_PHASE[shown];

  return (
    <Sheet
      title={node.name}
      subtitle={node.latinName}
      placement={placement}
      size={size}
      onSizeChange={setSize}
      onClose={closeSheet}
      className={styles.sheet}
    >
      {placement === 'side' ? <SelectionActions node={node} /> : null}
      <Tabs
        label={`Sections of ${node.name}`}
        tabs={tabs}
        // Nothing is marked as current while only the list is shown.
        value={expanded ? shown : ''}
        onValueChange={(id) => {
          setActiveTab(id);
          setSize('expanded');
        }}
        activation="manual"
        orientation={placement === 'side' && !expanded ? 'vertical' : 'horizontal'}
        className={styles.tabs}
      >
        {expanded ? (
          <TabPanel id={shown} className={styles.panel}>
            {phase === undefined ? (
              <DescriptionTab node={node} />
            ) : (
              <PlannedNote phase={phase}>
                The {TAB_LABELS[shown]} view is not built yet. The tab is listed because this
                structure has content for it.
              </PlannedNote>
            )}
          </TabPanel>
        ) : null}
      </Tabs>
    </Sheet>
  );
}
