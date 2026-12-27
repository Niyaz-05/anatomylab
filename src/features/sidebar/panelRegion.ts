import type { PanelId } from '@/stores/ui';

/** ID of the element that holds the open side panel; the sidebar buttons point at it. */
export const PANEL_REGION_ID = 'side-panel';

const buttonOf = (panel: PanelId) => (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-panel="${panel}"]`);

/** Finds the button of the side bar that opens a panel: where the keyboard goes when the panel closes. */
export const PANEL_BUTTON: Readonly<Record<PanelId, () => HTMLElement | null>> = {
  search: buttonOf('search'),
  tree: buttonOf('tree'),
  tools: buttonOf('tools'),
  settings: buttonOf('settings'),
};
