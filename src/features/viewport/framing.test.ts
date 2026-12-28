// @vitest-environment jsdom
import { Box3, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BODY, resetSceneState, useSceneStore } from '@/stores/scene';
import { fakeViewerHandle } from '@/test/viewerHandle';
import type { FrameRequest, MeasuredModel } from '@/viewer';
import { frameNodes, setPresentModel } from './framing';

const model = (): MeasuredModel => ({
  boundsOf: () => new Box3(new Vector3(0, 0, 0), new Vector3(1, 1, 1)),
  centre: [0, 0, 0],
});

describe('the model a structure is measured on', () => {
  const body = model();
  const tissue = model();
  let asked: FrameRequest | undefined;
  const handle = fakeViewerHandle({
    frame: (_meshIds, request) => {
      asked = request;
      return null;
    },
  });

  beforeEach(() => {
    asked = undefined;
    resetSceneState();
    setPresentModel(BODY, body);
    setPresentModel('model.bone-tissue', tissue);
  });
  afterEach(() => {
    setPresentModel(BODY, null);
    setPresentModel('model.bone-tissue', null);
    resetSceneState();
  });

  it('is the one the store names, which the picture may not show yet', () => {
    frameNodes(handle, ['bone.sternum'], 'front');
    expect(asked?.on?.model).toBe(body);

    const home = { position: [1, 1, 3], target: [0, 1, 0] } as const;
    useSceneStore.getState().show('model.bone-tissue', home);
    frameNodes(handle, ['tissue.trabeculae'], 'structure');
    expect(asked?.on?.model).toBe(tissue);
    expect(asked?.on?.home).toBe(home);
  });

  it('is left to the view while no model has been named', () => {
    setPresentModel(BODY, null);
    frameNodes(handle, ['bone.sternum'], 'front');
    expect(asked).toBeDefined();
    expect(asked?.on).toBeUndefined();
  });
});
