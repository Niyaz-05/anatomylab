import clsx from 'clsx';
import { Popover as RadixPopover } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Overlay.module.css';

export interface PopoverProps {
  /** The element that opens the popover. Must be a single element that accepts a ref. */
  trigger: ReactNode;
  /** Accessible name of the popover content. */
  label: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** Distance from the trigger in pixels. */
  sideOffset?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Small floating panel attached to its trigger. Escape or a click outside closes it. */
export function Popover({
  trigger,
  label,
  children,
  side = 'top',
  align = 'center',
  sideOffset = 8,
  open,
  onOpenChange,
  className,
}: PopoverProps) {
  return (
    <RadixPopover.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
          aria-label={label}
          className={clsx(styles.popover, className)}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
