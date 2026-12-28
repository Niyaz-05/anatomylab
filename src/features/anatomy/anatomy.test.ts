import { describe, expect, it } from 'vitest';
import {
  bodyStructures,
  breadcrumbOf,
  isPlanned,
  structureNodes,
  structuresOf,
  systemBar,
  table,
  tabsOf,
  treeChildrenOf,
} from './anatomy';

describe('anatomy data of the app', () => {
  it('loads the hierarchy with the skeletal system in place', () => {
    expect(table.roots.map((node) => node.id)).toContain('system.skeletal');
    expect(bodyStructures).toHaveLength(715);
    // And the parts of the bone tissue (D-81).
    expect(structureNodes).toHaveLength(726);
    expect(systemBar).toHaveLength(12);
  });

  it('gives the tabs of a structure from its content (DR-05)', () => {
    expect(tabsOf(table.require('bone.femur.left'))).toEqual([
      'description',
      'isolate',
      'parts',
      'surfaces',
      'landmarks',
      'slices',
      'models',
      'conditions',
      'exercises',
      'stretches',
    ]);
    // No content yet: the names and the isolated view are still offered, and
    // what the model gives by itself: its joint surfaces and its slices.
    expect(tabsOf(table.require('bone.tibia.left'))).toEqual([
      'description',
      'isolate',
      'surfaces',
      'slices',
      'models',
    ]);
    // A bone without a joint surface of its own has no surfaces to list.
    expect(tabsOf(table.require('bone.vomer'))).toEqual([
      'description',
      'isolate',
      'slices',
      'models',
    ]);
    // The bones the rules for slices name have none (D-71).
    for (const id of [
      'bone.coccyx',
      'bone.scaphoid-bone.left',
      'bone.inferior-nasal-concha.right',
    ]) {
      expect(tabsOf(table.require(id)), id).not.toContain('slices');
    }
    // A group has neither: it shows Description, Isolate and Models, as in the reference.
    expect(tabsOf(table.require('group.tibia.left'))).toEqual(['description', 'isolate', 'models']);
    // Left and right share one content file.
    expect(tabsOf(table.require('bone.femur.right'))).toEqual(
      tabsOf(table.require('bone.femur.left')),
    );
  });

  it('does not offer a whole system for isolation', () => {
    expect(tabsOf(table.require('system.skeletal'))).not.toContain('isolate');
    expect(tabsOf(table.require('system.muscular'))).toEqual(['description']);
    expect(tabsOf(table.require('group.appendicular-skeleton'))).toContain('isolate');
  });

  it('names regions shortly in the path and repeats a bone that sits in a group of its name', () => {
    expect(breadcrumbOf('bone.femur.left').map((crumb) => crumb.label)).toEqual([
      'Skeletal System',
      'Appendicular',
      'Lower Limb',
      'Free Part of Lower Limb',
      'Thigh & Leg',
      'Femur (Left)',
      'Femur (Left)',
    ]);
    expect(breadcrumbOf('group.carpal-bones.right').at(-1)?.label).toBe('Carpals');
    expect(breadcrumbOf('bone.sternum').map((crumb) => crumb.id)).toEqual([
      'system.skeletal',
      'group.axial-skeleton',
      'group.bones-of-thorax',
      'bone.sternum',
    ]);
    expect(breadcrumbOf('no.such.node')).toEqual([]);
  });

  it('lists the structures a group stands for', () => {
    const femur = structuresOf('group.femur.left').map((node) => node.id);
    expect(femur[0]).toBe('bone.femur.left');
    expect(femur.length).toBeGreaterThan(1);
    expect(femur.every((id) => id.endsWith('.left'))).toBe(true);
    expect(structuresOf('bone.femur.left').map((node) => node.id)).toEqual(['bone.femur.left']);
    expect(structuresOf('system.skeletal')).toHaveLength(715);
    expect(structuresOf('system.muscular')).toEqual([]);
    expect(structuresOf('no.such.node')).toEqual([]);
  });

  it('lists tree rows and knows which systems are still to come', () => {
    expect(treeChildrenOf('system.skeletal').map((node) => node.name)).toEqual([
      'Axial Skeleton',
      'Appendicular Skeleton',
    ]);
    expect(isPlanned(table.require('system.muscular'))).toBe(true);
    expect(isPlanned(table.require('bone.femur.left'))).toBe(false);
  });
});
