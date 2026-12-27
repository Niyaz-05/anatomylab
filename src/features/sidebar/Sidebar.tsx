import {
  BookmarkPlus,
  CircleQuestionMark,
  LayoutGrid,
  Library,
  ListTree,
  PencilRuler,
  Search,
  Settings,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { IconButton, showToast } from '@/design-system';
import { type PanelId, useUiStore } from '@/stores/ui';
import { PANEL_REGION_ID } from './panelRegion';
import styles from './Sidebar.module.css';

function PanelButton({ panel, label, icon }: { panel: PanelId; label: string; icon: ReactNode }) {
  const open = useUiStore((state) => state.openPanel === panel);
  const toggle = useUiStore((state) => state.togglePanel);
  return (
    <IconButton
      label={label}
      showLabel
      size="lg"
      icon={icon}
      aria-expanded={open}
      aria-controls={PANEL_REGION_ID}
      data-panel={panel}
      onClick={() => {
        toggle(panel);
      }}
    />
  );
}

/**
 * Main navigation, on the right edge as in the research (UI Inventory §1).
 * Hub, Library and Help open full pages; the others open a panel beside the bar.
 * Saving a view is built in Phase 6; until then its button says so. There is
 * no Store entry: this product has none (docs/DECISIONS.md, D-04).
 */
export function Sidebar() {
  return (
    <nav className={styles.rail} aria-label="Main">
      <div className={styles.group}>
        <IconButton asChild label="Hub" showLabel size="lg" icon={<LayoutGrid />}>
          <Link to="/hub" />
        </IconButton>
        <PanelButton panel="search" label="Search" icon={<Search />} />
        <PanelButton panel="tree" label="Anatomy Tree" icon={<ListTree />} />
        <PanelButton panel="tools" label="Tools" icon={<PencilRuler />} />
        <IconButton asChild label="Library" showLabel size="lg" icon={<Library />}>
          <Link to="/library" />
        </IconButton>
        <PanelButton panel="settings" label="Settings" icon={<Settings />} />
      </div>
      <div className={styles.group}>
        <IconButton
          label="Save Screen"
          showLabel
          size="lg"
          icon={<BookmarkPlus />}
          aria-disabled="true"
          onClick={() => {
            showToast({
              title: 'Save Screen',
              description: 'Saving a view is planned for Phase 6.',
            });
          }}
        />
        <IconButton asChild label="Help & About" showLabel size="lg" icon={<CircleQuestionMark />}>
          <Link to="/about" />
        </IconButton>
      </div>
    </nav>
  );
}
