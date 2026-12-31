import { House, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button, IconButton, Modal } from '@/design-system';
import { useQuizStore } from '@/stores/quiz';
import { leaveQuiz, stepBackFromQuiz } from './open';
import { QuestionPanel } from './QuestionPanel';
import styles from './Quiz.module.css';
import { ResultPanel } from './ResultPanel';
import { StartPanel } from './StartPanel';

/**
 * A quiz (F-40, DR-39): the model at the left, a panel at the right. The start
 * panel follows the reference (INT-132). The questions and the result are our
 * design (not observed); the owner has seen them before they were built (D-87).
 */
export function QuizScreen() {
  const run = useQuizStore((state) => state.run);
  const leaving = useQuizStore((state) => state.leaving);
  const navigate = useNavigate();
  const go = (path: string): void => {
    void navigate(path);
  };
  if (!run) return null;
  const title =
    run.phase === 'start' ? 'Start Quiz' : run.phase === 'result' ? 'Your result' : run.quiz.title;
  return (
    <div className={styles.quiz} data-quiz={run.quiz.id} data-phase={run.phase}>
      <button
        type="button"
        className={styles.home}
        title="Back to the view it began with"
        onClick={() => {
          useQuizStore.getState().point('question');
        }}
      >
        <House aria-hidden="true" />
        Home
      </button>
      <section className={styles.panel} aria-label={title}>
        <header className={styles.bar}>
          <h2 className={styles.title}>{title}</h2>
          <IconButton
            label={run.looking ? 'Close this question' : 'Leave the quiz'}
            icon={<X />}
            onClick={() => {
              stepBackFromQuiz(go);
            }}
          />
        </header>
        {run.phase === 'start' ? (
          <StartPanel quiz={run.quiz} />
        ) : run.phase === 'result' ? (
          <ResultPanel run={run} go={go} />
        ) : (
          <QuestionPanel key={`${run.at}:${String(run.looking)}`} run={run} />
        )}
      </section>
      <Modal
        open={leaving}
        onOpenChange={(open) => {
          useQuizStore.getState().askToLeave(open);
        }}
        title="Leave the quiz?"
        description="The answers of this round are not kept."
        footer={
          <>
            <Button
              onClick={() => {
                useQuizStore.getState().askToLeave(false);
              }}
            >
              Keep going
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                leaveQuiz(go);
              }}
            >
              Leave
            </Button>
          </>
        }
      />
    </div>
  );
}
