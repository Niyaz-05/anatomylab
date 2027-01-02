import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { hostOf, structureNodes, table } from '@/features/anatomy/anatomy';
import { type Cut, effectiveVisibility, type VisibilitySnapshot } from '@/stores/visibility';
import type { CutShape, MeshDescriptor, MeshDisplayState, MeshRole } from '@/viewer';

/**
 * The bridge between anatomy and the viewer. The viewer is given mesh IDs and
 * a few facts about each mesh; it never sees a node.
 */

const ROLE_BY_KIND: Readonly<Record<string, MeshRole>> = {
  tooth: 'tooth',
  cartilage: 'cartilage',
  feature: 'cartilage',
  muscle: 'muscle',
  tendon: 'tendon',
  artery: 'artery',
  vein: 'vein',
  nerve: 'nerve',
  organ: 'organ',
};

/**
 * The vessels of the lungs have the colour of the blood in them: the pulmonary
 * arteries carry dark blood and are blue, the veins bright blood and are red. That
 * is the usual code of anatomy books; ours (not observed).
 */
const ROLE_BY_GROUP: Readonly<Record<string, MeshRole>> = {
  'group.pulmonary-arteries': 'vein',
  'group.pulmonary-veins': 'artery',
};
const roleByGroup = (node: AnatomyNode): MeshRole | undefined => {
  if (node.kind !== 'artery' && node.kind !== 'vein') return undefined;
  for (const { id } of table.path(node.id)) if (ROLE_BY_GROUP[id]) return ROLE_BY_GROUP[id];
  return undefined;
};

/** Further out than every muscle: a vessel that is hidden changes no light but its own. */
const VESSEL_RANK = 20;
/** The parts of the brain and the spinal cord, which are shaded with one another and nothing else. */
const BRAIN_RANK = 30;

/** The structures of the detailed model that are not bone (D-81). */
const ROLE_BY_ID: Readonly<Record<string, MeshRole>> = {
  'tissue.fibrous-layer': 'membrane',
  'tissue.cellular-layer': 'membrane',
  'tissue.osteocyte-lacunae': 'cell',
  'tissue.arterioles': 'artery',
  'tissue.venules': 'vein',
  'tissue.nerve-fibres': 'nerve',
};

const ALONE: ReadonlySet<string> = new Set(['artery', 'vein', 'nerve', 'organ']);

/** One descriptor for every mesh of a system of the body, or of the detailed model with the given root. */
export function createMeshDescriptors(systemId: string): MeshDescriptor[] {
  const descriptors: MeshDescriptor[] = [];
  for (const node of structureNodes) {
    if (node.systemId !== systemId) continue;
    const role =
      ROLE_BY_ID[node.id] ?? node.stuff ?? roleByGroup(node) ?? ROLE_BY_KIND[node.kind] ?? 'bone';
    let hostMeshId: string | undefined;
    let towardMeshIds: string[] | undefined;
    if (node.kind === 'feature') {
      // An articular surface lies on the bone it is listed next to.
      hostMeshId = hostOf(node)?.meshIds[0];
      towardMeshIds = (node.relations?.articulatesWith ?? []).flatMap(
        (id) => table.get(id)?.meshIds ?? [],
      );
    }
    // The light of a muscle was baked with the bones and the layers below it (D-92).
    // That of a vessel or a nerve was baked with itself alone.
    const shadedFrom = node.stuff ? BRAIN_RANK : undefined;
    const rank =
      shadedFrom ??
      (role === 'muscle' || role === 'tendon'
        ? node.layerDepth + 1
        : ALONE.has(node.kind)
          ? VESSEL_RANK
          : undefined);
    for (const meshId of node.meshIds) {
      descriptors.push({ meshId, role, rank, shadedFrom, hostMeshId, towardMeshIds });
    }
  }
  return descriptors;
}

/** Display state of every mesh that is not plainly visible. */
export function createDisplayStates({
  overrides,
  systems,
  others,
  region,
}: Omit<VisibilitySnapshot, 'cuts'>): Map<string, MeshDisplayState> {
  const states = new Map<string, MeshDisplayState>();
  for (const node of structureNodes) {
    const state = effectiveVisibility(node, overrides, systems, others, region);
    if (state === 'visible') continue;
    for (const meshId of node.meshIds) states.set(meshId, state);
  }
  return states;
}

/**
 * The display states of a study mode: the meshes of its stage are in view and
 * everything else is not. What the user has hidden or faded in the main view
 * does not count here, and is as it was when the mode is left.
 */
export function stageDisplayStates(
  meshIds: readonly string[],
  fadedMeshIds: readonly string[] = [],
): Map<string, MeshDisplayState> {
  const shown = new Set(meshIds);
  const faded = new Set(fadedMeshIds);
  const states = new Map<string, MeshDisplayState>();
  for (const node of structureNodes) {
    for (const meshId of node.meshIds) {
      if (!shown.has(meshId)) states.set(meshId, faded.has(meshId) ? 'faded' : 'hidden');
    }
  }
  return states;
}

/** The cuts as the viewer knows them: with meshes in place of structures. */
export function cutShapesOf(cuts: readonly Cut[]): CutShape[] {
  return cuts.map(({ region, nodeIds }) => ({
    region,
    meshIds: nodeIds.flatMap((id) => table.get(id)?.meshIds ?? []),
  }));
}

/** Meshes to highlight: a selected group highlights all of its members. */
export function selectedMeshIdsOf(selectedIds: readonly string[]): Set<string> {
  const meshIds = new Set<string>();
  for (const id of selectedIds) for (const meshId of table.meshIds(id)) meshIds.add(meshId);
  return meshIds;
}
