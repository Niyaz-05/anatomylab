import type { TextKind } from '@/stores/annotations';

/**
 * Formats for the text that is being written (ADD-95). The browser itself
 * changes the text: it knows the selection, joins and splits lines, and keeps
 * its own Undo while one writes. `execCommand` is marked as outdated in the
 * standards, but nothing has replaced it and every browser has it.
 */

const BOX = '[data-writing="true"]';

export const writingBox = (): HTMLElement | null => document.querySelector<HTMLElement>(BOX);

let selected: Range | null = null;

/** Notes what is selected in the text, for a format that is chosen with the keyboard. */
export function noteSelection(): void {
  const box = writingBox();
  const selection = document.getSelection();
  if (!box || !selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (box.contains(range.commonAncestorContainer)) selected = range.cloneRange();
}

function run(command: string, value?: string): void {
  // A browser that drops it one day leaves plain writing, and an app that still runs.
  if (!('execCommand' in document)) return;
  document.execCommand(command, false, value);
}

/** Does something to the selected text, and leaves the writer where they were. */
function onText(change: () => void): void {
  const box = writingBox();
  if (!box) return;
  if (document.activeElement !== box) {
    box.focus({ preventScroll: true });
    if (selected && box.contains(selected.commonAncestorContainer)) {
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(selected);
    }
  }
  change();
  noteSelection();
}

export const MARKS = [
  { command: 'bold', label: 'Bold' },
  { command: 'italic', label: 'Italic' },
  { command: 'underline', label: 'Underlined' },
] as const;

export function setMark(command: (typeof MARKS)[number]['command']): void {
  onText(() => {
    run('styleWithCSS', 'false');
    run(command);
  });
}

export function setColour(colour: string): void {
  onText(() => {
    run('styleWithCSS', 'true');
    run('foreColor', colour);
  });
}

const BLOCK: Readonly<Record<'heading' | 'subheading' | 'plain', string>> = {
  heading: 'h3',
  subheading: 'h4',
  plain: 'p',
};

/** What a line is: a heading, plain text or an entry of a list. */
export function setKind(kind: TextKind): void {
  onText(() => {
    if (kind === 'numbered') run('insertOrderedList');
    else if (kind === 'dotted') run('insertUnorderedList');
    else run('formatBlock', BLOCK[kind]);
  });
}

/** Puts plain text in place of whatever was copied: formats and pictures from elsewhere stay out. */
export function pastePlain(text: string): void {
  run('insertText', text);
}

/** A new line is a paragraph, not a bare element. */
export function writeInParagraphs(): void {
  run('defaultParagraphSeparator', 'p');
}
