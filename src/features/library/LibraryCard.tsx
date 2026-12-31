import { CircleQuestionMark, EllipsisVertical, Heart, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { IconButton, Marked, Menu, type TextRange } from '@/design-system';
import { useLibraryStore } from '@/stores/library';
import { useQuizShelf } from '@/stores/quizShelf';
import type { Card } from './cards';
import styles from './Library.module.css';
import { openCard } from './screens';
import { SHELF_OF_QUIZZES } from './shelves';

export interface LibraryCardProps {
  card: Card;
  /** The pieces of the title a search has found. */
  marks?: readonly TextRange[] | undefined;
}

/**
 * One card of the library (ADD-105): picture, name, kind, a heart and a menu.
 * The reference has a download sign as well; everything here is on the device
 * already, so there is nothing to download.
 */
export function LibraryCard({ card, marks }: LibraryCardProps) {
  const navigate = useNavigate();
  const favourite = useLibraryStore((state) => state.favourites.includes(card.id));
  const [menu, setMenu] = useState(false);
  const anchorRef = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();
  const best = useQuizShelf((state) => state.results[card.id]?.best);
  return (
    <li className={styles.card} data-card={card.id}>
      <button
        type="button"
        className={styles.open}
        onClick={() => {
          // Out of a quiz one comes back to the shelf it stood on.
          const origin = pathname === '/library' ? SHELF_OF_QUIZZES : pathname;
          if (openCard(card, origin)) void navigate('/');
        }}
      >
        <span className={styles.picture} aria-hidden="true">
          {card.picture ? <img src={card.picture} alt="" loading="lazy" /> : null}
          {card.kind === 'video' ? <Play className={styles.play} /> : null}
          {card.picture ? null : card.kind === 'quiz' ? (
            <CircleQuestionMark className={styles.noPicture} />
          ) : null}
        </span>
        {best ? (
          <span className={styles.best}>
            <span className="visually-hidden">Your best result: </span>
            {best.right}/{best.total}
          </span>
        ) : null}
        <span className={styles.name}>
          <Marked text={card.title} ranges={marks} />
        </span>
      </button>
      <span className={styles.foot}>
        <span className={styles.kind}>{card.kindLabel}</span>
        {card.kind === 'question' ? null : (
          <IconButton
            label={favourite ? `Take ${card.title} off the favourites` : `Mark ${card.title}`}
            icon={<Heart className={favourite ? styles.marked : undefined} />}
            aria-pressed={favourite}
            onClick={() => {
              useLibraryStore.getState().toggleFavourite(card.id);
            }}
          />
        )}
        {card.own ? (
          <>
            <IconButton
              label={`Options for ${card.title}`}
              icon={<EllipsisVertical />}
              aria-expanded={menu}
              aria-haspopup="menu"
              onClick={(event) => {
                anchorRef.current = event.currentTarget;
                setMenu(true);
              }}
            />
            <Menu
              label={`Options for ${card.title}`}
              items={[
                {
                  id: 'delete',
                  label: card.kind === 'quiz' ? 'Delete this quiz' : 'Delete this screen',
                },
              ]}
              open={menu}
              onOpenChange={setMenu}
              anchorRef={anchorRef}
              onSelect={() => {
                if (card.kind === 'quiz') {
                  useQuizShelf.getState().removeOwn(card.id);
                  useLibraryStore.getState().forget(card.id);
                } else useLibraryStore.getState().removeScreen(card.id);
              }}
            />
          </>
        ) : null}
      </span>
    </li>
  );
}
