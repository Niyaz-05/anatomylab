import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type Camera, DirectionalLight, Raycaster, Vector2, Vector3 } from 'three';
import { CameraController } from './cameraController';
import type { Model } from './model';
import type { MeshDisplayState, ViewerDebugApi, ViewerTheme, ViewPose } from './types';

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
  onDebugApi?: ((api: ViewerDebugApi | null) => void) | undefined;
}

/** The WebGL view of the model. It renders only when something has changed. */
export function ViewerCanvas(props: ViewerCanvasProps) {
  const { theme, pose, fieldOfView, maxPixelRatio, onMiss, label } = props;
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, maxPixelRatio]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: fieldOfView, near: 0.02, far: 60, position: [...pose.position] }}
      role="img"
      aria-label={label}
      onPointerMissed={(event) => {
        if (event.button === 0) onMiss();
      }}
    >
      <color attach="background" args={[theme.background]} />
      <hemisphereLight args={['#ffffff', '#4b5261', 1.15]} />
      <Headlight />
      <Scene {...props} />
    </Canvas>
  );
}

/** A light that travels with the camera, so the side facing the viewer is always lit. */
function Headlight() {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const light = new DirectionalLight('#ffffff', 2.2);
    light.position.set(-0.7, 0.9, 0.5);
    light.target.position.set(0, 0, -1);
    camera.add(light, light.target);
    scene.add(camera);
    return () => {
      camera.remove(light, light.target);
      scene.remove(camera);
      light.dispose();
    };
  }, [camera, scene]);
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
  onGestureEnd,
  onDebugApi,
}: ViewerCanvasProps) {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const controller = useRef<CameraController | null>(null);
  const latest = useRef({ pose, moveRequest, reducedMotion, onGestureEnd, camera, size });
  const frames = useRef(0);

  // Keeps the controller in step with the props. Declared before the effect
  // that creates the controller, so on the first run there is nothing to do.
  useEffect(() => {
    const previous = latest.current;
    latest.current = { pose, moveRequest, reducedMotion, onGestureEnd, camera, size };
    const current = controller.current;
    if (!current) return;
    current.onGestureEnd = onGestureEnd;
    current.setDamping(!reducedMotion);
    if (moveRequest !== previous.moveRequest) current.moveTo(pose);
  }, [pose, moveRequest, reducedMotion, onGestureEnd, camera, size]);

  useEffect(() => {
    const start = latest.current;
    const created = new CameraController(camera, element, invalidate, start.pose);
    created.onGestureEnd = start.onGestureEnd;
    created.setDamping(!start.reducedMotion);
    controller.current = created;
    return () => {
      created.dispose();
      controller.current = null;
    };
  }, [camera, element, invalidate]);

  useEffect(() => {
    model.apply(displayStates, selectedMeshIds);
    invalidate();
  }, [model, displayStates, selectedMeshIds, invalidate]);

  useFrame(() => {
    controller.current?.update();
    frames.current += 1;
  }, -1);

  useEffect(() => {
    if (!onDebugApi) return;
    onDebugApi({
      pointOn: (meshId) => pointOn(model, latest.current.camera, latest.current.size, meshId),
      pose: () => controller.current?.pose() ?? latest.current.pose,
      frameCount: () => frames.current,
    });
    return () => {
      onDebugApi(null);
    };
  }, [model, onDebugApi]);

  const onClick = (event: ThreeEvent<MouseEvent>): void => {
    const meshId = model.meshIdOf(event.object);
    if (meshId === undefined) return;
    // The nearest hit wins; meshes behind it must not be picked as well.
    event.stopPropagation();
    onPick(meshId);
  };

  return <primitive object={model.group} onClick={onClick} />;
}

/** Finds a screen point where `meshId` is the front-most mesh, by trying points on its surface. */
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
  const raycaster = new Raycaster();
  const corner = new Vector3();
  const centroid = new Vector3();
  const screen = new Vector2();
  camera.updateMatrixWorld();
  for (let triangle = 0; triangle < triangles; triangle += step) {
    centroid.set(0, 0, 0);
    for (let k = 0; k < 3; k += 1) {
      const vertex = index ? index.getX(triangle * 3 + k) : triangle * 3 + k;
      centroid.add(corner.fromBufferAttribute(position, vertex));
    }
    centroid.divideScalar(3).project(camera);
    if (Math.abs(centroid.x) > 0.97 || Math.abs(centroid.y) > 0.97 || centroid.z > 1) continue;
    screen.set(centroid.x, centroid.y);
    raycaster.setFromCamera(screen, camera);
    const [first] = raycaster.intersectObject(model.group, true);
    if (first?.object === mesh) {
      return { x: ((centroid.x + 1) / 2) * size.width, y: ((1 - centroid.y) / 2) * size.height };
    }
  }
  return null;
}
