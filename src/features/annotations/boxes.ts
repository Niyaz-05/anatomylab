import { actions } from '@/stores/actions';
import { type BoxPlace, newId, useAnnotationsStore } from '@/stores/annotations';
import { isEmptyText } from './richText';

/** The size of a new text box and of a new pad (they are alike, ADD-96), in CSS pixels. */
const SIZE = { width: 260, height: 170 };
export const LEAST_SIZE = { width: 140, height: 80 };
/** Beside the body and clear of the buttons under the banner. */
const FIRST = { x: 70, y: 110 };
const STEP = 28;

/** A new one stands a little beside the last one, whichever kind that was (ADD-96). */
function nextPlace(): BoxPlace {
  const { textBoxes, sketches } = useAnnotationsStore.getState();
  const count = (textBoxes.length + sketches.length) % 6;
  return { x: FIRST.x + count * STEP, y: FIRST.y + count * STEP, ...SIZE };
}

/**
 * Puts an empty text box on the view and returns its name. An empty one that
 * is there already is taken instead of a second one: our design (not observed).
 */
export function addTextBox(): string {
  const { textBoxes } = useAnnotationsStore.getState();
  const empty = textBoxes.find((box) => isEmptyText(box.blocks));
  if (empty) return empty.id;
  const id = newId('text');
  actions.annotate('Add a text box', {
    textBoxes: [...textBoxes, { id, place: nextPlace(), blocks: [] }],
  });
  return id;
}

/** The same for a pad to draw on. */
export function addSketch(): string {
  const { sketches } = useAnnotationsStore.getState();
  const empty = sketches.find((sketch) => sketch.strokes.length === 0);
  if (empty) return empty.id;
  const id = newId('sketch');
  actions.annotate('Add a sketch', {
    sketches: [...sketches, { id, place: nextPlace(), strokes: [] }],
  });
  return id;
}

/** Keeps a box inside the free part of the view; a window can be smaller than the one it was placed in. */
export function shownPlace(
  place: BoxPlace,
  view: { readonly free: number; readonly height: number; readonly middle: number },
): { left: number; top: number; width: number; height: number } {
  const width = Math.min(place.width, Math.max(LEAST_SIZE.width, view.free - 16));
  const height = Math.min(place.height, Math.max(LEAST_SIZE.height, view.height - 72));
  return {
    left: Math.max(8, Math.min(view.free - width - 8, view.middle + place.x)),
    top: Math.max(8, Math.min(view.height - height - 8, place.y)),
    width,
    height,
  };
}
