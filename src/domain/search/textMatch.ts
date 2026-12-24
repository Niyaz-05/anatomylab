/**
 * Finding a typed text in a name. Free of the hierarchy, so that it can be
 * tested alone and used for any list of names.
 *
 * As observed in the reference, a name matches when the typed text occurs
 * anywhere in it, also inside a word ("hyoid" finds a stylohyoid ligament,
 * INT-059). Our additions, which the research asks for and the reference was
 * not seen to have (DR-32): capitals and accents do not count, several words
 * may come in any order, and a text typed with a slip comes close to a name.
 */

/** A piece of a text: from `start` up to, not including, `end`. */
export type Range = readonly [start: number, end: number];

/** One character as the search compares it: lower case, without its accent. */
function foldChar(char: string): string {
  const plain = char.normalize('NFD').charAt(0).toLowerCase();
  // A few letters turn into two when they change case; the places must stay.
  return plain.length === 1 ? plain : char;
}

/**
 * A text as the search compares it. Place for place: character n of the
 * result belongs to character n of the text, so that what was found can be
 * marked in the text itself.
 */
export function fold(text: string): string {
  let out = '';
  for (let index = 0; index < text.length; index += 1) out += foldChar(text.charAt(index));
  return out;
}

const SEPARATORS = /[\s(),;]+/;
const WORDS = /[^\s(),;]+/g;

/** The words of a typed text. Brackets and commas separate as spaces do: "femur (left)". */
export function wordsOf(query: string): string[] {
  return fold(query).split(SEPARATORS).filter(Boolean);
}

/** Puts ranges in order and joins those that touch or overlap. */
export function mergeRanges(ranges: readonly Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = out.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

/**
 * Where the words occur in the text, each anywhere, in any order. Null when
 * one of them does not occur, or when there are no words.
 */
export function findWords(text: string, words: readonly string[]): Range[] | null {
  if (words.length === 0) return null;
  const folded = fold(text);
  const ranges: Range[] = [];
  for (const word of words) {
    let from = folded.indexOf(word);
    if (from === -1) return null;
    while (from !== -1) {
      ranges.push([from, from + word.length]);
      from = folded.indexOf(word, from + word.length);
    }
  }
  return mergeRanges(ranges);
}

/** How many letters a typed word of this length may be wrong by. Short words must be right. */
export function slipsAllowed(length: number): number {
  if (length >= 8) return 2;
  return length >= 4 ? 1 : 0;
}

/**
 * How many single slips turn `a` into `b`: a letter too many, one too few, a
 * wrong one, or two neighbours swapped. Stops counting above `limit`.
 */
export function slipsBetween(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  // Three rows of the usual table are enough: the swap looks two rows back.
  let twoBack: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, column) => column);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    let best = row;
    for (let column = 1; column <= b.length; column += 1) {
      const same = a.charAt(row - 1) === b.charAt(column - 1);
      let cost = Math.min(
        (previous[column] ?? 0) + 1,
        (current[column - 1] ?? 0) + 1,
        (previous[column - 1] ?? 0) + (same ? 0 : 1),
      );
      if (
        row > 1 &&
        column > 1 &&
        a.charAt(row - 1) === b.charAt(column - 2) &&
        a.charAt(row - 2) === b.charAt(column - 1)
      ) {
        cost = Math.min(cost, (twoBack[column - 2] ?? 0) + 1);
      }
      current.push(cost);
      best = Math.min(best, cost);
    }
    if (best > limit) return limit + 1;
    twoBack = previous;
    previous = current;
  }
  return previous[b.length] ?? limit + 1;
}

/**
 * Like `findWords`, for a text that was typed with a slip: each word may be
 * wrong by a letter (two from eight letters on) against the beginning of a
 * word of the text, and must start with the same letter. A word that occurs
 * as typed counts as well. Null when one of the words comes close to nothing.
 */
export function findClose(text: string, words: readonly string[]): Range[] | null {
  if (words.length === 0) return null;
  const folded = fold(text);
  const tokens = [...folded.matchAll(WORDS)].map((match) => ({
    start: match.index,
    value: match[0],
  }));
  const ranges: Range[] = [];
  for (const word of words) {
    const exact = folded.indexOf(word);
    if (exact !== -1) {
      ranges.push([exact, exact + word.length]);
      continue;
    }
    const slips = slipsAllowed(word.length);
    let found: Range | null = null;
    let fewest = slips + 1;
    if (slips > 0) {
      for (const token of tokens) {
        if (!token.value.startsWith(word.charAt(0))) continue;
        // The typed word against the beginning of this word, a little shorter
        // or longer. The closest beginning wins, and of two equally close
        // ones the longer: "humerous" marks all of "humerus".
        const longest = Math.min(token.value.length, word.length + slips);
        for (let length = Math.max(1, word.length - slips); length <= longest; length += 1) {
          const count = slipsBetween(word, token.value.slice(0, length), slips);
          if (count <= slips && count <= fewest && (count < fewest || found !== null)) {
            fewest = count;
            found = [token.start, token.start + length];
          }
        }
        if (found) break;
      }
    }
    if (!found) return null;
    ranges.push(found);
  }
  return mergeRanges(ranges);
}
