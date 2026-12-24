import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorageAdapter } from '@/platform/storage';
import {
  actions,
  type CameraFraming,
  resetModelState,
  setCameraFramer,
  setCameraGestureFlusher,
} from './actions';
import { type CameraPose, DEFAULT_CAMERA_POSE, posesEqual, useCameraStore } from './camera';
import { composeCommands, HISTORY_LIMIT, useHistoryStore } from './history';
import { DEFAULT_PREFERENCES, usePreferencesStore } from './preferences';
import { useSelectionStore } from './selection';
import { useUiStore } from './ui';
import {
  effectiveVisibility,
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
  const muscle = { id: 'bone.x', systemId: 'system.muscular', layerDepth: 0 };

  it('hides, fades and shows structures with undo', () => {
    actions.setVisibility(['bone.femur.left', 'bone.tibia.left'], 'hidden', 'Leg');
    actions.setVisibility(['bone.tibia.left'], 'faded', 'Tibia (Left)');
    expect(useVisibilityStore.getState().overrides).toEqual({
      'bone.femur.left': 'hidden',
      'bone.tibia.left': 'faded',
    });
    actions.undo();
    expect(useVisibilityStore.getState().overrides['bone.tibia.left']).toBe('hidden');
    actions.clearOverrides(['bone.femur.left', 'bone.tibia.left', 'bone.patella.left']);
    expect(useVisibilityStore.getState().overrides).toEqual({});
    expect(history().past.at(-1)?.label).toBe('Show hidden');
  });

  it('computes what the renderer should show', () => {
    const { systems } = useVisibilityStore.getState();
    expect(effectiveVisibility(femur, {}, systems)).toBe('visible');
    expect(effectiveVisibility(femur, { 'bone.femur.left': 'faded' }, systems)).toBe('faded');
    // A system that is switched off hides its structures whatever their overrides say.
    expect(effectiveVisibility(muscle, {}, systems)).toBe('hidden');
    expect(effectiveVisibility({ ...femur, layerDepth: 2 }, {}, systems)).toBe('hidden');
  });

  it('switches a system on and off with undo', () => {
    actions.setSystemEnabled('system.skeletal', false, 'Skeletal System');
    expect(useVisibilityStore.getState().systems['system.skeletal']?.enabled).toBe(false);
    actions.setSystemEnabled('system.skeletal', false, 'Skeletal System');
    expect(history().past).toHaveLength(1);
    actions.undo();
    expect(useVisibilityStore.getState().systems['system.skeletal']?.enabled).toBe(true);
  });

  it('reports the badge state of a system', () => {
    const systemOf = (id: string): string =>
      id.startsWith('bone.') ? 'system.skeletal' : 'system.other';
    const overrides = withOverrides({}, ['bone.femur.left'], 'hidden');
    expect(systemHasOverrides('system.skeletal', overrides, systemOf)).toBe(true);
    expect(systemHasOverrides('system.muscular', overrides, systemOf)).toBe(false);
    expect(
      systemHasOverrides(
        'system.skeletal',
        withOverrides(overrides, ['bone.femur.left'], 'visible'),
        systemOf,
      ),
    ).toBe(false);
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
