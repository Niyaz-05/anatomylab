import { describe, expect, it } from 'vitest';
import { splitByRanges } from './textRanges';

describe('splitByRanges', () => {
  it('cuts a text into marked pieces and the pieces between them', () => {
    expect(splitByRanges('Head of Femur', [[8, 13]])).toEqual([
      { text: 'Head of ', marked: false },
      { text: 'Femur', marked: true },
    ]);
    expect(
      splitByRanges('Femur (Left)', [
        [0, 5],
        [7, 11],
      ]),
    ).toEqual([
      { text: 'Femur', marked: true },
      { text: ' (', marked: false },
      { text: 'Left', marked: true },
      { text: ')', marked: false },
    ]);
  });

  it('returns the text in one piece when nothing is marked', () => {
    expect(splitByRanges('Sternum', [])).toEqual([{ text: 'Sternum', marked: false }]);
    expect(splitByRanges('', [[0, 3]])).toEqual([]);
  });

  it('accepts ranges in any order, overlapping, touching and beyond the text', () => {
    expect(
      splitByRanges('abcdefgh', [
        [5, 7],
        [0, 2],
        [1, 3],
        [3, 4],
        [7, 99],
        [4, 4],
      ]),
    ).toEqual([
      { text: 'abcd', marked: true },
      { text: 'e', marked: false },
      { text: 'fgh', marked: true },
    ]);
  });

  it('puts the pieces together to the text again', () => {
    const text = 'Cuboid Articular Surface of Calcaneus (Left)';
    const pieces = splitByRanges(text, [
      [0, 6],
      [28, 37],
    ]);
    expect(pieces.map((piece) => piece.text).join('')).toBe(text);
    expect(pieces.filter((piece) => piece.marked).map((piece) => piece.text)).toEqual([
      'Cuboid',
      'Calcaneus',
    ]);
  });
});
