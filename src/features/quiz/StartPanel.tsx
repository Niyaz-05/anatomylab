import { Play } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import type { AnyQuiz } from '@/domain/content/schema';
import { useQuizStore } from '@/stores/quiz';
import { useQuizShelf } from '@/stores/quizShelf';
import { isOwnQuiz, levelOf } from './catalogue';
import styles from './Quiz.module.css';

const day = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * The start panel (INT-132): 0/8, the name, the level, a round button that
 * starts, then Description, Objectives and who has made it. "Your best result"
 * is ours (D-88).
 */
export function StartPanel({ quiz }: { quiz: AnyQuiz }) {
  const kept = useQuizShelf((state) => state.results[quiz.id]);
  const own = isOwnQuiz(quiz);
  const startRef = useRef<HTMLButtonElement>(null);
  // Opened from the library, the quiz is there a moment before the page over it has gone.
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === '/') startRef.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <div className={styles.scroll}>
      <div className={styles.front}>
        <span className={styles.pill}>0/{quiz.questions.length}</span>
        <h3>{quiz.title}</h3>
        <p>{levelOf(quiz)}</p>
        <button
          ref={startRef}
          type="button"
          className={styles.play}
          aria-label="Start the quiz"
          onClick={() => {
            useQuizStore.getState().begin();
          }}
        >
          <Play aria-hidden="true" />
        </button>
      </div>
      <div className={styles.about}>
        <h4>Description</h4>
        <p>{own ? `You made this quiz on ${day(quiz.savedAt)}.` : quiz.description}</p>
        {own ? null : (
          <>
            <h4>Objectives</h4>
            <ul>
              {quiz.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
          </>
        )}
        <h4>Your best result</h4>
        <p>
          {kept ? (
            <>
              {kept.best.right} of {kept.best.total} on {day(kept.best.at)}
              <br />
              Last time: {kept.last.right} of {kept.last.total}
            </>
          ) : (
            'Not tried yet'
          )}
        </p>
        {own ? null : (
          <>
            <h4>Author</h4>
            <p>{quiz.licence.holder}</p>
            {quiz.sample ? (
              <p className={styles.small}>
                Sample questions, written for this app. No anatomist has checked them yet.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
