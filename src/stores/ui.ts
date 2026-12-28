import { create } from 'zustand';

/** Panels opened from the sidebar that sit on top of the viewport. */
export type PanelId = 'search' | 'tree' | 'tools' | 'settings';

export type SheetSize = 'compact' | 'expanded';

interface UiState {
  readonly openPanel: PanelId | null;
  readonly sheetSize: SheetSize;
  /** Tab shown in the selection sheet. Kept as a string: tab IDs belong to the domain. */
  readonly activeTab: string;
  /** Expanded tree rows. Remembered while the panel is closed (INT-006). */
  readonly expandedTreeIds: Readonly<Record<string, true>>;
  /**
   * Text in the tree search field. The reference keeps it while the panel is
   * closed (INT-122); whether to clear it on reopening is settled in Phase 2 (DR-32).
   */
  readonly treeQuery: string;
  /** The picker of the models is open (F-22). */
  readonly modelsOpen: boolean;
  /** The dialog that saves the view is open (DR-38). */
  readonly saving: boolean;
  setModelsOpen: (open: boolean) => void;
  setSaving: (open: boolean) => void;
  togglePanel: (panel: PanelId) => void;
  closePanel: () => void;
  setSheetSize: (size: SheetSize) => void;
  setActiveTab: (tab: string) => void;
  setTreeExpanded: (nodeId: string, expanded: boolean) => void;
  /** Expands every row in `nodeIds`, e.g. the ancestors of the selection. */
  expandTreeRows: (nodeIds: readonly string[]) => void;
  setTreeQuery: (query: string) => void;
}

export const DEFAULT_TAB = 'description';

export const useUiStore = create<UiState>()((set) => ({
  openPanel: null,
  sheetSize: 'compact',
  activeTab: DEFAULT_TAB,
  expandedTreeIds: {},
  treeQuery: '',
  modelsOpen: false,
  saving: false,
  setModelsOpen(modelsOpen) {
    set({ modelsOpen });
  },
  setSaving(saving) {
    set({ saving });
  },
  togglePanel(panel) {
    set((state) => ({ openPanel: state.openPanel === panel ? null : panel }));
  },
  closePanel() {
    set({ openPanel: null });
  },
  setSheetSize(sheetSize) {
    set({ sheetSize });
  },
  setActiveTab(activeTab) {
    set({ activeTab });
  },
  setTreeExpanded(nodeId, expanded) {
    set((state) => {
      const next: Record<string, true> = { ...state.expandedTreeIds };
      if (expanded) next[nodeId] = true;
      else delete next[nodeId];
      return { expandedTreeIds: next };
    });
  },
  expandTreeRows(nodeIds) {
    set((state) => {
      const next: Record<string, true> = { ...state.expandedTreeIds };
      for (const id of nodeIds) next[id] = true;
      return { expandedTreeIds: next };
    });
  },
  setTreeQuery(treeQuery) {
    set({ treeQuery });
  },
}));
