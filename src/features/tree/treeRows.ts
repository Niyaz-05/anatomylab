import type { TreeRow } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { isPlanned, treeChildrenOf } from '@/features/anatomy/anatomy';
import { type Scope, WHOLE_BODY } from '@/features/models/scope';

/**
 * The visible rows of the anatomy tree, top to bottom. A bone that has
 * articular surfaces appears as in the reference app: a group row that holds
 * the bone itself and one row per surface (DR-02, INT-063, INT-149).
 */
export function buildTreeRows(
  expandedIds: Readonly<Record<string, true>>,
  scope: Scope = WHOLE_BODY,
): TreeRow[] {
  const rows: TreeRow[] = [];
  const visit = (nodes: readonly AnatomyNode[], depth: number): void => {
    nodes.forEach((node, index) => {
      const children = treeChildrenOf(node.id).filter((child) => scope.holds(child.id));
      const expanded = children.length > 0 && expandedIds[node.id] === true;
      const planned = isPlanned(node);
      rows.push({
        id: node.id,
        label: node.name,
        depth,
        hasChildren: children.length > 0,
        expanded,
        posInSet: index + 1,
        setSize: nodes.length,
        muted: planned,
        hint: planned && depth === 0 ? 'Planned' : undefined,
      });
      if (expanded) visit(children, depth + 1);
    });
  };
  visit(scope.roots, 0);
  return rows;
}
