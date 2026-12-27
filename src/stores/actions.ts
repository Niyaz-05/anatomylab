import { type Annotations, type Label, NO_ANNOTATIONS, useAnnotationsStore } from './annotations';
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
  type Cut,
  DEFAULT_SYSTEMS,
  type EffectiveVisibility,
  NO_CUTS,
  type OthersPlan,
  type Reveal,
  sameVisibility,
  useVisibilityStore,
  type VisibilityOverride,
  type VisibilitySnapshot,
  withFadeOthers,
  withHideOthers,
  withOthersSettled,
  withoutOthers,
  withOverrides,
  withReveal,
  withShown,
  withSystemStep,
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

const visibilityNow = (): VisibilitySnapshot => {
  const { overrides, systems, others, cuts } = useVisibilityStore.getState();
  return { overrides, systems, others, cuts };
};

/**
 * A change of what is drawn: overrides, systems and the "others" command
 * together, so that one Undo puts all of it back. Null when nothing changes.
 * Every change passes here, so this is where "Hide others" is ended once
 * nothing of the others is hidden any more (`withOthersSettled`).
 */
function visibilityCommand(label: string, change: VisibilitySnapshot): Command | null {
  const before = visibilityNow();
  const after = withOthersSettled(change);
  if (sameVisibility(before, after)) return null;
  return {
    label,
    apply: () => {
      useVisibilityStore.getState().replace(after);
    },
    revert: () => {
      useVisibilityStore.getState().replace(before);
    },
  };
}

/**
 * A change of what is written and drawn on the view. `activeLabelId` is given
 * where the change also decides which label is the bright one.
 */
function annotationCommand(
  label: string,
  change: Partial<Annotations>,
  activeLabelId?: string | null,
): Command {
  const state = useAnnotationsStore.getState();
  const before: Partial<Annotations> = Object.fromEntries(
    (Object.keys(change) as (keyof Annotations)[]).map((key) => [key, state[key]]),
  );
  const activeBefore = state.activeLabelId;
  const put = (what: Partial<Annotations>, active: string | null): void => {
    const store = useAnnotationsStore.getState();
    store.change(what);
    if (activeLabelId !== undefined) store.setActiveLabel(active);
  };
  return {
    label,
    apply: () => {
      put(change, activeLabelId ?? null);
    },
    revert: () => {
      put(before, activeBefore);
    },
  };
}

/** Runs the steps as one action. The first step names it unless a label is given. */
function executeAll(steps: readonly Command[], label?: string): void {
  const [first] = steps;
  if (!first) return;
  execute(
    steps.length === 1 && label === undefined
      ? first
      : composeCommands(label ?? first.label, steps),
  );
}

/**
 * The step that ends "Fade others" when the selection it was chosen for goes
 * (ADD-69). What "Hide others" hid stays hidden (ADD-70).
 */
function othersEndCommand(label: string): Command | null {
  return visibilityCommand(label, withoutOthers(visibilityNow(), false));
}

export interface SelectOptions {
  frame?: FrameStyle;
  /** What has to come into view with the selection (DR-27). */
  reveal?: Reveal;
}

export const actions = {
  /**
   * Selects one node. With `frame`, the view goes to it as well: the tree, the
   * breadcrumb and a double-click do that (ADD-30, ADD-34, INT-020); a single
   * click on the model does not (ADD-28). With `reveal`, a structure that is
   * hidden, or whose system is switched off, is shown (ADD-66). Selection,
   * showing and camera move are one step for Undo: our design, how the
   * reference undoes them together was not recorded.
   * Selecting what is already selected records nothing, unless something moves.
   */
  select(nodeId: string, name: string, options: SelectOptions = {}): void {
    flushCameraGesture();
    const current = useSelectionStore.getState().selectedIds;
    const changes = current.length !== 1 || current[0] !== nodeId;
    const steps: Command[] = [];
    let visibility = visibilityNow();
    if (changes) visibility = withoutOthers(visibility, false);
    if (options.reveal) visibility = withReveal(visibility, options.reveal);
    const shown = visibilityCommand(`Show ${name}`, visibility);
    if (shown) steps.push(shown);
    if (changes) steps.push(selectionCommand(`Select ${name}`, [nodeId]));
    const framing = options.frame ? frameCamera([nodeId], options.frame) : null;
    if (framing && !posesEqual(framing.pose, useCameraStore.getState().pose)) {
      steps.push(framingCommand(`Go to ${name}`, framing));
    }
    executeAll(steps, changes ? `Select ${name}` : undefined);
  },

  clearSelection(): void {
    flushCameraGesture();
    if (useSelectionStore.getState().selectedIds.length === 0) return;
    const ended = othersEndCommand('Deselect');
    executeAll([...(ended ? [ended] : []), selectionCommand('Deselect', [])], 'Deselect');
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
      const ended = othersEndCommand('Deselect');
      if (ended) steps.push(ended);
      steps.push(selectionCommand('Deselect', []));
    }
    if (steps.length > 0) execute(composeCommands('Home', steps));
  },

  /**
   * Hides, fades or shows the given structures. A structure is in one of the
   * three states: hiding a faded one hides it, and showing it again shows it
   * plain (ADD-63).
   */
  setVisibility(nodeIds: readonly string[], state: EffectiveVisibility, name: string): void {
    flushCameraGesture();
    if (nodeIds.length === 0) return;
    const verb = state === 'hidden' ? 'Hide' : state === 'faded' ? 'Fade' : 'Show';
    const now = visibilityNow();
    const command = visibilityCommand(`${verb} ${name}`, {
      ...now,
      overrides: withOverrides(now.overrides, nodeIds, state),
    });
    if (command) execute(command);
  },

  /** Brings structures into view without selecting them: the crossed eye of a tree row (ADD-67). */
  show(reveal: Reveal, name: string): void {
    flushCameraGesture();
    const command = visibilityCommand(`Show ${name}`, withReveal(visibilityNow(), reveal));
    if (command) execute(command);
  },

  /** "Show Hidden": shows the given structures again, hidden and faded alike (F-30, ADD-61). */
  showHidden(nodeIds: readonly string[]): void {
    flushCameraGesture();
    const command = visibilityCommand('Show hidden', withShown(visibilityNow(), nodeIds));
    if (command) execute(command);
  },

  /**
   * Sets the step of a system: 0 is "Off", n shows its first n layers (F-31).
   * `structureIds` are the structures of the system; see `withSystemStep`.
   */
  setSystemStep(
    systemId: string,
    step: number,
    label: string,
    structureIds: readonly string[],
  ): void {
    flushCameraGesture();
    const command = visibilityCommand(
      label,
      withSystemStep(visibilityNow(), systemId, step, structureIds),
    );
    if (command) execute(command);
  },

  /**
   * "Hide others" or "Fade others" for a node (F-28). Choosing the one that is
   * in force ends it; choosing the other one replaces it (ADD-68). A node that
   * is not the selection becomes it: the command of a tree row does that in
   * the reference (ADD-72), and with `reveal` it comes into view first. All of
   * it is one step for Undo.
   */
  others(
    kind: 'hide' | 'fade',
    nodeId: string,
    name: string,
    plan: OthersPlan,
    reveal?: Reveal,
  ): void {
    flushCameraGesture();
    const current = useSelectionStore.getState().selectedIds;
    const selected = current.length === 1 && current[0] === nodeId;
    const now = visibilityNow();
    const inForce = selected && now.others?.kind === kind;
    // What is in force for this selection is taken back; for another one it only ends.
    let next = withoutOthers(now, selected);
    if (!inForce) {
      if (reveal) next = withReveal(next, reveal);
      next = kind === 'hide' ? withHideOthers(next, plan) : withFadeOthers(next, plan);
    }
    const label = inForce
      ? kind === 'hide'
        ? 'Show others'
        : 'Unfade others'
      : kind === 'hide'
        ? 'Hide others'
        : 'Fade others';
    const steps: Command[] = [];
    const change = visibilityCommand(label, next);
    if (change) steps.push(change);
    if (!selected) steps.push(selectionCommand(`Select ${name}`, [nodeId]));
    executeAll(steps, label);
  },

  /** Takes a piece away from some structures (F-35, D-74). */
  cut(cut: Cut, name: string): void {
    flushCameraGesture();
    if (cut.nodeIds.length === 0) return;
    const now = visibilityNow();
    const command = visibilityCommand(`Cut ${name}`, { ...now, cuts: [...now.cuts, cut] });
    if (command) execute(command);
  },

  /** Makes everything that was cut whole again (ADD-93). */
  clearCuts(): void {
    flushCameraGesture();
    const now = visibilityNow();
    if (now.cuts.length === 0) return;
    const command = visibilityCommand('Clear all cuts', { ...now, cuts: NO_CUTS });
    if (command) execute(command);
  },

  /** Puts a label on the view; it is the bright one then (ADD-86). */
  addLabel(label: Label, name: string): void {
    flushCameraGesture();
    const labels = [...useAnnotationsStore.getState().labels, label];
    execute(annotationCommand(`Label ${name}`, { labels }, label.id));
  },

  removeLabel(labelId: string, name: string): void {
    flushCameraGesture();
    const labels = useAnnotationsStore.getState().labels.filter((label) => label.id !== labelId);
    execute(annotationCommand(`Remove the label ${name}`, { labels }, null));
  },

  /**
   * A click on a label: it becomes the bright one, and the view goes back to
   * where the label was made (ADD-91). Only the move of the view is a step for
   * Undo; which label is bright is not (our design).
   */
  chooseLabel(label: Label, name: string): void {
    flushCameraGesture();
    useAnnotationsStore.getState().setActiveLabel(label.id);
    if (!posesEqual(label.pose, useCameraStore.getState().pose)) {
      execute(cameraCommand(`Go to the label ${name}`, label.pose, false));
    }
  },

  /** Any other change of what is written and drawn on the view, as one step for Undo. */
  annotate(label: string, change: Partial<Annotations>): void {
    flushCameraGesture();
    execute(annotationCommand(label, change));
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
    systems: DEFAULT_SYSTEMS,
    others: null,
    cuts: NO_CUTS,
  });
  useAnnotationsStore.setState({ ...NO_ANNOTATIONS, activeLabelId: null });
  useHistoryStore.getState().clear();
}
