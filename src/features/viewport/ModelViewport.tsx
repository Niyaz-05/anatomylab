import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button, viewportTokens } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { switchesOf, systemStructureIds } from '@/features/anatomy/visibility';
import { rootOfDetailed, titleOf } from '@/features/models/catalogue';
import { ModelLoader } from '@/features/models/ModelLoader';
import { detailedModelArrived } from '@/features/models/open';
import { clickInQuiz } from '@/features/quiz/open';
import { useQuizStage } from '@/features/quiz/useQuizStage';
import { useReducedMotion } from '@/features/settings/useReducedMotion';
import { closeStudy } from '@/features/study/open';
import { useStudyStage } from '@/features/study/useStudyStage';
import { guestsOf, useImportedObjects } from '@/features/tools/importedObjects';
import { actions, setCameraFramer, setCameraGestureFlusher } from '@/stores/actions';
import { useAnnotationsStore } from '@/stores/annotations';
import { CAMERA_FOV, useCameraStore } from '@/stores/camera';
import { usePreferencesStore } from '@/stores/preferences';
import { quizIsOpen } from '@/stores/quiz';
import { BODY, useSceneStore } from '@/stores/scene';
import { useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
import { useToolsStore } from '@/stores/tools';
import { NO_CUTS, useVisibilityStore } from '@/stores/visibility';
import {
  createGlbSource,
  isSoftwareRenderer,
  type MeshDescriptor,
  Model,
  placeholderSource,
  type ViewerDebugApi,
  type ViewerHandle,
  type ViewPose,
  withStandIns,
} from '@/viewer';
import { ViewerCanvas } from '@/viewer/ViewerCanvas';
import { AllOffNote } from './AllOffNote';
import {
  createDisplayStates,
  createMeshDescriptors,
  cutShapesOf,
  selectedMeshIdsOf,
  stageDisplayStates,
} from './descriptors';
import { frameNodes, setPresentModel } from './framing';
import {
  CARDIOVASCULAR_SYSTEM_ID,
  MODEL_SYSTEM_ID,
  MUSCULAR_SYSTEM_ID,
  NERVOUS_SYSTEM_ID,
  planModel,
  wantsLightModel,
} from './modelFiles';
import styles from './ModelViewport.module.css';
import { useBeside } from './useBeside';
import { useLaterSystem } from './useLaterSystem';
import { noteModelChanged, setViewerHandle, setViewerUnavailable } from './viewerAccess';

interface ModelTarget {
  /** The system the files are listed under. */
  readonly systemId: string;
  readonly descriptors: readonly MeshDescriptor[];
}
const THE_BODY: ModelTarget = {
  systemId: MODEL_SYSTEM_ID,
  descriptors: createMeshDescriptors(MODEL_SYSTEM_ID),
};
const MUSCLES = createMeshDescriptors(MUSCULAR_SYSTEM_ID);
const VESSELS = createMeshDescriptors(CARDIOVASCULAR_SYSTEM_ID);
const NERVES = createMeshDescriptors(NERVOUS_SYSTEM_ID);
const switchOff = (systemNodeId: string, label: string): void => {
  actions.setSystemSteps(
    switchesOf(systemNodeId).map((systemId) => ({
      systemId,
      step: 0,
      structureIds: systemStructureIds(systemId),
    })),
    label,
  );
};
const detailedTargets = new Map<string, ModelTarget>();
function targetOfDetailed(modelId: string): ModelTarget | null {
  const systemId = rootOfDetailed(modelId);
  if (systemId === undefined) return null;
  let target = detailedTargets.get(modelId);
  if (!target) {
    target = { systemId, descriptors: createMeshDescriptors(systemId) };
    detailedTargets.set(modelId, target);
  }
  return target;
}
const PIXEL_RATIO = { low: 1, auto: 1.5, high: 2 } as const;

type LoadState =
  | { readonly phase: 'loading'; readonly progress: number }
  // `level`: the level of detail of the file shown first, or "placeholder".
  | { readonly phase: 'ready'; readonly model: Model; readonly level: string }
  | { readonly phase: 'cancelled' }
  | { readonly phase: 'error'; readonly message: string };

const LOADING: LoadState = { phase: 'loading', progress: 0 };

/**
 * Loads the model and builds it; supports cancel and retry.
 *
 * The first file is shown as soon as it has arrived. A more detailed one, if
 * the device gets one (see modelFiles.ts), follows in the background and is
 * added to the running view. When no model file is listed for the system, the
 * placeholder shapes are drawn, so the app works without any model at all; a
 * single structure the file lacks gets its placeholder shape as well.
 *
 * Without a target nothing is loaded, and a model that was there is let go.
 */
function useModel(
  target: ModelTarget | null,
  light: boolean,
): {
  state: LoadState;
  cancel: () => void;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  // What was asked for. A result that belongs to an earlier request (another
  // attempt, another quality setting) counts as "still loading".
  const request = `${target?.systemId ?? ''}:${attempt}:${light ? 'light' : 'full'}`;
  const [result, setResult] = useState<{ request: string; state: LoadState }>({
    request,
    state: LOADING,
  });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!target) return;
    const { systemId, descriptors } = target;
    const controller = new AbortController();
    const { signal } = controller;
    abort.current = controller;
    let unmounted = false;
    let model: Model | undefined;
    const show = (state: LoadState): void => {
      if (!unmounted) setResult({ request, state });
    };

    const load = async (): Promise<void> => {
      const plan = await planModel(systemId, light, signal);
      if (!plan) {
        console.warn(`No model file is listed for ${systemId}; placeholder shapes are shown.`);
      }
      const source = plan
        ? createGlbSource(plan.first.url, plan.first.sizeBytes)
        : placeholderSource;
      const found = await source.load(descriptors, {
        signal,
        onProgress: (progress) => {
          show({ phase: 'loading', progress });
        },
      });
      // A structure the file has no mesh for is drawn as its stand-in shape.
      const loaded = plan ? await withStandIns(found, descriptors, signal) : found;
      model = new Model(descriptors, loaded, viewportTokens);
      if (unmounted) {
        model.dispose();
        return;
      }
      if (loaded.missing.length > 0) {
        console.warn(
          plan
            ? `The model has no mesh for ${loaded.missing.length} structure(s); stand-in shapes are shown for them:`
            : `No model for ${loaded.missing.length} mesh(es); markers are shown instead:`,
          loaded.missing,
        );
      }
      show({ phase: 'ready', model, level: plan ? String(plan.first.level) : 'placeholder' });
      if (!plan?.detail) return;
      try {
        const detail = await createGlbSource(plan.detail.url, plan.detail.sizeBytes).load(
          descriptors,
          { signal },
        );
        if (unmounted) for (const geometry of detail.geometries.values()) geometry.dispose();
        else {
          model.addDetail(detail);
          noteModelChanged();
        }
      } catch (error) {
        // The view works without the detailed level; say so and carry on.
        if (!signal.aborted) console.warn('The detailed model could not be loaded.', error);
      }
    };

    load().catch((error: unknown) => {
      if (signal.aborted) show({ phase: 'cancelled' });
      else {
        console.error('The model could not be prepared.', error);
        show({ phase: 'error', message: error instanceof Error ? error.message : String(error) });
      }
    });
    return () => {
      unmounted = true;
      controller.abort();
      model?.dispose();
    };
  }, [request, light, target]);

  return {
    state: result.request === request ? result.state : LOADING,
    cancel: () => abort.current?.abort(),
    retry: () => {
      setAttempt((value) => value + 1);
    },
  };
}

/**
 * While a study mode is open the view shows its stage. The selection and the
 * camera of the main view rest then: a click selects nothing, and a move of
 * the view is not a step for Undo. Our reading: in the reference nothing was
 * clicked inside a mode.
 */
const inStudy = (): boolean => useStudyStore.getState().mode !== null;

// A click selects and leaves the camera alone (ADD-28). In a quiz it answers the question.
const pick = (meshId: string): void => {
  if (inStudy()) return;
  const node = table.nodeForMesh(meshId);
  if (quizIsOpen()) clickInQuiz(node);
  else if (node) actions.select(node.id, node.name);
};
// A double-click also goes to the structure, without turning the view (ADD-30).
const pickTwice = (meshId: string): void => {
  if (inStudy() || quizIsOpen()) return;
  const node = table.nodeForMesh(meshId);
  if (node) actions.select(node.id, node.name, { frame: 'keep' });
};
const miss = (): void => {
  if (!inStudy() && !quizIsOpen()) actions.clearSelection();
};
const commit = (pose: ViewPose): void => {
  if (quizIsOpen()) return;
  // In a mode the view is no longer the one a preset stands for.
  if (inStudy()) useStudyStore.getState().clearPreset();
  else actions.commitCameraGesture(pose);
};
// Lets an action ask for a camera gesture that has just ended to be recorded
// first, and for the view that shows a structure.
const connect = (handle: ViewerHandle | null): void => {
  setCameraGestureFlusher(
    handle
      ? () => {
          handle.flushGesture();
        }
      : null,
  );
  setCameraFramer(handle ? (nodeIds, style) => frameNodes(handle, nodeIds, style) : null);
  setViewerHandle(handle);
};

const MAIN_LABEL =
  '3D model of the human body. Arrow keys turn the view, plus and minus zoom. Use the Anatomy Tree or Search to choose a structure with the keyboard.';
const STAGE_LABEL =
  '3D model of the structure shown by itself. Arrow keys turn the view, plus and minus zoom.';
const QUIZ_LABEL =
  '3D model for the quiz. Arrow keys turn the view, plus and minus zoom. The question beside it says what to do.';
const detailedLabel = (title: string): string =>
  `3D model: ${title}. Arrow keys turn the view, plus and minus zoom. Use the Anatomy Tree to choose a structure with the keyboard.`;
// Test hook: lets end-to-end tests find a structure on screen. Not in production builds.
const exposeDebugApi =
  import.meta.env.MODE === 'production'
    ? undefined
    : (api: ViewerDebugApi | null): void => {
        window.__ANATOMY_TEST__ = api ?? undefined;
      };

/** The 3D view, connected to the stores. */
export default function ModelViewport() {
  const quality = usePreferencesStore((store) => store.preferences.quality);
  // Asked once: the graphics chip does not change while the page is open.
  const [software] = useState(isSoftwareRenderer);
  const light = wantsLightModel(quality, software);
  const { state, cancel, retry } = useModel(THE_BODY, light);
  // A detailed model is fetched beside the body, which stays in view until the
  // other one has arrived, and stays ready behind it (F-24, DR-46).
  const modelId = useSceneStore((store) => store.modelId);
  const wanted = useSceneStore((store) => store.wanted);
  const home = useSceneStore((store) => store.home);
  const detailedId = wanted?.id ?? modelId;
  const detailed = useModel(targetOfDetailed(detailedId), light);
  const body = state.phase === 'ready' ? state.model : null;
  const detail = detailed.state.phase === 'ready' ? detailed.state.model : null;
  // Before the next effect: what is done once a model has arrived may go to a structure of it.
  useEffect(() => {
    setPresentModel(BODY, body);
    return () => {
      setPresentModel(BODY, null);
    };
  }, [body]);
  useEffect(() => {
    if (!detail) return;
    setPresentModel(detailedId, detail);
    return () => {
      setPresentModel(detailedId, null);
    };
  }, [detailedId, detail]);
  const arrived = detailed.state.phase === 'ready' ? wanted?.id : undefined;
  useEffect(() => {
    if (arrived !== undefined) detailedModelArrived(arrived);
  }, [arrived]);
  const selectedIds = useSelectionStore((store) => store.selectedIds);
  const overrides = useVisibilityStore((store) => store.overrides);
  const systems = useVisibilityStore((store) => store.systems);
  const others = useVisibilityStore((store) => store.others);
  const cuts = useVisibilityStore((store) => store.cuts);
  const region = useVisibilityStore((store) => store.region);
  // What a line of the Cut tool has crossed is marked in place of the selection.
  const cutting = useToolsStore((store) => store.cutting);
  const draft = useToolsStore((store) => store.draft);
  const modelStrokes = useAnnotationsStore((store) => store.modelStrokes);
  const imports = useAnnotationsStore((store) => store.imports);
  const objects = useImportedObjects();
  const pose = useCameraStore((store) => store.pose);
  const moveRequest = useCameraStore((store) => store.moveRequest);
  const pivot = useCameraStore((store) => store.pivot);
  const reducedMotion = useReducedMotion();
  // A study mode shows one part of the model by itself: its stage.
  const mode = useStudyStore((store) => store.mode);
  const turn = useStudyStore((store) => store.turn);
  const covered = useStudyStore((store) => (store.enlarged ? 0 : store.covered));
  const studyStage = useStudyStage(mode);
  const opening = studyStage?.opening;
  const studyTurn = useMemo(
    () =>
      turn
        ? { direction: { theta: turn.theta, phi: turn.phi }, request: turn.request }
        : // Read when the stage appears; the view is not sent there again.
          opening && { ...opening, request: 0 },
    [turn, opening],
  );
  // A quiz is one more stage of the same view, always of the body (D-87).
  const quiz = useQuizStage();
  const stage = quiz ?? studyStage;
  const shownMeshIds = stage?.meshIds;
  const fadedMeshIds = studyStage?.fadedMeshIds;
  const markedMeshIds = stage?.markedMeshIds;
  // The frame of the 3D view, once it is on the page.
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const beside = useBeside(frame);
  const displayStates = useMemo(
    () =>
      shownMeshIds
        ? stageDisplayStates(shownMeshIds, fadedMeshIds)
        : createDisplayStates({ overrides, systems, others, region }),
    [shownMeshIds, fadedMeshIds, overrides, systems, others, region],
  );
  const selectedMeshIds = useMemo(
    () => (markedMeshIds ? new Set(markedMeshIds) : selectedMeshIdsOf(cutting ?? selectedIds)),
    [markedMeshIds, cutting, selectedIds],
  );
  // A mode shows a structure whole and by itself (our reading: no tool was used
  // in the reference before a mode was opened).
  // The muscles are fetched when the first of them is to be seen.
  const musclesWanted = useMemo(
    () => MUSCLES.some(({ meshId }) => displayStates.get(meshId) !== 'hidden'),
    [displayStates],
  );
  const muscles = useLaterSystem(MUSCULAR_SYSTEM_ID, MUSCLES, body, light, musclesWanted);
  // The heart and the vessels are one file, whichever of the two buttons asks for it.
  const vesselsWanted = useMemo(
    () => VESSELS.some(({ meshId }) => displayStates.get(meshId) !== 'hidden'),
    [displayStates],
  );
  const vessels = useLaterSystem(CARDIOVASCULAR_SYSTEM_ID, VESSELS, body, light, vesselsWanted);
  const nervesWanted = useMemo(
    () => NERVES.some(({ meshId }) => displayStates.get(meshId) !== 'hidden'),
    [displayStates],
  );
  const nerves = useLaterSystem(NERVOUS_SYSTEM_ID, NERVES, body, light, nervesWanted);
  const cutShapes = useMemo(() => cutShapesOf(stage ? NO_CUTS : cuts), [stage, cuts]);
  const strokes = useMemo(
    () =>
      stage ? [] : draft?.way === 'model' ? [...modelStrokes, draft.stroke] : [...modelStrokes],
    [stage, draft, modelStrokes],
  );
  const guests = useMemo(
    () => (stage ? [] : guestsOf(imports, objects)),
    [stage, imports, objects],
  );

  const unavailable = state.phase === 'error' || state.phase === 'cancelled';
  useEffect(() => {
    setViewerUnavailable(unavailable);
  }, [unavailable]);

  if (state.phase === 'loading') {
    const percent = Math.round(state.progress * 100);
    return (
      <div className={styles.status} role="status">
        <p>Preparing the model… {percent}%</p>
        <progress
          className={styles.progress}
          max={100}
          value={percent}
          aria-label="Model loading progress"
        />
        <Button size="sm" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
      </div>
    );
  }
  if (state.phase === 'cancelled' || state.phase === 'error') {
    return (
      <div className={styles.status} role="alert">
        <p>
          {state.phase === 'cancelled'
            ? 'Loading was cancelled.'
            : 'The model could not be prepared.'}
        </p>
        {state.phase === 'error' ? <p className={styles.detail}>{state.message}</p> : null}
        <Button size="sm" onClick={retry}>
          Load the model
        </Button>
      </div>
    );
  }
  // Which model is in view is decided by the store; the detailed one is there by then.
  const shown =
    !quiz && modelId !== BODY && detailed.state.phase === 'ready' ? detailed.state : state;
  return (
    <div
      ref={setFrame}
      className={styles.viewport}
      data-testid="viewport"
      data-model={modelId}
      data-mesh-count={shown.model.meshCount}
      data-model-level={shown.level}
    >
      <ViewportErrorBoundary>
        <ViewerCanvas
          model={shown.model}
          theme={viewportTokens}
          label={
            quiz
              ? QUIZ_LABEL
              : stage
                ? STAGE_LABEL
                : modelId === BODY
                  ? MAIN_LABEL
                  : detailedLabel(titleOf(modelId))
          }
          fieldOfView={CAMERA_FOV}
          displayStates={displayStates}
          selectedMeshIds={selectedMeshIds}
          marks={quiz ? quiz.verdicts : studyStage?.marks}
          pose={pose}
          moveRequest={moveRequest}
          pivot={pivot}
          homePose={home}
          // The panel of a quiz stands beside the view, not over the model.
          beside={quiz ? undefined : beside}
          stage={stage ?? undefined}
          stageTurn={quiz ? quiz.turn : studyTurn}
          covered={quiz ? 0 : covered}
          paint={stage?.paint}
          motion={quiz ? undefined : studyStage?.motion}
          cuts={cutShapes}
          strokes={strokes}
          guests={guests}
          reducedMotion={reducedMotion}
          maxPixelRatio={PIXEL_RATIO[quality]}
          onPick={pick}
          onPickTwice={pickTwice}
          onMiss={miss}
          onGestureEnd={commit}
          onReady={connect}
          onDebugApi={exposeDebugApi}
        />
      </ViewportErrorBoundary>
      {/* The note of the empty view speaks of the main view, which a mode replaces. */}
      {mode || quiz ? null : <AllOffNote />}
      {wanted ? (
        <ModelLoader
          key={wanted.id}
          name={wanted.name}
          progress={detailed.state.phase === 'loading' ? detailed.state.progress : 1}
          failed={detailed.state.phase === 'error'}
          onCancel={() => {
            useSceneStore.getState().want(null);
          }}
          onRetry={detailed.retry}
        />
      ) : muscles.state.phase !== 'rest' ? (
        <ModelLoader
          key={MUSCULAR_SYSTEM_ID}
          name="the muscles"
          progress={muscles.state.phase === 'loading' ? muscles.state.progress : 1}
          failed={muscles.state.phase === 'error'}
          onCancel={() => {
            muscles.cancel();
            // Our design (not observed): giving up switches the muscles off again.
            switchOff(MUSCULAR_SYSTEM_ID, 'Hide Muscular');
          }}
          onRetry={muscles.retry}
        />
      ) : vessels.state.phase !== 'rest' ? (
        <ModelLoader
          key={CARDIOVASCULAR_SYSTEM_ID}
          name="the heart and vessels"
          progress={vessels.state.phase === 'loading' ? vessels.state.progress : 1}
          failed={vessels.state.phase === 'error'}
          onCancel={() => {
            vessels.cancel();
            // In the viewer of a muscle nothing was switched on: giving up leaves it (INT-163).
            if (studyStage) closeStudy();
            else switchOff(CARDIOVASCULAR_SYSTEM_ID, 'Hide Arterial and Venous');
          }}
          onRetry={vessels.retry}
        />
      ) : nerves.state.phase !== 'rest' ? (
        <ModelLoader
          key={NERVOUS_SYSTEM_ID}
          name="the brain and nerves"
          progress={nerves.state.phase === 'loading' ? nerves.state.progress : 1}
          failed={nerves.state.phase === 'error'}
          onCancel={() => {
            nerves.cancel();
            switchOff(NERVOUS_SYSTEM_ID, 'Hide Nervous');
          }}
          onRetry={nerves.retry}
        />
      ) : null}
    </div>
  );
}

/** WebGL can be unavailable (old hardware, blocked by policy): say so instead of a blank screen. */
class ViewportErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error('The 3D view failed.', error);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={styles.status} role="alert">
        <p>The 3D view could not start.</p>
        <p className={styles.detail}>
          This browser or device may not support WebGL 2, or graphics acceleration is switched off.
        </p>
      </div>
    );
  }
}
