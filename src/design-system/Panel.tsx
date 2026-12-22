import type { ReactNode } from 'react';
import { Sheet } from './Sheet';

export interface PanelProps {
  title: string;
  onClose: () => void;
  /** Extra buttons in the header, before the close button. */
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
}

const ignoreSize = (): void => undefined;

/**
 * A titled side panel with a close button, e.g. the anatomy tree. It takes
 * the keyboard focus when it opens and returns it when it closes; Escape
 * closes it.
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
