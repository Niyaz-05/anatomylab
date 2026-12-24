import { describe, expect, it } from 'vitest';
import {
  findClose,
  findWords,
  fold,
  mergeRanges,
  slipsAllowed,
  slipsBetween,
  wordsOf,
} from './textMatch';

/** The pieces of a text that were found, as text. */
const found = (text: string, ranges: readonly (readonly [number, number])[] | null): string[] =>
  (ranges ?? []).map(([start, end]) => text.slice(start, end));

describe('folding a text for comparison', () => {
  it('ignores capitals and accents and keeps every character in its place', () => {
    expect(fold('Femur (Left)')).toBe('femur (left)');
    expect(fold('Processus coracoïdeus')).toBe('processus coracoideus');
    for (const text of ['Os fémoris', 'İstanbul', 'Straße', 'A & B', '']) {
      expect(fold(text)).toHaveLength(text.length);
    }
  });

  it('cuts a typed text into words at spaces, brackets and commas', () => {
    expect(wordsOf('  Femur (Left) ')).toEqual(['femur', 'left']);
    expect(wordsOf('thigh & leg')).toEqual(['thigh', '&', 'leg']);
    expect(wordsOf('renal pelvis (anterior part; left)')).toEqual([
      'renal',
      'pelvis',
      'anterior',
      'part',
      'left',
    ]);
    expect(wordsOf('   ')).toEqual([]);
  });
});

describe('finding typed words in a name', () => {
  it('finds a word anywhere in the name, also inside a word (INT-059)', () => {
    const name = 'Stylohyoid Ligament (Left)';
    expect(found(name, findWords(name, wordsOf('hyoid')))).toEqual(['hyoid']);
    expect(found('Hyoid Bone', findWords('Hyoid Bone', wordsOf('HYOID')))).toEqual(['Hyoid']);
  });

  it('wants every word, in any order', () => {
    const name = 'Femur (Left)';
    expect(found(name, findWords(name, wordsOf('left femur')))).toEqual(['Femur', 'Left']);
    expect(findWords(name, wordsOf('right femur'))).toBeNull();
    expect(found('Hip Bone (Left)', findWords('Hip Bone (Left)', wordsOf('hip bone')))).toEqual([
      'Hip',
      'Bone',
    ]);
  });

  it('marks every place a word occurs, and joins what overlaps', () => {
    const name = 'Head of Femur, Femoral Head';
    expect(found(name, findWords(name, wordsOf('head')))).toEqual(['Head', 'Head']);
    expect(found('Scaphoid', findWords('Scaphoid', wordsOf('scap caph')))).toEqual(['Scaph']);
  });

  it('finds nothing for a text that is not there, and nothing for no text (INT-122)', () => {
    expect(findWords('Femur (Left)', wordsOf('femurfemur'))).toBeNull();
    expect(findWords('Femur (Left)', [])).toBeNull();
  });

  it('puts ranges in order and joins those that touch', () => {
    expect(
      mergeRanges([
        [5, 8],
        [0, 2],
        [2, 4],
        [6, 7],
      ]),
    ).toEqual([
      [0, 4],
      [5, 8],
    ]);
  });
});

describe('a text typed with a slip', () => {
  it('counts a wrong, a missing and an extra letter and two swapped ones as one slip each', () => {
    expect(slipsBetween('femer', 'femur', 2)).toBe(1);
    expect(slipsBetween('scapla', 'scapula', 2)).toBe(1);
    expect(slipsBetween('humerous', 'humerus', 2)).toBe(1);
    expect(slipsBetween('feumr', 'femur', 2)).toBe(1);
    expect(slipsBetween('femur', 'femur', 2)).toBe(0);
    expect(slipsBetween('clavical', 'clavicle', 2)).toBe(2);
    // It stops counting above the limit.
    expect(slipsBetween('femur', 'tibia', 1)).toBe(2);
    expect(slipsBetween('rib', 'vertebra', 2)).toBe(3);
  });

  it('allows no slip in a short word, one in a word of four letters, two from eight on', () => {
    expect([3, 4, 7, 8, 12].map(slipsAllowed)).toEqual([0, 1, 1, 2, 2]);
  });

  it('comes close to the beginning of a word of the name', () => {
    expect(found('Femur (Left)', findClose('Femur (Left)', wordsOf('femer')))).toEqual(['Femur']);
    expect(found('Scapula (Left)', findClose('Scapula (Left)', wordsOf('scapla left')))).toEqual([
      'Scapula',
      'Left',
    ]);
    // The whole word is marked, not the shortest beginning that would do.
    expect(found('Humerus (Left)', findClose('Humerus (Left)', wordsOf('humerous')))).toEqual([
      'Humerus',
    ]);
    // A word that is only begun, with a slip in it.
    expect(
      found('Distal Phalanges of Hand', findClose('Distal Phalanges of Hand', wordsOf('phalanx'))),
    ).toEqual(['Phalang']);
  });

  it('does not stretch to a different word', () => {
    expect(findClose('Tibia (Left)', wordsOf('femer'))).toBeNull();
    // Short words must be right, and the first letter always.
    expect(findClose('Rib (Left)', wordsOf('rob'))).toBeNull();
    expect(findClose('Femur (Left)', wordsOf('lemur'))).toBeNull();
    expect(findClose('Femur (Left)', wordsOf('femurfemur'))).toBeNull();
    expect(findClose('Femur (Left)', [])).toBeNull();
  });
});
