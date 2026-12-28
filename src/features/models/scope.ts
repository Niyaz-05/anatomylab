import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { isOfBody, table } from '@/features/anatomy/anatomy';
import { BODY, useSceneStore } from '@/stores/scene';
import { type Region, useVisibilityStore } from '@/stores/visibility';
import { detailedModels, rootOfDetailed } from './catalogue';

/**
 * What of the hierarchy belongs to the model in view. The tree lists a region
 * without what it leaves out, and a detailed model by itself (ADD-100, ADD-101).
 */
export interface Scope {
  readonly roots: readonly AnatomyNode[];
  readonly holds: (nodeId: string) => boolean;
}

const bodyRoots = table.roots.filter(isOfBody);
export const WHOLE_BODY: Scope = { roots: bodyRoots, holds: () => true };

const scopes = new WeakMap<ReadonlySet<string>, Scope>();

/** The structures of a region and every group above them. */
function scopeOfRegion(region: Region): Scope {
  let scope = scopes.get(region.keepIds);
  if (!scope) {
    const held = new Set<string>();
    for (const id of region.keepIds) for (const node of table.path(id)) held.add(node.id);
    scope = {
      roots: bodyRoots.filter((node) => held.has(node.id)),
      holds: (nodeId) => held.has(nodeId),
    };
    scopes.set(region.keepIds, scope);
  }
  return scope;
}

const detailedScopes = new Map<string, Scope>();

export function scopeOf(modelId: string, region: Region | null | undefined): Scope {
  if (modelId === BODY) return region ? scopeOfRegion(region) : WHOLE_BODY;
  let scope = detailedScopes.get(modelId);
  if (!scope) {
    const rootId = rootOfDetailed(modelId);
    const root = rootId === undefined ? undefined : table.get(rootId);
    scope = { roots: root ? [root] : [], holds: () => true };
    detailedScopes.set(modelId, scope);
  }
  return scope;
}

export function useScope(): Scope {
  const modelId = useSceneStore((state) => state.modelId);
  const region = useVisibilityStore((state) => state.region);
  return scopeOf(modelId, region);
}

/** The model a node belongs to. */
export function modelOfNode(node: AnatomyNode): string {
  if (isOfBody(node)) return BODY;
  const model = detailedModels.find((one) => one.visibleNodeIds[0] === node.systemId);
  return model?.id ?? BODY;
}
