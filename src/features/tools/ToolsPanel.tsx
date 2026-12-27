import {
  CircleDot,
  Pencil,
  Scissors,
  Spline,
  Sprout,
  Tag,
  Type,
  Upload,
  Waypoints,
  Zap,
} from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { IconButton, Panel } from '@/design-system';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useUiStore } from '@/stores/ui';
import styles from './ToolsPanel.module.css';

/** Tool groups as listed in the research (INT-126). None of them works yet. */
const GROUPS: readonly { title: string; tools: readonly { label: string; icon: ReactNode }[] }[] = [
  {
    title: 'Annotate',
    tools: [
      { label: 'Pen', icon: <Pencil /> },
      { label: 'Labels', icon: <Tag /> },
      { label: 'Textbox', icon: <Type /> },
      { label: 'Sketch', icon: <Spline /> },
    ],
  },
  {
    title: 'Cutting',
    tools: [
      { label: 'Cut', icon: <Scissors /> },
      { label: 'Fracture', icon: <Zap /> },
    ],
  },
  {
    title: 'Growth',
    tools: [
      { label: 'Growth', icon: <Sprout /> },
      { label: 'Spurs', icon: <Waypoints /> },
    ],
  },
  {
    title: 'Other',
    tools: [
      { label: 'Pain', icon: <CircleDot /> },
      { label: 'Import', icon: <Upload /> },
    ],
  },
];

export function ToolsPanel() {
  const close = useUiStore((state) => state.closePanel);
  const headingId = useId();
  return (
    <Panel title="Tools" onClose={close} closeOnEscape={false} findOpener={PANEL_BUTTON.tools}>
      <div className={styles.body}>
        <PlannedNote phase={5}>
          The tools are not built yet. This is the list that is planned.
        </PlannedNote>
        {GROUPS.map((group) => (
          <div key={group.title} role="group" aria-labelledby={`${headingId}-${group.title}`}>
            <h3 id={`${headingId}-${group.title}`} className={styles.heading}>
              {group.title} tools
            </h3>
            <div className={styles.grid}>
              {group.tools.map((tool) => (
                <IconButton
                  key={tool.label}
                  label={tool.label}
                  showLabel
                  size="lg"
                  icon={tool.icon}
                  disabled
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
