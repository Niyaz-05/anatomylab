import { type SyntheticEvent, useEffect, useId, useState } from 'react';
import { Button, Modal } from '@/design-system';
import { countIn, type Pool, QUESTION_KINDS, type QuestionKind } from '@/domain/quiz/make';
import type { OwnQuiz } from '@/domain/content/schema';
import { useQuizShelf } from '@/stores/quizShelf';
import { makeQuiz, poolOf, QUIZ_PARTS } from './make';
import styles from './NewQuiz.module.css';

const KIND_NAMES: Readonly<Record<QuestionKind, string>> = {
  find: 'Find a bone on the model',
  name: 'Name the marked bone',
  place: 'Name a place on a bone',
  choose: 'Written questions',
};
const COUNTS = [4, 8, 12, 20] as const;

export interface NewQuizDialogProps {
  onClose: () => void;
  onMade: (quiz: OwnQuiz) => void;
}

/**
 * New Quiz: puts a quiz together from a part of the body, the kinds of
 * question and their number. Our design (not observed), D-89: of the reference
 * only the card "New Quiz" was seen (INT-133). Questions of one's own are not
 * a part of it yet.
 */
export function NewQuizDialog({ onClose, onMade }: NewQuizDialogProps) {
  const [partId, setPartId] = useState('hand');
  const [title, setTitle] = useState<string | null>(null);
  const [kinds, setKinds] = useState<readonly QuestionKind[]>(QUESTION_KINDS);
  const [count, setCount] = useState<number>(8);
  const [found, setFound] = useState<{ partId: string; pool: Pool } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const formId = useId();
  const part = QUIZ_PARTS.find((one) => one.id === partId) ?? QUIZ_PARTS[0];

  useEffect(() => {
    if (!part) return;
    let active = true;
    poolOf(part, Math.random).then(
      (pool) => {
        if (active) setFound({ partId: part.id, pool });
      },
      (error: unknown) => {
        console.warn('The questions could not be put together.', error);
        if (active) setProblem('The names for this part could not be loaded. Try again later.');
      },
    );
    return () => {
      active = false;
    };
  }, [part]);

  if (!part) return null;
  const pool = found?.partId === partId ? found.pool : null;
  const available = pool ? countIn(pool, kinds) : 0;
  const name = title ?? part.name;

  const create = async (): Promise<void> => {
    if (!pool || available === 0) return;
    const quiz = makeQuiz(part, pool, kinds, count, name.trim() === '' ? part.name : name.trim());
    try {
      await useQuizShelf.getState().addOwn(quiz);
      onMade(quiz);
    } catch (error) {
      console.warn('The quiz could not be saved.', error);
      setProblem('This device did not keep the quiz. Its storage may be full or switched off.');
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="New Quiz"
      description="Choose what to be asked about. The quiz is kept on this device."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={available === 0}>
            Create
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.form}
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault();
          void create();
        }}
      >
        <label className={styles.field}>
          Part of the body
          <select
            value={partId}
            onChange={(event) => {
              setPartId(event.target.value);
              setProblem(null);
            }}
          >
            {QUIZ_PARTS.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Title
          <input
            value={name}
            maxLength={80}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
        </label>
        <fieldset className={styles.group}>
          <legend>Kinds of question</legend>
          {QUESTION_KINDS.map((kind) => {
            const none = pool?.[kind].length === 0;
            return (
              <label key={kind} className={styles.choice} data-none={none || undefined}>
                <input
                  type="checkbox"
                  checked={kinds.includes(kind) && !none}
                  disabled={none}
                  onChange={(event) => {
                    setKinds(
                      QUESTION_KINDS.filter((one) =>
                        one === kind ? event.target.checked : kinds.includes(one),
                      ),
                    );
                  }}
                />
                {KIND_NAMES[kind]}
                {none ? ' (none for this part)' : ''}
              </label>
            );
          })}
        </fieldset>
        <fieldset className={styles.group}>
          <legend>Number of questions</legend>
          <div className={styles.counts}>
            {COUNTS.map((one) => (
              <label key={one} className={styles.count}>
                <input
                  type="radio"
                  className="visually-hidden"
                  name={`${formId}-count`}
                  checked={count === one}
                  onChange={() => {
                    setCount(one);
                  }}
                />
                {one}
              </label>
            ))}
          </div>
        </fieldset>
        <p className={styles.note} role="status">
          {problem ??
            (pool === null
              ? 'Looking for questions…'
              : available === 0
                ? 'Choose at least one kind of question.'
                : available < count
                  ? `There are only ${available} questions like that. The quiz gets all of them.`
                  : null)}
        </p>
      </form>
    </Modal>
  );
}
