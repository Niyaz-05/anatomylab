import { applyProps, Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  type Camera,
  DirectionalLight,
  type PerspectiveCamera,
  PMREMGenerator,
  Vector3,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CameraController, type ClickPoint } from './cameraController';
import type { Model } from './model';
import type {
  MeshDisplayState,
  ViewerDebugApi,
  ViewerHandle,
  ViewerTheme,
  ViewPose,
} from './types';

export interface ViewerCanvasProps {
  model: Model;
  theme: ViewerTheme;
  /** Accessible description of the picture. */
  label: string;
  /** Vertical field of view in degrees. */
  fieldOfView: number;
  /** Meshes that are not listed are visible. */
  displayStates: ReadonlyMap<string, MeshDisplayState>;
  selectedMeshIds: ReadonlySet<string>;
  /** The pose the view starts in, and the pose it is asked to move to. */
  pose: ViewPose;
  /** Raise this number to move the view to `pose`. */
  moveRequest: number;
  /** No inertia and no animated moves. */
  reducedMotion: boolean;
  /** Upper limit of the device pixel ratio used for rendering. */
  maxPixelRatio: number;
  onPick: (meshId: string) => void;
  /** A click that hit nothing. */
  onMiss: () => void;
  /** The user finished moving the view. */
  onGestureEnd: (pose: ViewPose) => void;
  /** Called with a handle when the view is ready, and with null when it goes away. */
  onReady?: ((handle: ViewerHandle | null) => void) | undefined;
  onDebugApi?: ((api: ViewerDebugApi | null) => void) | undefined;
}

/** The WebGL view of the model. It renders only when something has changed. */
export function ViewerCanvas(props: ViewerCanvasProps) {
  const { theme, pose, fieldOfView, maxPixelRatio, label } = props;
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, maxPixelRatio]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: fieldOfView, near: 0.02, far: 60, position: [...pose.position] }}
      role="img"
      aria-label={label}
    >
      <color attach="background" args={[theme.background]} />
      <Lighting />
      <Scene {...props} />
    </Canvas>
  );
}

/**
 * The light of the view: a soft studio surround for the ambient part and the
 * highlights, a key lamp from the viewer's upper left and a weaker, cooler
 * lamp from the right. Both lamps travel with the camera, so the side that
 * faces the viewer is always lit. No shadows are cast: the soft shading in
 * hollows and between bones is baked into the model (see surfaceMaterial.ts).
 */
function Lighting() {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  useEffect(() => {
    const generator = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const surround = generator.fromScene(room, 0.04).texture;
    // The surround is dimmed: the two lamps do most of the lighting.
    applyProps(scene, { environment: surround, environmentIntensity: 0.32 });
    const key = new DirectionalLight('#fff1dd', 2.5);
    key.position.set(-1.1, 1.3, 0.75);
    const fill = new DirectionalLight('#d5e2ff', 0.35);
    fill.position.set(1, -0.2, 0.4);
    for (const lamp of [key, fill]) {
      lamp.target.position.set(0, 0, -1);
      camera.add(lamp, lamp.target);
    }
    scene.add(camera);
    return () => {
      for (const lamp of [key, fill]) {
        camera.remove(lamp, lamp.target);
        lamp.dispose();
      }
      scene.remove(camera);
      applyProps(scene, { environment: null, environmentIntensity: 1 });
      surround.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [camera, scene, renderer]);
  return null;
}

function Scene({
  model,
  displayStates,
  selectedMeshIds,
  pose,
  moveRequest,
  reducedMotion,
  onPick,
  onMiss,
  onGestureEnd,
  onReady,
  onDebugApi,
}: ViewerCanvasProps) {
  const camera = useThree((state) => state.camera);
  const renderer = useThree((state) => state.gl);
  const element = renderer.domElement;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const controller = useRef<CameraController | null>(null);
  const frames = useRef(0);
  // What the long-lived callbacks below must see: always the values of the last render.
  const current = { model, pose, moveRequest, reducedMotion, onPick, onMiss, onGestureEnd, camera };
  const latest = useRef(current);

  // Keeps the controller in step with the props. Declared before the effect
  // that creates the controller, so on the first run there is nothing to do.
  useEffect(() => {
    const previous = latest.current;
    latest.current = current;
    const active = controller.current;
    if (!active) return;
    active.setDamping(!current.reducedMotion);
    if (current.moveRequest !== previous.moveRequest) active.moveTo(current.pose);
  });

  useEffect(() => {
    const start = latest.current;
    const created = new CameraController(camera, element, invalidate, start.pose);
    created.onGestureEnd = (endPose) => {
      latest.current.onGestureEnd(endPose);
    };
    // A click picks the front-most structure under the pointer, or reports a miss.
    created.onClick = (point: ClickPoint) => {
      const { model: shown, camera: view, onPick: pick, onMiss: miss } = latest.current;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const meshId = shown.pick(
        view,
        ((point.clientX - box.left) / box.width) * 2 - 1,
        1 - ((point.clientY - box.top) / box.height) * 2,
      );
      if (meshId === undefined) miss();
      else pick(meshId);
    };
    created.setDamping(!start.reducedMotion);
    controller.current = created;
    onReady?.({
      flushGesture: () => {
        created.flushGesture();
      },
    });
    return () => {
      onReady?.(null);
      created.dispose();
      controller.current = null;
    };
  }, [camera, element, invalidate, onReady]);

  useEffect(() => {
    model.apply(displayStates, selectedMeshIds);
    invalidate();
  }, [model, displayStates, selectedMeshIds, invalidate]);

  // The model tells the view when it has changed by itself (a detailed level arrived).
  useEffect(
    () =>
      model.subscribe(() => {
        invalidate();
      }),
    [model, invalidate],
  );

  useFrame(() => {
    controller.current?.update();
    // Structures that are looked at closely get their detailed geometry.
    if ((camera as PerspectiveCamera).isPerspectiveCamera) {
      const height = renderer.domElement.height;
      if (model.updateDetail(camera as PerspectiveCamera, height)) invalidate();
    }
    frames.current += 1;
  }, -1);

  useEffect(() => {
    if (!onDebugApi) return;
    onDebugApi({
      pointOn: (meshId) => pointOn(model, camera, size, meshId),
      pose: () => controller.current?.pose() ?? latest.current.pose,
      moving: () => controller.current?.isBusy() ?? false,
      frameCount: () => frames.current,
      renderStats: () => ({
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      }),
      detailLoaded: () => model.hasDetail,
      usesDetail: (meshId) => model.usesDetail(meshId),
    });
    return () => {
      onDebugApi(null);
    };
  }, [model, camera, size, renderer, onDebugApi]);

  return <primitive object={model.group} />;
}

/** Finds a point of the view where `meshId` is the front-most mesh, by trying points on its surface. */
function pointOn(
  model: Model,
  camera: Camera,
  size: { width: number; height: number },
  meshId: string,
): { x: number; y: number } | null {
  const mesh = model.mesh(meshId);
  if (!mesh?.visible) return null;
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const triangles = (index ? index.count : position.count) / 3;
  const step = Math.max(1, Math.floor(triangles / 80));
  const corner = new Vector3();
  const centroid = new Vector3();
  camera.updateMatrixWorld();
  for (let triangle = 0; triangle < triangles; triangle += step) {
    centroid.set(0, 0, 0);
    for (let k = 0; k < 3; k += 1) {
      const vertex = index ? index.getX(triangle * 3 + k) : triangle * 3 + k;
      centroid.add(corner.fromBufferAttribute(position, vertex));
    }
    centroid.divideScalar(3).project(camera);
    if (Math.abs(centroid.x) > 0.97 || Math.abs(centroid.y) > 0.97 || centroid.z > 1) continue;
    if (model.pick(camera, centroid.x, centroid.y) === meshId) {
      return { x: ((centroid.x + 1) / 2) * size.width, y: ((1 - centroid.y) / 2) * size.height };
    }
  }
  return null;
}
