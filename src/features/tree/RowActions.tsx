import { EllipsisVertical, Eye, EyeOff } from 'lucide-react';
import { useRef } from 'react';
import { showToast } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { table } from '@/features/anatomy/anatomy';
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
 * says which (INT-056).
 *
 * Our design (not observed): the eye of a whole body system, and of a row
 * whose system is switched off, does not act and says where to go instead.
 * In the reference HIDE cannot be used for a system either (INT-123); what
 * its eye does there was not recorded.
 */
export function RowActions({ node, menuOpen, onMenu }: RowActionsProps) {
  // Read here, not handed down: a change of visibility then redraws these
  // buttons and not the rows around them.
  const overrides = useVisibilityStore((state) => state.overrides);
  const systems = useVisibilityStore((state) => state.systems);
  // A press on the button of an open menu closes it; the click that follows must not open it again.
  const pressedWhileOpen = useRef(false);

  const visibility = rowVisibilityOf(node, overrides, systems);
  const { eye } = visibility;
  const system = node.kind === 'system';
  const systemName = table.require(node.systemId).name;
  const verb = eye === 'shown' ? 'Hide' : 'Show';
  const inert = eye === 'off' || system;
  const tooltip =
    eye === 'off'
      ? `${systemName} is switched off`
      : system
        ? 'Switched on and off in the system bar'
        : verb;

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        className={styles.action}
        aria-label={`${verb} ${node.name}`}
        aria-disabled={inert || undefined}
        title={tooltip}
        data-eye={eye}
        onClick={() => {
          if (!inert) {
            toggleEye(node, visibility);
            return;
          }
          showToast({
            title: eye === 'off' ? `${systemName} is switched off` : node.name,
            description:
              eye === 'off'
                ? 'Switch the system on in the system bar to show its structures.'
                : 'A whole body system is switched on and off in the system bar.',
          });
        }}
      >
        {eye === 'shown' ? (
          <Eye aria-hidden="true" />
        ) : eye === 'partly' ? (
          // Our own sign for "shown in part": the eye, drawn with a broken line.
          <Eye aria-hidden="true" strokeDasharray="2.5 2.5" />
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
