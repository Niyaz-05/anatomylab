import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useRef } from 'react';
import { IconButton } from './IconButton';
import styles from './Overlay.module.css';

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** One sentence under the title; also read by screen readers when the dialog opens. */
  description?: string;
  children?: ReactNode;
  /** Buttons at the bottom, e.g. Cancel and Confirm. */
  footer?: ReactNode;
}

/** Modal dialog: focus is trapped inside, Escape closes it, focus returns to the opener. */
export function Modal({ open, onOpenChange, title, description, children, footer }: ModalProps) {
  // The dialog is opened from code, not from a trigger element it owns, so it
  // remembers what had the focus and gives the focus back when it closes.
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.scrim} />
        <Dialog.Content
          className={styles.modal}
          // Lets a screen with a rule of its own for Escape see that a dialog is open.
          data-modal=""
          // Escape closes the dialog and goes no further: a rule for Escape on the
          // screen behind would otherwise act on the same press, by which time
          // the dialog is gone and can no longer be seen to have taken the key.
          onEscapeKeyDown={(event) => {
            event.stopPropagation();
          }}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <header className={styles.modalHeader}>
            <Dialog.Title className={styles.modalTitle}>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label="Close" icon={<X />} />
            </Dialog.Close>
          </header>
          {description ? (
            <Dialog.Description className={styles.modalDescription}>
              {description}
            </Dialog.Description>
          ) : null}
          {children ? <div className={styles.modalBody}>{children}</div> : null}
          {footer ? <footer className={styles.modalFooter}>{footer}</footer> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
