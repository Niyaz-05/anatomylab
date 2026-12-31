import { Check, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/design-system';
import type { QuizQuestion } from '@/domain/content/schema';
import { type QuizRun, rightOnes, wrongOnes } from '@/domain/quiz/run';
import { table } from '@/features/anatomy/anatomy';
import { useNodeContent } from '@/features/anatomy/content';
import { useQuizStore } from '@/stores/quiz';
import { levelOf } from './catalogue';
import { backToLibrary, type Go, lookAt } from './open';
import { rightText } from './questions';
import styles from './Quiz.module.css';

function Row({
  index,
  question,
  right,
}: {
  index: number;
  question: QuizQuestion;
  right: boolean;
}) {
  // The name of a place stands in the content of its bone, which is there by now.
  const owner = question.type === 'name-place' ? table.get(question.subject) : undefined;
  const state = useNodeContent(owner);
  const content = state.status === 'ready' ? state.content : undefined;
  return (
    <li>
      <button
        type="button"
        onClick={() => {
          lookAt(index);
        }}
      >
        <span className={styles.sign} data-mark={right ? 'right' : 'wrong'} aria-hidden="true">
          {right ? <Check /> : <X />}
        </span>
        <span className={styles.asked}>
          <span className="visually-hidden">{right ? 'Right:' : 'Not right:'}</span>{' '}
          {question.prompt} <small>{rightText(question, content)}</small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>
    </li>
  );
}

/** The end of a quiz: how many were right, every question with its answer, and what to do next. */
export function ResultPanel({ run, go }: { run: QuizRun; go: Go }) {
  const wrong = wrongOnes(run);
  const scoreRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    scoreRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div className={styles.score}>
        <h3 ref={scoreRef} tabIndex={-1}>
          {rightOnes(run)} of {run.asked.length} <span className="visually-hidden">right</span>
        </h3>
        <p>
          {run.quiz.title} · {levelOf(run.quiz)}
        </p>
      </div>
      <ul className={styles.rows}>
        {run.asked.map((index) => {
          const question = run.quiz.questions[index];
          if (!question) return null;
          return (
            <Row
              key={index}
              index={index}
              question={question}
              right={run.given[index]?.right === true}
            />
          );
        })}
      </ul>
      <div className={styles.foot} data-many="">
        <Button
          variant="primary"
          onClick={() => {
            useQuizStore.getState().begin();
          }}
        >
          Try again
        </Button>
        <Button
          disabled={wrong.length === 0}
          onClick={() => {
            useQuizStore.getState().begin(wrong);
          }}
        >
          Only the wrong ones
        </Button>
        <Button
          onClick={() => {
            backToLibrary(go);
          }}
        >
          Back to the library
        </Button>
      </div>
    </>
  );
}
