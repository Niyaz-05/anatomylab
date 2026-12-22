import { create } from 'zustand';

interface SelectionState {
  /**
   * Selected node IDs. The app selects one node at a time today; the list form
   * keeps the door open for multi-select (F-46) without changing every reader.
   */
  readonly selectedIds: readonly string[];
  /** Low-level setter. UI code uses the undoable actions in `actions.ts`. */
  replace: (ids: readonly string[]) => void;
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedIds: [],
  replace(ids) {
    set({ selectedIds: [...ids] });
  },
}));

export const selectPrimaryId = (state: SelectionState): string | undefined => state.selectedIds[0];
