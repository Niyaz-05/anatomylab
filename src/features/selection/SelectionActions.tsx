import clsx from 'clsx';
import { useMemo } from 'react';
import { Button } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { structuresOf } from '@/features/anatomy/anatomy';
import { actions } from '@/stores/actions';
import { useVisibilityStore } from '@/stores/visibility';
import styles from './Selection.module.css';
import { groupVisibility } from './visibilityState';

export interface SelectionActionsProps {
  node: AnatomyNode;
  /** Floats above the bottom sheet instead of sitting inside the side panel. */
  floating?: boolean;
}

/**
 * HIDE and FADE for the selection (UI Inventory §1, "floating selection
 * toolbar"). A second press undoes the first. A whole body system cannot be
 * hidden here, only faded (INT-123). "Hide others" and "Fade others" belong
 * to Phase 3.
 */
export function SelectionActions({ node, floating = false }: SelectionActionsProps) {
  const overrides = useVisibilityStore((store) => store.overrides);
  const structures = useMemo(() => structuresOf(node.id), [node.id]);
  const ids = useMemo(() => structures.map((item) => item.id), [structures]);
  const { allHidden, allFaded } = groupVisibility(structures, overrides);
  const none = structures.length === 0;

  return (
    <div
      className={clsx(styles.actions, floating && styles.floating)}
      role="group"
      aria-label="Visibility of the selection"
    >
      <Button
        size="sm"
        variant="ghost"
        pressed={allHidden}
        disabled={none || node.kind === 'system'}
        onClick={() => {
          actions.setVisibility(ids, allHidden ? 'visible' : 'hidden', node.name);
        }}
      >
        Hide
      </Button>
      <Button
        size="sm"
        variant="ghost"
        pressed={allFaded}
        disabled={none}
        onClick={() => {
          actions.setVisibility(ids, allFaded ? 'visible' : 'faded', node.name);
        }}
      >
        Fade
      </Button>
    </div>
  );
}
