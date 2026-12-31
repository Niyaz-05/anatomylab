import { useEffect, useRef, useState } from 'react';
import { createGlbSource, type MeshDescriptor, type Model } from '@/viewer';
import { planModel } from './modelFiles';
import { noteModelChanged } from './viewerAccess';

/** How far the file of a further system is. */
export type LaterState =
  /** Not asked for, or here already. */
  | { readonly phase: 'rest' }
  | { readonly phase: 'loading'; readonly progress: number }
  | { readonly phase: 'error' };

const REST: LaterState = { phase: 'rest' };

/**
 * Adds a further system to the body: its meshes come in a file of their own,
 * which is fetched when something of the system is to be seen for the first
 * time (D-93). Until then the app opens as fast as with the skeleton alone.
 * Once they are here they stay, shown or not.
 *
 * The first file is the same level the skeleton began with; the more detailed
 * one follows, as for the skeleton (modelFiles.ts).
 */
export function useLaterSystem(
  systemId: string,
  descriptors: readonly MeshDescriptor[],
  model: Model | null,
  light: boolean,
  wanted: boolean,
): { state: LaterState; cancel: () => void; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ of: Model; attempt: number; state: LaterState } | null>(
    null,
  );
  const abort = useRef<AbortController | null>(null);
  /** The model that has the meshes: a new model (another quality) has to be given them again. */
  const givenTo = useRef<Model | null>(null);

  useEffect(() => {
    if (!model || !wanted || givenTo.current === model) return;
    const controller = new AbortController();
    const { signal } = controller;
    abort.current = controller;
    let left = false;
    const show = (state: LaterState): void => {
      if (!left) setResult({ of: model, attempt, state });
    };
    const fetchInto = async (): Promise<void> => {
      show({ phase: 'loading', progress: 0 });
      const plan = await planModel(systemId, light, signal);
      if (!plan) {
        // The app works without the file: the structures are in the tree, and nothing is drawn.
        console.warn(`No model file is listed for ${systemId}; nothing is drawn for it.`);
        givenTo.current = model;
        show(REST);
        return;
      }
      const loaded = await createGlbSource(plan.first.url, plan.first.sizeBytes).load(descriptors, {
        signal,
        onProgress: (progress) => {
          show({ phase: 'loading', progress });
        },
      });
      if (loaded.missing.length > 0) {
        console.warn(
          `The model has no mesh for ${loaded.missing.length} structure(s):`,
          loaded.missing,
        );
      }
      model.addMeshes(descriptors, loaded);
      givenTo.current = model;
      noteModelChanged();
      show(REST);
      if (!plan.detail) return;
      try {
        const detail = await createGlbSource(plan.detail.url, plan.detail.sizeBytes).load(
          descriptors,
          { signal },
        );
        model.addDetail(detail);
        noteModelChanged();
      } catch (error) {
        if (!signal.aborted) console.warn('The detailed model could not be loaded.', error);
      }
    };
    fetchInto().catch((error: unknown) => {
      if (signal.aborted) show(REST);
      else {
        console.error('The model file of a system could not be loaded.', error);
        show({ phase: 'error' });
      }
    });
    return () => {
      left = true;
      // Switched off again while it was on its way: given up, and asked for anew when it is wanted.
      // Once the first level is here the detailed one may still arrive.
      if (givenTo.current !== model) controller.abort();
    };
  }, [systemId, descriptors, model, light, wanted, attempt]);

  return {
    state: result?.of === model && result.attempt === attempt && wanted ? result.state : REST,
    cancel: () => abort.current?.abort(),
    retry: () => {
      setAttempt((value) => value + 1);
    },
  };
}
