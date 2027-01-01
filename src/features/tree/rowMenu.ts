import type { MenuItem } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { isOfBody } from '@/features/anatomy/anatomy';
import {
  othersPlanOf,
  revealAllOf,
  revealOf,
  switchesOf,
  systemStructureIds,
  topStepOf,
  visibilityIdsOf,
} from '@/features/anatomy/visibility';
import { actions } from '@/stores/actions';
import { useVisibilityStore } from '@/stores/visibility';
import type { RowVisibility } from './rowVisibility';

/** "Hide others" or "Fade others", when it is in force for the row: the row is the selection. */
export type OthersInForce = 'hide' | 'fade' | null;

/**
 * The menu of a tree row. The four entries are those of the reference; for a
 * whole body system only Fade can be used there (INT-123, ADD-71). An entry
 * that is in force is a switch that is on, and choosing it again ends it
 * (ADD-68, ADD-71).
 *
 * Our design (not observed): the menu of a row whose system is switched off
 * offers nothing; the eye of such a row brings it into view.
 */
export function rowMenuItems(
  node: AnatomyNode,
  visibility: RowVisibility,
  inForce: OthersInForce = null,
): MenuItem[] {
  const usable = visibility.eye !== 'off' && visibility.eye !== 'none';
  const whole = node.kind === 'system';
  // In a detailed model nothing can be faded (ADD-101).
  const fades = isOfBody(node);
  return [
    {
      id: 'hide',
      label: 'Hide',
      checked: visibility.eye === 'hidden',
      disabled: !usable || whole,
    },
    {
      id: 'hide-others',
      label: 'Hide others',
      checked: inForce === 'hide',
      disabled: !usable || whole,
    },
    { id: 'fade', label: 'Fade', checked: visibility.allFaded, disabled: !usable || !fades },
    {
      id: 'fade-others',
      label: 'Fade others',
      checked: inForce === 'fade',
      disabled: !usable || whole || !fades,
    },
  ];
}

/**
 * "Hide" of the row menu: hides everything of the row, or shows it again when
 * all of it is hidden. The joint surfaces of a bone go with it (ADD-64).
 */
export function toggleHidden(node: AnatomyNode, visibility: RowVisibility): void {
  if (visibility.eye === 'hidden') actions.show(revealAllOf(node), node.name);
  else actions.setVisibility(visibilityIdsOf(node.id), 'hidden', node.name);
}

/**
 * "Fade" of the row menu: fades everything of the row, or ends the fading when
 * all of it is faded. It does not select the row (ADD-71).
 */
export function toggleFaded(node: AnatomyNode, visibility: RowVisibility): void {
  actions.setVisibility(
    visibilityIdsOf(node.id),
    visibility.allFaded ? 'visible' : 'faded',
    node.name,
  );
}

/**
 * "Hide others" and "Fade others" of the row menu. The row becomes the
 * selection, as observed for Hide others (ADD-72); a row that is hidden comes
 * into view for it. Our design (not observed): Fade others does the same.
 */
export function chooseOthers(kind: 'hide' | 'fade', node: AnatomyNode): void {
  const { overrides, systems, region } = useVisibilityStore.getState();
  actions.others(
    kind,
    node.id,
    node.name,
    othersPlanOf(node.id, systems, region),
    revealOf(node, overrides, systems, region),
  );
}

/** Every switch of a whole system, all the way up or off. */
const stepsOf = (systemNodeId: string, on: boolean) =>
  switchesOf(systemNodeId).map((systemId) => ({
    systemId,
    step: on ? topStepOf(systemId) : 0,
    structureIds: systemStructureIds(systemId),
  }));

/**
 * The eye of a row. It never selects the row (ADD-67).
 *
 * As observed in the reference: an open eye hides the row and a crossed eye
 * shows it (INT-056); the sign of a row that is shown in part shows everything
 * under it; the eye of a system row switches the whole system off and on
 * again, and it comes back whole (ADD-67).
 *
 * Our design (not observed): the crossed eye of a row whose system is switched
 * off brings that row into view the way choosing it does (ADD-66): the system
 * goes on with everything else of it hidden. A system comes back at the step
 * that shows all of its layers.
 */
export function toggleEye(node: AnatomyNode, visibility: RowVisibility): void {
  const whole = node.kind === 'system';
  switch (visibility.eye) {
    case 'shown':
      if (whole) actions.setSystemSteps(stepsOf(node.id, false), `Hide ${node.name}`);
      else actions.setVisibility(visibilityIdsOf(node.id), 'hidden', node.name);
      return;
    case 'partly':
    case 'hidden':
      actions.show(revealAllOf(node), node.name);
      return;
    case 'off': {
      if (whole) {
        actions.setSystemSteps(stepsOf(node.id, true), `Show ${node.name}`);
        return;
      }
      const { overrides, systems, region } = useVisibilityStore.getState();
      const reveal = revealOf(node, overrides, systems, region);
      if (reveal) actions.show(reveal, node.name);
      return;
    }
    case 'none':
  }
}
