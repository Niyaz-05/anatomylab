import type { MeshDisplayState } from './types';

const stateIn = (states: ReadonlyMap<string, MeshDisplayState>, meshId: string): MeshDisplayState =>
  states.get(meshId) ?? 'visible';

/**
 * True when two lists of display states draw the same picture. A mesh that is
 * not listed is shown plain.
 *
 * The view asks this before it fades from one picture to the next (ADD-74): a
 * list that was only made anew, with nothing different in it, is no change of
 * what is shown and must not be faded.
 */
export function sameDisplayStates(
  a: ReadonlyMap<string, MeshDisplayState>,
  b: ReadonlyMap<string, MeshDisplayState>,
): boolean {
  if (a === b) return true;
  for (const [meshId, state] of a) if (stateIn(b, meshId) !== state) return false;
  for (const [meshId, state] of b) if (stateIn(a, meshId) !== state) return false;
  return true;
}
