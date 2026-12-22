export interface ToastMessage {
  title: string;
  description?: string;
  tone?: 'info' | 'success' | 'danger';
  /** Milliseconds before the toast leaves by itself. Default 5000. */
  duration?: number;
  /** A button inside the toast, e.g. "Reload". Pressing it also closes the toast. */
  action?: { label: string; onSelect: () => void };
}

export interface ActiveToast extends ToastMessage {
  id: number;
}

// A tiny external store, so that any code (not only components) can show a toast.
let toasts: readonly ActiveToast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: readonly ActiveToast[]): void {
  toasts = next;
  for (const listener of listeners) listener();
}

export function subscribeToToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const currentToasts = (): readonly ActiveToast[] => toasts;

/** Shows a short, non-blocking message. Safe to call from anywhere. */
export function showToast(message: ToastMessage): void {
  publish([...toasts, { ...message, id: nextId++ }]);
}

export function dismissToast(id: number): void {
  publish(toasts.filter((toast) => toast.id !== id));
}

/** Removes every toast. Used by tests. */
export function clearToasts(): void {
  publish([]);
}
