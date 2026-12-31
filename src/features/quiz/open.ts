import type { AnyQuiz } from '@/domain/content/schema';
import { hasProgress, isWhole, questionOf, rightOnes } from '@/domain/quiz/run';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { useLibraryStore } from '@/stores/library';
import { useQuizStore } from '@/stores/quiz';
import { useQuizShelf } from '@/stores/quizShelf';
import { useSceneStore } from '@/stores/scene';
import { quizById } from './catalogue';
import { chosenNode, isRight } from './questions';
import type { AnatomyNode } from '@/domain/hierarchy/schema';

/**
 * Opening, answering and leaving a quiz. A quiz replaces the whole screen, as
 * a study mode does, and the model behind it stays as it was left (D-87).
 */
export type Go = (path: string) => void;

/** The shelf of the quizzes (SHELF_OF_QUIZZES of the library, which knows the quizzes and not the other way round). */
const LIBRARY = '/library?tab=content';
const MODEL_VIEW = 'main [role="application"]';

const show = (quiz: AnyQuiz, origin: string): void => {
  // A move of the main view that was not recorded yet belongs to the main view.
  useViewerAccess.getState().handle?.flushGesture();
  // A detailed model that is still on its way would arrive in the middle of a question.
  useSceneStore.getState().want(null);
  useQuizStore.getState().open(quiz, origin);
};

/** Shows the start panel of a quiz. `origin` is the page to go back to. False: there is no such quiz. */
export function openQuiz(id: string, origin: string): boolean {
  const quiz = quizById(id);
  if (!quiz) return false;
  show(quiz, origin);
  useLibraryStore.getState().opened({ kind: 'quiz', id, openedAt: new Date().toISOString() });
  return true;
}

/** Asks one question of a quiz alone: what a card under "Questions" in the search does (our design). */
export function openQuestion(quizId: string, key: string, origin: string): boolean {
  const quiz = quizById(quizId);
  const index = quiz?.questions.findIndex((question) => question.key === key) ?? -1;
  if (!quiz || index < 0) return false;
  show(quiz, origin);
  useQuizStore.getState().begin([index]);
  return true;
}

/** Closes the quiz and goes back to where it was opened from (INT-132: "Cancel" led to the library). */
export function leaveQuiz(go: Go, to = useQuizStore.getState().origin): void {
  const id = useQuizStore.getState().run?.quiz.id;
  if (id === undefined) return;
  useQuizStore.getState().close();
  if (to !== '/') {
    go(to);
    return;
  }
  // Opened from the search beside the model: the keyboard goes back to its card.
  window.setTimeout(() => {
    const target =
      document.querySelector<HTMLElement>(`[data-card="${id}"] button`) ??
      document.querySelector<HTMLElement>(MODEL_VIEW);
    target?.focus({ preventScroll: true });
  }, 0);
}

export const backToLibrary = (go: Go): void => {
  leaveQuiz(go, LIBRARY);
};

/**
 * One step back, for the cross and for Escape: from a question that is looked
 * at again to the result; out of the quiz, after asking when answers would be lost.
 */
export function stepBackFromQuiz(go: Go): void {
  const quiz = useQuizStore.getState();
  if (!quiz.run) return;
  if (quiz.run.looking) quiz.next();
  else if (hasProgress(quiz.run)) quiz.askToLeave(true);
  else leaveQuiz(go);
}

/** A click on the model while a quiz is open: it answers "Find it" and nothing else. */
export function clickInQuiz(node: AnatomyNode | undefined): void {
  const { run, choose } = useQuizStore.getState();
  if (!run || !node || questionOf(run)?.type !== 'identify-structure') return;
  choose(chosenNode(node).id);
}

export function checkAnswer(): void {
  const { run, check, point } = useQuizStore.getState();
  const question = run && questionOf(run);
  if (!question || run.choice === null) return;
  const right = isRight(question, run.choice);
  check(right);
  if (!right && question.type === 'identify-structure') point('answer');
}

export function skipQuestion(): void {
  const { run, skip, point } = useQuizStore.getState();
  if (!run) return;
  skip();
  if (questionOf(run)?.type === 'identify-structure') point('answer');
}

/** The next question or the result, which is kept on this device when the whole quiz was asked. */
export function goOn(): void {
  const before = useQuizStore.getState().run;
  useQuizStore.getState().next();
  const after = useQuizStore.getState().run;
  if (!before || before.looking || after?.phase !== 'result' || before === after) return;
  if (!isWhole(after)) return;
  useQuizShelf.getState().keepResult(after.quiz.id, {
    right: rightOnes(after),
    total: after.asked.length,
    at: new Date().toISOString(),
  });
}

/** From the result: a question again, with what was not found in view. */
export function lookAt(index: number): void {
  const { look, point } = useQuizStore.getState();
  look(index);
  const { run } = useQuizStore.getState();
  if (!run?.looking || run.given[index]?.right !== false) return;
  if (questionOf(run)?.type === 'identify-structure') point('answer');
}
