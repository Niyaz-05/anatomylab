import { ChevronDown, ChevronUp } from 'lucide-react';
import { IconButton } from '@/design-system';
import type { QuizQuestion } from '@/domain/content/schema';
import type { QuizRun } from '@/domain/quiz/run';
import { table } from '@/features/anatomy/anatomy';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { useQuizStore } from '@/stores/quiz';
import type { ViewerHandle } from '@/viewer';
import { choosable, standOfQuestion } from './questions';
import styles from './Quiz.module.css';

export interface FindBoxProps {
  run: QuizRun;
  question: Extract<QuizQuestion, { type: 'identify-structure' }>;
}

const orderIn = (handle: ViewerHandle | null, { run, question }: FindBoxProps): readonly string[] =>
  choosable(standOfQuestion(run.quiz, question), (nodeId) => {
    const box = handle?.bounds(table.meshIds(nodeId));
    if (!box) return null;
    const { min, max } = box;
    return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  });

/**
 * Whether a bone is chosen on the model, and two buttons that go through the
 * bones in view from the top down, for those who cannot click on the model.
 * Which bone it is, is not said: that is the question. Our design (D-87).
 */
export function FindBox({ run, question }: FindBoxProps) {
  const handle = useViewerAccess((state) => state.handle);
  const order = orderIn(handle, { run, question });
  const at = run.choice === null ? -1 : order.indexOf(run.choice);
  const go = (step: 1 | -1): void => {
    const next =
      at < 0 ? (step > 0 ? 0 : order.length - 1) : (at + step + order.length) % order.length;
    const id = order[next];
    if (id !== undefined) useQuizStore.getState().choose(id);
  };
  return (
    <div className={styles.picked}>
      <p role="status">
        {run.choice === null ? (
          'Nothing chosen yet.'
        ) : (
          <>
            <span className={styles.dot} data-mark="chosen" aria-hidden="true" />
            <span>
              A bone is chosen
              <span className="visually-hidden">
                {' '}
                (number {at + 1} of {order.length} from the top)
              </span>
              . Click another one to change it.
            </span>
          </>
        )}
      </p>
      <IconButton
        label="Choose the bone before"
        icon={<ChevronUp />}
        onClick={() => {
          go(-1);
        }}
      />
      <IconButton
        label="Choose the next bone"
        icon={<ChevronDown />}
        onClick={() => {
          go(1);
        }}
      />
    </div>
  );
}
