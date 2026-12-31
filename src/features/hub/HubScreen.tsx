import clsx from 'clsx';
import {
  Bone,
  BookOpen,
  Brain,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Images,
  Library,
  Play,
  ScanLine,
} from 'lucide-react';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useLibraryStore } from '@/stores/library';
import { useQuizShelf } from '@/stores/quizShelf';
import { modelPicture } from '@/features/models/catalogue';
import { BODY } from '@/stores/scene';
import styles from './Hub.module.css';
import { recentEntries } from './recents';

interface TileProps {
  title: string;
  text: string;
  icon: ReactNode;
  /** Where it leads; without it the tile is dimmed: there is nothing behind it yet. */
  to?: string;
  large?: boolean;
}

function Tile({ title, text, icon, to, large = false }: TileProps) {
  const inside = (
    <>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.tileTitle}>{title}</span>
      <span className={styles.tileText}>{text}</span>
    </>
  );
  return (
    <li className={clsx(large && styles.large)}>
      {to === undefined ? (
        <div className={clsx(styles.tile, styles.dimmed)}>{inside}</div>
      ) : (
        <Link to={to} className={styles.tile} data-tile={title}>
          {large ? <img src={modelPicture(BODY)} alt="" className={styles.backdrop} /> : null}
          {inside}
        </Link>
      )}
    </li>
  );
}

/**
 * The list drawn out from the left edge by a grip (ADD-107). It is a part of
 * the page that opens and closes, not a dialog: the tiles stay in reach.
 */
function Recents() {
  const recents = useLibraryStore((state) => state.recents);
  const saved = useLibraryStore((state) => state.screens);
  // A quiz of one's own that has been deleted, or read from the device since.
  const ownQuizzes = useQuizShelf((state) => state.own);
  const entries = useMemo(
    () => recentEntries(recents, saved, ownQuizzes),
    [recents, saved, ownQuizzes],
  );
  const [open, setOpen] = useState(false);
  const listId = useId();
  const navigate = useNavigate();
  return (
    <aside className={clsx(styles.drawer, open && styles.drawerOpen)} aria-label="Recents">
      <button
        type="button"
        className={styles.grip}
        aria-expanded={open}
        aria-controls={listId}
        aria-label="Recents"
        onClick={() => {
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
      >
        {open ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      </button>
      <div id={listId} className={styles.recents} hidden={!open}>
        <h2>Recents</h2>
        {entries.length === 0 ? (
          <p className={styles.nothing}>
            Models, screens, quizzes and videos you open are listed here, on this device only.
          </p>
        ) : (
          <ul className={styles.recentRows}>
            {entries.map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  className={styles.recent}
                  onClick={() => {
                    if (entry.open()) void navigate('/');
                  }}
                >
                  {entry.picture ? (
                    <img src={entry.picture} alt="" />
                  ) : (
                    <span className={styles.noPicture} aria-hidden="true" />
                  )}
                  <span className={styles.recentText}>
                    <span className={styles.recentKind}>{entry.kindLabel}</span>
                    <span>{entry.title}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

/**
 * The home page (F-44, ADD-107): tiles, Models the large one, and the list of
 * what was opened last behind a grip at the left edge. Models leads back to
 * the model as it was left (INT-004). What has nothing behind it yet is
 * dimmed, and says so.
 */
export function HubScreen() {
  return (
    <div className={styles.hub}>
      <Recents />
      <ul className={styles.tiles}>
        <Tile large title="Models" text="The 3D model, as you left it" icon={<Bone />} to="/" />
        <Tile title="Atlas" text="Ready-made views" icon={<Images />} to="/library?tab=atlas" />
        <Tile title="Videos" text="Clips to watch" icon={<Play />} to="/library?tab=videos" />
        <Tile
          title="Content"
          text="Quizzes, and screens you have saved"
          icon={<Library />}
          to="/library?tab=content"
        />
        <Tile title="Brain Sections" text="Not there yet" icon={<Brain />} />
        <Tile title="Radiology" text="Not there yet" icon={<ScanLine />} />
        <Tile title="Courses" text="Not there yet" icon={<GraduationCap />} />
        <Tile
          title="Help & About"
          text="Keys, sources and licences"
          icon={<BookOpen />}
          to="/about"
        />
      </ul>
    </div>
  );
}
