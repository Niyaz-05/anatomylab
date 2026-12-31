import type { ViewerHandle } from '@/viewer';

/** A 3D view for tests without one: it knows nothing and draws nothing. */
export const fakeViewerHandle = (known: Partial<ViewerHandle> = {}): ViewerHandle => ({
  flushGesture: () => undefined,
  frame: () => null,
  snapshot: () => false,
  bounds: () => null,
  section: () => [],
  turnJoint: () => undefined,
  setPointerTool: () => undefined,
  pose: () => ({ position: [0, 1, 3], target: [0, 1, 0] }),
  size: () => ({ width: 1000, height: 700 }),
  onViewChange: () => () => undefined,
  project: () => null,
  surfaceAt: () => null,
  crossedBy: () => [],
  under: () => [],
  planeOf: () => null,
  tubeOf: () => null,
  picture: () => null,
  ...known,
});
