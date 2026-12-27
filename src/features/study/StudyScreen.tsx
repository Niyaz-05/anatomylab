import { table } from '@/features/anatomy/anatomy';
import type { StudyMode } from '@/stores/study';
import { IsolateMode } from './IsolateMode';
import { RegionViewer } from './RegionViewer';
import { SlicesMode } from './SlicesMode';

/** The screen of the study mode that is open. It lies over the 3D view in place of the main screen. */
export function StudyScreen({ mode }: { mode: StudyMode }) {
  const node = table.get(mode.nodeId);
  if (!node) return null;
  if (mode.kind === 'isolate') return <IsolateMode node={node} />;
  if (mode.kind === 'slices') return <SlicesMode node={node} slice={mode.slice} />;
  return <RegionViewer node={node} family={mode.family} regionId={mode.regionId} />;
}
