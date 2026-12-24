import { useEffect } from 'react';
import { actions } from '@/stores/actions';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useUiStore } from '@/stores/ui';

/**
 * Escape on the model screen: one step back to the plain model.
 *
 * Observed in the reference (INT-124): with the menu of a tree row open, one
 * press of Escape closed the menu, the tree and the selection together. An
 * open menu or popover closes itself on Escape; this closes the side panel
 * and clears the selection in the same press. The view is left where it is.
 *
 * Only the tree and its menu were seen; that every side panel and every
 * popover follows the same rule is our reading of it.
 *
 * A field that uses Escape for itself keeps the key from getting here: the
 * search field of the tree first clears its text. So does a dialog, which
 * closes on Escape and lets nothing behind it change.
 *
 * The rule holds only while the model is the page in view. The model stays
 * mounted under the other pages, and a key pressed there must not reach it.
 */
export function useEscapeRule(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isComposing(event) || hasOpenList(event.target)) return;
      // A dialog that stays open (the key went to a message above it, say)
      // still keeps everything behind it as it is.
      if (document.querySelector('[data-modal]')) return;
      const ui = useUiStore.getState();
      if (ui.openPanel !== null) ui.closePanel();
      if (selectPrimaryId(useSelectionStore.getState()) !== undefined) actions.clearSelection();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);
}

/**
 * While a text is being composed, Escape belongs to the input method. Some
 * browsers end the composition before they report the key; the key then
 * carries the code 229, which no key of its own has.
 */
const isComposing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

/**
 * A field with a list of choices closes that list on Escape. Most browsers
 * keep the key to themselves then. One that reports it must not close the
 * panel under the list as well. Whether the list is open can be asked only of
 * newer browsers (`:open`); in the others the rule applies as it stands.
 */
function hasOpenList(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLSelectElement)) return false;
  try {
    return target.matches(':open');
  } catch {
    return false;
  }
}
