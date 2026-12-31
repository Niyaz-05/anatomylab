import type { AnatomyNode } from '@/domain/hierarchy/schema';
import {
  type OthersPlan,
  type OverrideMap,
  type Region,
  type Reveal,
  stepOf,
  type SystemMap,
} from '@/stores/visibility';
import { hostOf, structureNodes, structuresOf, systemBar, table } from './anatomy';

/**
 * What hiding, fading and showing act on. The stores know structures by their
 * IDs only; which structures a row, a selection or a system stands for is
 * worked out here, from the hierarchy.
 */

// The hierarchy does not change while the app runs, so every answer is kept.
const structureIdsByNode = new Map<string, readonly string[]>();
const visibilityIdsByNode = new Map<string, readonly string[]>();

const surfaceIdsByBone = new Map<string, string[]>();
for (const node of structureNodes) {
  const host = hostOf(node);
  if (!host) continue;
  const surfaces = surfaceIdsByBone.get(host.id);
  if (surfaces) surfaces.push(node.id);
  else surfaceIdsByBone.set(host.id, [node.id]);
}

/** The structures a node stands for: itself and everything below it that has a mesh. */
export function structureIdsOf(nodeId: string): readonly string[] {
  let ids = structureIdsByNode.get(nodeId);
  if (!ids) {
    ids = structuresOf(nodeId).map((node) => node.id);
    structureIdsByNode.set(nodeId, ids);
  }
  return ids;
}

/**
 * The structures that go out of view and come back with a node: its own, and
 * the joint surfaces of its bones. In the reference the surfaces of a bone are
 * hidden and shown with it (ADD-64). Our design (not observed): they are faded
 * with it as well.
 */
export function visibilityIdsOf(nodeId: string): readonly string[] {
  let ids = visibilityIdsByNode.get(nodeId);
  if (!ids) {
    const all = new Set(structureIdsOf(nodeId));
    for (const id of structureIdsOf(nodeId)) {
      for (const surfaceId of surfaceIdsByBone.get(id) ?? []) all.add(surfaceId);
    }
    ids = [...all];
    visibilityIdsByNode.set(nodeId, ids);
  }
  return ids;
}

/** The step of the layer control that shows all of a system; 0 is "Off". */
export function topStepOf(systemId: string): number {
  let top = 1;
  for (const entry of systemBar) {
    if (entry.systemId === systemId) top = Math.max(top, entry.layers.length);
  }
  return top;
}

/**
 * What has to change for a node to come into view when it is chosen (DR-27),
 * or undefined when something of it is in view already.
 *
 * As observed in the reference (ADD-66): a hidden structure that is chosen is
 * shown, and what else is hidden stays hidden. One whose system is switched
 * off is shown alone: the system goes on, at its top step (INT-106, INT-108),
 * with everything else of it hidden.
 *
 * Our design (not observed): a group of which a part is in view is taken as it
 * is; its hidden members stay hidden. And what lies in a layer that is not
 * shown yet raises the layer control as far as it takes to see all of it.
 */
export function revealOf(
  node: AnatomyNode,
  overrides: OverrideMap,
  systems: SystemMap,
  region: Region | null = null,
): Reveal | undefined {
  const allIds = structureIdsOf(node.id);
  if (allIds.length === 0) return undefined;
  const heldIds = region ? allIds.filter((id) => region.keepIds.has(id)) : allIds;
  // Our design (not observed): what the region leaves out brings the whole body back.
  const leavesRegion = heldIds.length === 0;
  const ownIds = leavesRegion ? allIds : heldIds;
  const showIds = visibilityIdsOf(node.id);
  const away = leavesRegion ? { leavesRegion } : {};
  if (systems[node.systemId]?.enabled !== true) {
    const shown = new Set(showIds);
    return {
      ...away,
      showIds,
      systems: [
        {
          systemId: node.systemId,
          step: topStepOf(node.systemId),
          hideIds: structureIdsOf(node.systemId).filter((id) => !shown.has(id)),
        },
      ],
    };
  }
  const step = stepOf(systems, node.systemId);
  if (ownIds.some((id) => layerOf(id) <= step && overrides[id] !== 'hidden')) {
    return leavesRegion ? { ...away, showIds: [], systems: [] } : undefined;
  }
  return { ...away, showIds, systems: raisedFor(node.systemId, ownIds, step) };
}

/** The layer a structure first appears in, counted from 1. */
export const layerOf = (nodeId: string): number => (table.get(nodeId)?.layerDepth ?? 0) + 1;

/** The step a system needs to show the given structures, if the one it stands at is too low. */
function raisedFor(systemId: string, nodeIds: readonly string[], step: number): Reveal['systems'] {
  const needed = Math.max(...nodeIds.map(layerOf));
  return needed > step ? [{ systemId, step: needed, hideIds: [] }] : [];
}

/** Shows everything of a node, whatever is in view of it now: the "shown in part" sign (ADD-67). */
export function revealAllOf(node: AnatomyNode): Reveal {
  return { showIds: visibilityIdsOf(node.id), systems: [] };
}

/**
 * What "Hide others" and "Fade others" spare and what they act on (F-28): the
 * node keeps its structures and the joint surfaces of its bones; the others
 * are all the other structures of the systems that are switched on.
 *
 * Not checked in the reference: whether the others of a second system that is
 * switched on are taken along. Here they are.
 */
export function othersPlanOf(
  nodeId: string,
  systems: SystemMap,
  region: Region | null = null,
): OthersPlan {
  const keepIds = visibilityIdsOf(nodeId);
  const kept = new Set(keepIds);
  const otherIds = structureNodes
    .filter(
      (node) =>
        systems[node.systemId]?.enabled === true &&
        !kept.has(node.id) &&
        (region === null || region.keepIds.has(node.id)),
    )
    .map((node) => node.id);
  return { keepIds, otherIds };
}

/** Every structure of a system: what its layer control and the eye of its row act on. */
export function systemStructureIds(systemId: string): readonly string[] {
  return table.has(systemId) ? structureIdsOf(systemId) : [];
}
