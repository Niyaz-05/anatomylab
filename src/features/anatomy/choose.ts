import { actions } from '@/stores/actions';
import { useVisibilityStore } from '@/stores/visibility';
import { table } from './anatomy';
import { revealOf } from './visibility';

/**
 * Chooses a node by its name: in the tree, in a search or in the path. It is
 * selected and the view goes to it (ADD-34); one that is hidden, or whose
 * system is switched off, comes into view for it (ADD-66, DR-27).
 */
export function chooseNode(nodeId: string): void {
  const node = table.require(nodeId);
  const { overrides, systems } = useVisibilityStore.getState();
  const reveal = revealOf(node, overrides, systems);
  actions.select(nodeId, node.name, { frame: 'structure', ...(reveal ? { reveal } : {}) });
}
