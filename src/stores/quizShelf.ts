import { z } from 'zod';
import { create } from 'zustand';
import { type OwnQuiz, ownQuizSchema } from '@/domain/content/schema';
import { readValidated, type StorageAdapter } from '@/platform/storage';

/**
 * What is kept of the quizzes on this device: the last and the best result of
 * each, and the quizzes put together with "New Quiz". Nothing leaves the
 * device (hard rule 10). Our design (not observed), D-88.
 */
const resultSchema = z.object({
  right: z.int().min(0),
  total: z.int().min(1),
  /** ISO date and time. */
  at: z.string(),
});
export type QuizResult = z.infer<typeof resultSchema>;

const keptSchema = z.object({ last: resultSchema, best: resultSchema });
export type KeptResult = z.infer<typeof keptSchema>;

const OWN = 'quizzes';
const RESULTS = 'quiz-results';

interface QuizShelfState {
  /** By the ID of the quiz. */
  readonly results: Readonly<Record<string, KeptResult>>;
  /** The last one made comes first. */
  readonly own: readonly OwnQuiz[];
  hydrate: (adapter: StorageAdapter) => Promise<void>;
  keepResult: (quizId: string, result: QuizResult) => void;
  /** Rejects when the device does not keep it, so that the dialog can say so. */
  addOwn: (quiz: OwnQuiz) => Promise<void>;
  removeOwn: (quizId: string) => void;
}

let storage: StorageAdapter | undefined;

const complain = (error: unknown): void => {
  console.warn('The quizzes could not be saved on this device.', error);
};

/** The better share of right answers; of two alike the later one. */
export const betterOf = (a: QuizResult, b: QuizResult): QuizResult =>
  b.right / b.total >= a.right / a.total ? b : a;

export const useQuizShelf = create<QuizShelfState>()((set, get) => ({
  results: {},
  own: [],

  async hydrate(adapter) {
    storage = adapter;
    try {
      const read = async <T>(collection: string, schema: z.ZodType<T>): Promise<[string, T][]> => {
        const keys = await adapter.keys(collection);
        const found = await Promise.all(
          keys.map(async (key) => {
            const value = await readValidated(adapter, collection, key, schema);
            return value === undefined ? [] : [[key, value] as [string, T]];
          }),
        );
        const good = found.flat();
        if (good.length < keys.length) {
          console.warn(
            `${keys.length - good.length} entries of "${collection}" could not be read.`,
          );
        }
        return good;
      };
      const results = await read(RESULTS, keptSchema);
      const own = (await read(OWN, ownQuizSchema)).map(([, quiz]) => quiz);
      // What was done while the device was still being read counts as well.
      const now = get();
      set({
        results: { ...Object.fromEntries(results), ...now.results },
        own: [
          ...now.own,
          ...own
            .filter(({ id }) => !now.own.some((quiz) => quiz.id === id))
            .sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
        ],
      });
    } catch (error) {
      console.warn('The quizzes could not be read from this device.', error);
    }
  },

  keepResult(quizId, result) {
    const before = get().results[quizId];
    const kept: KeptResult = {
      last: result,
      best: before ? betterOf(before.best, result) : result,
    };
    set((state) => ({ results: { ...state.results, [quizId]: kept } }));
    storage?.set(RESULTS, quizId, kept).catch(complain);
  },

  async addOwn(quiz) {
    await storage?.set(OWN, quiz.id, quiz);
    set((state) => ({ own: [quiz, ...state.own.filter(({ id }) => id !== quiz.id)] }));
  },

  removeOwn(quizId) {
    set((state) => ({
      own: state.own.filter(({ id }) => id !== quizId),
      results: Object.fromEntries(Object.entries(state.results).filter(([id]) => id !== quizId)),
    }));
    storage?.delete(OWN, quizId).catch(complain);
    storage?.delete(RESULTS, quizId).catch(complain);
  },
}));

/** For tests. */
export function resetQuizShelf(): void {
  storage = undefined;
  useQuizShelf.setState({ results: {}, own: [] });
}
