import { type FocusEvent, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { quizIsOpen, useQuizStore } from '@/stores/quiz';
import { ModelScreen } from './ModelScreen';
import styles from './AppShell.module.css';
import { useEscapeRule } from './useEscapeRule';
import { useGlobalShortcuts } from './useGlobalShortcuts';

/**
 * The model view is always mounted, so its state and the prepared geometry
 * survive a visit to another page (INT-004: returning from the Hub restores
 * the previous view). Other routes are drawn over it.
 */
export function AppShell() {
  const { pathname } = useLocation();
  const onModel = pathname === '/';
  const lastFocus = useRef<HTMLElement | null>(null);
  // Keys that act on the model, only while the model is the page in view.
  useGlobalShortcuts(onModel);
  useEscapeRule(onModel);

  // Whoever goes to another page, by the button "Back" of the browser say, has left the quiz.
  useEffect(() => {
    if (pathname !== '/') useQuizStore.getState().close();
  }, [pathname]);

  // Coming back from a page, the focus returns to where it was in the model view.
  // A quiz that opens puts it on its start button.
  useEffect(() => {
    if (onModel && !quizIsOpen() && lastFocus.current?.isConnected) lastFocus.current.focus();
  }, [onModel]);

  const rememberFocus = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.target instanceof HTMLElement) lastFocus.current = event.target;
  };

  return (
    <div className={styles.app}>
      <div className={styles.model} inert={!onModel} onFocus={rememberFocus}>
        <ModelScreen />
      </div>
      {onModel ? null : (
        <div className={styles.page}>
          <Outlet />
        </div>
      )}
    </div>
  );
}
