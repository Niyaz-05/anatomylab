import type { TextBlock, TextKind, TextRun } from '@/stores/annotations';
import { INK_COLOURS } from '@/stores/tools';

/**
 * The text of a text box (F-38, D-76). The browser lets the user write in an
 * element of the page; what is kept is not that element but plain lines with
 * their marks. So nothing that was pasted in from elsewhere (a script, a
 * picture from another server) is ever kept or shown again.
 */

const KIND_BY_TAG: Readonly<Record<string, TextKind>> = {
  H3: 'heading',
  H4: 'subheading',
};
const TAG_BY_KIND: Readonly<Record<TextKind, string>> = {
  heading: 'h3',
  subheading: 'h4',
  plain: 'p',
  numbered: 'li',
  dotted: 'li',
};
/** Elements that begin a line of their own. */
const LINES = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE']);

type Marks = Omit<TextRun, 'text'>;

/** A colour as the style sheet gives it ("rgb(…)" or "#…"), if it is one the tool offers. */
export function offeredColour(value: string): string | undefined {
  const text = value.trim().toLowerCase();
  if (text === '') return undefined;
  const parts = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(text);
  const hex = parts
    ? `#${parts
        .slice(1, 4)
        .map((part) => Number(part).toString(16).padStart(2, '0'))
        .join('')}`
    : text;
  return INK_COLOURS.find((colour) => colour.value === hex)?.value;
}

function marksOf(element: HTMLElement, before: Marks): Marks {
  const { fontWeight, fontStyle, textDecorationLine, textDecoration, color } = element.style;
  const tag = element.tagName;
  const weight = Number(fontWeight);
  const bold =
    tag === 'B' || tag === 'STRONG' || fontWeight === 'bold' || weight >= 600
      ? true
      : fontWeight === 'normal' || (weight > 0 && weight < 600)
        ? undefined
        : before.bold;
  const italic =
    tag === 'I' || tag === 'EM' || fontStyle === 'italic'
      ? true
      : fontStyle === 'normal'
        ? undefined
        : before.italic;
  const underline =
    tag === 'U' || `${textDecorationLine} ${textDecoration}`.includes('underline')
      ? true
      : before.underline;
  const colour = offeredColour(color || (element.getAttribute('color') ?? '')) ?? before.colour;
  return {
    ...(bold ? { bold } : {}),
    ...(italic ? { italic } : {}),
    ...(underline ? { underline } : {}),
    ...(colour ? { colour } : {}),
  };
}

const sameMarks = (a: TextRun, b: Marks): boolean =>
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.underline === b.underline &&
  a.colour === b.colour;

/** Reads what stands in the element that is written in. */
export function readBlocks(root: HTMLElement): TextBlock[] {
  const blocks: { kind: TextKind; runs: TextRun[] }[] = [];
  let line: { kind: TextKind; runs: TextRun[] } | null = null;
  const write = (text: string, marks: Marks, kind: TextKind): void => {
    // Spaces that cannot be broken are put in by the browser while one writes.
    const plain = text.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
    if (plain === '') return;
    if (!line) {
      line = { kind, runs: [] };
      blocks.push(line);
    }
    const last = line.runs.at(-1);
    if (last && sameMarks(last, marks)) {
      line.runs[line.runs.length - 1] = { ...last, text: last.text + plain };
    } else {
      line.runs.push({ text: plain, ...marks });
    }
  };
  const walk = (node: Node, marks: Marks, kind: TextKind): void => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        write(child.textContent ?? '', marks, kind);
        continue;
      }
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.tagName;
      if (tag === 'BR') {
        // The end of a line. In an element that is a line of its own the last one is only a filler.
        if (line === null && child.parentElement === root) blocks.push({ kind, runs: [] });
        line = null;
      } else if (tag === 'UL' || tag === 'OL') {
        line = null;
        walk(child, marks, tag === 'OL' ? 'numbered' : 'dotted');
        line = null;
      } else if (LINES.has(tag)) {
        line = null;
        const count = blocks.length;
        const inner =
          tag === 'LI' ? kind : (KIND_BY_TAG[tag] ?? (kind === 'plain' ? 'plain' : kind));
        walk(child, marksOf(child, marks), inner);
        // An empty line is a line too.
        if (blocks.length === count) blocks.push({ kind: inner, runs: [] });
        line = null;
      } else if (tag !== 'SCRIPT' && tag !== 'STYLE') {
        walk(child, marksOf(child, marks), kind);
      }
    }
  };
  walk(root, {}, 'plain');
  // Empty lines at the end are where the writer stopped, not text.
  while (blocks.at(-1)?.runs.length === 0) blocks.pop();
  return blocks;
}

export const isEmptyText = (blocks: readonly TextBlock[]): boolean =>
  blocks.every((block) => block.runs.every((run) => run.text.trim() === ''));

/** Puts a text into an element, line by line, with nothing but the marks the tool knows. */
export function writeBlocks(root: HTMLElement, blocks: readonly TextBlock[]): void {
  const page = root.ownerDocument;
  root.replaceChildren();
  let list = null as HTMLElement | null;
  for (const block of blocks) {
    const line = page.createElement(TAG_BY_KIND[block.kind]);
    if (block.runs.length === 0) line.append(page.createElement('br'));
    for (const run of block.runs) {
      let piece: Node = page.createTextNode(run.text);
      const wrap = (tag: string): void => {
        const outer = page.createElement(tag);
        outer.append(piece);
        piece = outer;
      };
      if (run.underline) wrap('u');
      if (run.italic) wrap('i');
      if (run.bold) wrap('b');
      if (run.colour) {
        const outer = page.createElement('span');
        outer.style.color = run.colour;
        outer.append(piece);
        piece = outer;
      }
      line.append(piece);
    }
    if (block.kind === 'numbered' || block.kind === 'dotted') {
      const tag = block.kind === 'numbered' ? 'OL' : 'UL';
      if (list?.tagName !== tag) {
        list = page.createElement(tag);
        root.append(list);
      }
      list.append(line);
    } else {
      list = null;
      root.append(line);
    }
  }
}

/** A text in one line, for the name of a box that is read out. */
export function plainText(blocks: readonly TextBlock[]): string {
  return blocks
    .map((block) => block.runs.map((run) => run.text).join(''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
