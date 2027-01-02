import { describe, expect, it } from 'vitest';
import { DEFAULT_SYSTEMS, type OverrideMap, type SystemMap } from '@/stores/visibility';
import { structuresOf, table } from './anatomy';
import {
  layerOf,
  othersPlanOf,
  revealAllOf,
  revealOf,
  structureIdsOf,
  systemStructureIds,
  topStepOf,
  visibilityIdsOf,
} from './visibility';

const FEMUR_SURFACES = [
  'feature.femur.head.left',
  'feature.femur.patellar-surface.left',
  'feature.femur.medial-condyle.left',
  'feature.femur.lateral-condyle.left',
];
const skeleton = structuresOf('system.skeletal');
const OFF: SystemMap = { 'system.skeletal': { enabled: false, depth: 0 } };
const hidden = (ids: readonly string[]): OverrideMap =>
  Object.fromEntries(ids.map((id) => [id, 'hidden' as const]));

describe('what hiding and showing act on', () => {
  it('takes the joint surfaces of a bone along with it (ADD-64)', () => {
    // The bone row stands for the bone alone ...
    expect(structureIdsOf('bone.femur.left')).toEqual(['bone.femur.left']);
    // ... but its surfaces go out of view and come back with it.
    expect(visibilityIdsOf('bone.femur.left')).toEqual(['bone.femur.left', ...FEMUR_SURFACES]);
    // A surface is a structure by itself.
    expect(visibilityIdsOf('feature.femur.head.left')).toEqual(['feature.femur.head.left']);
    // The group lists the bone and its surfaces already; none is taken twice.
    expect([...visibilityIdsOf('group.femur.left')].sort()).toEqual(
      ['bone.femur.left', ...FEMUR_SURFACES].sort(),
    );
  });

  it('knows every structure of a system', () => {
    expect(systemStructureIds('system.skeletal')).toHaveLength(skeleton.length);
    expect(systemStructureIds('system.muscular')).toHaveLength(449);
    expect(systemStructureIds('system.nervous')).toHaveLength(126);
    expect(systemStructureIds('system.respiratory')).toEqual([]);
    expect(systemStructureIds('system.unknown')).toEqual([]);
    expect(visibilityIdsOf('system.skeletal')).toHaveLength(skeleton.length);
  });

  it('knows the step that shows all of a system', () => {
    expect(topStepOf('system.skeletal')).toBe(1);
    expect(topStepOf('system.muscular')).toBe(7);
    expect(topStepOf('system.nervous')).toBe(5);
  });
});

describe('bringing a chosen node into view (DR-27)', () => {
  const femur = table.require('bone.femur.left');
  const thigh = table.require('group.femur.left');

  it('changes nothing for a node that is in view, faded or not', () => {
    expect(revealOf(femur, {}, DEFAULT_SYSTEMS)).toBeUndefined();
    expect(revealOf(femur, { 'bone.femur.left': 'faded' }, DEFAULT_SYSTEMS)).toBeUndefined();
  });

  it('shows a hidden bone with its joint surfaces (ADD-64, ADD-66)', () => {
    const overrides = hidden(['bone.femur.left', ...FEMUR_SURFACES, 'bone.tibia.left']);
    expect(revealOf(femur, overrides, DEFAULT_SYSTEMS)).toEqual({
      showIds: ['bone.femur.left', ...FEMUR_SURFACES],
      systems: [],
    });
  });

  it('takes a group as it is while a part of it is in view', () => {
    expect(revealOf(thigh, hidden(['bone.femur.left']), DEFAULT_SYSTEMS)).toBeUndefined();
    const all = hidden(['bone.femur.left', ...FEMUR_SURFACES]);
    expect(revealOf(thigh, all, DEFAULT_SYSTEMS)?.showIds).toHaveLength(5);
  });

  it('switches a system that is off on, with everything else of it hidden (ADD-66)', () => {
    const reveal = revealOf(femur, {}, OFF);
    expect(reveal?.showIds).toEqual(['bone.femur.left', ...FEMUR_SURFACES]);
    expect(reveal?.systems).toHaveLength(1);
    const [system] = reveal?.systems ?? [];
    expect(system).toMatchObject({ systemId: 'system.skeletal', step: 1 });
    expect(system?.hideIds).toHaveLength(skeleton.length - 5);
    expect(system?.hideIds).not.toContain('feature.femur.head.left');
    expect(system?.hideIds).toContain('bone.tibia.left');
  });

  it('brings the whole body back for a node outside the region, its system on or off (D-80)', () => {
    const thorax = { id: 'model.thorax', keepIds: new Set(['bone.sternum']), home: null };
    expect(revealOf(femur, {}, DEFAULT_SYSTEMS, thorax)?.leavesRegion).toBe(true);
    expect(revealOf(femur, {}, OFF, thorax)?.leavesRegion).toBe(true);
    const sternum = table.require('bone.sternum');
    expect(revealOf(sternum, {}, DEFAULT_SYSTEMS, thorax)).toBeUndefined();
    expect(revealOf(sternum, {}, OFF, thorax)?.leavesRegion).toBeUndefined();
  });

  it('shows a whole system when its own row is chosen while it is off', () => {
    const reveal = revealOf(table.require('system.skeletal'), {}, OFF);
    expect(reveal?.systems[0]?.hideIds).toEqual([]);
  });

  it('has nothing to show for a system without structures', () => {
    expect(revealOf(table.require('system.respiratory'), {}, DEFAULT_SYSTEMS)).toBeUndefined();
  });

  it('shows everything under a row for the sign of "shown in part" (ADD-67)', () => {
    expect(revealAllOf(thigh)).toEqual({
      showIds: visibilityIdsOf('group.femur.left'),
      systems: [],
    });
  });
});

describe('the seven layers of the muscles (INT-156)', () => {
  const at = (step: number): SystemMap => ({
    ...DEFAULT_SYSTEMS,
    'system.muscular': { enabled: step > 0, depth: Math.max(step - 1, 0) },
  });
  const diaphragm = table.require('muscle.diaphragm');
  const platysma = structuresOf('group.platysma')[0];

  it('counts from the deepest muscles to those under the skin', () => {
    const layers = structuresOf('system.muscular').map((node) => layerOf(node.id));
    expect(Math.min(...layers)).toBe(1);
    expect(Math.max(...layers)).toBe(7);
    expect(new Set(layers).size).toBe(7);
    expect(layerOf('bone.femur.left')).toBe(1);
  });

  it('raises the layers for a muscle that lies further out than those shown', () => {
    if (!platysma) throw new Error('The platysma is missing');
    const layer = layerOf(platysma.id);
    expect(layer).toBeGreaterThan(2);
    expect(revealOf(platysma, {}, at(2))).toEqual({
      showIds: [platysma.id],
      systems: [{ systemId: 'system.muscular', step: layer, hideIds: [] }],
    });
    // From its layer on it is in view, and nothing has to change.
    expect(revealOf(platysma, {}, at(layer))).toBeUndefined();
    expect(revealOf(diaphragm, {}, at(7))).toBeUndefined();
  });

  it('shows a muscle alone, at the top step, while the muscles are off (INT-106)', () => {
    const reveal = revealOf(diaphragm, {}, DEFAULT_SYSTEMS);
    expect(reveal?.systems[0]).toMatchObject({ systemId: 'system.muscular', step: 7 });
    expect(reveal?.systems[0]?.hideIds).toHaveLength(448);
  });
});

describe('arteries and veins: one system with two buttons (ADD-06)', () => {
  const both = (arterial: number, venous: number): SystemMap => ({
    ...DEFAULT_SYSTEMS,
    'bar.arterial': { enabled: arterial > 0, depth: Math.max(arterial - 1, 0) },
    'bar.venous': { enabled: venous > 0, depth: Math.max(venous - 1, 0) },
  });
  const system = table.require('system.cardiovascular');
  const artery = table.require('artery.femoral-artery.left');
  const vein = table.require('vein.femoral-vein.left');

  it('gives each button its own structures, and the heart to the arteries', () => {
    const arterial = systemStructureIds('bar.arterial');
    const venous = systemStructureIds('bar.venous');
    expect(arterial).toContain(artery.id);
    expect(arterial).toContain(structuresOf('group.heart')[0]?.id);
    expect(venous).toContain(vein.id);
    expect(arterial.length + venous.length).toBe(structuresOf(system.id).length);
    expect(topStepOf('bar.arterial')).toBe(5);
    expect(topStepOf('bar.venous')).toBe(5);
  });

  it('switches on only the button a vessel belongs to', () => {
    const reveal = revealOf(vein, {}, both(0, 0));
    expect(reveal?.systems).toHaveLength(1);
    expect(reveal?.systems[0]).toMatchObject({ systemId: 'bar.venous', step: 5 });
    expect(reveal?.systems[0]?.hideIds).not.toContain(artery.id);
    // The arteries being on does not bring a vein into view.
    expect(revealOf(vein, {}, both(5, 0))?.systems[0]?.systemId).toBe('bar.venous');
    expect(revealOf(vein, {}, both(0, 5))).toBeUndefined();
  });

  it('switches on both for the whole system', () => {
    const reveal = revealOf(system, {}, both(0, 0));
    expect(reveal?.systems.map(({ systemId }) => systemId).sort()).toEqual([
      'bar.arterial',
      'bar.venous',
    ]);
    expect(reveal?.systems.flatMap(({ hideIds }) => hideIds)).toEqual([]);
  });

  it('counts only the vessels that are switched on among the others', () => {
    const { otherIds } = othersPlanOf(artery.id, both(5, 0));
    expect(otherIds).not.toContain(vein.id);
    expect(otherIds).toContain('artery.popliteal-artery.left');
  });
});

describe('the others of a node (F-28)', () => {
  it('spares the node with its joint surfaces and takes everything else', () => {
    const plan = othersPlanOf('bone.femur.left', DEFAULT_SYSTEMS);
    expect(plan.keepIds).toEqual(['bone.femur.left', ...FEMUR_SURFACES]);
    expect(plan.otherIds).toHaveLength(skeleton.length - 5);
    expect(plan.otherIds).toContain('bone.femur.right');
    expect(plan.otherIds).not.toContain('feature.femur.head.left');
  });

  it('leaves a system that is switched off alone', () => {
    expect(othersPlanOf('bone.femur.left', OFF).otherIds).toEqual([]);
  });
});
