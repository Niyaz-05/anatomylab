import { describe, expect, it } from 'vitest';
import { DEFAULT_SYSTEMS, type OverrideMap, type SystemMap } from '@/stores/visibility';
import { bodyStructures, table } from './anatomy';
import {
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
    expect(systemStructureIds('system.skeletal')).toHaveLength(bodyStructures.length);
    expect(systemStructureIds('system.muscular')).toEqual([]);
    expect(systemStructureIds('system.unknown')).toEqual([]);
    expect(visibilityIdsOf('system.skeletal')).toHaveLength(bodyStructures.length);
  });

  it('knows the step that shows all of a system', () => {
    expect(topStepOf('system.skeletal')).toBe(1);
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
    expect(system?.hideIds).toHaveLength(bodyStructures.length - 5);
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
    expect(revealOf(table.require('system.muscular'), {}, DEFAULT_SYSTEMS)).toBeUndefined();
  });

  it('shows everything under a row for the sign of "shown in part" (ADD-67)', () => {
    expect(revealAllOf(thigh)).toEqual({
      showIds: visibilityIdsOf('group.femur.left'),
      systems: [],
    });
  });
});

describe('the others of a node (F-28)', () => {
  it('spares the node with its joint surfaces and takes everything else', () => {
    const plan = othersPlanOf('bone.femur.left', DEFAULT_SYSTEMS);
    expect(plan.keepIds).toEqual(['bone.femur.left', ...FEMUR_SURFACES]);
    expect(plan.otherIds).toHaveLength(bodyStructures.length - 5);
    expect(plan.otherIds).toContain('bone.femur.right');
    expect(plan.otherIds).not.toContain('feature.femur.head.left');
  });

  it('leaves a system that is switched off alone', () => {
    expect(othersPlanOf('bone.femur.left', OFF).otherIds).toEqual([]);
  });
});
