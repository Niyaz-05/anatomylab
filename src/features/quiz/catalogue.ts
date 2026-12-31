import { type AnyQuiz, type OwnQuiz, type Quiz, quizSchema } from '@/domain/content/schema';
import { useQuizShelf } from '@/stores/quizShelf';

/** The quizzes that come with the app, in their order (F-40, INT-133). */
const files = import.meta.glob<unknown>('/content/quizzes/*.json', {
  eager: true,
  import: 'default',
});
export const quizzes: readonly Quiz[] = Object.values(files)
  .map((raw) => quizSchema.parse(raw))
  .sort((a, b) => a.order - b.order);

export const isOwnQuiz = (quiz: AnyQuiz): quiz is OwnQuiz => 'savedAt' in quiz;

export const quizById = (id: string): AnyQuiz | undefined =>
  quizzes.find((quiz) => quiz.id === id) ??
  useQuizShelf.getState().own.find((quiz) => quiz.id === id);

const LEVELS: Readonly<Record<Quiz['level'], string>> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** "Beginner Quiz" stands on the start panel of the reference (INT-132). */
export const levelOf = (quiz: AnyQuiz): string =>
  isOwnQuiz(quiz) ? 'My Quiz' : `${LEVELS[quiz.level]} Quiz`;

/** The foot of a card: "Quiz · Beginner". */
export const kindLabelOf = (quiz: AnyQuiz): string =>
  isOwnQuiz(quiz) ? 'My Quiz' : `Quiz · ${LEVELS[quiz.level]}`;

export const quizPicture = (quiz: AnyQuiz): string | undefined =>
  isOwnQuiz(quiz)
    ? undefined
    : `${import.meta.env.BASE_URL}pictures/${quiz.id.replace('quiz.', 'quiz-')}.jpg`;
