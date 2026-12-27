import { table } from '@/features/anatomy/anatomy';
import { structureIdsOf, visibilityIdsOf } from '@/features/anatomy/visibility';
import type { StagePaint } from '@/viewer';

/**
 * What the 3D view shows while a study mode is open: the stage. The view is
 * given mesh IDs, as always; which meshes a mode stands for is worked out
 * here, from the hierarchy.
 */
export interface StudyStage {
  /** Changes when the view has to start anew: another structure, another mode. */
  readonly key: string;
  /** The meshes in view. Everything else is out of view while the mode is open. */
  readonly meshIds: readonly string[];
  /** The meshes that keep the colour of the selection. */
  readonly markedMeshIds: readonly string[];
  /** The places painted on the stage: those of one list of a bone (see regions.ts). */
  readonly paint?: StagePaint | undefined;
}

const meshIdsOf = (structureIds: readonly string[]): string[] =>
  structureIds.flatMap((id) => table.get(id)?.meshIds ?? []);

/**
 * Isolate (F-15, ADD-76). A structure is shown together with the joint
 * surfaces of its bones, which are listed beside them and go with them
 * everywhere else too (D-57). In the reference the radius, chosen as the bone
 * row inside its group, stands in the colour of the selection with its
 * cartilage beside it in its own colour, while the frontal bone and whole
 * groups stand in their own colour. Our reading of that: the colour of the
 * selection stays only where more is shown than was selected.
 */
export function isolateStage(nodeId: string): StudyStage {
  const own = structureIdsOf(nodeId);
  const shown = visibilityIdsOf(nodeId);
  return {
    key: `isolate:${nodeId}`,
    meshIds: meshIdsOf(shown),
    markedMeshIds: shown.length > own.length ? meshIdsOf(own) : [],
  };
}
