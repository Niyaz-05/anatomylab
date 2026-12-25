import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button, viewportTokens } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { useReducedMotion } from '@/features/settings/useReducedMotion';
import { actions, setCameraFramer, setCameraGestureFlusher } from '@/stores/actions';
import { CAMERA_FOV, DEFAULT_CAMERA_POSE, useCameraStore } from '@/stores/camera';
import { usePreferencesStore } from '@/stores/preferences';
import { useSelectionStore } from '@/stores/selection';
import { useVisibilityStore } from '@/stores/visibility';
import {
  createGlbSource,
  isSoftwareRenderer,
  Model,
  placeholderSource,
  type ViewerDebugApi,
  type ViewerHandle,
  type ViewPose,
  withStandIns,
} from '@/viewer';
import { ViewerCanvas } from '@/viewer/ViewerCanvas';
import { AllOffNote } from './AllOffNote';
import { createDisplayStates, createMeshDescriptors, selectedMeshIdsOf } from './descriptors';
import { frameNodes } from './framing';
import { MODEL_SYSTEM_ID, planModel, wantsLightModel } from './modelFiles';
import styles from './ModelViewport.module.css';
import { useBeside } from './useBeside';

const DESCRIPTORS = createMeshDescriptors();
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
 */
function useModel(light: boolean): { state: LoadState; cancel: () => void; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  // What was asked for. A result that belongs to an earlier request (another
  // attempt, another quality setting) counts as "still loading".
  const request = `${attempt}:${light ? 'light' : 'full'}`;
  const [result, setResult] = useState<{ request: string; state: LoadState }>({
    request,
    state: LOADING,
  });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    abort.current = controller;
    let unmounted = false;
    let model: Model | undefined;
    const show = (state: LoadState): void => {
      if (!unmounted) setResult({ request, state });
    };

    const load = async (): Promise<void> => {
      const plan = await planModel(MODEL_SYSTEM_ID, light, signal);
      if (!plan) {
        console.warn(
          `No model file is listed for ${MODEL_SYSTEM_ID}; placeholder shapes are shown.`,
        );
      }
      const source = plan
        ? createGlbSource(plan.first.url, plan.first.sizeBytes)
        : placeholderSource;
      const found = await source.load(DESCRIPTORS, {
        signal,
        onProgress: (progress) => {
          show({ phase: 'loading', progress });
        },
      });
      // A structure the file has no mesh for is drawn as its stand-in shape.
      const loaded = plan ? await withStandIns(found, DESCRIPTORS, signal) : found;
      model = new Model(DESCRIPTORS, loaded, viewportTokens);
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
          DESCRIPTORS,
          { signal },
        );
        if (unmounted) for (const geometry of detail.geometries.values()) geometry.dispose();
        else model.addDetail(detail);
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
  }, [request, light]);

  return {
    state: result.request === request ? result.state : LOADING,
    cancel: () => abort.current?.abort(),
    retry: () => {
      setAttempt((value) => value + 1);
    },
  };
}

// A click selects and leaves the camera alone (ADD-28).
const pick = (meshId: string): void => {
  const node = table.nodeForMesh(meshId);
  if (node) actions.select(node.id, node.name);
};
// A double-click also goes to the structure, without turning the view (ADD-30).
const pickTwice = (meshId: string): void => {
  const node = table.nodeForMesh(meshId);
  if (node) actions.select(node.id, node.name, { frame: 'keep' });
};
const miss = (): void => {
  actions.clearSelection();
};
const commit = (pose: ViewPose): void => {
  actions.commitCameraGesture(pose);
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
};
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
  const { state, cancel, retry } = useModel(wantsLightModel(quality, software));
  const selectedIds = useSelectionStore((store) => store.selectedIds);
  const overrides = useVisibilityStore((store) => store.overrides);
  const systems = useVisibilityStore((store) => store.systems);
  const others = useVisibilityStore((store) => store.others);
  const pose = useCameraStore((store) => store.pose);
  const moveRequest = useCameraStore((store) => store.moveRequest);
  const pivot = useCameraStore((store) => store.pivot);
  const reducedMotion = useReducedMotion();
  // The frame of the 3D view, once it is on the page.
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const beside = useBeside(frame);
  const displayStates = useMemo(
    () => createDisplayStates({ overrides, systems, others }),
    [overrides, systems, others],
  );
  const selectedMeshIds = useMemo(() => selectedMeshIdsOf(selectedIds), [selectedIds]);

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
  return (
    <div
      ref={setFrame}
      className={styles.viewport}
      data-testid="viewport"
      data-mesh-count={state.model.meshCount}
      data-model-level={state.level}
    >
      <ViewportErrorBoundary>
        <ViewerCanvas
          model={state.model}
          theme={viewportTokens}
          label="3D model of the human skeleton. Arrow keys turn the view, plus and minus zoom. Use the Anatomy Tree or Search to choose a structure with the keyboard."
          fieldOfView={CAMERA_FOV}
          displayStates={displayStates}
          selectedMeshIds={selectedMeshIds}
          pose={pose}
          moveRequest={moveRequest}
          pivot={pivot}
          homePose={DEFAULT_CAMERA_POSE}
          beside={beside}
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
      <AllOffNote />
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
