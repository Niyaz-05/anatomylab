/**
 * How far from a structure a click may land and still select it, in CSS
 * pixels, by what made the click. Our design, asked for by DR-22 so that thin
 * bones can be hit in a view of the whole body: the reference showed no
 * tolerance that could be noticed with a mouse (ADD-29), so a mouse gets no
 * more than its own unsteadiness; a finger covers more than it points at.
 */
export const PICK_REACH_PX: Readonly<Record<string, number>> = { mouse: 3, pen: 4, touch: 10 };

/**
 * An arrow key turns the view by this much (radians: 2 degrees). Our own
 * step: the reference turns with the arrow keys too, by a much smaller amount
 * for each press, which could not be measured (ADD-31).
 */
export const KEY_TURN = (2 * Math.PI) / 180;

/** Arrow keys act like a drag in their direction: steps to the right, and down. */
export const KEY_TURNS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * A framed structure is put beside the middle of the view (see framing.ts),
 * but never further from it than this share of the width. Our design, for
 * narrow screens, where the whole shift would push it out of the picture. It
 * takes effect below a view about 710 pixels wide; the reference was only
 * looked at in wider windows, where the shift is always the same (ADD-42).
 */
export const MAX_FRAME_SHIFT = 0.16;
