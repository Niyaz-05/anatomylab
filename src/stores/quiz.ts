import { create } from 'zustand';
import type { AnyQuiz } from '@/domain/content/schema';
import * as go from '@/domain/quiz/run';
import type { QuizRun } from '@/domain/quiz/run';

/**
 * The quiz that is open. Like a study mode it takes the whole window and
 * leaves the main view as it was: nothing here is a step for Undo (D-87).
 */
interface QuizState {
  readonly run: QuizRun | null;
  /** The page the quiz was opened from; leaving leads back there (INT-132). */
  readonly origin: string;
  /** How the model stands: as the question began, or turned to the answer that was not found. */
  readonly pointing: 'question' | 'answer';
  /** Raised each time the view is to go there. */
  readonly request: number;
  /** The question "Leave the quiz?" is open. */
  readonly leaving: boolean;
  open: (quiz: AnyQuiz, origin: string) => void;
  /** Begins, or begins again; `only` asks some of the questions, by their place in the quiz. */
  begin: (only?: readonly number[]) => void;
  choose: (choice: string) => void;
  check: (right: boolean) => void;
  skip: () => void;
  next: () => void;
  look: (index: number) => void;
  /** Sends the view to where the question began, or to the answer. */
  point: (pointing: 'question' | 'answer') => void;
  askToLeave: (leaving: boolean) => void;
  close: () => void;
}

export const useQuizStore = create<QuizState>()((set) => {
  /** Changes the run; `turn` also sends the view to where the question begins. */
  const change = (step: (run: QuizRun) => QuizRun, turn = false): void => {
    set((state) => {
      if (!state.run) return state;
      const run = step(state.run);
      if (run === state.run) return state;
      return turn ? { run, pointing: 'question', request: state.request + 1 } : { run };
    });
  };
  return {
    run: null,
    origin: '/',
    pointing: 'question',
    request: 0,
    leaving: false,
    open(quiz, origin) {
      set((state) => ({
        run: go.openRun(quiz),
        origin,
        pointing: 'question',
        request: state.request + 1,
        leaving: false,
      }));
    },
    begin(only) {
      change((run) => go.beginRun(run, Math.random, only), true);
    },
    choose(choice) {
      change((run) => go.choose(run, choice));
    },
    check(right) {
      change((run) => go.check(run, right));
    },
    skip() {
      change((run) => go.check(run, false, true));
    },
    next() {
      change(go.next, true);
    },
    look(index) {
      change((run) => go.look(run, index), true);
    },
    point(pointing) {
      set((state) => ({ pointing, request: state.request + 1 }));
    },
    askToLeave(leaving) {
      set({ leaving });
    },
    close() {
      set({ run: null, pointing: 'question', leaving: false });
    },
  };
});

export const quizIsOpen = (): boolean => useQuizStore.getState().run !== null;

/** Puts the store back to its initial state. For tests. */
export function resetQuizState(): void {
  useQuizStore.setState({
    run: null,
    origin: '/',
    pointing: 'question',
    request: 0,
    leaving: false,
  });
}
