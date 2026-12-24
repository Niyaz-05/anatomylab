import {
  type CameraPose,
  DEFAULT_CAMERA_POSE,
  posesEqual,
  useCameraStore,
  type Vec3,
} from './camera';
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

/**
 * How the view is to go to a structure. "structure": the way the reference
 * shows it when it is chosen in the tree, from its own side (ADD-34 to
 * ADD-38). "keep": without turning, as after a double-click (ADD-30).
 */
export type FrameStyle = 'structure' | 'keep';

/** The view that shows a structure, and the middle of that structure. */
export interface CameraFraming {
  readonly pose: CameraPose;
  readonly centre: Vec3;
}

type CameraFramer = (nodeIds: readonly string[], style: FrameStyle) => CameraFraming | null;

/**
 * Only the 3D view knows where a structure is and how large the picture is,
 * so it registers how to work out the view that shows one. Until it has (the
 * model is still loading), a selection selects without moving the camera.
 */
let frameCamera: CameraFramer = () => null;

export function setCameraFramer(framer: CameraFramer | null): void {
  frameCamera = framer ?? (() => null);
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

function framingCommand(label: string, framing: CameraFraming): Command {
  const before = useCameraStore.getState().pose;
  return {
    label,
    apply: () => {
      useCameraStore.getState().setPose(framing.pose, { moveView: true, pivot: framing.centre });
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
  /**
   * Selects one node. With `frame`, the view goes to it as well: the tree, the
   * breadcrumb and a double-click do that (ADD-30, ADD-34, INT-020); a single
   * click on the model does not (ADD-28). Selection and camera move are one
   * step for Undo: our design, how the reference undoes them was not recorded.
   * Selecting what is already selected records nothing, unless the view moves.
   */
  select(nodeId: string, name: string, options: { frame?: FrameStyle } = {}): void {
    flushCameraGesture();
    const current = useSelectionStore.getState().selectedIds;
    const steps: Command[] = [];
    if (current.length !== 1 || current[0] !== nodeId) {
      steps.push(selectionCommand(`Select ${name}`, [nodeId]));
    }
    const framing = options.frame ? frameCamera([nodeId], options.frame) : null;
    if (framing && !posesEqual(framing.pose, useCameraStore.getState().pose)) {
      steps.push(framingCommand(`Go to ${name}`, framing));
    }
    const [first] = steps;
    if (!first) return;
    execute(steps.length === 1 ? first : composeCommands(first.label, steps));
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
  useCameraStore.setState({
    pose: DEFAULT_CAMERA_POSE,
    moveRequest: 0,
    isDefault: true,
    pivot: null,
  });
  useVisibilityStore.setState({
    overrides: {},
    systems: { 'system.skeletal': { enabled: true, depth: 0 } },
  });
  useHistoryStore.getState().clear();
}
