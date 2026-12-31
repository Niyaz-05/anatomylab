import clsx from 'clsx';
import { ArrowDownUp, CirclePlus, ListFilter, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, IconButton, SearchField, TabList, TabPanel, TabsRoot } from '@/design-system';
import { findWords, wordsOf } from '@/domain/search/textMatch';
import { placeInPicker, titleOf } from '@/features/models/catalogue';
import { NewQuizDialog } from '@/features/quiz/NewQuizDialog';
import { openQuiz } from '@/features/quiz/open';
import { useLibraryStore } from '@/stores/library';
import { useQuizShelf } from '@/stores/quizShelf';
import { cardsOf, type SortId, sortCards, SORTS } from './cards';
import styles from './Library.module.css';
import { LibraryCard } from './LibraryCard';
import { belongsTo, EMPTY, LIBRARY_TABS, SHELF_OF_QUIZZES } from './shelves';

interface Filter {
  /** Null: every model. */
  readonly modelId: string | null;
  readonly favourites: boolean;
  /** Null: every group. */
  readonly groupId: string | null;
}
const NO_FILTER: Filter = { modelId: null, favourites: false, groupId: null };

/**
 * The library (F-41, INT-133, ADD-105): tabs, Sort and Filter in two halves, a
 * line with the number found, and the cards. Escape closes the sort list or
 * the filter that is open; otherwise it belongs to the page.
 */
export function LibraryScreen({
  tab,
  onTabChange,
}: {
  readonly tab: string;
  readonly onTabChange: (id: string) => void;
}) {
  const saved = useLibraryStore((state) => state.screens);
  const ownQuizzes = useQuizShelf((state) => state.own);
  const groups = useLibraryStore((state) => state.groups);
  const favourites = useLibraryStore((state) => state.favourites);
  const [sort, setSort] = useState<SortId>('suggested');
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [open, setOpen] = useState<'sort' | 'filter' | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [making, setMaking] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (open === null) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const inTab = useMemo(
    () => cardsOf(saved, ownQuizzes).filter((card) => belongsTo(card, tab)),
    [saved, ownQuizzes, tab],
  );
  const words = wordsOf(query);
  const found = sortCards(
    inTab.filter(
      (card) =>
        (filter.modelId === null || card.modelId === filter.modelId) &&
        (!filter.favourites || favourites.includes(card.id)) &&
        (filter.groupId === null || tab !== 'content' || card.groupId === filter.groupId) &&
        (words.length === 0 || findWords(card.title, words) !== null),
    ),
    sort,
  );
  const filtered = filter.modelId !== null || filter.favourites || filter.groupId !== null;
  const models = [...new Set(inTab.map((card) => card.modelId))].sort(
    (a, b) => placeInPicker(a) - placeInPicker(b),
  );

  return (
    <TabsRoot
      value={tab}
      onValueChange={(id) => {
        onTabChange(id);
        setOpen(null);
        setFilter(NO_FILTER);
      }}
      className={styles.library}
    >
      <div className={styles.head}>
        <TabList label="Shelves of the library" tabs={LIBRARY_TABS} even />
        <IconButton
          label="Search the library"
          icon={<Search />}
          aria-expanded={searching}
          onClick={() => {
            setSearching(!searching);
            setQuery('');
          }}
        />
      </div>
      {searching ? (
        // The field was asked for a moment ago: the cursor belongs in it.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        <SearchField label="Search the library" value={query} onChange={setQuery} autoFocus />
      ) : null}
      <TabPanel id={tab} focusable={false} className={styles.shelf}>
        {inTab.length === 0 ? (
          <p className={styles.empty}>{EMPTY[tab]}</p>
        ) : (
          <>
            <div className={styles.halves}>
              <Button
                variant="ghost"
                iconStart={<ArrowDownUp />}
                aria-expanded={open === 'sort'}
                onClick={() => {
                  setOpen(open === 'sort' ? null : 'sort');
                }}
              >
                Sort: {SORTS.find((one) => one.id === sort)?.label}
              </Button>
              <Button
                variant="ghost"
                iconStart={<ListFilter />}
                aria-expanded={open === 'filter'}
                onClick={() => {
                  setOpen(open === 'filter' ? null : 'filter');
                }}
              >
                Filter{filtered ? ': on' : ''}
              </Button>
            </div>
            {open === 'sort' ? (
              <fieldset className={styles.choices}>
                <legend className="visually-hidden">Sort by</legend>
                {SORTS.map((one) => (
                  <label key={one.id} className={styles.choice}>
                    <input
                      type="radio"
                      name="library-sort"
                      checked={sort === one.id}
                      onChange={() => {
                        setSort(one.id);
                      }}
                    />
                    {one.label}
                  </label>
                ))}
              </fieldset>
            ) : null}
            {open === 'filter' ? (
              <div className={styles.filter}>
                <fieldset className={styles.choices}>
                  <legend className={styles.legend}>Model</legend>
                  {[null, ...models].map((modelId) => (
                    <label key={modelId ?? 'all'} className={styles.choice}>
                      <input
                        type="radio"
                        name="library-model"
                        checked={filter.modelId === modelId}
                        onChange={() => {
                          setFilter({ ...filter, modelId });
                        }}
                      />
                      {modelId === null ? 'Every model' : titleOf(modelId)}
                    </label>
                  ))}
                </fieldset>
                {tab === 'content' && groups.length > 0 ? (
                  <fieldset className={styles.choices}>
                    <legend className={styles.legend}>Group</legend>
                    {[{ id: null, name: 'Every group' }, ...groups].map((group) => (
                      <label key={group.id ?? 'all'} className={styles.choice}>
                        <input
                          type="radio"
                          name="library-group"
                          checked={filter.groupId === group.id}
                          onChange={() => {
                            setFilter({ ...filter, groupId: group.id });
                          }}
                        />
                        {group.name}
                      </label>
                    ))}
                  </fieldset>
                ) : null}
                <label className={clsx(styles.choice, styles.only)}>
                  <input
                    type="checkbox"
                    checked={filter.favourites}
                    onChange={(event) => {
                      setFilter({ ...filter, favourites: event.target.checked });
                    }}
                  />
                  Marked with a heart only
                </label>
                <div className={styles.filterButtons}>
                  <Button
                    disabled={!filtered}
                    onClick={() => {
                      setFilter(NO_FILTER);
                    }}
                  >
                    Clear Filters
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setOpen(null);
                    }}
                  >
                    View Content
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className={styles.count} role="status">
                  {found.length === 1 ? '1 result' : `${found.length} results`}
                </p>
                <ul className={styles.cards}>
                  {tab === 'content' ? (
                    // It comes before the quizzes, as in the reference (INT-133).
                    <li className={clsx(styles.card, styles.make)}>
                      <button
                        type="button"
                        onClick={() => {
                          setMaking(true);
                        }}
                      >
                        <CirclePlus aria-hidden="true" />
                        New Quiz
                      </button>
                    </li>
                  ) : null}
                  {found.map((card) => (
                    <LibraryCard key={card.id} card={card} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </TabPanel>
      {making ? (
        <NewQuizDialog
          onClose={() => {
            setMaking(false);
          }}
          onMade={(quiz) => {
            setMaking(false);
            if (openQuiz(quiz.id, SHELF_OF_QUIZZES)) void navigate('/');
          }}
        />
      ) : null}
    </TabsRoot>
  );
}
