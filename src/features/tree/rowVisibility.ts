import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { structuresOf } from '@/features/anatomy/anatomy';
import type { OverrideMap, SystemMap } from '@/stores/visibility';

/**
 * What the eye of a tree row shows (F-29). A row stands for every structure
 * at or below it, so a group can be shown in part: the reference has an icon
 * of its own for that (INT-105).
 */
export type RowEye =
  /** Every structure of the row is shown. */
  | 'shown'
  /** Some are hidden and some are not. */
  | 'partly'
  /** All are hidden. */
  | 'hidden'
  /** The body system of the row is switched off, so nothing of it is shown. */
  | 'off'
  /** The row has no structures: a system that is still planned. */
  | 'none';

export interface RowVisibility {
  readonly eye: RowEye;
  /** Every structure of the row is faded. */
  readonly allFaded: boolean;
  /** The structures the row stands for. */
  readonly structureIds: readonly string[];
  /** Those of them that are hidden now: what "Show" brings back. */
  readonly hiddenIds: readonly string[];
}

// The hierarchy does not change while the app runs.
const structureIdsByNode = new Map<string, readonly string[]>();

function structureIdsOf(nodeId: string): readonly string[] {
  let ids = structureIdsByNode.get(nodeId);
  if (!ids) {
    ids = structuresOf(nodeId).map((node) => node.id);
    structureIdsByNode.set(nodeId, ids);
  }
  return ids;
}

export function rowVisibilityOf(
  node: AnatomyNode,
  overrides: OverrideMap,
  systems: SystemMap,
): RowVisibility {
  const structureIds = structureIdsOf(node.id);
  if (structureIds.length === 0) {
    return { eye: 'none', allFaded: false, structureIds, hiddenIds: [] };
  }
  if (systems[node.systemId]?.enabled !== true) {
    return { eye: 'off', allFaded: false, structureIds, hiddenIds: [] };
  }
  const hiddenIds = structureIds.filter((id) => overrides[id] === 'hidden');
  const eye: RowEye =
    hiddenIds.length === 0
      ? 'shown'
      : hiddenIds.length === structureIds.length
        ? 'hidden'
        : 'partly';
  const allFaded = structureIds.every((id) => overrides[id] === 'faded');
  return { eye, allFaded, structureIds, hiddenIds };
}
