import { describe, expect, it } from 'vitest';
import { ownQuizSchema } from '@/domain/content/schema';
import { countIn, QUESTION_KINDS } from '@/domain/quiz/make';
import { answerKeysOf } from '@/domain/quiz/run';
import { contentKeyOf } from '@/domain/ids';
import { table } from '@/features/anatomy/anatomy';
import { loadNodeContent } from '@/features/anatomy/content';
import { makeQuiz, poolOf, QUIZ_PARTS } from './make';
import { answerText, nodesNamed, shownMeshes, standOfQuestion } from './questions';

/** Chance that repeats itself, so that a failure can be looked at again. */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

describe('New Quiz (D-89)', () => {
  it.each(QUIZ_PARTS.map((part) => [part.name, part] as const))(
    'asks questions about %s that can be answered',
    async (_, part) => {
      const pool = await poolOf(part, chance(7));
      expect(pool.find.length).toBeGreaterThan(3);
      expect(pool.choose.length, 'written questions').toBeGreaterThan(0);
      const quiz = makeQuiz(part, pool, QUESTION_KINDS, 1000, part.name);
      expect(quiz.questions).toHaveLength(countIn(pool, QUESTION_KINDS));
      expect(ownQuizSchema.safeParse(quiz).error).toBeUndefined();
      expect(new Set(quiz.questions.map(({ key }) => key)).size).toBe(quiz.questions.length);
      for (const question of quiz.questions) {
        const shown = shownMeshes(standOfQuestion(quiz, question), question, undefined);
        if (question.type === 'identify-structure') {
          const right = nodesNamed(question.answer).flatMap((node) => [...node.meshIds]);
          expect(
            right.some((id) => shown.includes(id)),
            question.prompt,
          ).toBe(true);
          continue;
        }
        const owner = question.type === 'name-place' ? table.get(question.subject) : undefined;
        const content = owner && (await loadNodeContent(contentKeyOf(owner)));
        const names = answerKeysOf(question).map((key) => answerText(question, key, content));
        expect(names.length, question.prompt).toBeGreaterThan(1);
        expect(new Set(names).size, names.join(', ')).toBe(names.length);
        expect(names.join()).not.toContain('…');
        if (question.type === 'name-structure') {
          for (const id of table.get(question.subject)?.meshIds ?? ['none']) {
            expect(shown).toContain(id);
          }
        }
      }
    },
  );
});
