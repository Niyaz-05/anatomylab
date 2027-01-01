import { table } from '@/features/anatomy/anatomy';
import { structureIdsOf, visibilityIdsOf } from '@/features/anatomy/visibility';
import type { Mark, StageMotion, StagePaint, ViewDirection } from '@/viewer';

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
  /** Meshes that are in view as well, but translucent. */
  readonly fadedMeshIds?: readonly string[] | undefined;
  /** Meshes in a colour that says something of its own, such as the arteries of a muscle. */
  readonly marks?: ReadonlyMap<string, Mark> | undefined;
  /** The meshes that keep the colour of the selection. */
  readonly markedMeshIds: readonly string[];
  /** The places painted on the stage: those of one list of a bone (see regions.ts). */
  readonly paint?: StagePaint | undefined;
  /** The joint that moves (see motion.ts). */
  readonly motion?: StageMotion | undefined;
  /**
   * How the view opens when it is not to show the whole stage from the front:
   * which part of it, and from where. After that the user moves it.
   */
  readonly opening?: { readonly meshIds: readonly string[]; readonly direction: ViewDirection };
}

const meshIdsOf = (structureIds: readonly string[]): string[] =>
  structureIds.flatMap((id) => table.get(id)?.meshIds ?? []);

/**
 * What the given muscles are attached to: bones and cartilages, and the muscles
 * and tendons that some of them begin or end on.
 */
function attachmentsOf(structureIds: readonly string[]): string[] {
  const own = new Set(structureIds);
  const found = new Set<string>();
  for (const id of structureIds) {
    const { origin = [], insertion = [] } = table.get(id)?.relations ?? {};
    for (const target of [...origin, ...insertion]) {
      if (!own.has(target)) found.add(target);
    }
  }
  return [...found];
}

/**
 * Isolate (F-15, ADD-76). A structure is shown together with the joint
 * surfaces of its bones, which are listed beside them and go with them
 * everywhere else too (D-57). In the reference the radius, chosen as the bone
 * row inside its group, stands in the colour of the selection with its
 * cartilage beside it in its own colour, while the frontal bone and whole
 * groups stand in their own colour. Our reading of that: the colour of the
 * selection stays only where more is shown than was selected.
 *
 * A muscle stands with the bones it is attached to, in its own red (INT-178).
 * Ours (not observed): one that ends on another muscle or tendon, as the short
 * head of the biceps does, stands with that as well, and then takes the colour
 * of the selection, so that the two can be told apart.
 */
export function isolateStage(nodeId: string): StudyStage {
  const own = structureIdsOf(nodeId);
  const shown = visibilityIdsOf(nodeId);
  const attached = attachmentsOf(own);
  if (attached.length > 0) {
    const ids = new Set([...shown, ...attached.flatMap((id) => [...visibilityIdsOf(id)])]);
    const flesh = attached.some((id) => {
      const kind = table.get(id)?.kind;
      return kind === 'muscle' || kind === 'tendon';
    });
    return {
      key: `isolate:${nodeId}`,
      meshIds: meshIdsOf([...ids]),
      markedMeshIds: flesh ? meshIdsOf(own) : [],
    };
  }
  return {
    key: `isolate:${nodeId}`,
    meshIds: meshIdsOf(shown),
    markedMeshIds: shown.length > own.length ? meshIdsOf(own) : [],
  };
}
