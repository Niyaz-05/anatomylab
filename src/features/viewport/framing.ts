import { table } from '@/features/anatomy/anatomy';
import type { CameraFraming, FrameStyle } from '@/stores/actions';
import { useCameraStore } from '@/stores/camera';
import { useSceneStore } from '@/stores/scene';
import type { MeasuredModel, ViewerHandle } from '@/viewer';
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

/**
 * The models that are there, by the name the store of the scene gives them.
 * The store says which model is in view before the picture has followed, and a
 * structure has to be measured on the model the store names: without this, a
 * region chosen while a detailed model was in view was looked for in the
 * detailed model, and the camera stayed where it was.
 */
const present = new Map<string, MeasuredModel>();

export function setPresentModel(modelId: string, model: MeasuredModel | null): void {
  if (model) present.set(modelId, model);
  else present.delete(modelId);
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
  const chosen = style === 'keep' || style === 'structure';
  const { modelId, home } = useSceneStore.getState();
  const model = present.get(modelId);
  return handle.frame([...selectedMeshIdsOf(known)], {
    side:
      style === 'structure' ? (observedSide(first) ?? 'auto') : style === 'back' ? 'behind' : style,
    from: useCameraStore.getState().pose,
    // The room for the panel of a selection is left where there is one.
    shiftX: chosen ? frameShift() : undefined,
    on: model ? { model, home } : undefined,
  });
}
