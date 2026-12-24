import styles from './Marked.module.css';
import { splitByRanges, type TextRange } from './textRanges';

export interface MarkedProps {
  text: string;
  /** The pieces to print in bold, e.g. what a search found. */
  ranges?: readonly TextRange[] | undefined;
}

/**
 * A text with some of its pieces in bold. The pieces are keywords, not
 * emphasis, so a screen reader reads the text as it would read it plain.
 */
export function Marked({ text, ranges }: MarkedProps) {
  if (!ranges || ranges.length === 0) return text;
  let offset = 0;
  return splitByRanges(text, ranges).map((piece) => {
    const key = offset;
    offset += piece.text.length;
    return piece.marked ? (
      <b key={key} className={styles.mark}>
        {piece.text}
      </b>
    ) : (
      piece.text
    );
  });
}
