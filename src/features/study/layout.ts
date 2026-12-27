/**
 * The column of text at the left of a study mode takes 28 % of the window, as
 * in the reference (ADD-79); our own limits keep it readable in a narrow
 * window and keep it from growing with a very wide one. The width is worked
 * out here and not in the style sheet, because the 3D view has to know it
 * before the column is on the screen: the structure is framed in what the
 * column leaves free.
 */
const SHARE = 0.28;
const NARROWEST = 216;
const WIDEST = 320;
/** In a window narrower than a phone held upright the column never takes more than this share. */
const MOST = 0.45;

export function columnWidthFor(windowWidth: number): number {
  const least = Math.min(NARROWEST, windowWidth * MOST);
  return Math.round(Math.min(WIDEST, Math.max(least, windowWidth * SHARE)));
}

/** The width the column has in this window at the moment. */
export function columnWidthNow(): number {
  return columnWidthFor(document.documentElement.clientWidth);
}
