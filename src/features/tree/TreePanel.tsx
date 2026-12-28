import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Panel,
  SearchField,
  TabList,
  TabPanel,
  TabsRoot,
  Tree,
  type TreeHandle,
  type TreeRow,
} from '@/design-system';
import { isPlanned, table } from '@/features/anatomy/anatomy';
import { chooseNode } from '@/features/anatomy/choose';
import { useScope } from '@/features/models/scope';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useUiStore } from '@/stores/ui';
import { useVisibilityStore } from '@/stores/visibility';
import { RowActions } from './RowActions';
import { chooseOthers, rowMenuItems, toggleFaded, toggleHidden } from './rowMenu';
import { rowVisibilityOf } from './rowVisibility';
import { buildTreeRows } from './treeRows';
import { isBlankQuery, searchTree } from './treeSearch';
import styles from './TreePanel.module.css';

const TREE_TABS = [
  { id: 'structures', label: 'Structures' },
  { id: 'mapped', label: 'Mapped' },
];

const NOTHING_COLLAPSED: ReadonlySet<string> = new Set();

/**
 * The hierarchy as a tree, with a search over it (F-08, F-09).
 *
 * As observed in the reference: the panel opens with the cursor in the search
 * field and the text typed earlier is still there (INT-122); which rows are
 * open is kept while the panel is closed (INT-006); a search shows the tree
 * reduced to the matches and leaves the remembered rows alone, so clearing it
 * brings the earlier tree back (ADD-12); the selected row moves to the top
 * (INT-053); a row shows an eye and a menu button (INT-045, INT-123).
 */
export function TreePanel() {
  const expandedIds = useUiStore((state) => state.expandedTreeIds);
  const setExpanded = useUiStore((state) => state.setTreeExpanded);
  const query = useUiStore((state) => state.treeQuery);
  const setQuery = useUiStore((state) => state.setTreeQuery);
  const close = useUiStore((state) => state.closePanel);
  const selectedId = useSelectionStore(selectPrimaryId);
  const overrides = useVisibilityStore((state) => state.overrides);
  const systems = useVisibilityStore((state) => state.systems);
  const others = useVisibilityStore((state) => state.others);
  const region = useVisibilityStore((state) => state.region);
  // A region or a detailed model lists only what belongs to it (ADD-100, ADD-101).
  const scope = useScope();

  const [tab, setTab] = useState('structures');
  const [menu, setMenu] = useState<{ id: string; open: boolean } | null>(null);
  // Rows closed by hand during a search. They belong to that search text only.
  const [closedInSearch, setClosedInSearch] = useState<{ query: string; ids: ReadonlySet<string> }>(
    { query: '', ids: NOTHING_COLLAPSED },
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const treeRef = useRef<TreeHandle>(null);
  const menuAnchorRef = useRef<HTMLElement | null>(null);
  // Whether the entry just chosen in the row menu was one of the "others".
  const choseOthers = useRef(false);

  // Typing stays fluid on a slow machine: the list follows the text a moment later.
  const shownQuery = useDeferredValue(query);
  const searching = !isBlankQuery(shownQuery);
  const collapsedIds = closedInSearch.query === shownQuery ? closedInSearch.ids : NOTHING_COLLAPSED;

  const search = useMemo(
    () => (searching ? searchTree(shownQuery, collapsedIds, scope) : null),
    [searching, shownQuery, collapsedIds, scope],
  );
  const plainRows = useMemo(
    () => (searching ? [] : buildTreeRows(expandedIds, scope)),
    [searching, expandedIds, scope],
  );
  const listedRows = search ? search.rows : plainRows;

  // A row of which nothing is in view is greyed (F-29, ADD-65). Which of its
  // controls stay in sight is decided where they are drawn (RowActions).
  const rows = useMemo(
    () =>
      listedRows.map((row): TreeRow => {
        const { eye } = rowVisibilityOf(table.require(row.id), overrides, systems, region);
        return eye === 'hidden' || eye === 'off' ? { ...row, muted: true } : row;
      }),
    [listedRows, overrides, systems, region],
  );

  // The cursor goes behind the text that is still there: typing adds to it (INT-122).
  useEffect(() => {
    const field = searchRef.current;
    if (field) field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  const toggle = useCallback(
    (id: string, expanded: boolean): void => {
      if (!searching) {
        setExpanded(id, expanded);
        return;
      }
      setClosedInSearch((previous) => {
        const ids = new Set(previous.query === shownQuery ? previous.ids : []);
        if (expanded) ids.delete(id);
        else ids.add(id);
        return { query: shownQuery, ids };
      });
    },
    [searching, shownQuery, setExpanded],
  );

  const openMenuAt = useCallback((id: string, anchor: HTMLElement): void => {
    menuAnchorRef.current = anchor;
    setMenu({ id, open: true });
  }, []);

  // From the keyboard the menu hangs from the row's own menu button, as with the mouse.
  const openMenuOfRow = useCallback(
    (id: string): void => {
      const button = treeRef.current?.rowElement(id)?.querySelector<HTMLElement>('[data-row-menu]');
      if (button) openMenuAt(id, button);
    },
    [openMenuAt],
  );

  const openMenuId = menu?.open ? menu.id : undefined;
  const renderActions = useCallback(
    (row: TreeRow) => {
      const node = table.require(row.id);
      // A system that is still planned has nothing to show or hide.
      if (isPlanned(node)) return null;
      return <RowActions node={node} menuOpen={row.id === openMenuId} onMenu={openMenuAt} />;
    },
    [openMenuId, openMenuAt],
  );

  const menuNode = menu ? table.require(menu.id) : undefined;
  const menuVisibility = menuNode
    ? rowVisibilityOf(menuNode, overrides, systems, region)
    : undefined;
  // "Hide others" and "Fade others" are in force for the selection only.
  const menuOthers = menuNode && menuNode.id === selectedId ? (others?.kind ?? null) : null;

  return (
    <Panel
      title="Anatomy Tree"
      onClose={close}
      initialFocusRef={searchRef}
      closeOnEscape={false}
      findOpener={PANEL_BUTTON.tree}
    >
      <div className={styles.search}>
        <SearchField
          label="Search this model"
          placeholder="Search this model"
          value={query}
          inputRef={searchRef}
          onChange={(value) => {
            setQuery(value);
          }}
        />
      </div>
      <TabsRoot value={tab} onValueChange={setTab} className={styles.tabs}>
        <TabList label="What the tree lists" tabs={TREE_TABS} even />
        <TabPanel id="structures" focusable={false} className={styles.structures}>
          {/* Always there, also while it has nothing to say: a screen reader
              announces what changes in a line it already knows, not a line
              that appears together with its first text. */}
          <p className={styles.status} role="status">
            {!search ? null : search.matches === 0 ? (
              <span className={styles.empty}>No results</span>
            ) : (
              <>
                <span className="visually-hidden">
                  {search.matches === 1 ? '1 result' : `${search.matches} results`}
                </span>
                {search.close ? (
                  <span className={styles.close}>
                    Nothing matches as typed. Showing the closest names.
                  </span>
                ) : null}
              </>
            )}
          </p>
          <Tree
            ref={treeRef}
            label="Structures"
            rows={rows}
            selectedId={selectedId}
            scrollToId={selectedId}
            onSelect={chooseNode}
            onToggle={toggle}
            onRowMenu={openMenuOfRow}
            renderActions={renderActions}
            className={styles.tree}
          />
        </TabPanel>
        <TabPanel id="mapped" className={styles.mapped}>
          <PlannedNote>
            What this tab lists has not been decided yet. The structures of the model are under
            Structures.
          </PlannedNote>
        </TabPanel>
      </TabsRoot>
      <Menu
        label={menuNode ? `Options for ${menuNode.name}` : 'Options'}
        items={menuNode && menuVisibility ? rowMenuItems(menuNode, menuVisibility, menuOthers) : []}
        open={menu?.open === true}
        anchorRef={menuAnchorRef}
        // Beside its button, on the side that has room (ADD-71).
        side="right"
        align="start"
        onOpenChange={(open) => {
          setMenu((current) => (current ? { ...current, open } : current));
        }}
        onSelect={(itemId) => {
          if (!menuNode || !menuVisibility) return;
          choseOthers.current = itemId === 'hide-others' || itemId === 'fade-others';
          if (itemId === 'hide') toggleHidden(menuNode, menuVisibility);
          else if (itemId === 'fade') toggleFaded(menuNode, menuVisibility);
          else if (itemId === 'hide-others') chooseOthers('hide', menuNode);
          else if (itemId === 'fade-others') chooseOthers('fade', menuNode);
        }}
        onCloseFocus={() => {
          // "Hide others" and "Fade others" make the row the selection, and
          // the tree is then taking it to its top (INT-053). The focus goes to
          // the row without a scroll of its own, which would stop that one.
          const scroll = !choseOthers.current;
          choseOthers.current = false;
          if (menu) treeRef.current?.focusRow(menu.id, { scroll });
        }}
      />
    </Panel>
  );
}
