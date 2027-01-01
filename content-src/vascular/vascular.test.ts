import { describe, expect, it } from 'vitest';
import { createNodeTable } from '../../src/domain/hierarchy/nodeTable';
import { validateHierarchy } from '../../src/domain/hierarchy/validate';
import {
  generateCardiovascular,
  generateMuscleFacts,
  generateMuscleSupply,
  generateSkeletal,
  generateSystems,
} from '../generate';
import { VESSEL_PARTS } from './vessels';

const systems = generateSystems();
const vascular = generateCardiovascular();
const nodes = [...systems.nodes, ...generateSkeletal().nodes, ...vascular.nodes];
const table = createNodeTable(nodes);
const structures = vascular.nodes.filter((node) => node.meshIds.length > 0);

describe('generated cardiovascular hierarchy', () => {
  it('passes every structural rule', () => {
    expect(validateHierarchy(nodes)).toEqual([]);
  });

  it('holds the heart, the arteries and the veins', () => {
    const count = (kind: string): number => structures.filter((node) => node.kind === kind).length;
    expect(count('organ')).toBe(9);
    expect(count('artery')).toBe(327);
    expect(count('vein')).toBe(186);
  });

  it('gives every structure one of two buttons, with five layers each (INT-051)', () => {
    for (const node of structures) {
      expect(node.barId, node.id).toBe(node.kind === 'vein' ? 'bar.venous' : 'bar.arterial');
    }
    for (const barId of ['bar.arterial', 'bar.venous']) {
      const bar = systems.systemBar.find((entry) => entry.id === barId);
      expect(bar?.layers).toHaveLength(5);
      const depths = new Set(
        structures.filter((node) => node.barId === barId).map((node) => node.layerDepth),
      );
      expect([...depths].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('has the same vessels on the left and on the right, in the same layer', () => {
    const alone: string[] = [];
    for (const node of structures) {
      if (node.side === 'none') continue;
      const twin = table.get(
        node.side === 'L'
          ? node.id.replace(/\.left$/, '.right')
          : node.id.replace(/\.right$/, '.left'),
      );
      if (!twin) alone.push(node.id);
      else expect(twin.layerDepth, node.id).toBe(node.layerDepth);
    }
    expect(alone).toEqual([]);
  });

  it('says of every structure what it is made from', () => {
    for (const node of structures) {
      const key = node.id.replace(/\.(left|right)$/, '');
      expect(VESSEL_PARTS.get(key)?.length ?? 0, node.id).toBeGreaterThan(0);
    }
  });
});

describe('the arteries of the muscles (F-53)', () => {
  const supply = generateMuscleSupply();

  it('has arteries for every muscle whose facts name some', () => {
    const facts = generateMuscleFacts().facts;
    const named = Object.keys(facts).filter(
      (key) => key.startsWith('muscle.') && facts[key]?.arterialSupply,
    );
    expect(Object.keys(supply.muscles).sort()).toEqual(named.sort());
  });

  it('points at arteries of the model only, and says which the model lacks', () => {
    const inModel = (key: string): boolean =>
      [key, `${key}.left`, `${key}.right`].some((id) => table.has(id));
    for (const [slug, { node, from }] of Object.entries(supply.arteries)) {
      for (const key of [...(node ? [node] : []), ...from]) expect(inModel(key), key).toBe(true);
      if (!node) expect(inModel(`artery.${slug}`), slug).toBe(false);
    }
  });

  it('leads every branch back to a large artery', () => {
    expect(supply.arteries['plantar-metatarsal-arteries']?.from).toEqual([
      'artery.deep-plantar-arch',
      'artery.lateral-plantar-artery',
      'artery.posterior-tibial-artery',
    ]);
    expect(supply.arteries['femoral-artery']?.from).toEqual([]);
  });
});
