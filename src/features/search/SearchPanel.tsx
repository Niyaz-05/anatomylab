import { FolderTree } from 'lucide-react';
import { type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Marked, Panel, SearchField, TabList, TabPanel, TabsRoot } from '@/design-system';
import { chooseNode } from '@/features/anatomy/choose';
import { LibraryCard } from '@/features/library/LibraryCard';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { openStudy } from '@/features/study/open';
import { useLibraryStore } from '@/stores/library';
import { useQuizShelf } from '@/stores/quizShelf';
import { useUiStore } from '@/stores/ui';
import {
  type CardHit,
  type HitGroup,
  loadEntries,
  NO_RESULTS,
  searchAll,
  type SearchResults,
  type StructureHit,
} from './globalSearch';
import styles from './SearchPanel.module.css';
import { useSearchStore } from './searchStore';

/** So many rows of a group are listed at first; a button shows the rest. */
const FIRST_ROWS = 40;

/** The results for the word that was looked for last, once everything is there. */
function useResults(searched: string): SearchResults | null {
  const saved = useLibraryStore((state) => state.screens);
  const ownQuizzes = useQuizShelf((state) => state.own);
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof loadEntries>> | null>(null);
  const wanted = searched !== '';
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    void loadEntries().then((found) => {
      if (active) setEntries(found);
    });
    return () => {
      active = false;
    };
  }, [wanted]);
  return useMemo(() => {
    if (!wanted) return NO_RESULTS;
    return entries ? searchAll(searched, entries, saved, ownQuizzes) : null;
  }, [wanted, searched, entries, saved, ownQuizzes]);
}

function choose(hit: StructureHit): void {
  const { target } = hit;
  if (target.kind === 'structure') {
    chooseNode(target.nodeId);
    return;
  }
  // A place: its bone is chosen, and the viewer of its list opens on it. Ours:
  // what the reference does with such a row was not tried.
  chooseNode(target.nodeId);
  openStudy(
    {
      kind: 'regions',
      nodeId: target.nodeId,
      family: target.family,
      regionId: target.regionId,
    },
    () =>
      [...document.querySelectorAll<HTMLElement>('[data-hit]')].find(
        (row) => row.dataset.hit === hit.id,
      ) ?? null,
  );
}

function Rows({ group }: { group: HitGroup }) {
  const [all, setAll] = useState(false);
  const rows = all ? group.hits : group.hits.slice(0, FIRST_ROWS);
  return (
    <section aria-label={group.title}>
      <h3 className={styles.group}>{group.title}</h3>
      <ul className={styles.rows}>
        {rows.map((hit) => (
          <li key={hit.id}>
            <button
              type="button"
              className={styles.row}
              data-hit={hit.id}
              onClick={() => {
                choose(hit);
              }}
            >
              {hit.isGroup ? (
                <FolderTree className={styles.sign} role="img" aria-label="Group" />
              ) : null}
              <span className={styles.names}>
                <span>
                  <Marked text={hit.name} ranges={hit.marks} />
                </span>
                {hit.note !== undefined ? (
                  <span className={styles.note}>
                    <Marked text={hit.note} ranges={hit.noteMarks} />
                  </span>
                ) : null}
                {hit.owner !== undefined ? <span className={styles.owner}>{hit.owner}</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length < group.hits.length ? (
        <button
          type="button"
          className={styles.more}
          onClick={() => {
            setAll(true);
          }}
        >
          Show all {group.hits.length}
        </button>
      ) : null}
    </section>
  );
}

function Cards({ title, hits }: { title: string; hits: readonly CardHit[] }) {
  return (
    <section aria-label={title}>
      <h3 className={styles.group}>{title}</h3>
      <ul className={styles.cards}>
        {hits.map((hit) => (
          <LibraryCard key={hit.card.id} card={hit.card} marks={hit.marks} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Search (F-39, ADD-103, ADD-104): a field alone at the top right, in focus;
 * the results come after Enter, under tabs for the kinds that have any. A
 * structure is chosen as in the tree, and the list stays open. When the panel
 * is opened again the last word and its results are there, and the field is
 * not in focus then.
 */
export function SearchPanel() {
  const close = useUiStore((state) => state.closePanel);
  const text = useSearchStore((state) => state.text);
  const searched = useSearchStore((state) => state.searched);
  const tab = useSearchStore((state) => state.tab);
  const results = useResults(searched);
  const fieldRef = useRef<HTMLInputElement>(null);
  const [again] = useState(searched !== '');

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    useSearchStore.getState().search();
  };

  const tabs = results
    ? [
        { id: 'all', label: 'All' },
        ...(results.structures > 0 ? [{ id: 'structures', label: 'Structures' }] : []),
        ...(results.questions.length > 0 ? [{ id: 'questions', label: 'Questions' }] : []),
        ...(results.quizzes.length > 0 ? [{ id: 'quizzes', label: 'Quizzes' }] : []),
        ...(results.screens.length > 0 ? [{ id: 'screens', label: 'Screens' }] : []),
        ...(results.videos.length > 0 ? [{ id: 'videos', label: 'Videos' }] : []),
      ]
    : [];
  const shown = tabs.some((one) => one.id === tab) ? tab : 'all';
  const has = (kind: string): boolean => shown === 'all' || shown === kind;

  return (
    <Panel
      title="Search"
      onClose={close}
      closeOnEscape={false}
      findOpener={PANEL_BUTTON.search}
      className={searched === '' ? styles.alone : undefined}
      {...(again ? {} : { initialFocusRef: fieldRef })}
    >
      <form className={styles.form} role="search" onSubmit={submit}>
        <SearchField
          label="Search everything"
          placeholder="Search, then press Enter"
          value={text}
          inputRef={fieldRef}
          onChange={(value) => {
            useSearchStore.getState().setText(value);
          }}
        />
      </form>
      <p className={styles.status} role="status">
        {searched === ''
          ? null
          : results === null
            ? 'Searching…'
            : results.total === 0
              ? `No results for “${searched}”`
              : results.close
                ? `Nothing matches as typed. ${results.total} close to “${searched}”`
                : `${results.total} ${results.total === 1 ? 'result' : 'results'} for “${searched}”`}
      </p>
      {results && results.total > 0 ? (
        <TabsRoot
          value={shown}
          onValueChange={(id) => {
            useSearchStore.getState().setTab(id);
          }}
          className={styles.tabs}
        >
          <TabList label="Kinds of results" tabs={tabs} />
          <TabPanel id={shown} focusable={false} className={styles.results}>
            {has('structures')
              ? results.groups.map((group) => (
                  <Rows key={`${searched}:${group.title}`} group={group} />
                ))
              : null}
            {has('questions') && results.questions.length > 0 ? (
              <Cards title="Questions" hits={results.questions} />
            ) : null}
            {has('quizzes') && results.quizzes.length > 0 ? (
              <Cards title="Quizzes" hits={results.quizzes} />
            ) : null}
            {has('screens') && results.screens.length > 0 ? (
              <Cards title="Screens" hits={results.screens} />
            ) : null}
            {has('videos') && results.videos.length > 0 ? (
              <Cards title="Videos" hits={results.videos} />
            ) : null}
          </TabPanel>
        </TabsRoot>
      ) : null}
    </Panel>
  );
}
