import { type Annotations, type Label, NO_ANNOTATIONS, useAnnotationsStore } from './annotations';
import {
  type CameraPose,
  DEFAULT_CAMERA_POSE,
  posesEqual,
  useCameraStore,
  type Vec3,
} from './camera';
import { type Command, composeCommands, useHistoryStore } from './history';
import { resetSceneState, useSceneStore } from './scene';
import { useSelectionStore } from './selection';
import {
  type Cut,
  DEFAULT_SYSTEMS,
  type EffectiveVisibility,
  NO_CUTS,
  type OthersPlan,
  type Region,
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
export type FrameStyle =
  | 'structure'
  | 'keep'
  /** A level view of something by itself, from that side of the body (ADD-100). */
  | 'front'
  | 'back'
  /** From a direction given by its angles, in radians (see the viewer). */
  | { readonly theta: number; readonly phi: number };

/** The view that shows a structure, and the middle of that structure. */
export interface CameraFraming {
  readonly pose: CameraPose;
  readonly centre: Vec3;
}

type CameraFramer = (nodeIds: readonly string[], style: FrameStyle) => CameraFraming | null;

/**
 * Only the 3D view knows where a structure is and how large the picture is,
 * so it registers how to work out the view that shows one.
 */
let framer: CameraFramer | null = null;
const frameCamera: CameraFramer = (nodeIds, style) => framer?.(nodeIds, style) ?? null;

/**
 * The view that was asked for while the model was still loading. It is worked
 * out as soon as the 3D view is there; the last one that was asked for counts.
 */
let awaited: (() => void) | null = null;

export function setCameraFramer(next: CameraFramer | null): void {
  framer = next;
  if (!framer) return;
  const go = awaited;
  awaited = null;
  go?.();
}

function goTo(framing: CameraFraming | null): void {
  if (!framing) return;
  useCameraStore.getState().setPose(framing.pose, { moveView: true, pivot: framing.centre });
}

/** Goes to a view that cannot be worked out yet, as part of a step for Undo. */
function awaitedCommand(label: string, go: () => void): Command {
  const before = useCameraStore.getState().pose;
  return {
    label,
    apply: () => {
      if (framer) go();
      else awaited = go;
    },
    revert: () => {
      awaited = null;
      useCameraStore.getState().setPose(before, { moveView: true });
    },
  };
}

/** Where Home leads in the region in view, once that can be worked out. */
function giveRegionHome(framing: CameraFraming | null): void {
  const { region } = useVisibilityStore.getState();
  if (framing && region) useVisibilityStore.setState({ region: { ...region, home: framing.pose } });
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
  const { overrides, systems, others, cuts, region } = useVisibilityStore.getState();
  return { overrides, systems, others, cuts, region };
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

/** The view Home leads to: that of the region that is shown, or of the whole body. */
export const homePose = (): CameraPose =>
  useVisibilityStore.getState().region?.home ?? useSceneStore.getState().home;

/** What of the writing goes when another part of the body is shown: labels and lines on bones (ADD-100). */
const OFF_THE_BODY = { labels: NO_ANNOTATIONS.labels, modelStrokes: NO_ANNOTATIONS.modelStrokes };

/** The step that takes labels and lines on bones away; null while there are none. */
function bodyCleared(label: string): Command | null {
  const { labels, modelStrokes } = useAnnotationsStore.getState();
  if (labels.length === 0 && modelStrokes.length === 0) return null;
  return annotationCommand(label, OFF_THE_BODY, null);
}

/** A whole view as a screen of the library puts it back (D-85). */
export interface WholeView {
  /** Its region needs no `home`: that is worked out here. */
  readonly visibility: VisibilitySnapshot;
  /** What the region is framed by. */
  readonly regionNodeIds?: readonly string[] | undefined;
  readonly annotations: Partial<Annotations>;
  /** Where the view stands, or what it is made to show. */
  readonly pose?: CameraPose | undefined;
  readonly frame?: { readonly nodeIds: readonly string[]; readonly from: FrameStyle } | undefined;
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
    const { frame } = options;
    if (!framer && changes && frame) {
      steps.push(
        awaitedCommand(`Go to ${name}`, () => {
          goTo(frameCamera([nodeId], frame));
        }),
      );
    }
    executeAll(steps, changes ? `Select ${name}` : undefined);
  },

  clearSelection(): void {
    flushCameraGesture();
    if (useSelectionStore.getState().selectedIds.length === 0) return;
    awaited = null;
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
    const home = homePose();
    if (!posesEqual(useCameraStore.getState().pose, home)) {
      steps.push(cameraCommand('Reset view', home, false));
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

  /** The same for several at once, as one step for Undo: the row of a system with two buttons. */
  setSystemSteps(
    changes: readonly {
      readonly systemId: string;
      readonly step: number;
      readonly structureIds: readonly string[];
    }[],
    label: string,
  ): void {
    flushCameraGesture();
    const next = changes.reduce(
      (snapshot, { systemId, step, structureIds }) =>
        withSystemStep(snapshot, systemId, step, structureIds),
      visibilityNow(),
    );
    const command = visibilityCommand(label, next);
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

  /**
   * Shows a region of the body by itself, or with null the whole body again
   * (F-23, ADD-100). A region opens from its side, framed; the whole body keeps
   * the view as it is (INT-119). What was hidden, faded or cut is shown, the
   * selection ends, and labels and lines on bones go; notes on the screen
   * stay. All of it is one step for Undo, which the reference offers as well.
   */
  openRegion(
    region: Omit<Region, 'home'> | null,
    title: string,
    view: 'front' | 'back',
    nodeIds: readonly string[],
  ): void {
    flushCameraGesture();
    const label = `Open ${title}`;
    const framing = region ? frameCamera(nodeIds, view) : null;
    const steps: Command[] = [];
    const shown = visibilityCommand(label, {
      overrides: {},
      systems: { ...visibilityNow().systems, ...DEFAULT_SYSTEMS },
      others: null,
      cuts: NO_CUTS,
      region: region ? { ...region, home: framing?.pose ?? null } : null,
    });
    if (shown) steps.push(shown);
    if (useSelectionStore.getState().selectedIds.length > 0) {
      steps.push(selectionCommand(label, []));
    }
    const cleared = bodyCleared(label);
    if (cleared) steps.push(cleared);
    if (framing) steps.push(framingCommand(label, framing));
    awaited = null;
    if (!framer && region) {
      steps.push(
        awaitedCommand(label, () => {
          const late = frameCamera(nodeIds, view);
          giveRegionHome(late);
          goTo(late);
        }),
      );
    }
    executeAll(steps, label);
  },

  /** Puts a view of the library in place, as one step for Undo (F-43, D-84, D-85). */
  openView(title: string, view: WholeView): void {
    flushCameraGesture();
    const label = `Open ${title}`;
    const { region } = view.visibility;
    const home = region ? (frameCamera(view.regionNodeIds ?? [], 'front')?.pose ?? null) : null;
    const steps: Command[] = [];
    const shown = visibilityCommand(label, {
      ...view.visibility,
      region: region ? { ...region, home } : null,
    });
    if (shown) steps.push(shown);
    if (useSelectionStore.getState().selectedIds.length > 0) {
      steps.push(selectionCommand(label, []));
    }
    steps.push(annotationCommand(label, view.annotations, null));
    if (view.pose) steps.push(cameraCommand(label, view.pose, false));
    else if (view.frame) {
      const framing = frameCamera(view.frame.nodeIds, view.frame.from);
      if (framing) steps.push(framingCommand(label, framing));
    }
    awaited = null;
    const { frame } = view;
    if (!framer && (region || frame)) {
      steps.push(
        awaitedCommand(label, () => {
          giveRegionHome(frameCamera(view.regionNodeIds ?? [], 'front'));
          if (!view.pose && frame) goTo(frameCamera(frame.nodeIds, frame.from));
        }),
      );
    }
    executeAll(steps, label);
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
  awaited = null;
  useSelectionStore.getState().replace([]);
  resetSceneState();
  useCameraStore.setState({
    pose: DEFAULT_CAMERA_POSE,
    moveRequest: 0,
    pivot: null,
  });
  useVisibilityStore.setState({
    overrides: {},
    systems: DEFAULT_SYSTEMS,
    others: null,
    cuts: NO_CUTS,
    region: null,
  });
  useAnnotationsStore.setState({ ...NO_ANNOTATIONS, activeLabelId: null });
  useHistoryStore.getState().clear();
}
