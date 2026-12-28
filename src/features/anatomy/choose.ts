import { modelInView, showModel } from '@/features/models/open';
import { modelOfNode } from '@/features/models/scope';
import { actions } from '@/stores/actions';
import { BODY, useSceneStore } from '@/stores/scene';
import { useVisibilityStore } from '@/stores/visibility';
import { table } from './anatomy';
import { revealOf } from './visibility';

/**
 * Chooses a node by its name: in the tree, in a search or in the path. It is
 * selected and the view goes to it (ADD-34); one that is hidden, or whose
 * system is switched off, comes into view for it (ADD-66, DR-27). One that
 * belongs to another model brings that model into view first (ADD-104).
 */
export function chooseNode(nodeId: string): void {
  const node = table.require(nodeId);
  const model = modelOfNode(node);
  const { modelId } = useSceneStore.getState();
  if (model !== modelId) {
    showModel(model, () => {
      if (modelInView() === model || model === BODY) chooseNode(nodeId);
    });
    return;
  }
  const { overrides, systems, region } = useVisibilityStore.getState();
  const reveal = revealOf(node, overrides, systems, region);
  actions.select(nodeId, node.name, { frame: 'structure', ...(reveal ? { reveal } : {}) });
}
