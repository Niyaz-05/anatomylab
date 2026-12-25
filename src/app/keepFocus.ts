/**
 * A key can take away the very element that has the keyboard focus: Escape
 * closes the selection whose button was focused, Undo takes back the step
 * that had brought a button. A browser then leaves the focus on nothing. The
 * Tab key goes on from somewhere else, and a screen reader has no place.
 *
 * Our design (not observed: the reference shows no keyboard focus): the focus
 * then goes to what is left of the popup it was in, and otherwise to the 3D
 * view, which is where such a key leads back to.
 */

const POPUP = '[role="dialog"], [role="menu"]';
const USABLE = 'button:not([disabled]):not([aria-disabled="true"])';
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';
const MODEL_VIEW = 'main [role="application"]';

/** What has the keyboard focus, and what it is in. */
export interface FocusPlace {
  element: HTMLElement;
  /** The elements it is in, from the nearest: one of them may outlive it. */
  around: readonly Element[];
}

/** Where the keyboard focus is now. Null while nothing has it. */
export function focusPlace(): FocusPlace | null {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement) || element === document.body) return null;
  const around: Element[] = [];
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    around.push(parent);
  }
  return { element, around };
}

/**
 * Makes the change, and gives the keyboard focus a place if the change took
 * its place away. `place` is where the focus was before; a caller hands it in
 * when the focused element may be gone by the time the change is made.
 */
export function keepFocusAfter(change: () => void, place: FocusPlace | null = focusPlace()): void {
  change();
  if (!place) return;
  // Looked at a moment later, and not at once: the page is drawn anew first,
  // and a menu that closes hands the focus back in a timer of its own, which
  // is set after this one. Only a focus that is still without a place then is
  // given one here.
  window.setTimeout(() => {
    window.setTimeout(() => {
      if (place.element.isConnected) return;
      const now = document.activeElement;
      if (now !== null && now !== document.body) return;
      const popup = place.around.find((element) => element.isConnected && element.matches(POPUP));
      const next =
        popup?.querySelector<HTMLElement>(USABLE) ??
        popup?.querySelector<HTMLElement>(FOCUSABLE) ??
        document.querySelector<HTMLElement>(MODEL_VIEW);
      next?.focus({ preventScroll: true });
    }, 0);
  }, 0);
}
