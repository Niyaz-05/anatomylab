import { actions } from '@/stores/actions';
import { DEFAULT_CAMERA_POSE } from '@/stores/camera';
import { useLibraryStore } from '@/stores/library';
import { BODY, useSceneStore } from '@/stores/scene';
import { useStudyStore } from '@/stores/study';
import { useToolsStore } from '@/stores/tools';
import { useUiStore } from '@/stores/ui';
import { DEFAULT_SYSTEMS, useVisibilityStore } from '@/stores/visibility';
import { keepIdsOf, modelById, rootOfDetailed, titleOf } from './catalogue';
import { parkAndSwitch } from './parking';

/** The model in view, as the picker marks it: the body, a region or a detailed model. */
export function modelInView(): string {
  const { modelId } = useSceneStore.getState();
  return modelId === BODY ? (useVisibilityStore.getState().region?.id ?? BODY) : modelId;
}

/** Tools and study modes belong to the model they were opened on. */
function leaveModes(): void {
  if (useStudyStore.getState().mode !== null) useStudyStore.getState().close();
  if (useToolsStore.getState().active !== null) useToolsStore.getState().close();
}

const note = (id: string): void => {
  useLibraryStore.getState().opened({ kind: 'model', id, openedAt: new Date().toISOString() });
};

/** Puts the body in view as it was left, when a detailed model is in view now. */
export function returnToBody(): void {
  if (useSceneStore.getState().modelId === BODY) return;
  leaveModes();
  parkAndSwitch(BODY, DEFAULT_SYSTEMS, DEFAULT_CAMERA_POSE);
}

/**
 * Shows a model (F-23, F-24, INT-117). The body and its regions are there
 * already; a detailed model is fetched first, over the one in view, which
 * stays untouched until the new one has arrived (DR-46). `then` runs once the
 * model is in view.
 */
export function showModel(id: string, then?: () => void): void {
  useUiStore.getState().setModelsOpen(false);
  if (id === modelInView()) {
    // Whatever was on its way is not wanted any more.
    useSceneStore.getState().want(null);
    then?.();
    return;
  }
  if (rootOfDetailed(id) !== undefined) {
    // One detailed model is kept at a time: from one to another it goes over the body.
    returnToBody();
    useSceneStore.getState().want({ id, name: titleOf(id), then });
    return;
  }
  useSceneStore.getState().want(null);
  leaveModes();
  returnToBody();
  const model = modelById(id);
  const region = model ? { id: model.id, keepIds: keepIdsOf(model) } : null;
  if (region?.id !== useVisibilityStore.getState().region?.id) {
    actions.openRegion(region, titleOf(id), model?.view ?? 'front', model?.visibleNodeIds ?? []);
  }
  note(id);
  then?.();
}

/** The 3D view has the detailed model that was asked for: it goes into view. */
export function detailedModelArrived(id: string): void {
  const { wanted } = useSceneStore.getState();
  if (wanted?.id !== id) return;
  const root = rootOfDetailed(id);
  if (root === undefined) return;
  leaveModes();
  parkAndSwitch(
    id,
    { [root]: { enabled: true, depth: 0 } },
    modelById(id)?.home ?? DEFAULT_CAMERA_POSE,
  );
  note(id);
  wanted.then?.();
}
