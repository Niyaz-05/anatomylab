import { describe, expect, it } from 'vitest';
import type { TreeRow } from '@/design-system';
import { isBlankQuery, searchTree } from './treeSearch';

/** The rows that match themselves; the others are only on the way to one. */
const matching = (rows: readonly TreeRow[]): TreeRow[] =>
  rows.filter((row) => row.marks !== undefined);
const ids = (rows: readonly TreeRow[]): string[] => rows.map((row) => row.id);
const marked = (row: TreeRow | undefined): string[] =>
  (row?.marks ?? []).map(([start, end]) => row?.label.slice(start, end) ?? '');

describe('search of the anatomy tree', () => {
  it('shows nothing for an empty text: the plain tree is used then', () => {
    expect(isBlankQuery('')).toBe(true);
    expect(isBlankQuery('  \t')).toBe(true);
    expect(isBlankQuery(' a')).toBe(false);
    expect(searchTree('   ')).toEqual({ rows: [], matches: 0, close: false });
  });

  it('keeps the rows above a match, opened, in the order of the tree', () => {
    const found = searchTree('hyoid bone');
    expect(found.matches).toBe(1);
    expect(found.close).toBe(false);
    expect(ids(found.rows)).toEqual(['system.skeletal', 'group.axial-skeleton', 'bone.hyoid-bone']);
    expect(found.rows.map((row) => row.depth)).toEqual([0, 1, 2]);
    expect(found.rows.map((row) => row.expanded)).toEqual([true, true, false]);
    // Position and size count the rows that are listed, not all the children.
    expect(found.rows[1]).toMatchObject({ posInSet: 1, setSize: 1, hasChildren: true });
    expect(found.rows[0]?.marks).toBeUndefined();
    expect(marked(found.rows[2])).toEqual(['Hyoid', 'Bone']);
  });

  it('finds the muscles named after a bone below the bone itself', () => {
    const hits = ids(matching(searchTree('hyoid').rows));
    expect(hits[0]).toBe('bone.hyoid-bone');
    expect(hits).toContain('muscle.stylohyoid.left');
    expect(hits).toContain('group.infrahyoid-muscles');
  });

  it('finds the text anywhere in a name, whatever its capitals', () => {
    // As in the reference, a facet named after a bone comes before the bone
    // when it stands earlier in the tree (INT-096).
    const found = searchTree('CUBOID');
    expect(found.matches).toBe(20);
    const hits = ids(matching(found.rows));
    expect(hits[0]).toBe('feature.calcaneus.cuboid-articular-surface.left');
    expect(hits.indexOf('group.cuboid-bone.left')).toBeGreaterThan(
      hits.indexOf('feature.navicular-bone.cuboid-articular-facet.left'),
    );
    expect(
      marked(
        found.rows.find((row) => row.id === 'feature.cuboid-bone.calcaneal-articular-facet.left'),
      ),
    ).toEqual(['Cuboid']);
  });

  it('takes several words in any order, and brackets as spaces', () => {
    const found = searchTree('(left) femur');
    expect(found.matches).toBe(6);
    expect(matching(found.rows).every((row) => row.label.includes('(Left)'))).toBe(true);
    expect(marked(found.rows.find((row) => row.id === 'bone.femur.left'))).toEqual([
      'Femur',
      'Left',
    ]);
  });

  it('finds a row by another name and shows that name under it', () => {
    const femur = searchTree('thigh bone').rows.find((row) => row.id === 'bone.femur.left');
    expect(femur).toMatchObject({ label: 'Femur (Left)', note: 'Thigh Bone', marks: [] });
    expect(femur?.noteMarks).toEqual([
      [0, 5],
      [6, 10],
    ]);

    // Some words in the other name, the rest in the name of the row itself.
    const left = searchTree('left thigh bone');
    expect(ids(matching(left.rows))).toEqual([
      'group.bones-of-thigh-and-leg.left',
      'bone.femur.left',
    ]);
    expect(marked(left.rows.find((row) => row.id === 'bone.femur.left'))).toEqual(['Left']);

    const hip = searchTree('pelvi');
    expect(ids(matching(hip.rows))).toEqual([
      'group.hip-bone.left',
      'group.hip-bone.right',
      'group.pelvic-diaphragm',
      'group.arteries-of-pelvis',
      'group.veins-of-pelvis',
    ]);
    expect(matching(hip.rows)[0]?.note).toBe('Pelvic Bone');
  });

  it('finds a row by its Latin name', () => {
    const found = searchTree('caput femoris');
    expect(ids(matching(found.rows))).toEqual([
      'feature.femur.head.left',
      'feature.femur.head.right',
      // "Caput longum musculi bicipitis femoris" has both words as well.
      'muscle.long-head-of-biceps-femoris.left',
      'muscle.short-head-of-biceps-femoris.left',
      'muscle.long-head-of-biceps-femoris.right',
      'muscle.short-head-of-biceps-femoris.right',
    ]);
    expect(matching(found.rows)[0]).toMatchObject({
      label: 'Head of Femur (Left)',
      note: 'Caput femoris',
    });
  });

  it('shows the names a mistyped text comes close to, and says so', () => {
    const found = searchTree('humerous');
    expect(found.close).toBe(true);
    expect(found.matches).toBe(12);
    expect(marked(found.rows.find((row) => row.id === 'bone.humerus.left'))).toEqual(['Humerus']);
    // A text that is right is never treated as a slip.
    expect(searchTree('humerus').close).toBe(false);
  });

  it('has an empty result for a text that is close to nothing', () => {
    expect(searchTree('zzzz')).toEqual({ rows: [], matches: 0, close: false });
  });

  it('lists a system that is still planned, dimmed and marked', () => {
    const found = searchTree('respiratory system');
    expect(found.rows).toHaveLength(1);
    expect(found.rows[0]).toMatchObject({
      id: 'system.respiratory',
      muted: true,
      hint: 'Planned',
      hasChildren: false,
    });
  });

  it('closes a row the user has closed while searching', () => {
    const open = searchTree('femur');
    expect(open.matches).toBe(12);
    const closed = searchTree('femur', new Set(['group.bones-of-lower-limb.left']));
    // The matches are counted all the same; only fewer rows are shown.
    expect(closed.matches).toBe(12);
    expect(closed.rows.length).toBeLessThan(open.rows.length);
    expect(closed.rows.find((row) => row.id === 'group.bones-of-lower-limb.left')).toMatchObject({
      hasChildren: true,
      expanded: false,
    });
    expect(ids(closed.rows)).not.toContain('bone.femur.left');
    expect(ids(closed.rows)).toContain('bone.femur.right');
  });
});
