import { table } from '@/features/anatomy/anatomy';
import type { StudyMode } from '@/stores/study';
import { ArteryViewer } from './ArteryViewer';
import { AttachmentViewer } from './AttachmentViewer';
import { IsolateMode } from './IsolateMode';
import { MotionViewer } from './MotionViewer';
import { RegionViewer } from './RegionViewer';
import { SlicesMode } from './SlicesMode';

/** The screen of the study mode that is open. It lies over the 3D view in place of the main screen. */
export function StudyScreen({ mode }: { mode: StudyMode }) {
  const node = table.get(mode.nodeId);
  if (!node) return null;
  if (mode.kind === 'isolate') return <IsolateMode node={node} />;
  if (mode.kind === 'slices') return <SlicesMode node={node} slice={mode.slice} />;
  if (mode.kind === 'attachments') {
    return <AttachmentViewer node={node} placeId={mode.placeId} bare={mode.bare} />;
  }
  if (mode.kind === 'arteries')
    return <ArteryViewer node={node} path={mode.path} bare={mode.bare} />;
  if (mode.kind === 'motion') return <MotionViewer node={node} motionId={mode.motionId} />;
  return <RegionViewer node={node} family={mode.family} regionId={mode.regionId} />;
}
