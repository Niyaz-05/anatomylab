import { useEffect } from 'react';
import { actions } from '@/stores/actions';
import { quizIsOpen } from '@/stores/quiz';
import { useStudyStore } from '@/stores/study';
import { keepFocusAfter } from './keepFocus';

const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT');

/**
 * Undo and redo from the keyboard. Our design (not observed in the research):
 * Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes. Text fields keep
 * their own undo. A study mode has no history of its own, and the main view
 * behind it is not changed while it is open, so the keys rest there; the same
 * goes for a quiz.
 */
export function useGlobalShortcuts(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      const undo = key === 'z' && !event.shiftKey;
      const redo = key === 'y' || (key === 'z' && event.shiftKey);
      if (!undo && !redo) return;
      if (useStudyStore.getState().mode !== null || quizIsOpen()) return;
      // The step may take away the button that has the focus: "Show hidden",
      // say, or anything in the sheet of a selection that goes.
      keepFocusAfter(() => {
        if (undo) actions.undo();
        else actions.redo();
      });
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);
}
