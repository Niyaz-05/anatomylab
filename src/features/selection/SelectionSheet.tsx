import clsx from 'clsx';
import { ArrowLeft } from 'lucide-react';
import { createElement, type MouseEvent, useMemo } from 'react';
import { IconButton, Sheet, TabList, TabPanel, Tabs, TabsRoot } from '@/design-system';
import { TAB_LABELS, type TabId } from '@/domain/content/tabs';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { tabsOf } from '@/features/anatomy/anatomy';
import { ClinicalList } from '@/features/media/ClinicalList';
import { ModelsTab } from '@/features/models/ModelsTab';
import { ArteryList } from '@/features/study/ArteryList';
import { AttachmentList } from '@/features/study/AttachmentList';
import { openStudy, tabNamed } from '@/features/study/open';
import { MotionList } from '@/features/study/MotionList';
import { RegionList } from '@/features/study/RegionList';
import { SliceList } from '@/features/study/SliceList';
import { actions } from '@/stores/actions';
import { DEFAULT_TAB, useUiStore } from '@/stores/ui';
import { DescriptionTab } from './DescriptionTab';
import { NamesButton } from './NamesButton';
import { SelectionActions } from './SelectionActions';
import styles from './Selection.module.css';
import { TAB_ICONS } from './tabIcons';

/** The sections that list places on the bone (F-16 to F-20). */
const REGION_TABS = ['parts', 'surfaces', 'landmarks', 'sutures', 'craniometrics'] as const;
type RegionTab = (typeof REGION_TABS)[number];
const isRegionTab = (tab: TabId): tab is RegionTab =>
  (REGION_TABS as readonly string[]).includes(tab);

/** The sections that list something to read or to watch (F-25). */
const CLINICAL_TABS = ['treatments', 'conditions', 'exercises', 'stretches'] as const;
type ClinicalTab = (typeof CLINICAL_TABS)[number];
const isClinicalTab = (tab: TabId): tab is ClinicalTab =>
  (CLINICAL_TABS as readonly string[]).includes(tab);

const closeSheet = (): void => {
  actions.clearSelection();
};

export interface SelectionSheetProps {
  node: AnatomyNode;
  /** Bottom sheet on narrow windows, panel on the left on wide ones (DR-29). */
  placement: 'bottom' | 'side';
}

/**
 * Details of the selected structure. At first it lists the sections the
 * structure has. Which sections exist is decided by the content (DR-05).
 * Escape is left to the rule of the model screen, which closes more than
 * this sheet (see `useEscapeRule`).
 *
 * Narrow window: a sheet at the bottom; choosing a section makes it larger and
 * shows that section under the row of tabs (INT-019, INT-027).
 *
 * Wide window: a panel on the left with the sections as a list; choosing one
 * opens it in a second column beside the list, which stays (research
 * screenshots 00_07 and 00_08). The reference shows an arrow at the top of
 * that column; that it closes the column is our design (not observed).
 */
export function SelectionSheet({ node, placement }: SelectionSheetProps) {
  const size = useUiStore((state) => state.sheetSize);
  const activeTab = useUiStore((state) => state.activeTab);
  const setSize = useUiStore((state) => state.setSheetSize);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const tabIds = useMemo(() => tabsOf(node), [node]);
  const tabs = useMemo(
    () => tabIds.map((id) => ({ id, label: TAB_LABELS[id], icon: createElement(TAB_ICONS[id]) })),
    [tabIds],
  );
  // The Latin name stands in brackets under the name (research screenshot 12_02).
  const subtitle = node.latinName ? `(${node.latinName})` : undefined;
  const names = <NamesButton node={node} />;

  const expanded = size === 'expanded';
  const shown = tabIds.find((id) => id === activeTab) ?? DEFAULT_TAB;
  const label = `Sections of ${node.name}`;
  // Nothing is marked as current while only the list is shown.
  const value = expanded ? shown : '';

  const openSection = (id: string): void => {
    // Isolate is not a section of the sheet: its tab opens the mode, and the
    // sheet is found as it was when the mode is left (INT-052, ADD-77).
    if (id === 'isolate') {
      openStudy({ kind: 'isolate', nodeId: node.id }, tabNamed(TAB_LABELS.isolate));
      return;
    }
    setActiveTab(id);
    setSize('expanded');
  };

  const closeSection = (event: MouseEvent<HTMLButtonElement>): void => {
    // The column goes, and this button with it: hand the keyboard focus to the
    // tab of the section, which is still marked as current at this moment.
    event.currentTarget
      .closest('section')
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus();
    setSize('compact');
  };

  const section = expanded ? (
    <TabPanel id={shown} className={styles.panel}>
      {isRegionTab(shown) ? (
        <RegionList node={node} family={shown} />
      ) : shown === 'slices' ? (
        <SliceList node={node} />
      ) : shown === 'motion' ? (
        <MotionList node={node} />
      ) : shown === 'attachments' ? (
        <AttachmentList node={node} />
      ) : shown === 'arteries' ? (
        <ArteryList node={node} />
      ) : shown === 'models' ? (
        <ModelsTab node={node} />
      ) : isClinicalTab(shown) ? (
        <ClinicalList node={node} family={shown} />
      ) : (
        <DescriptionTab node={node} />
      )}
    </TabPanel>
  ) : null;

  if (placement === 'side') {
    return (
      <TabsRoot
        value={value}
        onValueChange={openSection}
        orientation="vertical"
        activation="manual"
        bare
      >
        <Sheet
          title={node.name}
          subtitle={subtitle}
          placement="side"
          size={size}
          resizable={false}
          closeOnEscape={false}
          headerActions={names}
          onSizeChange={setSize}
          onClose={closeSheet}
          className={clsx(styles.sheet, styles.side)}
          aside={
            expanded ? (
              <>
                <div className={styles.sectionHeader}>
                  {/* The panel below is already named after its tab. */}
                  <p className={styles.sectionTitle} aria-hidden="true">
                    {TAB_LABELS[shown]}
                  </p>
                  <IconButton
                    label="Back to the list of sections"
                    icon={<ArrowLeft />}
                    onClick={closeSection}
                  />
                </div>
                {section}
              </>
            ) : null
          }
        >
          <SelectionActions node={node} />
          <TabList label={label} tabs={tabs} fill />
        </Sheet>
      </TabsRoot>
    );
  }

  return (
    <Sheet
      title={node.name}
      subtitle={subtitle}
      placement="bottom"
      size={size}
      closeOnEscape={false}
      headerActions={names}
      onSizeChange={setSize}
      onClose={closeSheet}
      className={styles.sheet}
    >
      <Tabs
        label={label}
        tabs={tabs}
        value={value}
        onValueChange={openSection}
        activation="manual"
        className={styles.tabs}
      >
        {section}
      </Tabs>
    </Sheet>
  );
}
