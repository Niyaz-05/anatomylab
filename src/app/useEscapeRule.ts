import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { stepBackFromQuiz } from '@/features/quiz/open';
import { stepBackFromStudy } from '@/features/study/open';
import { closeTool } from '@/features/tools/open';
import { actions } from '@/stores/actions';
import { quizIsOpen } from '@/stores/quiz';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
import { useToolsStore } from '@/stores/tools';
import { useUiStore } from '@/stores/ui';
import { type FocusPlace, focusPlace, keepFocusAfter } from './keepFocus';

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
 *
 * In a study mode (Isolate and the viewers that go with it) Escape is one step
 * back out of the mode, and the selection behind it is left alone. Our design:
 * the reference was only seen to leave a mode by its cross. A tool is left as
 * by its "Done", whatever is open in it (ADD-94), and the selection stays. In a
 * quiz it does what the cross does (our design, D-87).
 */
export function useEscapeRule(enabled: boolean): void {
  const navigate = useNavigate();
  useEffect(() => {
    if (!enabled) return;
    // Where the keyboard focus is as the key goes down, noted before anyone
    // has acted on the key: a menu closes itself on Escape, and the entry
    // that had the focus may be gone by the time the key arrives below.
    let place: FocusPlace | null = null;
    const note = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') place = focusPlace();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      const from = place;
      place = null;
      if (event.key !== 'Escape' || isComposing(event) || hasOpenList(event.target)) return;
      // A dialog that stays open (the key went to a message above it, say)
      // still keeps everything behind it as it is.
      if (document.querySelector('[data-modal]')) return;
      if (quizIsOpen()) {
        stepBackFromQuiz((path) => {
          void navigate(path);
        });
        return;
      }
      if (useStudyStore.getState().mode !== null) {
        stepBackFromStudy();
        return;
      }
      if (useToolsStore.getState().active !== null) {
        closeTool();
        return;
      }
      // The picker of the models lies over the rest: it goes first (our design).
      if (useUiStore.getState().modelsOpen) {
        useUiStore.getState().setModelsOpen(false);
        document.querySelector<HTMLElement>('[data-models-button]')?.focus();
        return;
      }
      // The focus may have been in what closes now: in the sheet of the
      // selection, or in a menu that hung from one of its buttons.
      keepFocusAfter(() => {
        const ui = useUiStore.getState();
        if (ui.openPanel !== null) ui.closePanel();
        if (selectPrimaryId(useSelectionStore.getState()) !== undefined) actions.clearSelection();
      }, from);
    };
    window.addEventListener('keydown', note, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', note, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled, navigate]);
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
