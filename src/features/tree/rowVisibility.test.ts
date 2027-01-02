import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { structuresOf, table } from '@/features/anatomy/anatomy';
import { structureIdsOf } from '@/features/anatomy/visibility';
import { actions, resetModelState } from '@/stores/actions';
import { useHistoryStore } from '@/stores/history';
import { useSelectionStore } from '@/stores/selection';
import { DEFAULT_SYSTEMS, type OverrideMap, useVisibilityStore } from '@/stores/visibility';
import { chooseOthers, rowMenuItems, toggleEye, toggleFaded, toggleHidden } from './rowMenu';
import { rowVisibilityOf } from './rowVisibility';

const VOMER = table.require('bone.vomer');
const MANDIBLE = table.require('bone.mandible');
const FEMUR = table.require('bone.femur.left');
const VISCEROCRANIUM = table.require('group.bones-of-viscerocranium');
const SKELETAL = table.require('system.skeletal');
const RESPIRATORY = table.require('system.respiratory');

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
    expect(rowVisibilityOf(RESPIRATORY, {}, DEFAULT_SYSTEMS)).toMatchObject({
      eye: 'none',
      structureIds: [],
    });
  });
});

describe('the eye of a row whose structures lie in several layers', () => {
  const at = (step: number) => ({
    ...DEFAULT_SYSTEMS,
    'system.muscular': { enabled: true, depth: step - 1 },
  });
  const system = table.require('system.muscular');
  const outermost = structuresOf('system.muscular').find((node) => node.layerDepth === 6);
  const deepest = structuresOf('system.muscular').find((node) => node.layerDepth === 0);

  it('judges a row by the layers that are shown (our design)', () => {
    if (!outermost || !deepest) throw new Error('A layer is empty');
    expect(rowVisibilityOf(outermost, {}, at(1)).eye).toBe('off');
    expect(rowVisibilityOf(outermost, {}, at(7)).eye).toBe('shown');
    expect(rowVisibilityOf(system, {}, at(1)).eye).toBe('shown');
    // One that is hidden counts only while its layer is shown.
    const overrides: OverrideMap = { [outermost.id]: 'hidden' };
    expect(rowVisibilityOf(system, overrides, at(1)).eye).toBe('shown');
    expect(rowVisibilityOf(system, overrides, at(7)).eye).toBe('partly');
    expect(rowVisibilityOf(system, { [deepest.id]: 'hidden' }, at(1)).eye).toBe('partly');
  });
});

describe('the row of a system with two buttons', () => {
  const system = table.require('system.cardiovascular');
  const systems = () => useVisibilityStore.getState().systems;
  const eye = () => rowVisibilityOf(system, {}, systems());

  it('switches both on and off in one step for Undo', () => {
    toggleEye(system, eye());
    expect(systems()['bar.arterial']).toEqual({ enabled: true, depth: 4 });
    expect(systems()['bar.venous']).toEqual({ enabled: true, depth: 4 });
    expect(eye().eye).toBe('shown');
    toggleEye(system, eye());
    expect(systems()['bar.arterial']?.enabled).toBe(false);
    expect(systems()['bar.venous']?.enabled).toBe(false);
    actions.undo();
    expect(systems()['bar.arterial']?.enabled).toBe(true);
    expect(systems()['bar.venous']?.enabled).toBe(true);
  });
});

describe('menu and eye of a tree row', () => {
  const overrides = () => useVisibilityStore.getState().overrides;
  const systems = () => useVisibilityStore.getState().systems;
  const selected = () => useSelectionStore.getState().selectedIds;
  const switchOff = (): void => {
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', structureIdsOf('system.skeletal'));
  };

  it('offers the four entries of the reference (INT-123)', () => {
    const items = rowMenuItems(VOMER, now('bone.vomer'));
    expect(items.map((item) => item.label)).toEqual(['Hide', 'Hide others', 'Fade', 'Fade others']);
    expect(items.map((item) => item.disabled === true)).toEqual([false, false, false, false]);
    expect(items.map((item) => item.checked)).toEqual([false, false, false, false]);
  });

  it('lets a whole system be faded but not hidden (INT-123)', () => {
    const items = rowMenuItems(SKELETAL, now('system.skeletal'));
    expect(items.filter((item) => item.disabled !== true).map((item) => item.label)).toEqual([
      'Fade',
    ]);
  });

  it('offers nothing for a system that is switched off', () => {
    switchOff();
    const items = rowMenuItems(VOMER, now('bone.vomer'));
    expect(items.every((item) => item.disabled === true)).toBe(true);
  });

  it('hides with the eye, and shows again', () => {
    toggleEye(VOMER, now('bone.vomer'));
    expect(overrides()).toEqual({ 'bone.vomer': 'hidden' });
    expect(now('bone.vomer').eye).toBe('hidden');
    toggleEye(VOMER, now('bone.vomer'));
    expect(overrides()).toEqual({});
    // The eye never selects the row (ADD-67).
    expect(selected()).toEqual([]);
  });

  it('takes the joint surfaces of a bone along (ADD-64)', () => {
    toggleEye(FEMUR, now('bone.femur.left'));
    expect(now('feature.femur.head.left').eye).toBe('hidden');
    // The group of the bone and its surfaces counts as hidden altogether.
    expect(now('group.femur.left').eye).toBe('hidden');
    expect(now('group.bones-of-thigh-and-leg.left').eye).toBe('partly');
    toggleEye(FEMUR, now('bone.femur.left'));
    expect(overrides()).toEqual({});

    // Our design (not observed): the surfaces are faded with their bone as well.
    toggleFaded(FEMUR, now('bone.femur.left'));
    expect(overrides()['feature.femur.head.left']).toBe('faded');
    expect(now('group.femur.left').allFaded).toBe(true);
    toggleFaded(FEMUR, now('bone.femur.left'));
    expect(overrides()).toEqual({});
  });

  it('shows everything under a row that is shown in part, and leaves faded ones (ADD-67)', () => {
    actions.setVisibility(['bone.vomer'], 'hidden', 'Vomer');
    actions.setVisibility(['bone.mandible'], 'faded', 'Mandible');
    toggleEye(VISCEROCRANIUM, now(VISCEROCRANIUM.id));
    expect(overrides()).toEqual({ 'bone.mandible': 'faded' });
    // With nothing hidden, the eye of the group hides all of it.
    toggleEye(VISCEROCRANIUM, now(VISCEROCRANIUM.id));
    expect(now(VISCEROCRANIUM.id).eye).toBe('hidden');
    const members = structuresOf(VISCEROCRANIUM.id).map((node) => node.id);
    expect(Object.keys(overrides()).sort()).toEqual([...members].sort());
  });

  it('switches the whole system with the eye of its row (ADD-67)', () => {
    actions.setVisibility(['bone.vomer'], 'hidden', 'Vomer');
    // Shown in part: the sign shows everything under the row.
    toggleEye(SKELETAL, now('system.skeletal'));
    expect(overrides()).toEqual({});
    expect(systems()['system.skeletal']?.enabled).toBe(true);
    // Shown: the eye switches the system off ...
    toggleEye(SKELETAL, now('system.skeletal'));
    expect(systems()['system.skeletal']?.enabled).toBe(false);
    expect(now('system.skeletal').eye).toBe('off');
    // ... and on again, whole.
    toggleEye(SKELETAL, now('system.skeletal'));
    expect(systems()['system.skeletal']).toEqual({ enabled: true, depth: 0 });
    expect(overrides()).toEqual({});
    expect(useHistoryStore.getState().past.map((command) => command.label)).toEqual([
      'Hide Vomer',
      'Show Skeletal System',
      'Hide Skeletal System',
      'Show Skeletal System',
    ]);
  });

  it('brings a row out of a system that is switched off (ADD-66)', () => {
    switchOff();
    toggleEye(VOMER, now('bone.vomer'));
    expect(systems()['system.skeletal']?.enabled).toBe(true);
    expect(now('bone.vomer').eye).toBe('shown');
    expect(now('bone.mandible').eye).toBe('hidden');
    expect(now('system.skeletal').eye).toBe('partly');
    expect(selected()).toEqual([]);
    // One step back: the system is off again.
    actions.undo();
    expect(systems()['system.skeletal']?.enabled).toBe(false);
    expect(overrides()).toEqual({});
  });

  it('marks Hide and Fade while they are in force and takes them back', () => {
    toggleHidden(VOMER, now('bone.vomer'));
    expect(rowMenuItems(VOMER, now('bone.vomer'))[0]).toMatchObject({
      label: 'Hide',
      checked: true,
    });
    toggleHidden(VOMER, now('bone.vomer'));
    expect(overrides()).toEqual({});

    toggleFaded(VOMER, now('bone.vomer'));
    expect(rowMenuItems(VOMER, now('bone.vomer'))[2]).toMatchObject({
      label: 'Fade',
      checked: true,
    });
    toggleFaded(VOMER, now('bone.vomer'));
    expect(overrides()).toEqual({});
    // Neither selects the row (ADD-71).
    expect(selected()).toEqual([]);
  });

  it('hides the others of a row and makes it the selection (ADD-72)', () => {
    chooseOthers('hide', VOMER);
    expect(selected()).toEqual(['bone.vomer']);
    expect(now('bone.vomer').eye).toBe('shown');
    expect(now('bone.mandible').eye).toBe('hidden');
    expect(rowMenuItems(VOMER, now('bone.vomer'), 'hide')[1]).toMatchObject({
      label: 'Hide others',
      checked: true,
    });
    // Chosen again, it puts the others back.
    chooseOthers('hide', VOMER);
    expect(overrides()).toEqual({});
    expect(selected()).toEqual(['bone.vomer']);
  });

  it('shows a hidden row for "Hide others", and fades the others of a row', () => {
    actions.setVisibility(['bone.vomer'], 'hidden', 'Vomer');
    chooseOthers('hide', VOMER);
    expect(now('bone.vomer').eye).toBe('shown');
    actions.undo();
    expect(overrides()).toEqual({ 'bone.vomer': 'hidden' });
    expect(selected()).toEqual([]);

    chooseOthers('fade', MANDIBLE);
    expect(selected()).toEqual(['bone.mandible']);
    expect(useVisibilityStore.getState().others?.kind).toBe('fade');
    expect(rowMenuItems(MANDIBLE, now('bone.mandible'), 'fade')[3]).toMatchObject({
      label: 'Fade others',
      checked: true,
    });
  });

  it('can be undone like every other change of visibility', () => {
    toggleEye(VOMER, now('bone.vomer'));
    actions.undo();
    expect(overrides()).toEqual({});
    actions.redo();
    expect(overrides()).toEqual({ 'bone.vomer': 'hidden' });
  });
});
