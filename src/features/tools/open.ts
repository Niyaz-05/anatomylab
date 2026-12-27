import { addSketch, addTextBox } from '@/features/annotations/boxes';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { type ToolId, useToolsStore } from '@/stores/tools';
import { useUiStore } from '@/stores/ui';

/**
 * Takes a tool. The text box and the pad come with the tool: choosing it puts
 * one on the view at once (ADD-95, ADD-96), unless the tool is taken for one
 * that is there already.
 */
export function openTool(tool: ToolId, editingId?: string): void {
  // A move of the view that was not recorded yet comes before what the tool does.
  useViewerAccess.getState().handle?.flushGesture();
  stopWriting();
  useUiStore.getState().closePanel();
  useToolsStore.getState().open(tool);
  if (tool === 'cut') useToolsStore.getState().set({ cutting: [] });
  if (tool === 'textbox') {
    useToolsStore.getState().set({ editingId: editingId ?? addTextBox() });
  }
  if (tool === 'sketch') useToolsStore.getState().set({ editingId: editingId ?? addSketch() });
}

/** DONE, or Escape: the bars of the main screen are back, and the keyboard with them. */
export function closeTool(): void {
  if (useToolsStore.getState().active === null) return;
  stopWriting();
  useToolsStore.getState().close();
  window.setTimeout(() => {
    PANEL_BUTTON.tools()?.focus({ preventScroll: true });
  }, 0);
}

/** A text is kept when the box is left; a tool that goes leaves its box first. */
function stopWriting(): void {
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && activeElement.isContentEditable) activeElement.blur();
}
