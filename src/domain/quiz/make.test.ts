import { describe, expect, it } from 'vitest';
import { type Candidate, countIn, pickQuestions, type Pool } from './make';

const find = (bone: string): Candidate => ({
  about: bone,
  question: { type: 'identify-structure', key: 'x', prompt: `Find ${bone}.`, answer: bone },
});
const name = (bone: string): Candidate => ({
  about: bone,
  question: {
    type: 'name-structure',
    key: 'x',
    prompt: `Name ${bone}.`,
    subject: bone,
    others: ['bone.z'],
  },
});
const pool: Pool = {
  find: ['a', 'b', 'c'].map(find),
  name: ['a', 'b', 'c'].map(name),
  place: [],
  choose: [],
};
const first = (): number => 0;

describe('putting a quiz together (D-89)', () => {
  it('takes the kinds in turn and asks about a bone once as long as it can', () => {
    const quiz = pickQuestions(pool, ['find', 'name'], 3, first);
    expect(quiz.map((question) => question.prompt)).toEqual(['Find a.', 'Name b.', 'Find c.']);
    expect(quiz.map((question) => question.key)).toEqual([
      'question-1',
      'question-2',
      'question-3',
    ]);
  });

  it('fills up with what there is, and never asks a question twice', () => {
    const quiz = pickQuestions(pool, ['find', 'name', 'place'], 20, first);
    expect(quiz).toHaveLength(6);
    expect(new Set(quiz.map((question) => question.prompt)).size).toBe(6);
    expect(countIn(pool, ['find', 'place'])).toBe(3);
    expect(pickQuestions(pool, ['place'], 4, first)).toEqual([]);
  });
});
