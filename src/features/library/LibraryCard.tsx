import { EllipsisVertical, Heart, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { IconButton, Marked, Menu, type TextRange } from '@/design-system';
import { useLibraryStore } from '@/stores/library';
import type { Card } from './cards';
import styles from './Library.module.css';
import { openCard } from './screens';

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
  const own = card.kind === 'screen';
  return (
    <li className={styles.card} data-card={card.id}>
      <button
        type="button"
        className={styles.open}
        onClick={() => {
          if (openCard(card)) void navigate('/');
        }}
      >
        <span className={styles.picture} aria-hidden="true">
          {card.picture ? <img src={card.picture} alt="" loading="lazy" /> : null}
          {card.kind === 'video' ? <Play className={styles.play} /> : null}
        </span>
        <span className={styles.name}>
          <Marked text={card.title} ranges={marks} />
        </span>
      </button>
      <span className={styles.foot}>
        <span className={styles.kind}>{card.kindLabel}</span>
        <IconButton
          label={favourite ? `Take ${card.title} off the favourites` : `Mark ${card.title}`}
          icon={<Heart className={favourite ? styles.marked : undefined} />}
          aria-pressed={favourite}
          onClick={() => {
            useLibraryStore.getState().toggleFavourite(card.id);
          }}
        />
        {own ? (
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
              items={[{ id: 'delete', label: 'Delete this screen' }]}
              open={menu}
              onOpenChange={setMenu}
              anchorRef={anchorRef}
              onSelect={() => {
                useLibraryStore.getState().removeScreen(card.id);
              }}
            />
          </>
        ) : null}
      </span>
    </li>
  );
}
