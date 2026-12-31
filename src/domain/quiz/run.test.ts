import { describe, expect, it } from 'vitest';
import type { OwnQuiz } from '@/domain/content/schema';
import {
  beginRun,
  check,
  choose,
  givenOf,
  hasProgress,
  indexOf,
  isWhole,
  look,
  next,
  openRun,
  questionOf,
  rightOnes,
  shuffled,
  wrongOnes,
} from './run';

const quiz: OwnQuiz = {
  id: 'quiz.test',
  title: 'Test',
  view: { show: ['bone.a'] },
  savedAt: '2026-12-30T10:00:00.000Z',
  questions: [
    { type: 'identify-structure', key: 'find', prompt: 'Find a.', answer: 'bone.a' },
    {
      type: 'name-structure',
      key: 'name',
      prompt: 'Which bone?',
      subject: 'bone.a.left',
      others: ['bone.b', 'bone.c'],
    },
    {
      type: 'single-choice',
      key: 'choose',
      prompt: 'Which one?',
      options: [
        { key: 'yes', text: 'Yes' },
        { key: 'no', text: 'No' },
      ],
      answer: 'yes',
    },
  ],
};
const last = (): number => 0.999;
const begun = () => beginRun(openRun(quiz), last);

describe('a go through a quiz (D-87)', () => {
  it('begins with a start panel and asks every question in turn', () => {
    const run = openRun(quiz);
    expect(run.phase).toBe('start');
    expect(hasProgress(run)).toBe(false);
    const first = begun();
    expect(questionOf(first)?.key).toBe('find');
    // Nothing goes on before the question is answered or passed over.
    expect(next(first)).toBe(first);
    expect(check(first, true)).toBe(first);
  });

  it('lets an answer be changed until it is checked', () => {
    let run = choose(choose(begun(), 'bone.b.left'), 'bone.a.left');
    expect(run.choice).toBe('bone.a.left');
    run = check(run, true);
    expect(givenOf(run)).toEqual({ choice: 'bone.a.left', right: true });
    expect(choose(run, 'bone.b.left')).toBe(run);
    expect(hasProgress(run)).toBe(true);
    expect(questionOf(next(run))?.key).toBe('name');
  });

  it('counts a skipped question as not known', () => {
    const run = check(choose(begun(), 'bone.a.left'), true, true);
    expect(givenOf(run)).toEqual({ choice: null, right: false });
  });

  it('ends with the result, from which a question can be looked at', () => {
    let run = next(check(choose(begun(), 'bone.a.left'), true));
    run = next(check(choose(run, 'bone.b'), false));
    run = next(check(choose(run, 'yes'), true));
    expect(run.phase).toBe('result');
    expect(rightOnes(run)).toBe(2);
    expect(wrongOnes(run)).toEqual([1]);
    expect(isWhole(run)).toBe(true);
    expect(hasProgress(run)).toBe(false);

    const again = look(run, 1);
    expect(again).toMatchObject({ phase: 'question', looking: true });
    expect(givenOf(again)?.choice).toBe('bone.b');
    // A look changes nothing and leads back.
    expect(choose(again, 'bone.c')).toBe(again);
    expect(next(again)).toMatchObject({ phase: 'result', looking: false });

    const wrong = beginRun(run, last, wrongOnes(run));
    expect(wrong.asked).toEqual([1]);
    expect(indexOf(wrong)).toBe(1);
    expect(isWhole(wrong)).toBe(false);
    expect(wrong.given).toEqual({});
  });

  it('lists the answers in an order of its own', () => {
    expect(shuffled([1, 2, 3], () => 0)).toEqual([1, 2, 3]);
    expect(shuffled([1, 2, 3], last)).toEqual([3, 2, 1]);
    expect(begun().answers).toEqual({
      0: [],
      1: ['bone.c', 'bone.b', 'bone.a.left'],
      2: ['no', 'yes'],
    });
  });
});
