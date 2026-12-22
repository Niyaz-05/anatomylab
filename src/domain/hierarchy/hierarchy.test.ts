import { describe, expect, it } from 'vitest';
import { contentKeyOf, sideOfId, stripSide, stripSideLabel, twinIdOf } from '../ids';
import { loadAnatomy } from './load';
import { createNodeTable } from './nodeTable';
import { type AnatomyNode, anatomyNodeSchema } from './schema';
import { validateHierarchy } from './validate';

function node(
  partial: Partial<AnatomyNode> & Pick<AnatomyNode, 'id' | 'kind' | 'name'>,
): AnatomyNode {
  return {
    parentId: null,
    side: 'none',
    synonyms: [],
    ontologyIds: {},
    systemId: 'system.test',
    layerDepth: 0,
    meshIds: [],
    ...partial,
  };
}

const system = node({ id: 'system.test', kind: 'system', name: 'Test System' });
const groupNode = node({
  id: 'group.arm.left',
  kind: 'group',
  name: 'Arm (Left)',
  side: 'L',
  parentId: 'system.test',
});
const groupTwin = node({
  id: 'group.arm.right',
  kind: 'group',
  name: 'Arm (Right)',
  side: 'R',
  parentId: 'system.test',
});
const boneNode = node({
  id: 'bone.humerus.left',
  kind: 'bone',
  name: 'Humerus (Left)',
  side: 'L',
  parentId: 'group.arm.left',
  meshIds: ['bone.humerus.left'],
});
const boneTwin = node({
  id: 'bone.humerus.right',
  kind: 'bone',
  name: 'Humerus (Right)',
  side: 'R',
  parentId: 'group.arm.right',
  meshIds: ['bone.humerus.right'],
});
const valid = [system, groupNode, groupTwin, boneNode, boneTwin];
const codes = (nodes: AnatomyNode[]): string[] =>
  validateHierarchy(nodes).map((issue) => issue.code);

describe('id helpers', () => {
  it('reads and removes the side', () => {
    expect(sideOfId('bone.femur.left')).toBe('L');
    expect(sideOfId('bone.sternum')).toBe('none');
    expect(stripSide('feature.femur.head.right')).toBe('feature.femur.head');
    expect(twinIdOf('bone.femur.left')).toBe('bone.femur.right');
    expect(twinIdOf('bone.sternum')).toBeUndefined();
    expect(stripSideLabel('Femur (Left)')).toBe('Femur');
  });

  it('shares content between twins unless a node overrides it', () => {
    expect(contentKeyOf({ id: 'bone.femur.left' })).toBe('bone.femur');
    expect(contentKeyOf({ id: 'bone.femur.left', contentRef: 'bone.long-bone' })).toBe(
      'bone.long-bone',
    );
  });
});

describe('node schema', () => {
  it('accepts a well-formed node and rejects unknown fields and bad IDs', () => {
    expect(anatomyNodeSchema.safeParse(boneNode).success).toBe(true);
    expect(anatomyNodeSchema.safeParse({ ...boneNode, colour: 'red' }).success).toBe(false);
    expect(anatomyNodeSchema.safeParse({ ...boneNode, id: 'Bone.Humerus' }).success).toBe(false);
    expect(anatomyNodeSchema.safeParse({ ...boneNode, id: 'muscle.biceps' }).success).toBe(false);
  });
});

describe('validateHierarchy', () => {
  it('accepts a consistent hierarchy', () => {
    expect(validateHierarchy(valid)).toEqual([]);
  });

  it('reports duplicate IDs and missing parents', () => {
    expect(codes([...valid, boneNode])).toContain('duplicate-id');
    expect(codes([system, { ...boneNode, parentId: 'group.missing' }])).toContain('missing-parent');
  });

  it('reports IDs that disagree with kind or side', () => {
    expect(
      codes([system, { ...groupNode, kind: 'bone', meshIds: ['group.arm.left'] }, groupTwin]),
    ).toContain('kind-prefix');
    expect(codes([system, { ...groupNode, side: 'R' }, groupTwin])).toContain('side-suffix');
    expect(codes([system, { ...groupNode, name: 'Arm' }, groupTwin])).toContain('side-label');
  });

  it('reports a sided node without a twin', () => {
    expect(codes([system, groupNode])).toContain('missing-twin');
  });

  it('reports mesh rule violations', () => {
    expect(codes([system, groupNode, groupTwin, { ...boneNode, meshIds: [] }, boneTwin])).toContain(
      'mesh-rule',
    );
    expect(codes([system, { ...groupNode, meshIds: ['x'] }, groupTwin])).toContain('mesh-rule');
    expect(
      codes([
        system,
        groupNode,
        groupTwin,
        boneNode,
        { ...boneTwin, meshIds: ['bone.humerus.right', 'bone.humerus.left'] },
      ]),
    ).toContain('duplicate-mesh');
  });

  it('reports wrong system IDs, cycles and dangling relations', () => {
    expect(codes([system, { ...groupNode, systemId: 'system.other' }, groupTwin])).toContain(
      'system-id',
    );
    const a = node({ id: 'group.a', kind: 'group', name: 'A', parentId: 'group.b' });
    const b = node({ id: 'group.b', kind: 'group', name: 'B', parentId: 'group.a' });
    expect(codes([system, a, b])).toContain('cycle');
    expect(
      codes([
        system,
        groupNode,
        groupTwin,
        { ...boneNode, relations: { articulatesWith: ['bone.nowhere'] } },
        boneTwin,
      ]),
    ).toContain('missing-relation');
  });
});

describe('node table', () => {
  const table = createNodeTable(valid);

  it('answers parent, children and path queries', () => {
    expect(table.size).toBe(5);
    expect(table.roots.map((root) => root.id)).toEqual(['system.test']);
    expect(table.children('system.test').map((child) => child.id)).toEqual([
      'group.arm.left',
      'group.arm.right',
    ]);
    expect(table.parent('bone.humerus.left')?.id).toBe('group.arm.left');
    expect(table.path('bone.humerus.left').map((item) => item.id)).toEqual([
      'system.test',
      'group.arm.left',
      'bone.humerus.left',
    ]);
    expect(table.get('bone.unknown')).toBeUndefined();
    expect(() => table.require('bone.unknown')).toThrow(/Unknown anatomy node/);
  });

  it('collects the meshes of a group and finds the node of a mesh', () => {
    expect(table.meshIds('system.test')).toEqual(['bone.humerus.left', 'bone.humerus.right']);
    expect(table.meshIds('group.arm.left')).toEqual(['bone.humerus.left']);
    expect(table.nodeForMesh('bone.humerus.right')?.name).toBe('Humerus (Right)');
    expect(table.twin('bone.humerus.left')?.id).toBe('bone.humerus.right');
  });
});

describe('loadAnatomy', () => {
  const file = (nodes: AnatomyNode[]): unknown => ({
    schemaVersion: 1,
    generatedBy: 'test',
    nodes,
  });

  it('merges the system file with the per-system files', () => {
    const anatomy = loadAnatomy(
      { schemaVersion: 1, generatedBy: 'test', nodes: [system], systemBar: [] },
      [file([groupNode, groupTwin, boneNode, boneTwin])],
    );
    expect(anatomy.table.size).toBe(5);
  });

  it('explains what is wrong with a bad file', () => {
    expect(() => loadAnatomy({ nodes: [] }, [])).toThrow(/systems\.json is invalid/);
    expect(() =>
      loadAnatomy({ schemaVersion: 1, generatedBy: 'test', nodes: [system], systemBar: [] }, [
        file([groupNode]),
      ]),
    ).toThrow(/missing-twin/);
  });
});
