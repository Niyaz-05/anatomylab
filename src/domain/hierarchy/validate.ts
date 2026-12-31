import { kindPrefixOf, sideOfId, twinIdOf } from '../ids';
import { type AnatomyNode, REGION_KINDS, STRUCTURE_KINDS, TREE_KINDS } from './schema';

export interface HierarchyIssue {
  code:
    | 'duplicate-id'
    | 'missing-parent'
    | 'root-kind'
    | 'kind-prefix'
    | 'side-suffix'
    | 'side-label'
    | 'side-inheritance'
    | 'system-id'
    | 'cycle'
    | 'missing-twin'
    | 'mesh-rule'
    | 'duplicate-mesh'
    | 'missing-relation'
    | 'duplicate-sibling-name';
  nodeId: string;
  message: string;
}

/**
 * Structural rules that the Zod schema cannot express. The same function runs
 * in unit tests, in `pnpm content:check` and when the app loads the hierarchy.
 */
export function validateHierarchy(nodes: readonly AnatomyNode[]): HierarchyIssue[] {
  const issues: HierarchyIssue[] = [];
  const report = (code: HierarchyIssue['code'], nodeId: string, message: string): void => {
    issues.push({ code, nodeId, message });
  };

  const byId = new Map<string, AnatomyNode>();
  for (const node of nodes) {
    if (byId.has(node.id)) report('duplicate-id', node.id, 'ID is used by more than one node');
    else byId.set(node.id, node);
  }

  const meshOwner = new Map<string, string>();
  const siblingNames = new Map<string, Set<string>>();

  for (const node of nodes) {
    const parent = node.parentId === null ? undefined : byId.get(node.parentId);

    if (node.parentId !== null && !parent) {
      report('missing-parent', node.id, `Parent ${node.parentId} does not exist`);
    }
    if ((node.parentId === null) !== (node.kind === 'system')) {
      report('root-kind', node.id, 'Only system nodes may be roots, and every system is a root');
    }
    if (kindPrefixOf(node.id) !== node.kind) {
      report('kind-prefix', node.id, `ID prefix does not match kind "${node.kind}"`);
    }
    if (sideOfId(node.id) !== node.side) {
      report('side-suffix', node.id, `ID suffix does not match side "${node.side}"`);
    }
    if (TREE_KINDS.has(node.kind)) {
      const expected = node.side === 'L' ? ' (Left)' : node.side === 'R' ? ' (Right)' : '';
      const labelled = / \((Left|Right)\)$/.exec(node.name)?.[0] ?? '';
      if (labelled !== expected) {
        report('side-label', node.id, `Name "${node.name}" does not carry the side label`);
      }
    }
    if (parent && parent.side !== 'none' && parent.side !== node.side) {
      report('side-inheritance', node.id, `Child of a sided node must be on the same side`);
    }

    // Walk to the root: detects cycles and checks systemId on the way.
    const seen = new Set<string>([node.id]);
    let cursor: AnatomyNode | undefined = node;
    let root: AnatomyNode | undefined = node;
    while (cursor?.parentId) {
      const next = byId.get(cursor.parentId);
      if (!next) break;
      if (seen.has(next.id)) {
        report('cycle', node.id, 'Parent chain loops back on itself');
        root = undefined;
        break;
      }
      seen.add(next.id);
      cursor = next;
      root = next;
    }
    if (root?.parentId === null && node.systemId !== root.id) {
      report('system-id', node.id, `systemId should be ${root.id}`);
    }

    if (node.side !== 'none') {
      const twinId = twinIdOf(node.id);
      const twin = twinId ? byId.get(twinId) : undefined;
      if (twin?.kind !== node.kind) {
        report('missing-twin', node.id, `No ${node.kind} twin on the other side`);
      }
    }

    if (STRUCTURE_KINDS.has(node.kind)) {
      if (!node.meshIds.includes(node.id)) {
        report('mesh-rule', node.id, 'A structure must own the mesh named after its ID');
      }
    } else if (node.meshIds.length > 0) {
      const what = REGION_KINDS.has(node.kind) ? 'Regions' : 'Groups and systems';
      report('mesh-rule', node.id, `${what} do not own meshes`);
    }
    for (const meshId of node.meshIds) {
      const owner = meshOwner.get(meshId);
      if (owner && owner !== node.id) {
        report('duplicate-mesh', node.id, `Mesh ${meshId} is already owned by ${owner}`);
      }
      meshOwner.set(meshId, node.id);
    }

    for (const [relation, targets] of Object.entries(node.relations ?? {})) {
      for (const target of targets ?? []) {
        if (byId.has(target)) continue;
        report('missing-relation', node.id, `${relation} points at unknown node ${target}`);
      }
    }

    // A wrapper group and the bone inside it share a name on purpose, so the
    // uniqueness rule is applied per kind.
    const key = `${node.parentId ?? ''}|${node.kind}`;
    const names = siblingNames.get(key) ?? new Set<string>();
    if (names.has(node.name)) {
      report(
        'duplicate-sibling-name',
        node.id,
        `Another ${node.kind} sibling is named "${node.name}"`,
      );
    }
    names.add(node.name);
    siblingNames.set(key, names);
  }

  return issues;
}

export function assertValidHierarchy(nodes: readonly AnatomyNode[]): void {
  const issues = validateHierarchy(nodes);
  if (issues.length === 0) return;
  const shown = issues
    .slice(0, 20)
    .map((issue) => `  [${issue.code}] ${issue.nodeId}: ${issue.message}`)
    .join('\n');
  const more = issues.length > 20 ? `\n  ... and ${issues.length - 20} more` : '';
  throw new Error(`Anatomy hierarchy is invalid (${issues.length} issue(s)):\n${shown}${more}`);
}
