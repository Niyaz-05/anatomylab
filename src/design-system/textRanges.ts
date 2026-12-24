/** A piece of a text: from `start` up to, not including, `end`. */
export type TextRange = readonly [start: number, end: number];

/** A text cut into the pieces that are marked and the pieces between them, in order. */
export interface TextPiece {
  readonly text: string;
  readonly marked: boolean;
}

/**
 * Cuts a text at the given ranges. The ranges may come in any order, may
 * overlap and may reach beyond the text; what they cover together is marked.
 */
export function splitByRanges(text: string, ranges: readonly TextRange[]): TextPiece[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: TextPiece[] = [];
  let at = 0;
  for (const [start, end] of sorted) {
    const from = Math.max(start, at);
    const to = Math.min(end, text.length);
    if (to <= from) continue;
    if (from > at) out.push({ text: text.slice(at, from), marked: false });
    const last = out.at(-1);
    // Two ranges that touch give one piece.
    if (last?.marked)
      out[out.length - 1] = { text: last.text + text.slice(from, to), marked: true };
    else out.push({ text: text.slice(from, to), marked: true });
    at = to;
  }
  if (at < text.length) out.push({ text: text.slice(at), marked: false });
  return out;
}
