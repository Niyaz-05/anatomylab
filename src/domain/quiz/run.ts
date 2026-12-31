import type { AnyQuiz } from '@/domain/content/schema';

/**
 * One go through a quiz, from its start panel to the result. Plain data and
 * functions: what the model shows meanwhile is worked out in features/quiz.
 *
 * Our design (not observed), shown to the owner before it was built (D-87):
 * a question is answered, checked and explained before the next one comes.
 */
export interface Given {
  /** What was chosen: a node ID or the key of an answer. Null when the question was skipped. */
  readonly choice: string | null;
  readonly right: boolean;
}

export interface QuizRun {
  readonly quiz: AnyQuiz;
  readonly phase: 'start' | 'question' | 'result';
  /** The questions of this go, by their place in the quiz: all of them, or the wrong ones again. */
  readonly asked: readonly number[];
  /** Where in `asked` one is. */
  readonly at: number;
  /** Chosen and not checked yet. */
  readonly choice: string | null;
  readonly given: Readonly<Record<number, Given>>;
  /** The order in which the answers of each question are listed. */
  readonly answers: Readonly<Record<number, readonly string[]>>;
  /** A question is looked at again from the result. */
  readonly looking: boolean;
}

const everyQuestion = (quiz: AnyQuiz): number[] => quiz.questions.map((_, index) => index);

export const openRun = (quiz: AnyQuiz): QuizRun => ({
  quiz,
  phase: 'start',
  asked: everyQuestion(quiz),
  at: 0,
  choice: null,
  given: {},
  answers: {},
  looking: false,
});

/** Puts things in a new order; `random` gives numbers from 0 up to 1. */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const rest = [...items];
  const out: T[] = [];
  while (rest.length > 0) out.push(...rest.splice(Math.floor(random() * rest.length), 1));
  return out;
}

/** The answers a question lists, by their keys; none for one that is answered on the model. */
export function answerKeysOf(question: AnyQuiz['questions'][number]): readonly string[] {
  switch (question.type) {
    case 'identify-structure':
      return [];
    case 'name-structure':
      return [question.subject, ...question.others];
    case 'name-place':
      return [question.answer, ...question.others];
    case 'single-choice':
      return question.options.map((option) => option.key);
  }
}

/** Begins, or begins again; `only` asks some of the questions. */
export function beginRun(run: QuizRun, random: () => number, only?: readonly number[]): QuizRun {
  const asked = only ?? everyQuestion(run.quiz);
  return {
    ...openRun(run.quiz),
    phase: 'question',
    asked,
    answers: Object.fromEntries(
      run.quiz.questions.map((question, index) => [
        index,
        shuffled(answerKeysOf(question), random),
      ]),
    ),
  };
}

/** The question in view, by its place in the quiz. */
export const indexOf = (run: QuizRun): number => run.asked[run.at] ?? 0;
export const questionOf = (run: QuizRun): AnyQuiz['questions'][number] | undefined =>
  run.quiz.questions[indexOf(run)];
/** What was given as the answer to the question in view, once it was checked. */
export const givenOf = (run: QuizRun): Given | undefined => run.given[indexOf(run)];

const waitsForAnswer = (run: QuizRun): boolean =>
  run.phase === 'question' && givenOf(run) === undefined;

/** Until it is checked, an answer can be changed. */
export const choose = (run: QuizRun, choice: string): QuizRun =>
  waitsForAnswer(run) ? { ...run, choice } : run;

/** Checks what was chosen, or passes over the question. */
export function check(run: QuizRun, right: boolean, skipped = false): QuizRun {
  if (!waitsForAnswer(run) || (!skipped && run.choice === null)) return run;
  const given = skipped ? { choice: null, right: false } : { choice: run.choice, right };
  return { ...run, choice: null, given: { ...run.given, [indexOf(run)]: given } };
}

/** The next question, or the result after the last one. A question that is looked at leads back to the result. */
export function next(run: QuizRun): QuizRun {
  if (run.phase !== 'question' || waitsForAnswer(run)) return run;
  if (run.looking || run.at + 1 >= run.asked.length) {
    return { ...run, phase: 'result', looking: false };
  }
  return { ...run, at: run.at + 1, choice: null };
}

/** From the result: a question with its answer again. */
export function look(run: QuizRun, index: number): QuizRun {
  const at = run.asked.indexOf(index);
  if (run.phase !== 'result' || at < 0) return run;
  return { ...run, phase: 'question', at, looking: true };
}

export const rightOnes = (run: QuizRun): number =>
  run.asked.filter((index) => run.given[index]?.right === true).length;
export const wrongOnes = (run: QuizRun): number[] =>
  run.asked.filter((index) => run.given[index]?.right !== true);

/** Whether every question of the quiz was asked: only then the result is kept. */
export const isWhole = (run: QuizRun): boolean => run.asked.length === run.quiz.questions.length;

/** Whether answers would be lost if the quiz were left now. */
export const hasProgress = (run: QuizRun): boolean =>
  run.phase === 'question' && !run.looking && Object.keys(run.given).length > 0;
