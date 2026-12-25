import { describe, expect, it } from 'vitest';
import { sameDisplayStates } from './displayStates';
import type { MeshDisplayState } from './types';

const states = (entries: Record<string, MeshDisplayState>): Map<string, MeshDisplayState> =>
  new Map(Object.entries(entries));

describe('whether two lists of display states draw the same picture', () => {
  it('goes by what is in them, not by which list it is', () => {
    const one = states({ 'bone.tibia.left': 'hidden', 'bone.femur.left': 'faded' });
    expect(sameDisplayStates(one, one)).toBe(true);
    // The same made anew, in another order.
    expect(
      sameDisplayStates(one, states({ 'bone.femur.left': 'faded', 'bone.tibia.left': 'hidden' })),
    ).toBe(true);
    expect(sameDisplayStates(states({}), states({}))).toBe(true);
  });

  it('sees a mesh that changed, came or went', () => {
    const one = states({ 'bone.tibia.left': 'hidden' });
    expect(sameDisplayStates(one, states({ 'bone.tibia.left': 'faded' }))).toBe(false);
    expect(sameDisplayStates(one, states({}))).toBe(false);
    expect(sameDisplayStates(states({}), one)).toBe(false);
    expect(
      sameDisplayStates(one, states({ 'bone.tibia.left': 'hidden', 'bone.femur.left': 'faded' })),
    ).toBe(false);
    // As many entries, but for another mesh.
    expect(sameDisplayStates(one, states({ 'bone.femur.left': 'hidden' }))).toBe(false);
  });

  it('takes a mesh that is not listed as shown plain', () => {
    expect(sameDisplayStates(states({ 'bone.tibia.left': 'visible' }), states({}))).toBe(true);
    expect(sameDisplayStates(states({}), states({ 'bone.tibia.left': 'visible' }))).toBe(true);
  });
});
