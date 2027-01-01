import clsx from 'clsx';
import { EllipsisVertical } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button, Menu, type MenuItem } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { isOfBody, structuresOf } from '@/features/anatomy/anatomy';
import {
  layerIsShown,
  othersPlanOf,
  revealAllOf,
  revealOf,
  visibilityIdsOf,
} from '@/features/anatomy/visibility';
import { actions } from '@/stores/actions';
import { stepOf, useVisibilityStore } from '@/stores/visibility';
import styles from './Selection.module.css';
import { groupVisibility } from './visibilityState';

export interface SelectionActionsProps {
  node: AnatomyNode;
  /** Floats above the bottom sheet instead of sitting inside the side panel. */
  floating?: boolean;
}

/**
 * HIDE and FADE for the selection, and the menu beside them with "Hide
 * others" and "Fade others" (UI Inventory §1, "floating selection toolbar";
 * F-27, F-28).
 *
 * As observed in the reference: a structure is shown, faded or hidden, one of
 * the three, and a second press takes the first back (ADD-63); the joint
 * surfaces of a bone go with it (ADD-64); a whole body system cannot be
 * hidden, only faded (INT-123); the menu opens to the right of its button,
 * the entry that is in force is marked, and the button is lit while one is
 * (ADD-68).
 *
 * Our design (not observed): while the system of the selection is switched
 * off, none of this can be used. Nothing of the selection is in view then, and
 * a system that is off keeps no hidden or faded structures: it comes back
 * whole (ADD-60). "Fade others" that is in force can still be ended. The same
 * holds for what lies in a layer of its system that is not shown.
 */
export function SelectionActions({ node, floating = false }: SelectionActionsProps) {
  const overrides = useVisibilityStore((store) => store.overrides);
  const others = useVisibilityStore((store) => store.others);
  const systems = useVisibilityStore((store) => store.systems);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // A press on the button of the open menu closes it; the click that follows must not open it again.
  const pressedWhileOpen = useRef(false);

  const structures = useMemo(() => structuresOf(node.id), [node.id]);
  const { allHidden, allFaded } = groupVisibility(structures, overrides);
  const none = structures.length === 0;
  const off = none
    ? stepOf(systems, node.systemId) === 0
    : !structures.some(({ id }) => layerIsShown(id, systems));
  const whole = node.kind === 'system';
  // In a detailed model nothing can be faded (ADD-101).
  const fades = isOfBody(node);
  const inForce = others?.kind ?? null;

  const items: MenuItem[] = [
    {
      id: 'hide',
      label: 'Hide others',
      checked: inForce === 'hide',
      disabled: none || whole || off,
    },
    {
      id: 'fade',
      label: 'Fade others',
      checked: inForce === 'fade',
      disabled: none || whole || !fades || (off && inForce !== 'fade'),
    },
  ];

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
        disabled={none || whole || off}
        onClick={() => {
          if (allHidden) actions.show(revealAllOf(node), node.name);
          else actions.setVisibility(visibilityIdsOf(node.id), 'hidden', node.name);
        }}
      >
        Hide
      </Button>
      <Button
        size="sm"
        variant="ghost"
        pressed={allFaded}
        disabled={none || off || !fades}
        onClick={() => {
          actions.setVisibility(
            visibilityIdsOf(node.id),
            allFaded ? 'visible' : 'faded',
            node.name,
          );
        }}
      >
        Fade
      </Button>
      <Button
        ref={menuButtonRef}
        size="sm"
        variant="ghost"
        className={clsx(styles.more, inForce !== null && styles.inForce)}
        aria-label={
          inForce === null
            ? 'More visibility options'
            : `More visibility options, ${inForce === 'hide' ? 'the others are hidden' : 'the others are faded'}`
        }
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="More options"
        onPointerDown={() => {
          pressedWhileOpen.current = menuOpen;
        }}
        onClick={() => {
          const wasOpen = pressedWhileOpen.current;
          pressedWhileOpen.current = false;
          if (!wasOpen) setMenuOpen(true);
        }}
      >
        <EllipsisVertical aria-hidden="true" />
      </Button>
      <Menu
        label="The other structures"
        items={items}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        anchorRef={menuButtonRef}
        side="right"
        align="start"
        onSelect={(id) => {
          const now = useVisibilityStore.getState();
          actions.others(
            id === 'hide' ? 'hide' : 'fade',
            node.id,
            node.name,
            othersPlanOf(node.id, now.systems, now.region),
            // Our design (not observed): a selection that is hidden comes into
            // view for it, as a hidden row does for the same entries of its menu.
            revealOf(node, now.overrides, now.systems, now.region),
          );
        }}
      />
    </div>
  );
}
