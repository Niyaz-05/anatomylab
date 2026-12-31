import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import { type SyntheticEvent, useEffect, useId, useRef } from 'react';
import { Button } from '@/design-system';
import type { NodeContent, QuizQuestion } from '@/domain/content/schema';
import { type Given, givenOf, indexOf, questionOf, type QuizRun } from '@/domain/quiz/run';
import { table } from '@/features/anatomy/anatomy';
import { useNodeContent } from '@/features/anatomy/content';
import { useQuizStore } from '@/stores/quiz';
import { FindBox } from './FindBox';
import { checkAnswer, goOn, skipQuestion } from './open';
import { answerText, nodesNamed, rightKeyOf, rightText } from './questions';
import styles from './Quiz.module.css';

const KINDS: Readonly<Record<QuizQuestion['type'], string>> = {
  'identify-structure': 'Find it',
  'name-structure': 'Name it',
  'name-place': 'Name the place',
  'single-choice': 'Choose',
};

/** The line under a question that has none of its own. */
function hintOf(question: QuizQuestion): string {
  switch (question.type) {
    case 'identify-structure':
      return nodesNamed(question.answer).length > 1
        ? 'Click the bone on the model. You can turn it and zoom as always. Left or right both count.'
        : 'Click the bone on the model. You can turn it and zoom as always.';
    case 'name-structure':
      return 'It is blue on the model. You can turn it and zoom as always.';
    case 'name-place':
      return `The blue place on the model: ${table.get(question.subject)?.name ?? 'a bone'}.`;
    case 'single-choice':
      return 'One answer is right.';
  }
}

/** The questions as a row of short lines: white now, green or red once answered. */
function Steps({ run }: { run: QuizRun }) {
  return (
    <div className={styles.steps}>
      {run.asked.map((index, at) => {
        const given = run.given[index];
        const state = given ? (given.right ? 'right' : 'wrong') : at === run.at ? 'now' : 'open';
        return <i key={index} data-state={state} />;
      })}
      <span className={styles.pill}>
        <span className="visually-hidden">Question</span> {run.at + 1}/{run.asked.length}
      </span>
    </div>
  );
}

interface AnswersProps {
  question: QuizQuestion;
  keys: readonly string[];
  choice: string | null;
  given: Given | undefined;
  content: NodeContent | undefined;
  labelId: string;
}

function Answers({ question, keys, choice, given, content, labelId }: AnswersProps) {
  const name = useId();
  const rightKey = rightKeyOf(question);
  return (
    <div className={styles.options} role="radiogroup" aria-labelledby={labelId}>
      {keys.map((key) => {
        const mark = !given
          ? undefined
          : key === rightKey
            ? 'right'
            : key === given.choice
              ? 'wrong'
              : 'rest';
        return (
          <label key={key} className={styles.option} data-mark={mark}>
            <input
              type="radio"
              className="visually-hidden"
              name={name}
              checked={(given ? given.choice : choice) === key}
              disabled={given !== undefined}
              onChange={() => {
                useQuizStore.getState().choose(key);
              }}
            />
            <span className={styles.round} aria-hidden="true">
              {mark === 'right' ? <Check /> : mark === 'wrong' ? <X /> : null}
            </span>
            <span>
              {answerText(question, key, content)}
              {mark === 'right' ? (
                <span className="visually-hidden"> (the right answer)</span>
              ) : null}
              {mark === 'wrong' ? <span className="visually-hidden"> (your answer)</span> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

interface VerdictProps {
  question: QuizQuestion;
  given: Given;
  content: NodeContent | undefined;
}

/** What the answer was worth: a word and a sign beside the colour, never the colour alone. */
function Verdict({ question, given, content }: VerdictProps) {
  const onModel = question.type === 'identify-structure';
  const word = given.right ? 'Right' : given.choice === null ? 'Skipped' : 'Not quite';
  return (
    <div className={styles.verdict} data-verdict={given.right ? 'right' : 'wrong'}>
      <h4>
        {given.right ? (
          <Check aria-hidden="true" />
        ) : given.choice === null ? null : (
          <X aria-hidden="true" />
        )}
        {word}
      </h4>
      {onModel && !given.right ? (
        <>
          {given.choice === null ? null : (
            <p className={styles.line}>
              <span className={styles.dot} data-mark="wrong" aria-hidden="true" />
              You chose: {table.get(given.choice)?.name}
            </p>
          )}
          <p className={styles.line}>
            <span className={styles.dot} data-mark="right" aria-hidden="true" />
            This is it: {rightText(question, content)}
          </p>
        </>
      ) : null}
      {question.explanation ? <p>{question.explanation}</p> : null}
    </div>
  );
}

/** One question: asked, answered, checked and explained. */
export function QuestionPanel({ run }: { run: QuizRun }) {
  const question = questionOf(run);
  const given = givenOf(run);
  const owner = question?.type === 'name-place' ? table.get(question.subject) : undefined;
  const state = useNodeContent(owner);
  const content = state.status === 'ready' ? state.content : undefined;
  const promptId = useId();
  const promptRef = useRef<HTMLHeadingElement>(null);
  const goOnRef = useRef<HTMLButtonElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const checked = given !== undefined;

  // The keyboard starts at the question, where it is read out, and goes to the
  // button that leads on once there is an answer.
  useEffect(() => {
    (checked ? goOnRef : promptRef).current?.focus({ preventScroll: true });
    // In a small window the explanation lies below the answers, out of sight.
    if (checked) verdictRef.current?.scrollIntoView({ block: 'nearest' });
  }, [checked]);

  if (!question) return null;
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (checked) goOn();
    else checkAnswer();
  };
  const last = run.at + 1 >= run.asked.length;
  return (
    <form className={styles.form} onSubmit={submit}>
      <Steps run={run} />
      <div className={styles.ask}>
        <p className={styles.kind}>{KINDS[question.type]}</p>
        <h3 id={promptId} ref={promptRef} tabIndex={-1} className={styles.prompt}>
          {question.prompt}
        </h3>
        <p className={styles.hint}>{question.hint ?? hintOf(question)}</p>
        {question.type === 'identify-structure' ? (
          checked ? null : (
            <FindBox run={run} question={question} />
          )
        ) : state.status === 'error' ? (
          <p role="alert">The names for this question could not be loaded. You can skip it.</p>
        ) : state.status === 'loading' ? (
          <p role="status">Loading…</p>
        ) : (
          <Answers
            question={question}
            keys={run.answers[indexOf(run)] ?? []}
            choice={run.choice}
            given={given}
            content={content}
            labelId={promptId}
          />
        )}
        <div role="status" ref={verdictRef}>
          {given ? <Verdict question={question} given={given} content={content} /> : null}
        </div>
      </div>
      <div className={clsx(styles.foot, checked && styles.alone)}>
        {checked ? (
          <Button key="on" ref={goOnRef} type="submit" variant="primary">
            {run.looking ? 'Back to your result' : last ? 'See your result' : 'Next question'}
          </Button>
        ) : (
          <>
            <Button onClick={skipQuestion}>Skip</Button>
            <Button key="check" type="submit" variant="primary" disabled={run.choice === null}>
              Check
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
