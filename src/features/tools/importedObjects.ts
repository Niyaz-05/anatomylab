import { create } from 'zustand';
import type { ImportedModel } from '@/stores/annotations';
import type { GuestObject } from '@/viewer';

/**
 * The shapes of the files the user has brought in (D-77), by the name of the
 * entry that shows them. They are kept while the page is open, also when the
 * entry is removed: Undo can bring it back. Nothing of a file is saved or sent.
 */
export const useImportedObjects = create<Readonly<Record<string, GuestObject['object']>>>()(
  () => ({}),
);

/** Beside the body, first at its left hand (the right of the front view), then on the other side. */
const FIRST = 0.62;
const NEXT = 0.45;
/** The middle of the object: about as high as the chest, where it is in view at once. */
const HEIGHT = 0.85;

export function guestsOf(
  imports: readonly ImportedModel[],
  objects: Readonly<Record<string, GuestObject['object']>>,
): GuestObject[] {
  return imports.flatMap(({ id, scale, turn }, i) => {
    const object = objects[id];
    if (!object) return [];
    const away = FIRST + Math.floor(i / 2) * NEXT;
    return [{ id, object, scale, turn, position: [i % 2 === 0 ? away : -away, HEIGHT, 0] }];
  });
}
