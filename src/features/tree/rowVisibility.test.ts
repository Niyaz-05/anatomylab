import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { structuresOf, table } from '@/features/anatomy/anatomy';
import { actions, resetModelState } from '@/stores/actions';
import { DEFAULT_SYSTEMS, type OverrideMap, useVisibilityStore } from '@/stores/visibility';
import { rowMenuItems, toggleEye, toggleFaded, toggleHidden } from './rowMenu';
import { rowVisibilityOf } from './rowVisibility';

const VOMER = table.require('bone.vomer');
const VISCEROCRANIUM = table.require('group.bones-of-viscerocranium');
const SKELETAL = table.require('system.skeletal');
const MUSCULAR = table.require('system.muscular');

const now = (nodeId: string) => {
  const { overrides, systems } = useVisibilityStore.getState();
  return rowVisibilityOf(table.require(nodeId), overrides, systems);
};

beforeEach(resetModelState);
afterEach(resetModelState);

describe('what the eye of a tree row shows', () => {
  it('tells shown, hidden and shown in part apart', () => {
    const none: OverrideMap = {};
    expect(rowVisibilityOf(VOMER, none, DEFAULT_SYSTEMS)).toMatchObject({
      eye: 'shown',
      allFaded: false,
      structureIds: ['bone.vomer'],
      hiddenIds: [],
    });
    const hidden: OverrideMap = { 'bone.vomer': 'hidden' };
    expect(rowVisibilityOf(VOMER, hidden, DEFAULT_SYSTEMS).eye).toBe('hidden');
    // The groups above a hidden bone are shown in part (INT-105).
    const group = rowVisibilityOf(VISCEROCRANIUM, hidden, DEFAULT_SYSTEMS);
    expect(group.eye).toBe('partly');
    expect(group.hiddenIds).toEqual(['bone.vomer']);
    expect(group.structureIds.length).toBeGreaterThan(1);
    expect(rowVisibilityOf(SKELETAL, hidden, DEFAULT_SYSTEMS).eye).toBe('partly');
  });

  it('counts a row as faded only when all of it is', () => {
    expect(rowVisibilityOf(VOMER, { 'bone.vomer': 'faded' }, DEFAULT_SYSTEMS)).toMatchObject({
      eye: 'shown',
      allFaded: true,
    });
    expect(
      rowVisibilityOf(VISCEROCRANIUM, { 'bone.vomer': 'faded' }, DEFAULT_SYSTEMS).allFaded,
    ).toBe(false);
  });

  it('knows a system that is switched off and one that has no structures yet', () => {
    const off = { 'system.skeletal': { enabled: false, depth: 0 } };
    expect(rowVisibilityOf(VOMER, { 'bone.vomer': 'hidden' }, off)).toMatchObject({
      eye: 'off',
      hiddenIds: [],
    });
    expect(rowVisibilityOf(MUSCULAR, {}, DEFAULT_SYSTEMS)).toMatchObject({
      eye: 'none',
      structureIds: [],
    });
  });
});

describe('menu and eye of a tree row', () => {
  it('offers the four entries of the reference; the others come in Phase 3', () => {
    const items = rowMenuItems(VOMER, now('bone.vomer'));
    expect(items.map((item) => item.label)).toEqual(['Hide', 'Hide others', 'Fade', 'Fade others']);
    expect(items.map((item) => item.disabled === true)).toEqual([false, true, false, true]);
    expect(items.map((item) => item.checked)).toEqual([false, undefined, false, undefined]);
  });

  it('lets a whole system be faded but not hidden (INT-123)', () => {
    const items = rowMenuItems(SKELETAL, now('system.skeletal'));
    expect(items.filter((item) => item.disabled !== true).map((item) => item.label)).toEqual([
      'Fade',
    ]);
  });

  it('offers nothing for a system that is switched off', () => {
    actions.setSystemEnabled('system.skeletal', false, 'Skeletal System');
    const items = rowMenuItems(VOMER, now('bone.vomer'));
    expect(items.every((item) => item.disabled === true)).toBe(true);
  });

  it('hides with the eye, and shows again', () => {
    toggleEye(VOMER, now('bone.vomer'));
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.vomer': 'hidden' });
    expect(now('bone.vomer').eye).toBe('hidden');
    toggleEye(VOMER, now('bone.vomer'));
    expect(useVisibilityStore.getState().overrides).toEqual({});
  });

  it('shows the hidden members of a group that is shown in part, and leaves faded ones', () => {
    actions.setVisibility(['bone.vomer'], 'hidden', 'Vomer');
    actions.setVisibility(['bone.mandible'], 'faded', 'Mandible');
    toggleEye(VISCEROCRANIUM, now(VISCEROCRANIUM.id));
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.mandible': 'faded' });
    // With nothing hidden, the eye of the group hides all of it.
    toggleEye(VISCEROCRANIUM, now(VISCEROCRANIUM.id));
    expect(now(VISCEROCRANIUM.id).eye).toBe('hidden');
    const members = structuresOf(VISCEROCRANIUM.id).map((node) => node.id);
    expect(Object.keys(useVisibilityStore.getState().overrides).sort()).toEqual(
      [...members].sort(),
    );
  });

  it('ticks Hide and Fade while they are in force and takes them back', () => {
    toggleHidden(VOMER, now('bone.vomer'));
    expect(rowMenuItems(VOMER, now('bone.vomer'))[0]).toMatchObject({
      label: 'Hide',
      checked: true,
    });
    toggleHidden(VOMER, now('bone.vomer'));
    expect(useVisibilityStore.getState().overrides).toEqual({});

    toggleFaded(VOMER, now('bone.vomer'));
    expect(rowMenuItems(VOMER, now('bone.vomer'))[2]).toMatchObject({
      label: 'Fade',
      checked: true,
    });
    toggleFaded(VOMER, now('bone.vomer'));
    expect(useVisibilityStore.getState().overrides).toEqual({});
  });

  it('can be undone like every other change of visibility', () => {
    toggleEye(VOMER, now('bone.vomer'));
    actions.undo();
    expect(useVisibilityStore.getState().overrides).toEqual({});
    actions.redo();
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.vomer': 'hidden' });
  });
});
