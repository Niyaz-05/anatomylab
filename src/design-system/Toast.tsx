import { X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { type ReactNode, useSyncExternalStore } from 'react';
import { Button } from './Button';
import { IconButton } from './IconButton';
import styles from './Overlay.module.css';
import { currentToasts, dismissToast, subscribeToToasts } from './toastStore';

/** Mount once near the root of the app. Messages are announced politely to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const active = useSyncExternalStore(subscribeToToasts, currentToasts, currentToasts);
  return (
    <RadixToast.Provider swipeDirection="right" label="Notification">
      {children}
      {active.map((toast) => (
        <RadixToast.Root
          key={toast.id}
          className={styles.toast}
          data-tone={toast.tone ?? 'info'}
          duration={toast.duration ?? 5000}
          onOpenChange={(open) => {
            if (!open) dismissToast(toast.id);
          }}
        >
          <RadixToast.Title className={styles.toastTitle}>{toast.title}</RadixToast.Title>
          {toast.description ? (
            <RadixToast.Description className={styles.toastDescription}>
              {toast.description}
            </RadixToast.Description>
          ) : null}
          {toast.action ? (
            <RadixToast.Action asChild altText={toast.action.label}>
              <Button size="sm" className={styles.toastAction} onClick={toast.action.onSelect}>
                {toast.action.label}
              </Button>
            </RadixToast.Action>
          ) : null}
          <RadixToast.Close asChild>
            <IconButton className={styles.toastClose} label="Dismiss" icon={<X />} />
          </RadixToast.Close>
        </RadixToast.Root>
      ))}
      <RadixToast.Viewport className={styles.toastViewport} />
    </RadixToast.Provider>
  );
}
