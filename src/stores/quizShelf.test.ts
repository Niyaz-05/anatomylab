import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnQuiz } from '@/domain/content/schema';
import { MemoryStorageAdapter } from '@/platform/storage';
import { betterOf, resetQuizShelf, useQuizShelf } from './quizShelf';

const shelf = () => useQuizShelf.getState();
const own = (id: string, savedAt: string): OwnQuiz => ({
  id,
  title: 'Mine',
  view: { show: ['bone.mandible'] },
  questions: [
    { type: 'identify-structure', key: 'question-1', prompt: 'Find it.', answer: 'bone.mandible' },
  ],
  savedAt,
});
const result = (right: number, day: number) => ({ right, total: 8, at: `2026-01-0${day}` });

beforeEach(resetQuizShelf);

describe('what is kept of the quizzes (D-88)', () => {
  it('keeps the last and the best result, on the device', async () => {
    const adapter = new MemoryStorageAdapter();
    await shelf().hydrate(adapter);
    shelf().keepResult('quiz.the-skull', result(6, 1));
    shelf().keepResult('quiz.the-skull', result(3, 2));
    resetQuizShelf();
    expect(shelf().results).toEqual({});
    await shelf().hydrate(adapter);
    expect(shelf().results['quiz.the-skull']).toEqual({ last: result(3, 2), best: result(6, 1) });
  });

  it('takes the better share, and of two alike the later one', () => {
    expect(betterOf(result(6, 1), result(6, 2)).at).toBe('2026-01-02');
    expect(betterOf({ right: 3, total: 4, at: 'a' }, { right: 5, total: 8, at: 'b' }).at).toBe('a');
  });

  it('keeps own quizzes, the last one first, and forgets one with its result', async () => {
    const adapter = new MemoryStorageAdapter();
    await shelf().hydrate(adapter);
    await shelf().addOwn(own('quiz.own-a-1', '2026-01-01T10:00:00.000Z'));
    await shelf().addOwn(own('quiz.own-b-2', '2026-01-02T10:00:00.000Z'));
    shelf().keepResult('quiz.own-a-1', result(1, 1));
    resetQuizShelf();
    await shelf().hydrate(adapter);
    expect(shelf().own.map(({ id }) => id)).toEqual(['quiz.own-b-2', 'quiz.own-a-1']);
    shelf().removeOwn('quiz.own-a-1');
    resetQuizShelf();
    await shelf().hydrate(adapter);
    expect(shelf().own.map(({ id }) => id)).toEqual(['quiz.own-b-2']);
    expect(shelf().results).toEqual({});
  });

  it('leaves out what it cannot read and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    const adapter = new MemoryStorageAdapter();
    await adapter.set('quizzes', 'quiz.own-a-1', { id: 'quiz.own-a-1' });
    await adapter.set('quizzes', 'quiz.own-b-2', own('quiz.own-b-2', '2026-01-02T10:00:00.000Z'));
    await shelf().hydrate(adapter);
    expect(shelf().own.map(({ id }) => id)).toEqual(['quiz.own-b-2']);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('does not list a quiz the device did not keep', async () => {
    const adapter = new MemoryStorageAdapter();
    await shelf().hydrate(adapter);
    vi.spyOn(adapter, 'set').mockRejectedValue(new Error('full'));
    await expect(shelf().addOwn(own('quiz.own-a-1', '2026-01-01'))).rejects.toThrow('full');
    expect(shelf().own).toEqual([]);
  });
});
