import { create } from 'zustand';

/**
 * One undoable change. Every user action that changes the model state
 * (selection, camera, visibility, tool edits) is wrapped in a command so that
 * Undo and Redo work the same way everywhere (DR-25, F-32, INT-107).
 */
export interface Command {
  /** Shown in the Undo and Redo tooltips, e.g. "Select Femur (Left)". */
  readonly label: string;
  /** Applies the change. `isRedo` is false on the first run and true when redone. */
  apply(isRedo: boolean): void;
  revert(): void;
}

export const HISTORY_LIMIT = 200;

interface HistoryState {
  readonly past: readonly Command[];
  readonly future: readonly Command[];
  /** Runs a command and records it. A new action discards everything that could be redone. */
  execute: (command: Command) => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
}

export const useHistoryStore = create<HistoryState>()((set, get) => ({
  past: [],
  future: [],
  execute(command) {
    command.apply(false);
    set((state) => ({ past: [...state.past, command].slice(-HISTORY_LIMIT), future: [] }));
  },
  undo() {
    const command = get().past.at(-1);
    if (!command) return;
    command.revert();
    set((state) => ({ past: state.past.slice(0, -1), future: [command, ...state.future] }));
  },
  redo() {
    const command = get().future[0];
    if (!command) return;
    command.apply(true);
    set((state) => ({ past: [...state.past, command], future: state.future.slice(1) }));
  },
  clear() {
    set({ past: [], future: [] });
  },
}));

/** Several commands that undo and redo as one step. */
export function composeCommands(label: string, commands: readonly Command[]): Command {
  return {
    label,
    apply(isRedo) {
      for (const command of commands) command.apply(isRedo);
    },
    revert() {
      for (const command of [...commands].reverse()) command.revert();
    },
  };
}
