import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { layerOf, structureIdsOf } from '@/features/anatomy/visibility';
import { type OverrideMap, type Region, stepOf, type SystemMap } from '@/stores/visibility';

/**
 * What the eye of a tree row shows (F-29). A row stands for every structure
 * at or below it, so a group can be shown in part: the reference has a sign
 * of its own for that (INT-105, ADD-65).
 */
export type RowEye =
  /** Every structure of the row is shown. */
  | 'shown'
  /** Some are hidden and some are not. */
  | 'partly'
  /** All are hidden. */
  | 'hidden'
  /**
   * The body system of the row is switched off, so nothing of it is shown.
   * Our design (not observed): the same goes for a row whose structures all
   * lie in layers of the system that are not shown yet.
   */
  | 'off'
  /** The row has no structures: a system that is still planned. */
  | 'none';

export interface RowVisibility {
  readonly eye: RowEye;
  /** Every structure of the row is faded. */
  readonly allFaded: boolean;
  /** The structures the row stands for. */
  readonly structureIds: readonly string[];
  /** Those of them that lie in a layer that is shown and are hidden now. */
  readonly hiddenIds: readonly string[];
}

export function rowVisibilityOf(
  node: AnatomyNode,
  overrides: OverrideMap,
  systems: SystemMap,
  region: Region | null = null,
): RowVisibility {
  // What a region leaves out does not count: a row is judged by what can be seen of it.
  const allIds = structureIdsOf(node.id);
  const structureIds = region ? allIds.filter((id) => region.keepIds.has(id)) : allIds;
  if (structureIds.length === 0) {
    return { eye: 'none', allFaded: false, structureIds, hiddenIds: [] };
  }
  const step = stepOf(systems, node.systemId);
  // As with a region, a layer that is not shown does not count.
  const inLayers = structureIds.filter((id) => layerOf(id) <= step);
  if (inLayers.length === 0) {
    return { eye: 'off', allFaded: false, structureIds, hiddenIds: [] };
  }
  const hiddenIds = inLayers.filter((id) => overrides[id] === 'hidden');
  const eye: RowEye =
    hiddenIds.length === 0 ? 'shown' : hiddenIds.length === inLayers.length ? 'hidden' : 'partly';
  const allFaded = structureIds.every((id) => overrides[id] === 'faded');
  return { eye, allFaded, structureIds, hiddenIds };
}
