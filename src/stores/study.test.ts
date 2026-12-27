import { beforeEach, describe, expect, it } from 'vitest';
import { resetStudyState, useStudyStore } from './study';

const study = () => useStudyStore.getState();

beforeEach(resetStudyState);

describe('the study modes', () => {
  it('opens a mode with nothing left over from the one before', () => {
    study().open({ kind: 'isolate', nodeId: 'bone.femur.left' });
    study().setEnlarged(true);
    study().choosePreset('lateral', { theta: 1, phi: 2 });
    study().open({ kind: 'isolate', nodeId: 'bone.frontal-bone' });
    expect(study()).toMatchObject({
      mode: { kind: 'isolate', nodeId: 'bone.frontal-bone' },
      enlarged: false,
      presetId: null,
      turn: null,
    });
  });

  it('counts the turns it asks for, so that the same preset can be chosen twice', () => {
    study().open({ kind: 'isolate', nodeId: 'bone.femur.left' });
    study().choosePreset('lateral', { theta: 1, phi: 2 });
    expect(study().turn).toEqual({ theta: 1, phi: 2, request: 1 });
    study().choosePreset('lateral', { theta: 1, phi: 2 });
    expect(study().turn?.request).toBe(2);
    expect(study().presetId).toBe('lateral');
  });

  it('takes the mark off the preset when the user moves the view, and keeps the direction it sent', () => {
    study().open({ kind: 'isolate', nodeId: 'bone.femur.left' });
    study().choosePreset('posterior', { theta: Math.PI, phi: 1.5 });
    const sent = study().turn;
    study().clearPreset();
    expect(study().presetId).toBeNull();
    // The view is not sent anywhere by this: the request is the one it has seen.
    expect(study().turn).toBe(sent);
  });

  it('changes the entry and the slice only in the mode they belong to', () => {
    study().open({ kind: 'isolate', nodeId: 'bone.femur.left' });
    study().chooseRegion('part.femur.head.left');
    study().chooseSlice(3);
    expect(study().mode).toEqual({ kind: 'isolate', nodeId: 'bone.femur.left' });

    study().open({
      kind: 'regions',
      nodeId: 'bone.femur.left',
      family: 'parts',
      regionId: 'part.femur.head.left',
    });
    study().chooseRegion('part.femur.neck.left');
    expect(study().mode).toMatchObject({ kind: 'regions', regionId: 'part.femur.neck.left' });

    study().open({ kind: 'slices', nodeId: 'bone.femur.left', slice: 0 });
    study().chooseSlice(3);
    expect(study().mode).toEqual({ kind: 'slices', nodeId: 'bone.femur.left', slice: 3 });
  });

  it('leaves nothing behind when a mode is closed', () => {
    study().open({ kind: 'isolate', nodeId: 'bone.femur.left' });
    study().setCovered(250);
    study().setEnlarged(true);
    study().close();
    expect(study()).toMatchObject({
      mode: null,
      enlarged: false,
      presetId: null,
      turn: null,
      covered: 0,
      recent: null,
    });
  });

  it('remembers the place or the slice a list was left with, and for which structure (ADD-81)', () => {
    study().open({
      kind: 'regions',
      nodeId: 'bone.femur.left',
      family: 'parts',
      regionId: 'part.femur.head.left',
    });
    expect(study().recent).toBeNull();
    // Another place is chosen in the viewer: that one is remembered.
    study().chooseRegion('part.femur.neck.left');
    study().close();
    expect(study().recent).toEqual({
      nodeId: 'bone.femur.left',
      regionId: 'part.femur.neck.left',
    });

    study().open({ kind: 'slices', nodeId: 'bone.tibia.left', slice: 1 });
    study().chooseSlice(4);
    study().close();
    expect(study().recent).toEqual({ nodeId: 'bone.tibia.left', slice: 4 });
  });
});
