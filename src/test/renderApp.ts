import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { App } from '@/app/App';
import { clearToasts } from '@/design-system';
import { setViewerHandle, setViewerUnavailable } from '@/features/viewport/viewerAccess';
import { actions, resetModelState, setCameraFramer } from '@/stores/actions';
import { DEFAULT_PREFERENCES, usePreferencesStore } from '@/stores/preferences';
import { resetStudyState } from '@/stores/study';
import { resetToolsState } from '@/stores/tools';
import { DEFAULT_TAB, useUiStore } from '@/stores/ui';

/**
 * The whole app for a component test. A test file that uses this replaces the
 * 3D view with a stand-in named "viewport-stub" (`vi.mock` has to stand in
 * the file itself), because the view needs WebGL and jsdom has none.
 */
export async function renderApp(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(createElement(App));
  await screen.findByTestId('viewport-stub');
  return user;
}

/** Puts everything the app remembers back to its start. */
export function resetApp(): void {
  resetModelState();
  resetStudyState();
  resetToolsState();
  setCameraFramer(null);
  setViewerHandle(null);
  setViewerUnavailable(false);
  useUiStore.setState({
    openPanel: null,
    sheetSize: 'compact',
    activeTab: DEFAULT_TAB,
    expandedTreeIds: {},
    treeQuery: '',
  });
  usePreferencesStore.setState({ preferences: DEFAULT_PREFERENCES, loaded: false });
  clearToasts();
  window.localStorage.clear();
  delete document.documentElement.dataset.reducedMotion;
  window.history.pushState({}, '', '/');
}

export const select = (nodeId: string, name: string): void => {
  act(() => {
    actions.select(nodeId, name);
  });
};

export const selectFemur = (): void => {
  select('bone.femur.left', 'Femur (Left)');
};
