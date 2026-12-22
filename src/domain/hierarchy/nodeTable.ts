import { twinIdOf } from '../ids';
import type { AnatomyNode } from './schema';

/**
 * Read-only index over the hierarchy. All lookups the UI needs (children,
 * path to the root, meshes of a group) are answered from here.
 */
export interface NodeTable {
  readonly size: number;
  /** System roots in display order. */
  readonly roots: readonly AnatomyNode[];
  all(): readonly AnatomyNode[];
  has(id: string): boolean;
  get(id: string): AnatomyNode | undefined;
  /** Like `get`, but throws for an unknown ID. Use where the ID is known to be valid. */
  require(id: string): AnatomyNode;
  parent(id: string): AnatomyNode | undefined;
  children(id: string): readonly AnatomyNode[];
  /** From the system root down to and including the node. */
  path(id: string): readonly AnatomyNode[];
  /** Every node below `id`, depth first, in display order. */
  descendants(id: string): readonly AnatomyNode[];
  /** Meshes of the node and of everything below it: a group selects all its members. */
  meshIds(id: string): readonly string[];
  nodeForMesh(meshId: string): AnatomyNode | undefined;
  /** The same structure on the other side of the body. */
  twin(id: string): AnatomyNode | undefined;
}

const EMPTY: readonly AnatomyNode[] = Object.freeze([]);

export function createNodeTable(nodes: readonly AnatomyNode[]): NodeTable {
  const byId = new Map<string, AnatomyNode>();
  const childrenOf = new Map<string, AnatomyNode[]>();
  const roots: AnatomyNode[] = [];
  const byMesh = new Map<string, AnatomyNode>();

  for (const node of nodes) {
    byId.set(node.id, node);
    for (const meshId of node.meshIds) byMesh.set(meshId, node);
  }
  for (const node of nodes) {
    if (node.parentId === null) {
      roots.push(node);
      continue;
    }
    const siblings = childrenOf.get(node.parentId);
    if (siblings) siblings.push(node);
    else childrenOf.set(node.parentId, [node]);
  }

  const descendantCache = new Map<string, readonly AnatomyNode[]>();
  const meshCache = new Map<string, readonly string[]>();

  const children = (id: string): readonly AnatomyNode[] => childrenOf.get(id) ?? EMPTY;

  const descendants = (id: string): readonly AnatomyNode[] => {
    const cached = descendantCache.get(id);
    if (cached) return cached;
    const out: AnatomyNode[] = [];
    const visit = (parentId: string): void => {
      for (const child of children(parentId)) {
        out.push(child);
        visit(child.id);
      }
    };
    visit(id);
    descendantCache.set(id, out);
    return out;
  };

  return {
    size: nodes.length,
    roots,
    all: () => nodes,
    has: (id) => byId.has(id),
    get: (id) => byId.get(id),
    require(id) {
      const node = byId.get(id);
      if (!node) throw new Error(`Unknown anatomy node: ${id}`);
      return node;
    },
    parent(id) {
      const parentId = byId.get(id)?.parentId;
      return parentId ? byId.get(parentId) : undefined;
    },
    children,
    path(id) {
      const out: AnatomyNode[] = [];
      const seen = new Set<string>();
      let current = byId.get(id);
      while (current && !seen.has(current.id)) {
        seen.add(current.id);
        out.unshift(current);
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
      return out;
    },
    descendants,
    meshIds(id) {
      const cached = meshCache.get(id);
      if (cached) return cached;
      const node = byId.get(id);
      const out = node ? [...node.meshIds] : [];
      for (const child of descendants(id)) out.push(...child.meshIds);
      meshCache.set(id, out);
      return out;
    },
    nodeForMesh: (meshId) => byMesh.get(meshId),
    twin(id) {
      const twinId = twinIdOf(id);
      return twinId ? byId.get(twinId) : undefined;
    },
  };
}
