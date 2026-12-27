import { create } from 'zustand';
import type { ViewerHandle } from '@/viewer';

/**
 * The running 3D view, for the parts of the interface that need a picture
 * from it: the small pictures of the view presets and of the lists of a bone.
 * It is null until the model is on the screen. `revision` rises when the model
 * has changed by itself (its detailed level has arrived), so that a picture
 * drawn before can be drawn again.
 */
interface ViewerAccess {
  readonly handle: ViewerHandle | null;
  readonly revision: number;
  /** Loading the model has failed or was cancelled: no picture will come unless it is tried again. */
  readonly unavailable: boolean;
}

export const useViewerAccess = create<ViewerAccess>()(() => ({
  handle: null,
  revision: 0,
  unavailable: false,
}));

export function setViewerHandle(handle: ViewerHandle | null): void {
  useViewerAccess.setState({ handle });
}

export function noteModelChanged(): void {
  useViewerAccess.setState((state) => ({ revision: state.revision + 1 }));
}

export function setViewerUnavailable(unavailable: boolean): void {
  useViewerAccess.setState({ unavailable });
}
