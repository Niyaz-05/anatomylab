import type { TreeRow } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { findClose, findWords, type Range, wordsOf } from '@/domain/search/textMatch';
import { isPlanned, table, treeChildrenOf } from '@/features/anatomy/anatomy';
import { type Scope, WHOLE_BODY } from '@/features/models/scope';

/**
 * "Search this model": the tree, reduced to the rows that match and the rows
 * above them, in the order of the tree (INT-059, ADD-07). That is what the
 * reference shows. It means that a facet named after a bone can come before
 * the bone itself (INT-096); the research asks for a ranking instead (DR-32),
 * which would be a different list and is a question for the owner.
 *
 * Our additions (not observed): a row is also found by its other names and by
 * its Latin name, and a text that matches nothing as typed finds the rows it
 * comes close to (DR-32).
 */
export interface TreeSearch {
  /** The rows that match and the rows above them, top to bottom. */
  readonly rows: TreeRow[];
  /** How many rows match. */
  readonly matches: number;
  /** True when nothing matched as typed and rows that come close are shown instead. */
  readonly close: boolean;
}

/** How a row matches: in its own name, or in another name that is then shown under it. */
interface Hit {
  readonly marks: Range[];
  readonly note?: string;
  readonly noteMarks?: Range[];
}

type Find = (text: string, words: readonly string[]) => Range[] | null;

const NO_ROWS: TreeSearch = { rows: [], matches: 0, close: false };
const NOTHING_COLLAPSED: ReadonlySet<string> = new Set();

/**
 * A row by another name: the words that are in that name are found there and
 * the others must be in the row's own name ("left thigh bone" finds the left
 * femur by "Thigh Bone" and by "(Left)").
 */
function hitByOtherName(
  node: AnatomyNode,
  other: string,
  words: readonly string[],
  find: Find,
): Hit | null {
  const there = words.filter((word) => find(other, [word]) !== null);
  if (there.length === 0) return null;
  const rest = words.filter((word) => !there.includes(word));
  const inName = rest.length === 0 ? [] : find(node.name, rest);
  const noteMarks = find(other, there);
  if (!inName || !noteMarks) return null;
  return { marks: inName, note: other, noteMarks };
}

function hitOf(node: AnatomyNode, words: readonly string[], find: Find): Hit | null {
  const inName = find(node.name, words);
  if (inName) return { marks: inName };
  for (const other of node.synonyms) {
    const hit = hitByOtherName(node, other, words, find);
    if (hit) return hit;
  }
  return node.latinName ? hitByOtherName(node, node.latinName, words, find) : null;
}

function collect(words: readonly string[], find: Find, scope: Scope): Map<string, Hit> {
  const hits = new Map<string, Hit>();
  const visit = (nodes: readonly AnatomyNode[]): void => {
    for (const node of nodes) {
      const hit = hitOf(node, words, find);
      if (hit) hits.set(node.id, hit);
      visit(treeChildrenOf(node.id).filter((child) => scope.holds(child.id)));
    }
  };
  visit(scope.roots);
  return hits;
}

/** True when the text is empty or only spaces: the whole tree is shown then. */
export function isBlankQuery(query: string): boolean {
  return wordsOf(query).length === 0;
}

/**
 * The rows for a search text. `collapsedIds` are rows the user has closed
 * while searching; every other row above a match is open.
 */
export function searchTree(
  query: string,
  collapsedIds: ReadonlySet<string> = NOTHING_COLLAPSED,
  scope: Scope = WHOLE_BODY,
): TreeSearch {
  const words = wordsOf(query);
  if (words.length === 0) return NO_ROWS;

  let hits = collect(words, findWords, scope);
  let close = false;
  if (hits.size === 0) {
    hits = collect(words, findClose, scope);
    close = hits.size > 0;
  }
  if (hits.size === 0) return NO_ROWS;

  // A row is listed when it matches or when something below it does.
  const listed = new Set<string>();
  for (const id of hits.keys()) for (const node of table.path(id)) listed.add(node.id);

  const rows: TreeRow[] = [];
  const visit = (nodes: readonly AnatomyNode[], depth: number): void => {
    const shown = nodes.filter((node) => listed.has(node.id));
    shown.forEach((node, index) => {
      const children = treeChildrenOf(node.id).filter((child) => listed.has(child.id));
      const expanded = children.length > 0 && !collapsedIds.has(node.id);
      const hit = hits.get(node.id);
      const planned = isPlanned(node);
      rows.push({
        id: node.id,
        label: node.name,
        depth,
        hasChildren: children.length > 0,
        expanded,
        posInSet: index + 1,
        setSize: shown.length,
        muted: planned,
        marks: hit?.marks,
        hint: planned && depth === 0 ? 'Planned' : undefined,
        note: hit?.note,
        noteMarks: hit?.noteMarks,
      });
      if (expanded) visit(children, depth + 1);
    });
  };
  visit(scope.roots, 0);
  return { rows, matches: hits.size, close };
}
