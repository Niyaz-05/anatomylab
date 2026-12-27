import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorageAdapter } from '@/platform/storage';
import {
  actions,
  type CameraFraming,
  resetModelState,
  setCameraFramer,
  setCameraGestureFlusher,
} from './actions';
import { useAnnotationsStore } from './annotations';
import { type CameraPose, DEFAULT_CAMERA_POSE, posesEqual, useCameraStore } from './camera';
import { composeCommands, HISTORY_LIMIT, useHistoryStore } from './history';
import { DEFAULT_PREFERENCES, usePreferencesStore } from './preferences';
import { useSelectionStore } from './selection';
import { useUiStore } from './ui';
import {
  effectiveVisibility,
  stepOf,
  systemHasOverrides,
  useVisibilityStore,
  withOverrides,
} from './visibility';

const selected = (): readonly string[] => useSelectionStore.getState().selectedIds;
const history = () => useHistoryStore.getState();
const zoomed: CameraPose = { position: [0, 1.4, 1.2], target: [0, 1.4, 0] };
/** What the 3D view would answer when asked for the view that shows the left thigh bone. */
const femurView: CameraFraming = {
  pose: { position: [0.24, 0.63, -1.07], target: [0.24, 0.63, -0.04] },
  centre: [0.09, 0.63, -0.04],
};

beforeEach(() => {
  resetModelState();
  setCameraFramer(null);
});

describe('history', () => {
  it('undoes and redoes commands in order', () => {
    const log: string[] = [];
    const command = (name: string) => ({
      label: name,
      apply: (isRedo: boolean) => log.push(`${isRedo ? 'redo' : 'do'} ${name}`),
      revert: () => log.push(`undo ${name}`),
    });
    history().execute(command('a'));
    history().execute(command('b'));
    history().undo();
    history().undo();
    history().undo(); // nothing left: ignored
    history().redo();
    expect(log).toEqual(['do a', 'do b', 'undo b', 'undo a', 'redo a']);
    expect(history().past.map((item) => item.label)).toEqual(['a']);
    expect(history().future.map((item) => item.label)).toEqual(['b']);
  });

  it('discards the redo list when a new action is made', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.select('bone.tibia.left', 'Tibia (Left)');
    actions.undo();
    expect(history().future).toHaveLength(1);
    actions.select('bone.patella.left', 'Patella (Left)');
    expect(history().future).toHaveLength(0);
    actions.redo();
    expect(selected()).toEqual(['bone.patella.left']);
  });

  it('keeps a bounded number of steps', () => {
    for (let index = 0; index < HISTORY_LIMIT + 25; index += 1) {
      history().execute({
        label: `step ${index}`,
        apply: () => undefined,
        revert: () => undefined,
      });
    }
    expect(history().past).toHaveLength(HISTORY_LIMIT);
    expect(history().past[0]?.label).toBe('step 25');
  });

  it('reverts composed commands in reverse order', () => {
    const log: string[] = [];
    const step = (name: string) => ({
      label: name,
      apply: () => log.push(`do ${name}`),
      revert: () => log.push(`undo ${name}`),
    });
    const both = composeCommands('both', [step('a'), step('b')]);
    both.apply(false);
    both.revert();
    expect(log).toEqual(['do a', 'do b', 'undo b', 'undo a']);
  });
});

describe('selection actions', () => {
  it('selects, deselects and restores through undo', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    expect(selected()).toEqual(['bone.femur.left']);
    expect(history().past.at(-1)?.label).toBe('Select Femur (Left)');
    actions.clearSelection();
    expect(selected()).toEqual([]);
    actions.undo();
    expect(selected()).toEqual(['bone.femur.left']);
    actions.undo();
    expect(selected()).toEqual([]);
  });

  it('records nothing when the action changes nothing', () => {
    actions.clearSelection();
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.select('bone.femur.left', 'Femur (Left)');
    expect(history().past).toHaveLength(1);
  });
});

describe('going to a structure', () => {
  const asked: { nodeIds: readonly string[]; style: string }[] = [];
  beforeEach(() => {
    asked.length = 0;
    setCameraFramer((nodeIds, style) => {
      asked.push({ nodeIds, style });
      return femurView;
    });
  });

  it('selects without moving the camera unless it is asked to (ADD-28)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    expect(asked).toEqual([]);
    expect(useCameraStore.getState().isDefault).toBe(true);
    expect(useCameraStore.getState().moveRequest).toBe(0);
  });

  it('selects and moves the view in one step that Undo takes back whole (ADD-34)', () => {
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    expect(asked).toEqual([{ nodeIds: ['bone.femur.left'], style: 'structure' }]);
    expect(selected()).toEqual(['bone.femur.left']);
    const camera = useCameraStore.getState();
    expect(posesEqual(camera.pose, femurView.pose)).toBe(true);
    // The view is asked to move, and to turn about the structure afterwards.
    expect(camera.moveRequest).toBe(1);
    expect(camera.pivot).toEqual(femurView.centre);
    expect(camera.isDefault).toBe(false);
    expect(history().past.map((command) => command.label)).toEqual(['Select Femur (Left)']);

    actions.undo();
    expect(selected()).toEqual([]);
    expect(useCameraStore.getState().isDefault).toBe(true);
    expect(useCameraStore.getState().moveRequest).toBe(2);
    expect(useCameraStore.getState().pivot).toBeNull();

    actions.redo();
    expect(selected()).toEqual(['bone.femur.left']);
    expect(posesEqual(useCameraStore.getState().pose, femurView.pose)).toBe(true);
    expect(useCameraStore.getState().pivot).toEqual(femurView.centre);
  });

  it('goes to a structure again when it is chosen again after the view has moved (ADD-34)', () => {
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    // Chosen again at once: nothing to do.
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    expect(history().past).toHaveLength(1);
    actions.commitCameraGesture(zoomed);
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    expect(history().past.map((command) => command.label)).toEqual([
      'Select Femur (Left)',
      'Move view',
      'Go to Femur (Left)',
    ]);
    expect(posesEqual(useCameraStore.getState().pose, femurView.pose)).toBe(true);
    actions.undo();
    expect(posesEqual(useCameraStore.getState().pose, zoomed)).toBe(true);
    expect(selected()).toEqual(['bone.femur.left']);
  });

  it('passes on how the view is to go there (a double-click keeps the direction, ADD-30)', () => {
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'keep' });
    expect(asked).toEqual([{ nodeIds: ['bone.femur.left'], style: 'keep' }]);
  });

  it('only selects while the 3D view cannot say where the structure is', () => {
    setCameraFramer(null);
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    expect(selected()).toEqual(['bone.femur.left']);
    expect(useCameraStore.getState().isDefault).toBe(true);
    expect(useCameraStore.getState().moveRequest).toBe(0);
  });

  it('Home clears what the view turns about', () => {
    actions.select('bone.femur.left', 'Femur (Left)', { frame: 'structure' });
    actions.home();
    expect(useCameraStore.getState().isDefault).toBe(true);
    expect(useCameraStore.getState().pivot).toBeNull();
    expect(selected()).toEqual([]);
  });
});

describe('camera actions', () => {
  it('starts in the default anterior view', () => {
    const { pose, isDefault } = useCameraStore.getState();
    expect(isDefault).toBe(true);
    expect(pose.position[2]).toBeGreaterThan(pose.target[2]); // camera in front of the body
    expect(pose.position[0]).toBe(0);
  });

  it('records a finished gesture without asking the view to move again', () => {
    actions.commitCameraGesture(zoomed);
    expect(useCameraStore.getState().isDefault).toBe(false);
    expect(useCameraStore.getState().moveRequest).toBe(0);
    actions.undo();
    expect(posesEqual(useCameraStore.getState().pose, DEFAULT_CAMERA_POSE)).toBe(true);
    expect(useCameraStore.getState().moveRequest).toBe(1);
    actions.redo();
    expect(posesEqual(useCameraStore.getState().pose, zoomed)).toBe(true);
    expect(useCameraStore.getState().moveRequest).toBe(2);
  });

  it('ignores a gesture that ends where it started', () => {
    actions.commitCameraGesture(DEFAULT_CAMERA_POSE);
    expect(history().past).toHaveLength(0);
  });
});

describe('Home', () => {
  it('resets the view and clears the selection in one undoable step', () => {
    actions.select('bone.frontal-bone', 'Frontal Bone');
    actions.commitCameraGesture(zoomed);
    actions.home();
    expect(useCameraStore.getState().isDefault).toBe(true);
    expect(selected()).toEqual([]);
    expect(history().past.at(-1)?.label).toBe('Home');

    actions.undo();
    expect(posesEqual(useCameraStore.getState().pose, zoomed)).toBe(true);
    expect(selected()).toEqual(['bone.frontal-bone']);
  });

  it('first records a camera gesture that has only just ended', () => {
    // The view reports a gesture a moment after it ends. Home arrives within that moment.
    let pending: CameraPose | null = zoomed;
    setCameraGestureFlusher(() => {
      const pose = pending;
      pending = null;
      if (pose) actions.commitCameraGesture(pose);
    });
    actions.home();
    setCameraGestureFlusher(null);
    expect(history().past.map((command) => command.label)).toEqual(['Move view', 'Home']);
    actions.undo();
    expect(posesEqual(useCameraStore.getState().pose, zoomed)).toBe(true);
    actions.undo();
    expect(useCameraStore.getState().isDefault).toBe(true);
  });

  it('leaves hidden structures and systems alone (INT-106)', () => {
    actions.setVisibility(['bone.frontal-bone'], 'hidden', 'Frontal Bone');
    actions.commitCameraGesture(zoomed);
    actions.home();
    expect(useVisibilityStore.getState().overrides).toEqual({ 'bone.frontal-bone': 'hidden' });
    expect(useVisibilityStore.getState().systems['system.skeletal']?.enabled).toBe(true);
  });

  it('does nothing when the view is default and nothing is selected', () => {
    actions.home();
    expect(history().past).toHaveLength(0);
  });
});

describe('visibility', () => {
  const femur = { id: 'bone.femur.left', systemId: 'system.skeletal', layerDepth: 0 };
  const tibia = { id: 'bone.tibia.left', systemId: 'system.skeletal', layerDepth: 0 };
  const muscle = { id: 'bone.x', systemId: 'system.muscular', layerDepth: 0 };
  /** A skeleton of four bones is enough here: the stores know structures by their IDs only. */
  const SKELETON = ['bone.femur.left', 'bone.tibia.left', 'bone.patella.left', 'bone.fibula.left'];
  /** What "Hide others" and "Fade others" are given for the thigh bone. */
  const FEMUR_PLAN = { keepIds: ['bone.femur.left'], otherIds: SKELETON.slice(1) };
  const visibility = () => useVisibilityStore.getState();
  const drawn = (node: typeof femur) =>
    effectiveVisibility(node, visibility().overrides, visibility().systems, visibility().others);
  const labels = (): string[] => history().past.map((command) => command.label);

  it('hides, fades and shows structures with undo', () => {
    actions.setVisibility(['bone.femur.left', 'bone.tibia.left'], 'hidden', 'Leg');
    actions.setVisibility(['bone.tibia.left'], 'faded', 'Tibia (Left)');
    expect(visibility().overrides).toEqual({
      'bone.femur.left': 'hidden',
      'bone.tibia.left': 'faded',
    });
    actions.undo();
    expect(visibility().overrides['bone.tibia.left']).toBe('hidden');
    actions.showHidden(SKELETON);
    expect(visibility().overrides).toEqual({});
    expect(history().past.at(-1)?.label).toBe('Show hidden');
  });

  it('keeps a structure in one of three states (ADD-63)', () => {
    actions.setVisibility(['bone.femur.left'], 'faded', 'Femur (Left)');
    // HIDE on a faded structure hides it; it is no longer faded.
    actions.setVisibility(['bone.femur.left'], 'hidden', 'Femur (Left)');
    expect(visibility().overrides).toEqual({ 'bone.femur.left': 'hidden' });
    // Shown again, it is plain.
    actions.setVisibility(['bone.femur.left'], 'visible', 'Femur (Left)');
    expect(visibility().overrides).toEqual({});
    expect(labels()).toEqual(['Fade Femur (Left)', 'Hide Femur (Left)', 'Show Femur (Left)']);
  });

  it('records nothing when nothing changes', () => {
    actions.setVisibility(['bone.femur.left'], 'visible', 'Femur (Left)');
    actions.showHidden(SKELETON);
    actions.setSystemStep('system.skeletal', 1, 'Show Skeletal', SKELETON);
    actions.show({ showIds: ['bone.femur.left'], systems: [] }, 'Femur (Left)');
    expect(history().past).toHaveLength(0);
  });

  it('computes what the renderer should show', () => {
    const { systems } = visibility();
    expect(effectiveVisibility(femur, {}, systems)).toBe('visible');
    expect(effectiveVisibility(femur, { 'bone.femur.left': 'faded' }, systems)).toBe('faded');
    // A system that is switched off hides its structures whatever their overrides say.
    expect(effectiveVisibility(muscle, {}, systems)).toBe('hidden');
    expect(effectiveVisibility({ ...femur, layerDepth: 2 }, {}, systems)).toBe('hidden');
  });

  it('steps a system off and on, one undo step for each press (ADD-58, ADD-73)', () => {
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(1);
    expect(stepOf(visibility().systems, 'system.muscular')).toBe(0);
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', SKELETON);
    expect(visibility().systems['system.skeletal']?.enabled).toBe(false);
    // A second press at "Off" has nothing to do.
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', SKELETON);
    expect(labels()).toEqual(['Hide Skeletal']);
    actions.setSystemStep('system.skeletal', 1, 'Show Skeletal', SKELETON);
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(1);
    actions.undo();
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(0);
    actions.undo();
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(1);
  });

  it('shows a system whole after it was off, and undoes that step by step (ADD-60)', () => {
    actions.setVisibility(['bone.femur.left'], 'hidden', 'Femur (Left)');
    actions.setVisibility(['bone.tibia.left'], 'faded', 'Tibia (Left)');
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', SKELETON);
    expect(visibility().overrides).toEqual({});
    actions.setSystemStep('system.skeletal', 1, 'Show Skeletal', SKELETON);
    expect(drawn(femur)).toBe('visible');
    expect(drawn(tibia)).toBe('visible');
    // First back to "Off", then to the system as it was, with the same bones hidden.
    actions.undo();
    expect(drawn(femur)).toBe('hidden');
    expect(visibility().overrides).toEqual({});
    actions.undo();
    expect(visibility().systems['system.skeletal']?.enabled).toBe(true);
    expect(visibility().overrides).toEqual({
      'bone.femur.left': 'hidden',
      'bone.tibia.left': 'faded',
    });
  });

  it('reports the badge state of a system', () => {
    const systemOf = (id: string): string =>
      id.startsWith('bone.') ? 'system.skeletal' : 'system.other';
    const overrides = withOverrides({}, ['bone.femur.left'], 'hidden');
    expect(systemHasOverrides('system.skeletal', { overrides, cuts: [] }, systemOf)).toBe(true);
    expect(systemHasOverrides('system.muscular', { overrides, cuts: [] }, systemOf)).toBe(false);
    // A structure that is only faded sets the badge as well (ADD-61).
    const faded = { overrides: { 'bone.femur.left': 'faded' }, cuts: [] } as const;
    expect(systemHasOverrides('system.skeletal', faded, systemOf)).toBe(true);
    const shown = withOverrides(overrides, ['bone.femur.left'], 'visible');
    expect(systemHasOverrides('system.skeletal', { overrides: shown, cuts: [] }, systemOf)).toBe(
      false,
    );
    // A cut hides a part of a structure and counts like the whole (ADD-93).
    const cut = { region: { type: 'planes', planes: [] }, nodeIds: ['bone.femur.left'] } as const;
    expect(systemHasOverrides('system.skeletal', { overrides: {}, cuts: [cut] }, systemOf)).toBe(
      true,
    );
  });

  it('shows a hidden structure that is chosen and leaves the rest hidden (ADD-66)', () => {
    actions.setVisibility(['bone.femur.left', 'bone.tibia.left'], 'hidden', 'Leg');
    actions.select('bone.femur.left', 'Femur (Left)', {
      reveal: { showIds: ['bone.femur.left'], systems: [] },
    });
    expect(visibility().overrides).toEqual({ 'bone.tibia.left': 'hidden' });
    expect(selected()).toEqual(['bone.femur.left']);
    expect(history().past.at(-1)?.label).toBe('Select Femur (Left)');
    // Showing and selecting are one step.
    actions.undo();
    expect(selected()).toEqual([]);
    expect(visibility().overrides).toEqual({
      'bone.femur.left': 'hidden',
      'bone.tibia.left': 'hidden',
    });
  });

  it('leaves a faded structure faded when it is chosen (ADD-62)', () => {
    actions.setVisibility(['bone.femur.left'], 'faded', 'Femur (Left)');
    actions.select('bone.femur.left', 'Femur (Left)', {
      reveal: { showIds: ['bone.femur.left'], systems: [] },
    });
    expect(visibility().overrides).toEqual({ 'bone.femur.left': 'faded' });
  });

  it('brings a structure out of a system that is off (ADD-66)', () => {
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', SKELETON);
    actions.select('bone.femur.left', 'Femur (Left)', {
      reveal: {
        showIds: ['bone.femur.left'],
        systems: [{ systemId: 'system.skeletal', step: 1, hideIds: SKELETON.slice(1) }],
      },
    });
    // The same state as the system switched on with everything else hidden.
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(1);
    expect(drawn(femur)).toBe('visible');
    expect(drawn(tibia)).toBe('hidden');
    expect(Object.keys(visibility().overrides).sort()).toEqual(SKELETON.slice(1).sort());
    // "Show Hidden" then shows the whole system.
    actions.showHidden(SKELETON);
    expect(visibility().overrides).toEqual({});
    actions.undo();
    actions.undo();
    expect(stepOf(visibility().systems, 'system.skeletal')).toBe(0);
    expect(selected()).toEqual([]);
  });

  it('shows without selecting: the eye of a tree row (ADD-67)', () => {
    actions.setVisibility(['bone.femur.left', 'bone.tibia.left'], 'hidden', 'Leg');
    actions.show({ showIds: ['bone.femur.left'], systems: [] }, 'Femur (Left)');
    expect(visibility().overrides).toEqual({ 'bone.tibia.left': 'hidden' });
    expect(selected()).toEqual([]);
    expect(history().past.at(-1)?.label).toBe('Show Femur (Left)');
  });

  it('hides the others, and puts back what that hid when chosen again (ADD-70)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.setVisibility(['bone.tibia.left'], 'hidden', 'Tibia (Left)');
    actions.setVisibility(['bone.patella.left'], 'faded', 'Patella (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().overrides).toEqual({
      'bone.tibia.left': 'hidden',
      'bone.patella.left': 'hidden',
      'bone.fibula.left': 'hidden',
    });
    expect(visibility().others?.kind).toBe('hide');
    expect(history().past.at(-1)?.label).toBe('Hide others');

    // What was hidden before stays hidden; what was faded is faded again.
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().overrides).toEqual({
      'bone.tibia.left': 'hidden',
      'bone.patella.left': 'faded',
    });
    expect(visibility().others).toBeNull();
    expect(history().past.at(-1)?.label).toBe('Show others');
    actions.undo();
    expect(visibility().others?.kind).toBe('hide');
    expect(visibility().overrides['bone.fibula.left']).toBe('hidden');
  });

  it('leaves alone what was brought back in the meantime', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.setVisibility(['bone.tibia.left'], 'faded', 'Tibia (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().overrides).toEqual({ 'bone.tibia.left': 'faded' });
  });

  it('keeps the others hidden when the selection goes (ADD-70)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.clearSelection();
    expect(drawn(tibia)).toBe('hidden');
    expect(visibility().others).toBeNull();
    // Selected again, Hide others is not in force: there is nothing it could put back.
    actions.select('bone.femur.left', 'Femur (Left)');
    expect(visibility().others).toBeNull();
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(drawn(tibia)).toBe('hidden');
    // Undo of the deselection brings the selection back with the command in force.
    actions.undo();
    actions.undo();
    actions.undo();
    actions.undo();
    expect(selected()).toEqual(['bone.femur.left']);
    expect(visibility().others?.kind).toBe('hide');
  });

  it('fades the others for as long as the selection lasts (ADD-69)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    // Nothing is written down for the others: no badge is left behind.
    expect(visibility().overrides).toEqual({});
    expect(drawn(femur)).toBe('visible');
    expect(drawn(tibia)).toBe('faded');
    expect(history().past.at(-1)?.label).toBe('Fade others');

    // A faded other that is clicked becomes the selection, and the fading ends.
    actions.select('bone.tibia.left', 'Tibia (Left)');
    expect(visibility().others).toBeNull();
    expect(drawn(femur)).toBe('visible');
    expect(history().past.at(-1)?.label).toBe('Select Tibia (Left)');
    actions.undo();
    expect(selected()).toEqual(['bone.femur.left']);
    expect(drawn(tibia)).toBe('faded');
  });

  it('ends Fade others when the selection closes, in one undo step (ADD-73)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.clearSelection();
    expect(visibility().others).toBeNull();
    expect(labels()).toEqual(['Select Femur (Left)', 'Fade others', 'Deselect']);
    // Undo brings back the selection together with the faded others.
    actions.undo();
    expect(selected()).toEqual(['bone.femur.left']);
    expect(drawn(tibia)).toBe('faded');
    // One more Undo ends the fading.
    actions.undo();
    expect(selected()).toEqual(['bone.femur.left']);
    expect(drawn(tibia)).toBe('visible');
  });

  it('ends Fade others when chosen again, and with Home', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().others).toBeNull();
    expect(history().past.at(-1)?.label).toBe('Unfade others');
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.home();
    expect(selected()).toEqual([]);
    expect(visibility().others).toBeNull();
    actions.undo();
    expect(visibility().others?.kind).toBe('fade');
  });

  it('replaces one of the two by the other (ADD-68)', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    // The hidden others become faded others ...
    actions.others('fade', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().overrides).toEqual({});
    expect(visibility().others?.kind).toBe('fade');
    expect(drawn(tibia)).toBe('faded');
    // ... and the other way round.
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().others?.kind).toBe('hide');
    expect(drawn(tibia)).toBe('hidden');
  });

  it('makes the node of the command the selection (ADD-72)', () => {
    actions.setVisibility(['bone.femur.left'], 'hidden', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN, {
      showIds: ['bone.femur.left'],
      systems: [],
    });
    expect(selected()).toEqual(['bone.femur.left']);
    // A row that was hidden itself comes into view for it.
    expect(drawn(femur)).toBe('visible');
    expect(drawn(tibia)).toBe('hidden');
    expect(visibility().others?.kind).toBe('hide');
    expect(history().past.at(-1)?.label).toBe('Hide others');
    // One step: selection and hiding go together.
    actions.undo();
    expect(selected()).toEqual([]);
    expect(visibility().overrides).toEqual({ 'bone.femur.left': 'hidden' });
  });

  it('ends "Hide others" of another selection without putting anything back', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.others('fade', 'bone.tibia.left', 'Tibia (Left)', {
      keepIds: ['bone.tibia.left'],
      otherIds: ['bone.femur.left', 'bone.patella.left', 'bone.fibula.left'],
    });
    expect(selected()).toEqual(['bone.tibia.left']);
    expect(visibility().others?.kind).toBe('fade');
    expect(visibility().overrides['bone.patella.left']).toBe('hidden');
  });

  it('forgets "Hide others" when everything is shown again or the system goes off', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.showHidden(SKELETON);
    expect(visibility().others).toBeNull();
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', SKELETON);
    expect(visibility().others).toBeNull();
  });

  it('ends "Hide others" once none of the others is hidden any more, however they came back', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    // One by one, as with the crossed eye of a row (ADD-67): in force until the last is back.
    actions.show({ showIds: ['bone.tibia.left'], systems: [] }, 'Tibia (Left)');
    expect(visibility().others?.kind).toBe('hide');
    actions.setVisibility(['bone.patella.left'], 'faded', 'Patella (Left)');
    expect(visibility().others?.kind).toBe('hide');
    actions.show({ showIds: ['bone.fibula.left'], systems: [] }, 'Fibula (Left)');
    expect(visibility().others).toBeNull();
    // Undo puts the command back in force with the step that ended it.
    actions.undo();
    expect(visibility().others?.kind).toBe('hide');
    actions.redo();

    // All at once, as with the sign for "shown in part" of a row above (ADD-67).
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(history().past.at(-1)?.label).toBe('Hide others');
    actions.show({ showIds: SKELETON, systems: [] }, 'Skeletal System');
    expect(visibility().others).toBeNull();
    // Chosen now, the command hides again: it is not taken for one that is still in force.
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(history().past.at(-1)?.label).toBe('Hide others');
    expect(drawn(tibia)).toBe('hidden');
  });

  it('ends "Hide others" when a row that is chosen was the last thing it had hidden', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', {
      keepIds: ['bone.femur.left'],
      otherIds: ['bone.tibia.left'],
    });
    actions.others('hide', 'bone.tibia.left', 'Tibia (Left)', {
      keepIds: ['bone.tibia.left'],
      otherIds: ['bone.femur.left'],
    });
    // The second command is in force now, for the tibia, with the femur hidden.
    expect(drawn(femur)).toBe('hidden');
    actions.show({ showIds: ['bone.femur.left'], systems: [] }, 'Femur (Left)');
    expect(visibility().others).toBeNull();
  });

  it('leaves hidden what was shown again and then hidden by hand', () => {
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    actions.show({ showIds: ['bone.tibia.left'], systems: [] }, 'Tibia (Left)');
    actions.setVisibility(['bone.tibia.left'], 'hidden', 'Tibia (Left)');
    // Ending the command puts back what it had hidden and still held, not the tibia.
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().overrides).toEqual({ 'bone.tibia.left': 'hidden' });
    expect(visibility().others).toBeNull();
  });

  it('keeps "Hide others" in force where it found the others hidden already (ADD-70)', () => {
    actions.setVisibility(SKELETON.slice(1), 'hidden', 'The rest');
    actions.select('bone.femur.left', 'Femur (Left)');
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().others?.kind).toBe('hide');
    // Ended, it puts nothing back: it had hidden nothing.
    actions.others('hide', 'bone.femur.left', 'Femur (Left)', FEMUR_PLAN);
    expect(visibility().others).toBeNull();
    expect(drawn(tibia)).toBe('hidden');
  });
});

describe('ui store', () => {
  it('toggles panels and remembers expanded tree rows', () => {
    const ui = () => useUiStore.getState();
    ui().togglePanel('tree');
    expect(ui().openPanel).toBe('tree');
    ui().togglePanel('search');
    expect(ui().openPanel).toBe('search');
    ui().togglePanel('search');
    expect(ui().openPanel).toBeNull();

    ui().expandTreeRows(['system.skeletal', 'group.axial-skeleton']);
    ui().setTreeExpanded('group.axial-skeleton', false);
    expect(ui().expandedTreeIds).toEqual({ 'system.skeletal': true });
  });
});

describe('preferences', () => {
  it('loads defaults, saves changes and reads them back', async () => {
    const adapter = new MemoryStorageAdapter();
    await usePreferencesStore.getState().hydrate(adapter);
    expect(usePreferencesStore.getState()).toMatchObject({
      preferences: DEFAULT_PREFERENCES,
      loaded: true,
    });

    usePreferencesStore.getState().update({ quality: 'low' });
    expect(await adapter.get('preferences', 'ui')).toEqual({
      ...DEFAULT_PREFERENCES,
      quality: 'low',
    });

    usePreferencesStore.setState({ preferences: DEFAULT_PREFERENCES, loaded: false });
    await usePreferencesStore.getState().hydrate(adapter);
    expect(usePreferencesStore.getState().preferences.quality).toBe('low');
  });

  it('ignores stored preferences from an incompatible version', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set('preferences', 'ui', { quality: 'ultra', theme: 'light' });
    await usePreferencesStore.getState().hydrate(adapter);
    expect(usePreferencesStore.getState().preferences).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('cuts (F-35, D-74)', () => {
  const region = { type: 'planes', planes: [[0, 1, 0, -1]] } as const;
  const cuts = () => useVisibilityStore.getState().cuts;

  it('are steps for Undo like every other change of what is shown', () => {
    actions.cut({ region, nodeIds: ['bone.femur.left'] }, 'Femur (Left)');
    actions.cut({ region, nodeIds: ['bone.femur.left', 'bone.tibia.left'] }, '2 structures');
    expect(cuts()).toHaveLength(2);
    expect(history().past.map((step) => step.label)).toEqual([
      'Cut Femur (Left)',
      'Cut 2 structures',
    ]);
    actions.undo();
    expect(cuts()).toHaveLength(1);
    actions.redo();
    actions.clearCuts();
    expect(cuts()).toHaveLength(0);
    actions.undo();
    expect(cuts()).toHaveLength(2);
    // A cut that takes a piece of nothing is none.
    actions.cut({ region, nodeIds: [] }, 'nothing');
    expect(cuts()).toHaveLength(2);
  });

  it('are made whole by "Show hidden", and forgotten when the system is switched off (ADD-93)', () => {
    actions.cut({ region, nodeIds: ['bone.femur.left', 'bone.tibia.left'] }, '2 structures');
    actions.showHidden(['bone.femur.left']);
    expect(cuts()).toEqual([{ region, nodeIds: ['bone.tibia.left'] }]);
    actions.setSystemStep('system.skeletal', 0, 'Hide Skeletal', ['bone.tibia.left']);
    expect(cuts()).toEqual([]);
    actions.undo();
    expect(cuts()).toHaveLength(1);
  });
});

describe('what is written and drawn on the view', () => {
  const label = (id: string) =>
    ({
      id,
      nodeId: 'bone.femur.left',
      point: [0.1, 0.6, 0],
      side: 'left',
      pose: DEFAULT_CAMERA_POSE,
    }) as const;
  const notes = () => useAnnotationsStore.getState();

  it('makes the last label the bright one, and puts that back with Undo (ADD-86)', () => {
    actions.addLabel(label('a'), 'Femur (Left)');
    actions.addLabel(label('b'), 'Femur (Left)');
    expect(notes().activeLabelId).toBe('b');
    actions.undo();
    expect(notes().activeLabelId).toBe('a');
    actions.redo();
    actions.removeLabel('b', 'Femur (Left)');
    expect(notes().labels.map(({ id }) => id)).toEqual(['a']);
    expect(notes().activeLabelId).toBeNull();
  });

  it('goes back to the view of a label that is chosen (ADD-91)', () => {
    actions.addLabel(label('a'), 'Femur (Left)');
    actions.addLabel(label('b'), 'Femur (Left)');
    actions.commitCameraGesture(zoomed);
    actions.chooseLabel(label('a'), 'Femur (Left)');
    expect(useCameraStore.getState().pose).toEqual(DEFAULT_CAMERA_POSE);
    expect(notes().activeLabelId).toBe('a');
    actions.undo();
    expect(useCameraStore.getState().pose).toEqual(zoomed);
    // In the view it was made in, choosing a label moves nothing and records nothing.
    actions.redo();
    const steps = history().past.length;
    actions.chooseLabel(label('b'), 'Femur (Left)');
    expect(history().past).toHaveLength(steps);
    expect(notes().activeLabelId).toBe('b');
  });

  it('changes one kind and leaves the others alone', () => {
    actions.addLabel(label('a'), 'Femur (Left)');
    const stroke = { id: 's', colour: '#fff', width: 4, opacity: 1, points: [[0, 0]] } as const;
    actions.annotate('Draw on the screen', { screenStrokes: [stroke] });
    actions.undo();
    expect(notes().screenStrokes).toEqual([]);
    expect(notes().labels).toHaveLength(1);
    expect(notes().activeLabelId).toBe('a');
  });
});
