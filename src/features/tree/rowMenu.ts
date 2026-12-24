import type { MenuItem } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { actions } from '@/stores/actions';
import type { RowVisibility } from './rowVisibility';

/**
 * The menu of a tree row. The four entries are those of the reference; for a
 * whole body system only Fade can be used there (INT-123).
 *
 * Our design (not observed): an entry that is already in force carries a tick
 * and takes it back when chosen again, as the HIDE and FADE buttons of the
 * selection do. "Hide others" and "Fade others" belong to Phase 3 (F-28).
 */
export function rowMenuItems(node: AnatomyNode, visibility: RowVisibility): MenuItem[] {
  const usable = visibility.eye !== 'off' && visibility.eye !== 'none';
  return [
    {
      id: 'hide',
      label: 'Hide',
      checked: visibility.eye === 'hidden',
      disabled: !usable || node.kind === 'system',
    },
    { id: 'hide-others', label: 'Hide others', disabled: true, hint: 'Phase 3' },
    { id: 'fade', label: 'Fade', checked: visibility.allFaded, disabled: !usable },
    { id: 'fade-others', label: 'Fade others', disabled: true, hint: 'Phase 3' },
  ];
}

/** "Hide" of the row menu: hides everything of the row, or shows it again when all of it is hidden. */
export function toggleHidden(node: AnatomyNode, visibility: RowVisibility): void {
  if (visibility.eye === 'hidden') {
    actions.setVisibility(visibility.hiddenIds, 'visible', node.name);
  } else {
    actions.setVisibility(visibility.structureIds, 'hidden', node.name);
  }
}

/** "Fade" of the row menu: fades everything of the row, or ends the fading when all of it is faded. */
export function toggleFaded(node: AnatomyNode, visibility: RowVisibility): void {
  actions.setVisibility(
    visibility.structureIds,
    visibility.allFaded ? 'visible' : 'faded',
    node.name,
  );
}

/**
 * The eye of a row (INT-056): hides what is shown and shows what is hidden.
 * Our design (not observed): on a group that is hidden in part it shows the
 * hidden members, and leaves faded ones as they are.
 */
export function toggleEye(node: AnatomyNode, visibility: RowVisibility): void {
  if (visibility.eye === 'shown') {
    actions.setVisibility(visibility.structureIds, 'hidden', node.name);
  } else if (visibility.eye === 'hidden' || visibility.eye === 'partly') {
    actions.setVisibility(visibility.hiddenIds, 'visible', node.name);
  }
}
