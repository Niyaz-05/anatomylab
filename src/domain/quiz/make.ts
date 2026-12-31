import type { QuizQuestion } from '@/domain/content/schema';
import { shuffled } from './run';

/** The kinds of question "New Quiz" offers, in the order of the panel. */
export const QUESTION_KINDS = ['find', 'name', 'place', 'choose'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** A question that could be asked, and what it is about: a quiz does not ask about one bone twice if it can help it. */
export interface Candidate {
  readonly question: QuizQuestion;
  readonly about: string;
}
export type Pool = Readonly<Record<QuestionKind, readonly Candidate[]>>;

export const countIn = (pool: Pool, kinds: readonly QuestionKind[]): number =>
  kinds.reduce((sum, kind) => sum + pool[kind].length, 0);

/**
 * Puts a quiz together: as many questions as are asked for, or as there are,
 * the kinds in turn. Our design (not observed): the reference was seen to have
 * a card "New Quiz" and nothing behind it (INT-133).
 */
export function pickQuestions(
  pool: Pool,
  kinds: readonly QuestionKind[],
  count: number,
  random: () => number,
): QuizQuestion[] {
  const rest = new Map(kinds.map((kind) => [kind, shuffled(pool[kind], random)]));
  const asked = new Set<string>();
  const out: QuizQuestion[] = [];
  // The first round leaves out what was asked about already; the second fills up.
  for (const again of [false, true]) {
    let found = true;
    while (found && out.length < count) {
      found = false;
      for (const candidates of rest.values()) {
        if (out.length >= count) break;
        const at = candidates.findIndex((one) => again || !asked.has(one.about));
        const [candidate] = at < 0 ? [] : candidates.splice(at, 1);
        if (!candidate) continue;
        asked.add(candidate.about);
        out.push(candidate.question);
        found = true;
      }
    }
  }
  return out.map((question, index) => ({ ...question, key: `question-${index + 1}` }));
}
