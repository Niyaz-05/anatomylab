import { describe, expect, it } from 'vitest';
import { createNodeTable } from '../../src/domain/hierarchy/nodeTable';
import { validateHierarchy } from '../../src/domain/hierarchy/validate';
import { generateNervous, generateSkeletal, generateSystems } from '../generate';
import { NERVE_SHAPES } from './nerves';

const systems = generateSystems();
const nervous = generateNervous();
const nodes = [...systems.nodes, ...generateSkeletal().nodes, ...nervous.nodes];
const table = createNodeTable(nodes);
const structures = nervous.nodes.filter((node) => node.meshIds.length > 0);

describe('generated hierarchy of the nervous system', () => {
  it('passes every structural rule', () => {
    expect(validateHierarchy(nodes)).toEqual([]);
  });

  it('holds the brain, the spinal cord and the nerves', () => {
    const count = (kind: string): number => structures.filter((node) => node.kind === kind).length;
    expect(count('organ')).toBe(92);
    expect(count('nerve')).toBe(34);
    expect(structures).toHaveLength(126);
  });

  it('begins with the rows that were seen in the tree (INT-134)', () => {
    expect(table.children('system.nervous').map((node) => node.name)).toEqual([
      'Central Nervous System',
      'Peripheral Nervous System',
    ]);
    expect(table.children('group.central-nervous-system')[0]?.name).toBe('Brain');
  });

  it('says what every part of the brain is made of, and nothing of the kind for a nerve', () => {
    for (const node of structures) {
      if (node.kind === 'organ') expect(node.stuff, node.id).toBeDefined();
      else expect(node.stuff, node.id).toBeUndefined();
    }
  });

  it('has five layers on one button, the brain and the spinal cord in the first', () => {
    const bar = systems.systemBar.find((entry) => entry.id === 'bar.nervous');
    expect(bar?.layers).toHaveLength(5);
    expect([...new Set(structures.map((node) => node.layerDepth))].sort()).toEqual([0, 1, 2, 3, 4]);
    for (const node of structures) {
      if (node.kind === 'organ') expect(node.layerDepth, node.id).toBe(0);
      else expect(node.layerDepth, node.id).toBeGreaterThan(0);
    }
  });

  it('has the same structures on the left and on the right', () => {
    for (const node of structures) {
      if (node.side === 'none') continue;
      const other = node.side === 'L' ? '.right' : '.left';
      const twin = table.get(node.id.replace(/\.(left|right)$/, other));
      expect(twin?.layerDepth, node.id).toBe(node.layerDepth);
    }
  });

  it('takes every shape from one place only', () => {
    const from = [...NERVE_SHAPES.values()];
    expect(new Set(from).size).toBe(from.length);
  });
});
