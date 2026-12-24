import {
  Activity,
  Box,
  Dumbbell,
  FileText,
  Focus,
  Layers,
  Layers2,
  type LucideIcon,
  MapPin,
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
  parts: Puzzle,
  surfaces: Layers2,
  landmarks: MapPin,
  slices: Layers,
  models: Box,
  sutures: Spline,
  craniometrics: Ruler,
  treatments: Stethoscope,
  conditions: Activity,
  exercises: Dumbbell,
  stretches: PersonStanding,
};
