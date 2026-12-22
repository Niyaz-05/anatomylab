import { type CameraPose, DEFAULT_CAMERA_POSE, posesEqual, useCameraStore } from './camera';
import { type Command, composeCommands, useHistoryStore } from './history';
import { useSelectionStore } from './selection';
import {
  type EffectiveVisibility,
  useVisibilityStore,
  type VisibilityOverride,
  withOverrides,
} from './visibility';

/**
 * Undoable user actions. Components call these instead of the low-level store
 * setters, so every change of selection, camera or visibility lands in the
 * history (DR-25) and Undo / Redo treat them all alike (F-32, INT-107).
 */

const execute = (command: Command): void => {
  useHistoryStore.getState().execute(command);
};

/**
 * The 3D view reports a camera gesture a moment after the view has come to
 * rest. An action that arrives within that moment must get the report first:
 * otherwise it would start from the pose before the gesture, and the gesture
 * would be missing from the history. The view registers how to ask for it.
 */
let flushCameraGesture: () => void = () => undefined;

export function setCameraGestureFlusher(flush: (() => void) | null): void {
  flushCameraGesture = flush ?? (() => undefined);
}

function selectionCommand(label: string, next: readonly string[]): Command {
  const before = useSelectionStore.getState().selectedIds;
  return {
    label,
    apply: () => {
      useSelectionStore.getState().replace(next);
    },
    revert: () => {
      useSelectionStore.getState().replace(before);
    },
  };
}

function cameraCommand(label: string, next: CameraPose, viewAlreadyThere: boolean): Command {
  const before = useCameraStore.getState().pose;
  return {
    label,
    apply: (isRedo) => {
      // After a gesture the view is already at `next`; only a redo has to move it.
      useCameraStore.getState().setPose(next, { moveView: isRedo || !viewAlreadyThere });
    },
    revert: () => {
      useCameraStore.getState().setPose(before, { moveView: true });
    },
  };
}

function overridesCommand(
  label: string,
  nodeIds: readonly string[],
  state: EffectiveVisibility,
): Command {
  const before = useVisibilityStore.getState().overrides;
  const after = withOverrides(before, nodeIds, state);
  return {
    label,
    apply: () => {
      useVisibilityStore.getState().replaceOverrides(after);
    },
    revert: () => {
      useVisibilityStore.getState().replaceOverrides(before);
    },
  };
}

export const actions = {
  /** Selects one node. Selecting what is already selected records nothing. */
  select(nodeId: string, name: string): void {
    flushCameraGesture();
    const current = useSelectionStore.getState().selectedIds;
    if (current.length === 1 && current[0] === nodeId) return;
    execute(selectionCommand(`Select ${name}`, [nodeId]));
  },

  clearSelection(): void {
    flushCameraGesture();
    if (useSelectionStore.getState().selectedIds.length === 0) return;
    execute(selectionCommand('Deselect', []));
  },

  /** Records a camera move once the gesture that made it has ended: one gesture, one undo step. */
  commitCameraGesture(pose: CameraPose): void {
    if (posesEqual(pose, useCameraStore.getState().pose)) return;
    execute(cameraCommand('Move view', pose, true));
  },

  /**
   * Home, as checked in the reference app on 2026-12-22: the view returns to
   * the anterior default and the selection is cleared in one step. Systems and
   * hidden or faded structures are left as they are (INT-106).
   */
  home(): void {
    flushCameraGesture();
    const steps: Command[] = [];
    if (!useCameraStore.getState().isDefault) {
      steps.push(cameraCommand('Reset view', DEFAULT_CAMERA_POSE, false));
    }
    if (useSelectionStore.getState().selectedIds.length > 0) {
      steps.push(selectionCommand('Deselect', []));
    }
    if (steps.length > 0) execute(composeCommands('Home', steps));
  },

  /** Hides, fades or shows the given structures. */
  setVisibility(nodeIds: readonly string[], state: EffectiveVisibility, name: string): void {
    flushCameraGesture();
    if (nodeIds.length === 0) return;
    const verb = state === 'hidden' ? 'Hide' : state === 'faded' ? 'Fade' : 'Show';
    execute(overridesCommand(`${verb} ${name}`, nodeIds, state));
  },

  /** "Show Hidden": removes every override of the given structures. */
  clearOverrides(nodeIds: readonly string[]): void {
    flushCameraGesture();
    const overrides = useVisibilityStore.getState().overrides;
    const affected = nodeIds.filter((id): boolean => overrides[id] !== undefined);
    if (affected.length === 0) return;
    execute(overridesCommand('Show hidden', affected, 'visible'));
  },

  setSystemEnabled(systemId: string, enabled: boolean, name: string): void {
    flushCameraGesture();
    const before = useVisibilityStore.getState().systems;
    const current = before[systemId] ?? { enabled: false, depth: 0 };
    if (current.enabled === enabled) return;
    const after = { ...before, [systemId]: { ...current, enabled } };
    execute({
      label: `${enabled ? 'Show' : 'Hide'} ${name}`,
      apply: () => {
        useVisibilityStore.getState().replaceSystems(after);
      },
      revert: () => {
        useVisibilityStore.getState().replaceSystems(before);
      },
    });
  },

  undo(): void {
    flushCameraGesture();
    useHistoryStore.getState().undo();
  },

  redo(): void {
    flushCameraGesture();
    useHistoryStore.getState().redo();
  },
};

export type { VisibilityOverride };

/** Puts every store back to its initial state. For tests and for "start over". */
export function resetModelState(): void {
  useSelectionStore.getState().replace([]);
  useCameraStore.setState({ pose: DEFAULT_CAMERA_POSE, moveRequest: 0, isDefault: true });
  useVisibilityStore.setState({
    overrides: {},
    systems: { 'system.skeletal': { enabled: true, depth: 0 } },
  });
  useHistoryStore.getState().clear();
}
