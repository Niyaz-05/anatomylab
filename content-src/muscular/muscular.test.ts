import { describe, expect, it } from 'vitest';
import { createNodeTable } from '../../src/domain/hierarchy/nodeTable';
import { validateHierarchy } from '../../src/domain/hierarchy/validate';
import { contentKeyOf } from '../../src/domain/ids';
import {
  generateMuscleFacts,
  generateMuscular,
  generateSkeletal,
  generateSystems,
} from '../generate';
import { ATTACHMENTS } from './attachments';
import { FACTS } from './facts';

const systems = generateSystems();
const muscular = generateMuscular();
const nodes = [...systems.nodes, ...generateSkeletal().nodes, ...muscular.nodes];
const table = createNodeTable(nodes);
const structures = muscular.nodes.filter((node) => node.meshIds.length > 0);
const slugOf = (id: string): string => id.split('.')[1] ?? '';

describe('generated muscular hierarchy', () => {
  it('passes every structural rule', () => {
    expect(validateHierarchy(nodes)).toEqual([]);
  });

  it('holds 435 muscles and 14 tendons, each in one of seven layers (INT-156)', () => {
    const count = (kind: string): number => structures.filter((node) => node.kind === kind).length;
    expect(count('muscle')).toBe(435);
    expect(count('tendon')).toBe(14);
    const depths = new Set(structures.map((node) => node.layerDepth));
    expect([...depths].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const bar = systems.systemBar.find((entry) => entry.id === 'bar.muscular');
    expect(bar?.layers).toHaveLength(7);
  });

  it('puts the left and the right of a muscle into the same layer', () => {
    for (const node of structures) {
      if (node.side !== 'L') continue;
      const twin = table.require(node.id.replace(/\.left$/, '.right'));
      expect(twin.layerDepth, node.id).toBe(node.layerDepth);
    }
  });

  it('names the bones a muscle is attached to, on its own side', () => {
    expect(table.require('muscle.short-head-of-biceps-brachii.left').relations).toEqual({
      origin: ['bone.scapula.left'],
      insertion: ['bone.radius.left', 'muscle.long-head-of-biceps-brachii.left'],
    });
    for (const node of structures) {
      if (node.side === 'none') continue;
      const other = node.side === 'L' ? '.right' : '.left';
      const ends = [...(node.relations?.origin ?? []), ...(node.relations?.insertion ?? [])];
      expect(
        ends.filter((id) => id.endsWith(other)),
        node.id,
      ).toEqual([]);
    }
  });

  it('has attachments and facts for every muscle, and none for one that does not exist', () => {
    const slugs = [...new Set(structures.map((node) => slugOf(node.id)))].sort();
    expect(Object.keys(ATTACHMENTS).sort()).toEqual(slugs);
    expect(Object.keys(FACTS).sort()).toEqual(slugs);
    const { facts } = generateMuscleFacts();
    for (const node of structures) {
      const fact = facts[contentKeyOf(node)];
      expect(fact?.origin, node.id).toBeTruthy();
      expect(fact?.insertion, node.id).toBeTruthy();
      expect(fact?.action, node.id).toBeTruthy();
      // A tendon or a band has no nerve of its own; a muscle always has one.
      if (node.kind === 'muscle') expect(fact?.innervation, node.id).toBeTruthy();
    }
  });
});
