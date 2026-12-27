import type { ReactNode, RefObject } from 'react';
import { Sheet } from './Sheet';

export interface PanelProps {
  title: string;
  onClose: () => void;
  /** The element inside that gets the focus when the panel opens. Default: the panel itself. */
  initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** Finds the control the focus goes to when the panel closes and it is not known where it was (see `Sheet`). */
  findOpener?: (() => HTMLElement | null) | undefined;
  /** Escape closes the panel. Default: true. */
  closeOnEscape?: boolean;
  /** Extra buttons in the header, before the close button. */
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
}

const ignoreSize = (): void => undefined;

/**
 * A titled side panel with a close button, e.g. the anatomy tree. It takes
 * the keyboard focus when it opens and returns it when it closes; Escape
 * closes it, unless that is switched off.
 */
export function Panel(props: PanelProps) {
  return (
    <Sheet
      {...props}
      placement="side"
      size="expanded"
      resizable={false}
      takesFocus
      onSizeChange={ignoreSize}
    />
  );
}
