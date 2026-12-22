import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button, viewportTokens } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { useReducedMotion } from '@/features/settings/useReducedMotion';
import { actions, setCameraGestureFlusher } from '@/stores/actions';
import { CAMERA_FOV, useCameraStore } from '@/stores/camera';
import { usePreferencesStore } from '@/stores/preferences';
import { useSelectionStore } from '@/stores/selection';
import { useVisibilityStore } from '@/stores/visibility';
import {
  Model,
  placeholderSource,
  type ViewerDebugApi,
  type ViewerHandle,
  type ViewPose,
} from '@/viewer';
import { ViewerCanvas } from '@/viewer/ViewerCanvas';
import { createDisplayStates, createMeshDescriptors, selectedMeshIdsOf } from './descriptors';
import styles from './ModelViewport.module.css';

const DESCRIPTORS = createMeshDescriptors();
const PIXEL_RATIO = { low: 1, auto: 1.5, high: 2 } as const;

type LoadState =
  | { readonly phase: 'loading'; readonly progress: number }
  | { readonly phase: 'ready'; readonly model: Model }
  | { readonly phase: 'cancelled' }
  | { readonly phase: 'error'; readonly message: string };

/** Loads the geometry and builds the model; supports cancel and retry. */
function useModel(): { state: LoadState; cancel: () => void; retry: () => void } {
  const [state, setState] = useState<LoadState>({ phase: 'loading', progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    let unmounted = false;
    let model: Model | undefined;
    placeholderSource
      .load(DESCRIPTORS, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!unmounted) setState({ phase: 'loading', progress });
        },
      })
      .then((loaded) => {
        model = new Model(DESCRIPTORS, loaded, viewportTokens);
        if (unmounted) {
          model.dispose();
          return;
        }
        if (loaded.missing.length > 0) {
          console.warn(
            `No model for ${loaded.missing.length} mesh(es); markers are shown instead:`,
            loaded.missing,
          );
        }
        setState({ phase: 'ready', model });
      })
      .catch((error: unknown) => {
        if (unmounted) return;
        if (controller.signal.aborted) setState({ phase: 'cancelled' });
        else {
          console.error('The model could not be prepared.', error);
          setState({
            phase: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      });
    return () => {
      unmounted = true;
      controller.abort();
      model?.dispose();
    };
  }, [attempt]);

  return {
    state,
    cancel: () => abort.current?.abort(),
    retry: () => {
      setState({ phase: 'loading', progress: 0 });
      setAttempt((value) => value + 1);
    },
  };
}

const pick = (meshId: string): void => {
  const node = table.nodeForMesh(meshId);
  if (node) actions.select(node.id, node.name);
};
const miss = (): void => {
  actions.clearSelection();
};
const commit = (pose: ViewPose): void => {
  actions.commitCameraGesture(pose);
};
// Lets an action ask for a camera gesture that has just ended to be recorded first.
const connect = (handle: ViewerHandle | null): void => {
  setCameraGestureFlusher(
    handle
      ? () => {
          handle.flushGesture();
        }
      : null,
  );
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
  const { state, cancel, retry } = useModel();
  const selectedIds = useSelectionStore((store) => store.selectedIds);
  const overrides = useVisibilityStore((store) => store.overrides);
  const systems = useVisibilityStore((store) => store.systems);
  const pose = useCameraStore((store) => store.pose);
  const moveRequest = useCameraStore((store) => store.moveRequest);
  const quality = usePreferencesStore((store) => store.preferences.quality);
  const reducedMotion = useReducedMotion();
  const displayStates = useMemo(
    () => createDisplayStates(overrides, systems),
    [overrides, systems],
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
    <div className={styles.viewport} data-testid="viewport" data-mesh-count={state.model.meshCount}>
      <ViewportErrorBoundary>
        <ViewerCanvas
          model={state.model}
          theme={viewportTokens}
          label="3D model of the human skeleton. Use the Anatomy Tree or Search to choose a structure with the keyboard."
          fieldOfView={CAMERA_FOV}
          displayStates={displayStates}
          selectedMeshIds={selectedMeshIds}
          pose={pose}
          moveRequest={moveRequest}
          reducedMotion={reducedMotion}
          maxPixelRatio={PIXEL_RATIO[quality]}
          onPick={pick}
          onMiss={miss}
          onGestureEnd={commit}
          onReady={connect}
          onDebugApi={exposeDebugApi}
        />
      </ViewportErrorBoundary>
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
