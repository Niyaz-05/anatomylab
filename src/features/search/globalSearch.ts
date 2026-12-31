import type { NodeContent, OwnQuiz } from '@/domain/content/schema';
import { type AnatomyNode, TREE_KINDS } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import { findClose, findWords, fold, type Range, wordsOf } from '@/domain/search/textMatch';
import { contentIndex, isPlanned, table } from '@/features/anatomy/anatomy';
import { loadNodeContent } from '@/features/anatomy/content';
import { type Card, cardsOf, questionCards } from '@/features/library/cards';
import { regionsOf } from '@/features/study/regions';
import type { SavedScreen } from '@/stores/library';
import type { RegionFamily } from '@/stores/study';

/**
 * The search over everything (F-39, ADD-103): structures, the places of the
 * bones, the questions and the quizzes (INT-131), saved and ready-made
 * screens, and videos.
 */
export interface StructureHit {
  readonly id: string;
  readonly name: string;
  readonly marks: readonly Range[];
  /** Printed under the name: the Latin name, or the other name it was found by. */
  readonly note: string | undefined;
  readonly noteMarks: readonly Range[] | undefined;
  /** For a place on a bone: the name of that bone. */
  readonly owner: string | undefined;
  /** It holds other structures: the reference gives such a row a small sign. */
  readonly isGroup: boolean;
  readonly target:
    | { readonly kind: 'structure'; readonly nodeId: string }
    | {
        readonly kind: 'place';
        readonly nodeId: string;
        readonly family: RegionFamily;
        readonly regionId: string;
      };
}

export interface HitGroup {
  readonly title: string;
  readonly hits: readonly StructureHit[];
}

export interface CardHit {
  readonly card: Card;
  readonly marks: readonly Range[];
}

export interface SearchResults {
  readonly groups: readonly HitGroup[];
  readonly questions: readonly CardHit[];
  readonly quizzes: readonly CardHit[];
  readonly screens: readonly CardHit[];
  readonly videos: readonly CardHit[];
  readonly structures: number;
  readonly total: number;
  /** Nothing matched as typed; what comes close is shown. */
  readonly close: boolean;
}

export const NO_RESULTS: SearchResults = {
  groups: [],
  questions: [],
  quizzes: [],
  screens: [],
  videos: [],
  structures: 0,
  total: 0,
  close: false,
};

/** One thing that can be found, with the names it is found by. */
interface Entry {
  readonly group: string;
  readonly name: string;
  readonly latinName: string | undefined;
  readonly others: readonly string[];
  readonly owner: string | undefined;
  readonly isGroup: boolean;
  readonly target: StructureHit['target'];
}

const FAMILIES: readonly (readonly [RegionFamily, string])[] = [
  ['parts', 'Bone Parts'],
  ['surfaces', 'Bone Surfaces'],
  ['landmarks', 'Bone Landmarks'],
  ['sutures', 'Sutures'],
  ['craniometrics', 'Craniometric Points'],
];

const structureEntries: readonly Entry[] = table
  .all()
  .filter((node) => TREE_KINDS.has(node.kind) && !isPlanned(node))
  .map((node) => ({
    group: table.require(node.systemId).name,
    name: node.name,
    latinName: node.latinName,
    others: node.synonyms,
    owner: undefined,
    isGroup: node.kind === 'group' || node.kind === 'system',
    target: { kind: 'structure', nodeId: node.id },
  }));

const placeKeys = Object.keys(contentIndex.entries).filter((key) =>
  contentIndex.entries[key]?.tabs.some((tab) => FAMILIES.some(([family]) => family === tab)),
);

function placeEntries(contents: ReadonlyMap<string, NodeContent>): Entry[] {
  const bones = table
    .all()
    .filter((node: AnatomyNode) => node.kind === 'bone' && contents.has(contentKeyOf(node)));
  return FAMILIES.flatMap(([family, group]) =>
    bones.flatMap((bone) =>
      regionsOf(bone, contents.get(contentKeyOf(bone)), family)
        // A joint surface is a structure of its own and is listed as one.
        .filter((region) => region.shape.kind !== 'patch')
        .map((region) => ({
          group,
          name: region.name,
          latinName: region.latinName,
          others: [],
          owner: bone.name,
          isGroup: false,
          target: { kind: 'place' as const, nodeId: bone.id, family, regionId: region.id },
        })),
    ),
  );
}

let places: Promise<readonly Entry[]> | undefined;

/**
 * Everything that can be found. The places of the bones stand in their content
 * files, which are fetched with the first search.
 */
export async function loadEntries(): Promise<readonly Entry[]> {
  places ??= Promise.all(
    placeKeys.map(async (key) => [key, await loadNodeContent(key)] as const),
  ).then((contents) => placeEntries(new Map(contents)));
  try {
    return [...structureEntries, ...(await places)];
  } catch (error) {
    // The structures can be found without them; the next search tries again.
    places = undefined;
    console.warn('The places of the bones could not be loaded for the search.', error);
    return structureEntries;
  }
}

type Find = (text: string, words: readonly string[]) => Range[] | null;

/** How well a name fits: the name itself first, then one that begins with the word (DR-32). */
function rankOf(name: string, marks: readonly Range[], query: string): number {
  const folded = fold(name);
  if (folded === query) return 0;
  if (marks.length === 0) return 5;
  if (folded.startsWith(query)) return 1;
  const first = marks[0]?.[0] ?? 0;
  const atWord = first === 0 || /[\s(-]/.test(name.charAt(first - 1));
  return atWord ? 2 : 4;
}

function hitOf(
  entry: Entry,
  words: readonly string[],
  find: Find,
): { marks: readonly Range[]; note?: string; noteMarks?: readonly Range[] } | null {
  const marks = find(entry.name, words);
  if (marks) return { marks };
  // The side, or the name of the bone, may be asked for together with a place:
  // "head femur left". Those words need no mark.
  for (const other of [entry.latinName, ...entry.others]) {
    if (other === undefined) continue;
    const there = words.filter((word) => find(other, [word]) !== null);
    if (there.length === 0) continue;
    const rest = words.filter((word) => !there.includes(word));
    const inName = rest.length === 0 ? [] : find(entry.name, rest);
    const noteMarks = find(other, there);
    if (inName && noteMarks) return { marks: inName, note: other, noteMarks };
  }
  if (entry.owner !== undefined) {
    const { owner } = entry;
    const own = words.filter((word) => find(entry.name, [word]) !== null);
    const rest = words.filter((word) => !own.includes(word));
    if (own.length > 0 && find(owner, rest)) return { marks: find(entry.name, own) ?? [] };
  }
  return null;
}

function structureGroups(
  entries: readonly Entry[],
  words: readonly string[],
  find: Find,
): HitGroup[] {
  const query = words.join(' ');
  const groups = new Map<string, { hit: StructureHit; rank: number; order: number }[]>();
  entries.forEach((entry, order) => {
    const found = hitOf(entry, words, find);
    if (!found) return;
    const list = groups.get(entry.group) ?? [];
    list.push({
      hit: {
        id: entry.target.kind === 'structure' ? entry.target.nodeId : entry.target.regionId,
        name: entry.name,
        marks: found.marks,
        note: found.note ?? entry.latinName,
        noteMarks: found.noteMarks,
        owner: entry.owner,
        isGroup: entry.isGroup,
        target: entry.target,
      },
      rank: rankOf(entry.name, found.marks, query),
      order,
    });
    groups.set(entry.group, list);
  });
  return [...groups].map(([title, list]) => ({
    title,
    hits: list.sort((a, b) => a.rank - b.rank || a.order - b.order).map(({ hit }) => hit),
  }));
}

function cardHits(cards: readonly Card[], words: readonly string[], find: Find): CardHit[] {
  return cards.flatMap((card) => {
    const marks = find(card.title, words);
    return marks ? [{ card, marks }] : [];
  });
}

export function searchAll(
  query: string,
  entries: readonly Entry[],
  saved: readonly SavedScreen[],
  ownQuizzes: readonly OwnQuiz[] = [],
): SearchResults {
  const words = wordsOf(query);
  if (words.length === 0) return NO_RESULTS;
  const cards = cardsOf(saved, ownQuizzes);
  const run = (find: Find): Omit<SearchResults, 'close'> => {
    const groups = structureGroups(entries, words, find);
    const hitsOf = (kinds: readonly Card['kind'][]): CardHit[] =>
      cardHits(
        cards.filter((card) => kinds.includes(card.kind)),
        words,
        find,
      );
    const questions = cardHits(questionCards, words, find);
    const quizzes = hitsOf(['quiz']);
    const screens = hitsOf(['atlas', 'screen']);
    const videos = hitsOf(['video']);
    const structures = groups.reduce((sum, group) => sum + group.hits.length, 0);
    return {
      groups,
      questions,
      quizzes,
      screens,
      videos,
      structures,
      total: structures + questions.length + quizzes.length + screens.length + videos.length,
    };
  };
  const exact = run(findWords);
  if (exact.total > 0) return { ...exact, close: false };
  const close = run(findClose);
  return { ...close, close: close.total > 0 };
}
