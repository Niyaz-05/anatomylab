import { EllipsisVertical, Eye, EyeOff } from 'lucide-react';
import { useRef } from 'react';
import { PartlyIcon } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useVisibilityStore } from '@/stores/visibility';
import { toggleEye } from './rowMenu';
import { rowVisibilityOf } from './rowVisibility';
import styles from './TreePanel.module.css';

export interface RowActionsProps {
  node: AnatomyNode;
  /** The menu of this row is open. */
  menuOpen: boolean;
  onMenu: (nodeId: string, anchor: HTMLElement) => void;
}

/**
 * The eye and the menu button that follow the label of a tree row (F-08,
 * F-29). The eye hides or shows the structures of the row and its tooltip
 * says which (INT-056); what it does for each state of a row is in
 * `toggleEye`. A row that is shown in part carries a sign in place of the eye
 * (INT-105, ADD-65). Neither button selects the row (ADD-67, ADD-71).
 */
export function RowActions({ node, menuOpen, onMenu }: RowActionsProps) {
  // Read here, not handed down: a change of visibility then redraws these
  // buttons and not the rows around them.
  const overrides = useVisibilityStore((state) => state.overrides);
  const systems = useVisibilityStore((state) => state.systems);
  const region = useVisibilityStore((state) => state.region);
  // A press on the button of an open menu closes it; the click that follows must not open it again.
  const pressedWhileOpen = useRef(false);

  const visibility = rowVisibilityOf(node, overrides, systems, region);
  const { eye } = visibility;
  const verb = eye === 'shown' ? 'Hide' : 'Show';

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        className={styles.action}
        aria-label={`${verb} ${node.name}`}
        title={verb}
        data-eye={eye}
        // What is not in view, or only in part, keeps its sign in sight (ADD-65).
        data-pinned={eye === 'shown' ? undefined : ''}
        onClick={() => {
          toggleEye(node, visibility);
        }}
      >
        {eye === 'shown' ? (
          <Eye aria-hidden="true" />
        ) : eye === 'partly' ? (
          <PartlyIcon className={styles.partly} />
        ) : (
          <EyeOff aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        tabIndex={-1}
        className={styles.action}
        aria-label={`More options for ${node.name}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="More options"
        data-row-menu=""
        // A hidden row keeps its menu button in sight as well (ADD-65).
        data-pinned={eye === 'hidden' || eye === 'off' ? '' : undefined}
        onPointerDown={() => {
          pressedWhileOpen.current = menuOpen;
        }}
        onClick={(event) => {
          const wasOpen = pressedWhileOpen.current;
          pressedWhileOpen.current = false;
          if (!wasOpen) onMenu(node.id, event.currentTarget);
        }}
      >
        <EllipsisVertical aria-hidden="true" />
      </button>
    </>
  );
}
