import { create } from 'zustand';
import { type CameraPose, DEFAULT_CAMERA_POSE } from './camera';

/** The whole body. Every other model is a detailed one, named after its system (D-81). */
export const BODY = 'body';

export interface WantedModel {
  readonly id: string;
  readonly name: string;
  /** Done once the model is in view, e.g. choosing a structure of it. */
  readonly then?: (() => void) | undefined;
}

interface SceneState {
  /** The model in view. */
  readonly modelId: string;
  /** The view of the whole of that model. */
  readonly home: CameraPose;
  /**
   * A model that is being fetched. The one in view stays as it is until the
   * new one has arrived, so that a cancelled download changes nothing (DR-46).
   */
  readonly wanted: WantedModel | null;
  want: (model: WantedModel | null) => void;
  /** Puts a model in view. UI code uses `showModel` of features/models. */
  show: (modelId: string, home: CameraPose) => void;
}

export const useSceneStore = create<SceneState>()((set) => ({
  modelId: BODY,
  home: DEFAULT_CAMERA_POSE,
  wanted: null,
  want(wanted) {
    set({ wanted });
  },
  show(modelId, home) {
    set({ modelId, home, wanted: null });
  },
}));

export function resetSceneState(): void {
  useSceneStore.setState({ modelId: BODY, home: DEFAULT_CAMERA_POSE, wanted: null });
}
