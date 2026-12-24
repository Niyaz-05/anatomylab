import { table } from '@/features/anatomy/anatomy';
import type { CameraFraming, FrameStyle } from '@/stores/actions';
import { useCameraStore } from '@/stores/camera';
import type { ViewerHandle } from '@/viewer';
import { selectedMeshIdsOf } from './descriptors';
import { observedSide } from './framingSides';

/**
 * A framed structure is not put in the middle of the view but in the middle
 * of what the list of the selection panel leaves free at the left: half the
 * width of that list (13.5 rem) and of its margin (0.75 rem) to the right. As
 * in the reference, the same shift is used when the panel is at the bottom
 * instead (ADD-35, ADD-42).
 */
const FRAME_SHIFT_REM = 7.125;

function frameShift(): number {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return FRAME_SHIFT_REM * (Number.isFinite(rem) && rem > 0 ? rem : 16);
}

/** The view that shows the given structures: how the 3D view answers `actions.select`. */
export function frameNodes(
  handle: ViewerHandle,
  nodeIds: readonly string[],
  style: FrameStyle,
): CameraFraming | null {
  const known = nodeIds.filter((id) => table.has(id));
  const [first] = known;
  if (first === undefined) return null;
  return handle.frame([...selectedMeshIdsOf(known)], {
    side: style === 'keep' ? 'keep' : (observedSide(first) ?? 'auto'),
    from: useCameraStore.getState().pose,
    shiftX: frameShift(),
  });
}
