import { create } from 'zustand';

interface ToolsState {
  /** The tool that currently owns pointer input in the viewport, if any (Phase 5). */
  readonly activeToolId: string | null;
  setActiveTool(toolId: string | null): void;
}

export const useToolsStore = create<ToolsState>()((set) => ({
  activeToolId: null,
  setActiveTool(toolId) {
    set({ activeToolId: toolId });
  },
}));
