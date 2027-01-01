import { beforeEach, describe, expect, it } from 'vitest';
import { table } from '@/features/anatomy/anatomy';
import { chooseNode } from '@/features/anatomy/choose';
import { openAtlasScreen } from '@/features/library/screens';
import { atlasScreens } from '@/features/library/cards';
import { actions, resetModelState, setCameraFramer } from '@/stores/actions';
import { useAnnotationsStore } from '@/stores/annotations';
import { type CameraPose, DEFAULT_CAMERA_POSE, posesEqual, useCameraStore } from '@/stores/camera';
import { useHistoryStore } from '@/stores/history';
import { resetLibrary, useLibraryStore } from '@/stores/library';
import { BODY, useSceneStore } from '@/stores/scene';
import { useSelectionStore } from '@/stores/selection';
import { useVisibilityStore } from '@/stores/visibility';
import { detailedModels, keepIdsOf, modelById, regionModels, rootOfDetailed } from './catalogue';
import { detailedModelArrived, modelInView, showModel } from './open';
import { forgetParked } from './parking';
import { scopeOf } from './scope';

const TISSUE = 'model.bone-tissue';
const framed: CameraPose = { position: [0, 1.2, 1], target: [0, 1.2, 0] };
const moved: CameraPose = { position: [0.5, 1, 2], target: [0, 1, 0] };
const region = () => useVisibilityStore.getState().region;
const pose = () => useCameraStore.getState().pose;

beforeEach(() => {
  resetModelState();
  resetLibrary();
  forgetParked();
  setCameraFramer(() => ({ pose: framed, centre: [0, 1.2, 0] }));
});

describe('the models of the picker (F-24, ADD-99)', () => {
  it('has nine regions, each with bones of its own, and a detailed model', () => {
    expect(regionModels.map((model) => model.title)).toHaveLength(9);
    for (const model of regionModels) expect(keepIdsOf(model).size).toBeGreaterThan(5);
    expect(detailedModels.map((model) => model.id)).toEqual([TISSUE]);
    expect(table.require(rootOfDetailed(TISSUE) ?? '').name).toBe('Bone Tissue');
  });
});

describe('a region (ADD-100)', () => {
  it('holds its vessels, and is framed by its bones and muscles', () => {
    const fitted: (readonly string[])[] = [];
    setCameraFramer((ids) => {
      fitted.push(ids);
      return { pose: framed, centre: [0, 1.2, 0] };
    });
    showModel('model.thorax');
    expect(region()?.keepIds.has('artery.ascending-aorta')).toBe(true);
    expect(region()?.keepIds.has('organ.wall-of-heart')).toBe(true);
    expect(region()?.keepIds.has('artery.abdominal-aorta')).toBe(false);
    expect(fitted).toEqual([modelById('model.thorax')?.visibleNodeIds]);
    expect(fitted.flat()).not.toContain('group.heart');
    for (const model of regionModels)
      expect(
        [...keepIdsOf(model)].some((id) => id.startsWith('artery.')),
        model.id,
      ).toBe(true);
  });

  it('leaves the rest out in one step that Undo takes back', () => {
    actions.commitCameraGesture(moved);
    showModel('model.thorax');
    expect(modelInView()).toBe('model.thorax');
    expect(region()?.keepIds.has('bone.sternum')).toBe(true);
    expect(region()?.keepIds.has('bone.femur.left')).toBe(false);
    expect(posesEqual(pose(), framed)).toBe(true);
    // Home shows the region again, not the whole body.
    actions.commitCameraGesture(moved);
    actions.home();
    expect(posesEqual(pose(), framed)).toBe(true);

    actions.undo();
    actions.undo();
    actions.undo();
    expect(region()).toBeNull();
    expect(posesEqual(pose(), moved)).toBe(true);
    actions.redo();
    expect(region()?.id).toBe('model.thorax');
  });

  it('is framed once the 3D view is there, when it was chosen before', () => {
    setCameraFramer(null);
    showModel('model.thorax');
    expect(modelInView()).toBe('model.thorax');
    expect(posesEqual(pose(), DEFAULT_CAMERA_POSE)).toBe(true);
    expect(useHistoryStore.getState().past).toHaveLength(1);

    setCameraFramer(() => ({ pose: framed, centre: [0, 1.2, 0] }));
    expect(posesEqual(pose(), framed)).toBe(true);
    // Home leads there too, and it is still one step for Undo.
    actions.commitCameraGesture(moved);
    actions.home();
    expect(posesEqual(pose(), framed)).toBe(true);
    actions.undo();
    actions.undo();
    actions.undo();
    expect(region()).toBeNull();
    expect(posesEqual(pose(), DEFAULT_CAMERA_POSE)).toBe(true);
  });

  it('is not framed late when the whole body was chosen again meanwhile', () => {
    setCameraFramer(null);
    showModel('model.thorax');
    showModel(BODY);
    setCameraFramer(() => ({ pose: framed, centre: [0, 1.2, 0] }));
    expect(region()).toBeNull();
    expect(posesEqual(pose(), DEFAULT_CAMERA_POSE)).toBe(true);
  });

  it('gives way to the whole body when something outside it is chosen', () => {
    showModel('model.thorax');
    const steps = useHistoryStore.getState().past.length;
    chooseNode('bone.femur.left');
    expect(region()).toBeNull();
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    expect(useHistoryStore.getState().past).toHaveLength(steps + 1);
    actions.undo();
    expect(region()?.id).toBe('model.thorax');
  });

  it('lists in the tree only what it shows', () => {
    const model = modelById('model.thorax');
    const scope = scopeOf(
      BODY,
      model ? { id: model.id, keepIds: keepIdsOf(model), home: null } : null,
    );
    expect(scope.holds('bone.sternum')).toBe(true);
    expect(scope.holds('group.bones-of-thorax')).toBe(true);
    expect(scope.holds('bone.femur.left')).toBe(false);
  });
});

describe('a detailed model (F-23, INT-117, INT-119)', () => {
  it('goes into view once it has arrived, and the body comes back as it was left', () => {
    actions.select('bone.sternum', 'Sternum');
    actions.commitCameraGesture(moved);
    actions.annotate('Add a text box', {
      textBoxes: [{ id: 't', place: { x: 0, y: 0, width: 200, height: 100 }, blocks: [] }],
    });
    showModel(TISSUE);
    // It is fetched first; the body stays until then.
    expect(useSceneStore.getState().wanted?.id).toBe(TISSUE);
    expect(modelInView()).toBe(BODY);
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.sternum']);

    detailedModelArrived(TISSUE);
    expect(modelInView()).toBe(TISSUE);
    expect(posesEqual(pose(), useSceneStore.getState().home)).toBe(true);
    expect(posesEqual(pose(), DEFAULT_CAMERA_POSE)).toBe(false);
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
    expect(useAnnotationsStore.getState().textBoxes).toEqual([]);
    expect(useHistoryStore.getState().past).toEqual([]);

    showModel(BODY);
    expect(modelInView()).toBe(BODY);
    expect(posesEqual(pose(), moved)).toBe(true);
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.sternum']);
    expect(useAnnotationsStore.getState().textBoxes).toHaveLength(1);
    expect(useHistoryStore.getState().past).toHaveLength(3);
  });

  it('does not come any more when it was given up, or when another model was chosen', () => {
    showModel(TISSUE);
    useSceneStore.getState().want(null);
    detailedModelArrived(TISSUE);
    expect(modelInView()).toBe(BODY);

    showModel(TISSUE);
    showModel('model.thorax');
    detailedModelArrived(TISSUE);
    expect(modelInView()).toBe('model.thorax');
  });

  it('is fetched when a structure of it is chosen, which is selected then', () => {
    chooseNode('tissue.trabeculae');
    expect(useSceneStore.getState().wanted?.id).toBe(TISSUE);
    detailedModelArrived(TISSUE);
    expect(useSelectionStore.getState().selectedIds).toEqual(['tissue.trabeculae']);
    // And a bone leads back to the body.
    chooseNode('bone.sternum');
    expect(modelInView()).toBe(BODY);
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.sternum']);
  });
});

describe('Recents (F-44)', () => {
  it('holds the models and screens that were opened, the last first', () => {
    showModel('model.thorax');
    openAtlasScreen('screen.skull-from-the-front');
    expect(useLibraryStore.getState().recents.map((recent) => recent.id)).toEqual([
      'screen.skull-from-the-front',
      'model.thorax',
    ]);
  });
});

describe('the screens of the atlas (ADD-105)', () => {
  it('each opens as one step, whatever was in view', () => {
    for (const screen of atlasScreens) {
      const steps = useHistoryStore.getState().past.length;
      openAtlasScreen(screen.id);
      expect(useHistoryStore.getState().past.length - steps).toBeLessThanOrEqual(1);
      expect(region()?.id ?? undefined).toBe(screen.regionId);
      const shown = region()?.keepIds;
      if (shown) {
        const kept = screen.nodeIds.some((id) => scopeOf(BODY, region()).holds(id));
        expect(kept, screen.id).toBe(true);
      }
    }
  });
});
