import { type Annotations, NO_ANNOTATIONS, useAnnotationsStore } from '@/stores/annotations';
import { type CameraPose, useCameraStore } from '@/stores/camera';
import { type Command, useHistoryStore } from '@/stores/history';
import { useSceneStore } from '@/stores/scene';
import { useSelectionStore } from '@/stores/selection';
import {
  NO_CUTS,
  type SystemMap,
  useVisibilityStore,
  type VisibilitySnapshot,
} from '@/stores/visibility';

/**
 * Each model keeps what belongs to it: the view, the selection, what is
 * hidden, cut or written on it, and its own steps for Undo. While another
 * model is in view all of it is put aside, and it is there again when the
 * model comes back: in the reference the body was found with the camera it
 * had been left with (INT-119).
 *
 * That the rest comes back too, and that Undo does not cross from one model to
 * the other, is our design (not observed).
 */
interface Parked {
  readonly pose: CameraPose;
  readonly selectedIds: readonly string[];
  readonly visibility: VisibilitySnapshot;
  readonly annotations: Annotations;
  readonly past: readonly Command[];
  readonly future: readonly Command[];
}

const parked = new Map<string, Parked>();

function stateNow(): Parked {
  const { overrides, systems, others, cuts, region } = useVisibilityStore.getState();
  const { labels, screenStrokes, modelStrokes, textBoxes, sketches, imports } =
    useAnnotationsStore.getState();
  const { past, future } = useHistoryStore.getState();
  return {
    pose: useCameraStore.getState().pose,
    selectedIds: useSelectionStore.getState().selectedIds,
    visibility: { overrides, systems, others, cuts, region },
    annotations: { labels, screenStrokes, modelStrokes, textBoxes, sketches, imports },
    past,
    future,
  };
}

const fresh = (systems: SystemMap, home: CameraPose): Parked => ({
  pose: home,
  selectedIds: [],
  visibility: { overrides: {}, systems, others: null, cuts: NO_CUTS, region: null },
  annotations: NO_ANNOTATIONS,
  past: [],
  future: [],
});

/** Puts the model in view aside and the other one in its place. */
export function parkAndSwitch(modelId: string, systems: SystemMap, home: CameraPose): void {
  const from = useSceneStore.getState().modelId;
  parked.set(from, stateNow());
  const next = parked.get(modelId) ?? fresh(systems, home);
  useSelectionStore.getState().replace(next.selectedIds);
  useVisibilityStore.getState().replace(next.visibility);
  useAnnotationsStore.getState().change(next.annotations);
  useAnnotationsStore.getState().setActiveLabel(null);
  // The other view starts there; nothing glides from one model to the next.
  useCameraStore.getState().setPose(next.pose, { moveView: false });
  useHistoryStore.setState({ past: next.past, future: next.future });
  useSceneStore.getState().show(modelId, home);
}

/** For tests. */
export function forgetParked(): void {
  parked.clear();
}
