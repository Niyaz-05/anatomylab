import { applyProps, Canvas, useFrame, useThree } from '@react-three/fiber';
import { type KeyboardEvent, type RefObject, useEffect, useRef } from 'react';
import {
  type Camera,
  DirectionalLight,
  type PerspectiveCamera,
  PMREMGenerator,
  Vector3,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CameraController, type ClickPoint } from './cameraController';
import { stateOf } from './cameraMath';
import { CrossFade } from './crossFade';
import { sameDisplayStates } from './displayStates';
import { frameBox, sideFor } from './framing';
import type { Model } from './model';
import type {
  MeshDisplayState,
  Vec3Tuple,
  ViewerDebugApi,
  ViewerHandle,
  ViewerTheme,
  ViewPose,
} from './types';
import { KEY_TURN, KEY_TURNS, MAX_FRAME_SHIFT, PICK_REACH_PX } from './viewerSettings';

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
  /** With a request to move: what the view turns about afterwards (the middle of a framed structure). */
  pivot: Vec3Tuple | null;
  /** The view of the whole model. The limits of zooming are measured against it. */
  homePose: ViewPose;
  /**
   * How far the picture is thought to go on to the left and right of the
   * canvas, in CSS pixels: the canvas then shows a part of a wider picture,
   * and the camera looks at the middle of the wider one. Used where a bar
   * lies beside the view that the picture is meant to run under.
   */
  beside?: { readonly left: number; readonly right: number } | undefined;
  /** No inertia and no animated moves. */
  reducedMotion: boolean;
  /** Upper limit of the device pixel ratio used for rendering. */
  maxPixelRatio: number;
  onPick: (meshId: string) => void;
  /** A double-click on a structure. */
  onPickTwice?: ((meshId: string) => void) | undefined;
  /** A click that hit nothing. */
  onMiss: () => void;
  /** The user finished moving the view. */
  onGestureEnd: (pose: ViewPose) => void;
  /** Called with a handle when the view is ready, and with null when it goes away. */
  onReady?: ((handle: ViewerHandle | null) => void) | undefined;
  onDebugApi?: ((api: ViewerDebugApi | null) => void) | undefined;
}

/**
 * The canvas that holds the picture as it was while a change of what is shown
 * is faded (see crossFade.ts). It lies over the view, takes no clicks and is
 * not seen at any other time.
 */
const KEPT_PICTURE_STYLE = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  opacity: 0,
  pointerEvents: 'none',
} as const;

/** The WebGL view of the model. It renders only when something has changed. */
export function ViewerCanvas(props: ViewerCanvasProps) {
  const { theme, pose, fieldOfView, maxPixelRatio, label } = props;
  const controllerRef = useRef<CameraController | null>(null);
  const keptPictureRef = useRef<HTMLCanvasElement | null>(null);
  const fadeRef = useRef<CrossFade | null>(null);

  // While a change of what is shown fades, the picture as it was lies still
  // over the view (ADD-74). Over a view that the user moves it would hang in
  // the air, so it is let go at once.
  const letGoOfFade = (): void => {
    fadeRef.current?.end();
  };

  // The view can be turned and zoomed from the keyboard once it has the focus.
  // Our design: the reference turns with the arrow keys as well, by a step that
  // could not be measured (ADD-31); zooming with plus and minus is ours.
  const handleKey = (event: KeyboardEvent): void => {
    const active = controllerRef.current;
    if (!active || event.altKey || event.ctrlKey || event.metaKey) return;
    const turn = KEY_TURNS[event.key];
    if (turn) active.turnBy(turn[0] * KEY_TURN, turn[1] * KEY_TURN);
    else if (event.key === '+' || event.key === '=') active.zoomBy(1);
    else if (event.key === '-' || event.key === '_') active.zoomBy(-1);
    else return;
    letGoOfFade();
    // The keys are spent: the page must not scroll.
    event.preventDefault();
  };

  return (
    <>
      <Canvas
        frameloop="demand"
        dpr={[1, maxPixelRatio]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        // "manual": the controller keeps the shape of the picture itself (see `beside`).
        camera={{
          manual: true,
          fov: fieldOfView,
          near: 0.02,
          far: 60,
          position: [...pose.position],
        }}
        // The view takes keys of its own, so it is announced as an application:
        // a screen reader then passes the arrow keys on instead of reading with them.
        role="application"
        aria-label={label}
        tabIndex={0}
        onKeyDown={handleKey}
        onPointerDown={letGoOfFade}
        onWheel={letGoOfFade}
      >
        <color attach="background" args={[theme.background]} />
        <Lighting />
        <Scene
          {...props}
          controllerRef={controllerRef}
          keptPictureRef={keptPictureRef}
          fadeRef={fadeRef}
        />
      </Canvas>
      {/* Without a size it holds no picture and takes no memory; the fade gives it one. */}
      <canvas
        ref={keptPictureRef}
        width={0}
        height={0}
        style={KEPT_PICTURE_STYLE}
        aria-hidden="true"
      />
    </>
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
  pivot,
  homePose,
  beside,
  reducedMotion,
  onPick,
  onPickTwice,
  onMiss,
  onGestureEnd,
  onReady,
  onDebugApi,
  controllerRef,
  keptPictureRef,
  fadeRef,
}: ViewerCanvasProps & {
  controllerRef: RefObject<CameraController | null>;
  keptPictureRef: RefObject<HTMLCanvasElement | null>;
  fadeRef: RefObject<CrossFade | null>;
}) {
  // The canvas is created with a perspective camera (see ViewerCanvas above).
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const element = renderer.domElement;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const frames = useRef(0);
  // What the model was last told to show.
  const shownStatesRef = useRef(displayStates);
  // What the long-lived callbacks below must see: always the values of the last render.
  const current = {
    model,
    pose,
    moveRequest,
    pivot,
    homePose,
    beside,
    reducedMotion,
    onPick,
    onPickTwice,
    onMiss,
    onGestureEnd,
    camera,
  };
  const latest = useRef(current);

  // Keeps the controller in step with the props. Declared before the effect
  // that creates the controller, so on the first run there is nothing to do.
  useEffect(() => {
    const previous = latest.current;
    latest.current = current;
    const active = controllerRef.current;
    if (!active) return;
    active.setDamping(!current.reducedMotion);
    active.setBeside(current.beside?.left ?? 0, current.beside?.right ?? 0);
    if (current.moveRequest !== previous.moveRequest) active.moveTo(current.pose, current.pivot);
  });

  useEffect(() => {
    const start = latest.current;
    const created = new CameraController(camera, element, invalidate, start.pose, {
      home: start.homePose,
      centre: start.model.centre,
    });
    created.onGestureEnd = (endPose) => {
      latest.current.onGestureEnd(endPose);
    };
    // The view turns about, and zooms towards, the point of the model under the pointer.
    created.surfaceAt = (x, y) => latest.current.model.hit(latest.current.camera, x, y)?.point;
    /** What a click at this place means: a mesh, or a miss; null while the view has no size. */
    const clickAt = (point: ClickPoint): { meshId: string | undefined } | null => {
      const { model: shown, camera: view } = latest.current;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return null;
      const reach = PICK_REACH_PX[point.pointerType] ?? PICK_REACH_PX.mouse ?? 0;
      const meshId = shown.pick(
        view,
        ((point.clientX - box.left) / box.width) * 2 - 1,
        1 - ((point.clientY - box.top) / box.height) * 2,
        { x: (2 * reach) / box.width, y: (2 * reach) / box.height },
      );
      return { meshId };
    };
    // A click picks the front-most structure under the pointer, or reports a miss.
    created.onClick = (point) => {
      const click = clickAt(point);
      if (!click) return;
      if (click.meshId === undefined) latest.current.onMiss();
      else latest.current.onPick(click.meshId);
    };
    created.onDoubleClick = (point) => {
      const meshId = clickAt(point)?.meshId;
      if (meshId !== undefined) latest.current.onPickTwice?.(meshId);
    };
    created.setDamping(!start.reducedMotion);
    created.setBeside(start.beside?.left ?? 0, start.beside?.right ?? 0);
    controllerRef.current = created;
    onReady?.({
      flushGesture: () => {
        created.flushGesture();
      },
      frame: (meshIds, request) => {
        const { model: shown, camera: view, homePose: home, beside: around } = latest.current;
        const box = shown.boundsOf(meshIds);
        const width = element.clientWidth;
        const height = element.clientHeight;
        if (!box || width === 0 || height === 0) return null;
        // The camera looks at the middle of the whole picture; the shift that
        // was asked for counts from the middle of the canvas.
        const middle = ((around?.right ?? 0) - (around?.left ?? 0)) / 2;
        return frameBox(
          box,
          { width, height, tanHalfFov: Math.tan((view.fov * Math.PI) / 360) },
          {
            side: request.side === 'auto' ? sideFor(box, shown.centre[2]) : request.side,
            from: request.from,
            // On a narrow screen the shift must not push the structure out of the picture.
            shiftX: Math.min(request.shiftX ?? 0, width * MAX_FRAME_SHIFT) - middle,
            // Never further away than the view of the whole model.
            maxDistance: stateOf(home).distance,
          },
        );
      },
    });
    return () => {
      onReady?.(null);
      created.dispose();
      controllerRef.current = null;
    };
  }, [camera, element, invalidate, onReady, controllerRef]);

  useEffect(() => {
    // A change of what is shown is a short fade from the picture as it was to
    // the new one (ADD-74). A change of the selection alone is not, and neither
    // is a list of states that was made anew with nothing different in it
    // (closing a selection that has "Hide others" in force).
    const changed = !sameDisplayStates(shownStatesRef.current, displayStates);
    shownStatesRef.current = displayStates;
    const overlay = keptPictureRef.current;
    if (changed && overlay && !latest.current.reducedMotion) {
      fadeRef.current ??= new CrossFade(overlay);
      // The picture as it was: drawn now, because a canvas keeps what it shows
      // only until the browser has put it on the screen.
      renderer.render(scene, camera);
      fadeRef.current.begin(renderer.domElement);
    }
    model.apply(displayStates, selectedMeshIds);
    invalidate();
  }, [
    model,
    displayStates,
    selectedMeshIds,
    invalidate,
    renderer,
    scene,
    camera,
    keptPictureRef,
    fadeRef,
  ]);

  // A fade that is still running goes with the view.
  useEffect(
    () => () => {
      fadeRef.current?.end();
      fadeRef.current = null;
    },
    [fadeRef],
  );

  // The model tells the view when it has changed by itself (a detailed level arrived).
  useEffect(
    () =>
      model.subscribe(() => {
        invalidate();
      }),
    [model, invalidate],
  );

  useFrame(() => {
    controllerRef.current?.update();
    // Structures that are looked at closely get their detailed geometry.
    if (model.updateDetail(camera, renderer.domElement.height)) invalidate();
    frames.current += 1;
  }, -1);

  useEffect(() => {
    if (!onDebugApi) return;
    onDebugApi({
      pointOn: (meshId) => pointOn(model, camera, size, meshId),
      pose: () => controllerRef.current?.pose() ?? latest.current.pose,
      moving: () =>
        (controllerRef.current?.isBusy() ?? false) || (fadeRef.current?.active ?? false),
      fadeCount: () => fadeRef.current?.count ?? 0,
      frameCount: () => frames.current,
      renderStats: () => ({
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      }),
      detailLoaded: () => model.hasDetail,
      usesDetail: (meshId) => model.usesDetail(meshId),
      surfaceAt: (x, y) => {
        const point = model.hit(camera, (x / size.width) * 2 - 1, 1 - (y / size.height) * 2)?.point;
        return point ? [point.x, point.y, point.z] : null;
      },
      meshAt: (x, y) =>
        model.hit(camera, (x / size.width) * 2 - 1, 1 - (y / size.height) * 2)?.meshId ?? null,
      displayOf: (meshId) => model.displayOf(meshId) ?? null,
      project: (point) => {
        camera.updateMatrixWorld();
        const seen = new Vector3(...point).project(camera);
        if (seen.z > 1) return null;
        return { x: ((seen.x + 1) / 2) * size.width, y: ((1 - seen.y) / 2) * size.height };
      },
      boundsOf: (meshIds) => {
        const box = model.boundsOf(meshIds);
        return box ? { min: box.min.toArray(), max: box.max.toArray() } : null;
      },
      centre: () => model.centre,
    });
    return () => {
      onDebugApi(null);
    };
  }, [model, camera, size, renderer, onDebugApi, controllerRef, fadeRef]);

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
