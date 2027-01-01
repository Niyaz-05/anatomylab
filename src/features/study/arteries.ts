import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { bodyStructures, table } from '@/features/anatomy/anatomy';
import { arteriesOf } from '@/features/anatomy/supplyFile';
import type { SupplyPath } from '@/stores/study';
import type { Mark, ViewDirection } from '@/viewer';
import { isolateStage, type StudyStage } from './stage';

/** The two entries of the tab, in the order and the words of the reference (INT-172, `16_08`). */
export const SUPPLY_PATHS: readonly { readonly id: SupplyPath; readonly name: string }[] = [
  { id: 'isolate', name: 'Isolate Arterial Supply Path' },
  { id: 'highlight', name: 'Highlight Arterial Supply Path' },
];

/** The structures a node without its side stands for: that of the same side, or both for a muscle of the midline. */
function onSideOf(muscle: AnatomyNode, key: string): string[] {
  const middle = table.get(key);
  if (middle) return [...middle.meshIds];
  const sides =
    muscle.side === 'L' ? ['left'] : muscle.side === 'R' ? ['right'] : ['left', 'right'];
  return sides.flatMap((side) => table.get(`${key}.${side}`)?.meshIds ?? []);
}

export interface SupplyMeshes {
  /** The arteries that feed the muscle. */
  readonly own: readonly string[];
  /** What the blood comes through before it reaches them. */
  readonly before: readonly string[];
}

export function supplyMeshes(muscle: AnatomyNode): SupplyMeshes {
  const arteries = arteriesOf(muscle.id);
  const own = new Set(arteries.flatMap(({ node }) => (node ? onSideOf(muscle, node) : [])));
  const before = new Set(
    arteries.flatMap(({ from }) => from.flatMap((key) => onSideOf(muscle, key))),
  );
  return { own: [...own], before: [...before].filter((meshId) => !own.has(meshId)) };
}

/** The first of the outer layers of muscles that are shown round the path. */
const OUTER = 5;
/**
 * What is translucent round the path: the skeleton and the outer muscles.
 * Seen through one another, all seven layers added up to a solid red.
 */
const around: readonly string[] = bodyStructures
  .filter(
    ({ systemId, layerDepth }) =>
      systemId === 'system.skeletal' || (systemId === 'system.muscular' && layerDepth >= OUTER),
  )
  .flatMap(({ meshIds }) => meshIds);

/** The meshes in the small picture of an entry. */
export function supplyPicture(muscle: AnatomyNode, path: SupplyPath): readonly string[] {
  const { own, before } = supplyMeshes(muscle);
  const stage = isolateStage(muscle.id).meshIds;
  const muscles = new Set(muscle.meshIds);
  // The bones with the arteries, and the same with the muscle over them (`16_08`).
  const shown = path === 'isolate' ? stage.filter((meshId) => !muscles.has(meshId)) : stage;
  return [...shown, ...own, ...before];
}

/**
 * The stage of the viewer (F-53, INT-171, INT-172). As in the reference the
 * muscle has the colours of the selection; Isolate shows it with its bones and
 * the path (`16_07`), Highlight in the whole body, which is translucent
 * (`16_09`). The arteries that feed it are in a colour of their own.
 *
 * Ours (not observed): what they branch from is shown as well, in the red of
 * every artery, back to the nearest large one.
 */
export function supplyStage(
  muscle: AnatomyNode,
  path: SupplyPath,
  direction: ViewDirection,
  bare: boolean,
): StudyStage {
  const { own, before } = supplyMeshes(muscle);
  const marks = new Map<string, Mark>(own.map((meshId) => [meshId, 'supply']));
  const common = {
    // The view stays as it is while the other path is chosen.
    key: `arteries:${muscle.id}`,
    markedMeshIds: muscle.meshIds,
    marks,
    opening: { meshIds: muscle.meshIds, direction },
  };
  const glass = bare ? muscle.meshIds : [];
  const isGlass = new Set(glass);
  if (path === 'isolate') {
    const ids = [...isolateStage(muscle.id).meshIds, ...own, ...before];
    return { ...common, meshIds: ids.filter((id) => !isGlass.has(id)), fadedMeshIds: glass };
  }
  const solid = new Set([...muscle.meshIds, ...own, ...before].filter((id) => !isGlass.has(id)));
  return {
    ...common,
    meshIds: [...solid],
    fadedMeshIds: [...glass, ...around.filter((meshId) => !solid.has(meshId))],
  };
}
