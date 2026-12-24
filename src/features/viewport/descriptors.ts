import { structureNodes, table } from '@/features/anatomy/anatomy';
import { effectiveVisibility, type OverrideMap, type SystemMap } from '@/stores/visibility';
import type { MeshDescriptor, MeshDisplayState, MeshRole } from '@/viewer';

/**
 * The bridge between anatomy and the viewer. The viewer is given mesh IDs and
 * a few facts about each mesh; it never sees a node.
 */

const ROLE_BY_KIND: Readonly<Record<string, MeshRole>> = {
  tooth: 'tooth',
  cartilage: 'cartilage',
  feature: 'cartilage',
};

/** One descriptor for every mesh of the hierarchy. */
export function createMeshDescriptors(): MeshDescriptor[] {
  const descriptors: MeshDescriptor[] = [];
  for (const node of structureNodes) {
    const role = ROLE_BY_KIND[node.kind] ?? 'bone';
    let hostMeshId: string | undefined;
    let towardMeshIds: string[] | undefined;
    if (node.kind === 'feature' && node.parentId !== null) {
      // An articular surface lies on the bone it is listed next to.
      const host = table.children(node.parentId).find((sibling) => sibling.kind === 'bone');
      hostMeshId = host?.meshIds[0];
      towardMeshIds = (node.relations?.articulatesWith ?? []).flatMap(
        (id) => table.get(id)?.meshIds ?? [],
      );
    }
    for (const meshId of node.meshIds)
      descriptors.push({ meshId, role, hostMeshId, towardMeshIds });
  }
  return descriptors;
}

/** Display state of every mesh that is not plainly visible. */
export function createDisplayStates(
  overrides: OverrideMap,
  systems: SystemMap,
): Map<string, MeshDisplayState> {
  const states = new Map<string, MeshDisplayState>();
  for (const node of structureNodes) {
    const state = effectiveVisibility(node, overrides, systems);
    if (state === 'visible') continue;
    for (const meshId of node.meshIds) states.set(meshId, state);
  }
  return states;
}

/** Meshes to highlight: a selected group highlights all of its members. */
export function selectedMeshIdsOf(selectedIds: readonly string[]): Set<string> {
  const meshIds = new Set<string>();
  for (const id of selectedIds) for (const meshId of table.meshIds(id)) meshIds.add(meshId);
  return meshIds;
}
