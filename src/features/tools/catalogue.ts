import {
  CircleDot,
  type LucideIcon,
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
import type { ToolId } from '@/stores/tools';

export interface ToolEntry {
  readonly label: string;
  readonly icon: LucideIcon;
  /** None: the tool is not built. How it works could not be seen well enough (ADD-97). */
  readonly id?: ToolId;
}

/** The tools in the groups of the reference (F-34 to F-38, INT-126). */
export const TOOL_GROUPS: readonly {
  readonly title: string;
  readonly tools: readonly ToolEntry[];
}[] = [
  {
    title: 'Annotate',
    tools: [
      { id: 'pen', label: 'Pen', icon: Pencil },
      { id: 'labels', label: 'Labels', icon: Tag },
      { id: 'textbox', label: 'Textbox', icon: Type },
      { id: 'sketch', label: 'Sketch', icon: Spline },
    ],
  },
  {
    title: 'Cutting',
    tools: [
      { id: 'cut', label: 'Cut', icon: Scissors },
      { label: 'Fracture', icon: Zap },
    ],
  },
  {
    title: 'Growth',
    tools: [
      { label: 'Growth', icon: Sprout },
      { label: 'Spurs', icon: Waypoints },
    ],
  },
  {
    title: 'Other',
    tools: [
      { label: 'Pain', icon: CircleDot },
      { id: 'import', label: 'Import', icon: Upload },
    ],
  },
];
