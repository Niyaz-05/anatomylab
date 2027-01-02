import { describe, expect, it } from 'vitest';
import { buildTreeRows } from './treeRows';

describe('anatomy tree rows', () => {
  it('lists the eleven systems when nothing is expanded', () => {
    const rows = buildTreeRows({});
    expect(rows.map((row) => row.label)).toEqual([
      'Skeletal System',
      'Connective Tissue',
      'Muscular System',
      'Cardiovascular System',
      'Lymphoid System',
      'Nervous System',
      'Respiratory System',
      'Digestive System',
      'Endocrine Glands',
      'Urogenital System',
      'Integumentary System',
    ]);
    expect(rows[0]).toMatchObject({
      depth: 0,
      hasChildren: true,
      expanded: false,
      muted: false,
      posInSet: 1,
      setSize: 11,
    });
    // Systems without structures are listed, dimmed and marked.
    expect(rows[2]).toMatchObject({ hasChildren: true, muted: false, hint: undefined });
    expect(rows[3]).toMatchObject({ hasChildren: true, muted: false, hint: undefined });
    expect(rows[5]).toMatchObject({ hasChildren: true, muted: false, hint: undefined });
    expect(rows[6]).toMatchObject({ hasChildren: false, muted: true, hint: 'Planned' });
  });

  it('shows a bone as a group with the bone and its articular surfaces inside', () => {
    const open = (...ids: string[]): Record<string, true> =>
      Object.fromEntries(ids.map((id) => [id, true] as const));
    const rows = buildTreeRows(
      open(
        'system.skeletal',
        'group.appendicular-skeleton',
        'group.bones-of-lower-limb.left',
        'group.bones-of-free-part-of-lower-limb.left',
        'group.bones-of-thigh-and-leg.left',
        'group.patella.left',
      ),
    );
    const index = rows.findIndex((row) => row.id === 'group.patella.left');
    expect(index).toBeGreaterThan(0);
    const group = rows[index];
    expect(group).toMatchObject({ label: 'Patella (Left)', expanded: true });
    expect(
      rows.slice(index + 1, index + 3).map((row) => [row.id, row.depth - (group?.depth ?? 0)]),
    ).toEqual([
      ['bone.patella.left', 1],
      ['feature.patella.articular-surface.left', 1],
    ]);
    // Parts, surfaces and landmarks are listed in tabs, never as tree rows.
    expect(rows.some((row) => /^(part|surface|landmark)\./.test(row.id))).toBe(false);
  });

  it('ignores an expanded mark on a row that has no children', () => {
    const rows = buildTreeRows({ 'system.respiratory': true });
    expect(rows.find((row) => row.id === 'system.respiratory')?.expanded).toBe(false);
    expect(rows).toHaveLength(11);
  });
});
