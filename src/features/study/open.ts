import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { type StudyMode, useStudyStore } from '@/stores/study';
import { columnWidthNow } from './layout';

/**
 * Opening and leaving a study mode. A mode replaces the whole screen, so the
 * control it was opened from is gone while it is open; `opener` says how to
 * find that control again once the screen is back, and the keyboard returns
 * to it then (as it does after a dialog).
 */
type Finder = () => HTMLElement | null;

/**
 * The row of a list that shows what the mode was left with. It is the row
 * that was clicked, unless another place or slice was chosen in the mode.
 */
export const recentRow: Finder = () => document.querySelector<HTMLElement>('[data-recent="true"]');

/** Where the 3D view is on the page; the keyboard goes there when the opener is gone. */
const MODEL_VIEW = 'main [role="application"]';

let returnTo: Finder | null = null;

export function openStudy(mode: StudyMode, opener?: Finder): void {
  // A move of the main view that was not recorded yet belongs to the main view.
  useViewerAccess.getState().handle?.flushGesture();
  returnTo = opener ?? null;
  const study = useStudyStore.getState();
  study.open(mode);
  // The 3D view frames the structure in what the column leaves free, at once.
  study.setCovered(columnWidthNow());
}

export function closeStudy(): void {
  const find = returnTo;
  returnTo = null;
  if (useStudyStore.getState().mode === null) return;
  useStudyStore.getState().close();
  // The screen of the main view is put back first.
  window.setTimeout(() => {
    const target = find?.() ?? document.querySelector<HTMLElement>(MODEL_VIEW);
    if (!target) return;
    target.focus({ preventScroll: true });
    // A row further down its list comes into view; anything in view stays where it is.
    if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' });
  }, 0);
}

/**
 * One step back, for Escape. Our design (not observed): an enlarged picture
 * first gets its column back, then the mode is left.
 */
export function stepBackFromStudy(): void {
  const study = useStudyStore.getState();
  if (study.enlarged) study.setEnlarged(false);
  else closeStudy();
}

/** Finds a tab of the selection sheet by its label: how a mode opened from a tab finds its way back. */
export const tabNamed =
  (label: string): Finder =>
  () =>
    [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (tab) => tab.textContent.trim() === label,
    ) ?? null;
