import {
  Activity,
  Anchor,
  Box,
  Dumbbell,
  FileText,
  Focus,
  GitFork,
  Layers,
  Layers2,
  type LucideIcon,
  MapPin,
  Move3d,
  PersonStanding,
  Puzzle,
  Ruler,
  Spline,
  Stethoscope,
} from 'lucide-react';
import type { TabId } from '@/domain/content/tabs';

/**
 * A picture for each section of the selection sheet. The reference shows one
 * above every tab label (research screenshots 12_02 and 09_02); these are our
 * own choices from the icon set of this app, not its pictures.
 */
export const TAB_ICONS: Readonly<Record<TabId, LucideIcon>> = {
  description: FileText,
  isolate: Focus,
  motion: Move3d,
  parts: Puzzle,
  surfaces: Layers2,
  landmarks: MapPin,
  slices: Layers,
  attachments: Anchor,
  arteries: GitFork,
  models: Box,
  sutures: Spline,
  craniometrics: Ruler,
  treatments: Stethoscope,
  conditions: Activity,
  exercises: Dumbbell,
  stretches: PersonStanding,
};
