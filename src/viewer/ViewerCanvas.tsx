import { applyProps, Canvas, useFrame, useThree } from '@react-three/fiber';
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
import {
  type BufferGeometry,
  type Camera,
  Color,
  DirectionalLight,
  type Object3D,
  type PerspectiveCamera,
  PMREMGenerator,
  type Scene as ThreeScene,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CameraController, type ClickPoint } from './cameraController';
import { orientationOf, stateOf } from './cameraMath';
import { CrossFade } from './crossFade';
import { sameDisplayStates } from './displayStates';
import { frameBox, type FrameOptions, type Framing, sideFor, STAGE_MIN_HEIGHT } from './framing';
import { GuestLayer } from './guests';
import type { Model } from './model';
import {
  meshesCrossed,
  meshesUnder,
  type Picture,
  planeOfLine,
  projectPoint,
  surfaceUnder,
  tubeOfOutline,
} from './pictureQueries';
import { positionsOf } from './regions/arrays';
import { Mover } from './motion/mover';
import { Painter } from './regions/painter';
import { StrokeLayer } from './strokes';
import type {
  CutShape,
  GuestObject,
  MeshDisplayState,
  SnapshotRequest,
  Stage,
  StageMotion,
  StagePaint,
  StageTurn,
  SurfaceStroke,
  Vec3Tuple,
  Verdict,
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
  /** Meshes marked as a right or a wrong answer; they lose the colour of the selection for it. */
  verdicts?: ReadonlyMap<string, Verdict> | undefined;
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
  /**
   * A part of the model shown by itself (Isolate and the viewers that go with
   * it). While there is one, `pose` and `moveRequest` rest: the view frames
   * the stage and is moved by the user and by `stageTurn` alone. What the
   * stage shows is still said by `displayStates`.
   */
  stage?: Stage | undefined;
  /** With a stage: turns its view to a direction. */
  stageTurn?: StageTurn | undefined;
  /**
   * With a stage: how much of the canvas, from its left edge, lies under a
   * column of text, in CSS pixels. The stage is shown in the middle of what
   * is left free.
   */
  covered?: number | undefined;
  /** Places to paint on the model: the places of one list of a bone (see `StagePaint`). */
  paint?: StagePaint | undefined;
  /** A joint that can be turned (see `StageMotion` and `ViewerHandle.turnJoint`). */
  motion?: StageMotion | undefined;
  /** What was cut away from the model (see cut.ts). A new list is a change of what is shown. */
  cuts?: readonly CutShape[] | undefined;
  /** Lines drawn on the surface of the model. */
  strokes?: readonly SurfaceStroke[] | undefined;
  /** What is shown beside the model without being a part of it. */
  guests?: readonly GuestObject[] | undefined;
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

const NO_MESHES: ReadonlySet<string> = new Set();
const NO_VERDICTS: ReadonlyMap<string, Verdict> = new Map();
const NO_CUTS: readonly CutShape[] = [];
const NO_STROKES: readonly SurfaceStroke[] = [];
const NO_GUESTS: readonly GuestObject[] = [];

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

/** What the view was last made to show and to be about. */
interface Shown {
  readonly model: Model | null;
  readonly states: ReadonlyMap<string, MeshDisplayState>;
  readonly selected: ReadonlySet<string>;
  readonly verdicts: ReadonlyMap<string, Verdict>;
  readonly stageKey: string | undefined;
  readonly turn: number | undefined;
  readonly paintKey: string | undefined;
  readonly cuts: readonly CutShape[];
  /** The part of the canvas a stage was framed in (see `freeSizeOf`). */
  readonly free: string;
}

/**
 * The part of the canvas that is left free for a stage. Asked of the box the
 * canvas stands in: when a bar beside the view goes or comes, that box has its
 * new size at once and the canvas follows only a moment later.
 */
function freeSizeOf(element: HTMLElement, covered: number): { width: number; height: number } {
  const box = element.parentElement ?? element;
  // A canvas that has no size yet is taken as a square one.
  const width = Math.max(box.clientWidth - covered, 0) || 1;
  return { width, height: box.clientHeight || width };
}

/** The share of the corners of a painted mesh that carry a tint. */
function tintedShare(model: Model, meshId: string): number | null {
  const tint = model.mesh(meshId)?.geometry.getAttribute('tint');
  if (!tint) return null;
  let tinted = 0;
  for (let i = 0; i < tint.count; i += 1) if (tint.getW(i) > 0) tinted += 1;
  return tint.count === 0 ? 0 : tinted / tint.count;
}

/**
 * The view as it stands, as a small picture (a JPEG as a data address). It is
 * cut round the middle of the window, where the body stands, not round the
 * middle of the canvas: a bar beside the view takes a piece of it. It always
 * holds the whole height of the view: in a narrow window there is background at
 * its sides, and not a body without a head.
 */
function smallPicture(
  renderer: WebGLRenderer,
  scene: ThreeScene,
  camera: Camera,
  beside: { readonly left: number; readonly right: number } | undefined,
  width: number,
  height: number,
): string | null {
  const canvas = renderer.domElement;
  const sheet = canvas.ownerDocument.createElement('canvas');
  const context = sheet.getContext('2d');
  if (!context || canvas.width === 0 || canvas.height === 0) return null;
  sheet.width = width;
  sheet.height = height;
  const off = (((beside?.right ?? 0) - (beside?.left ?? 0)) / 2) * renderer.getPixelRatio();
  const middle = canvas.width / 2 + off;
  const room = 2 * Math.min(middle, canvas.width - middle);
  const share = canvas.height / height;
  const w = Math.min(room, width * share);
  if (scene.background instanceof Color) {
    context.fillStyle = scene.background.getStyle();
    context.fillRect(0, 0, width, height);
  }
  // Drawn now: a canvas keeps what it shows only until the browser has put it on the screen.
  renderer.render(scene, camera);
  const drawn = w / share;
  context.drawImage(
    canvas,
    middle - w / 2,
    0,
    w,
    canvas.height,
    (width - drawn) / 2,
    0,
    drawn,
    height,
  );
  return sheet.toDataURL('image/jpeg', 0.85);
}

/** Tells one view from another: where the eye is, how it looks, and how large the picture is. */
function viewKeyOf(camera: Camera, element: HTMLElement): string {
  const numbers = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
  return `${element.clientWidth}x${element.clientHeight} ${numbers.join(' ')}`;
}

/** The area of the surface of a geometry. */
function areaOf(geometry: BufferGeometry): number {
  const positions = positionsOf(geometry);
  const index = geometry.getIndex();
  const corners = index ? index.count : positions.length / 3;
  const place = (corner: number): Vector3 =>
    new Vector3().fromArray(positions, (index ? index.getX(corner) : corner) * 3);
  let area = 0;
  for (let corner = 0; corner + 2 < corners; corner += 3) {
    const a = place(corner);
    area +=
      place(corner + 1)
        .sub(a)
        .cross(place(corner + 2).sub(a))
        .length() / 2;
  }
  return area;
}

/** How much of a mesh the cuts have left, by the area of its surface. */
function leftOf(model: Model, meshId: string): number | null {
  const whole = model.levelOf(meshId);
  const shown = model.mesh(meshId)?.geometry;
  return whole && shown ? areaOf(shown) / areaOf(whole) : null;
}

/** The view of a stage, and what goes with it. */
interface StageView {
  readonly pose: ViewPose;
  /** What zooming is measured against. */
  readonly scope: { readonly home: ViewPose; readonly centre: Vec3Tuple };
  /** What the view is fitted to: its middle. */
  readonly centre: Vec3Tuple;
  /** Fitted to a part of the stage the view turns about that part; otherwise about the stage. */
  readonly pivot: Vec3Tuple | null;
}

/**
 * The view that shows a stage from the side it was last sent to, and from the
 * front before that, in the part of the canvas that is left free. It can be
 * fitted to a part of the stage; zooming is then still measured against all of
 * it. Null when none of the meshes has a shape.
 */
function viewOfStage(
  model: Model,
  stage: Stage,
  turn: StageTurn | undefined,
  element: HTMLElement,
  camera: PerspectiveCamera,
  covered: number,
  from: ViewPose,
): StageView | null {
  const fitted = (meshIds: readonly string[], side: FrameOptions['side']): Framing | null => {
    const box = model.boundsOf(meshIds);
    if (!box) return null;
    return frameBox(
      box,
      { ...freeSizeOf(element, covered), tanHalfFov: Math.tan((camera.fov * Math.PI) / 360) },
      { side, from, minHeight: STAGE_MIN_HEIGHT },
    );
  };
  const framing = fitted(turn?.meshIds ?? stage.meshIds, turn?.direction ?? 'front');
  if (!framing) return null;
  const whole = turn?.meshIds ? (fitted(stage.meshIds, 'front') ?? framing) : framing;
  return {
    pose: framing.pose,
    scope: { home: whole.pose, centre: whole.centre },
    centre: framing.centre,
    pivot: turn?.meshIds ? framing.centre : null,
  };
}

/**
 * Draws a small picture of some meshes by themselves with the renderer of the
 * view, and leaves the view as it found it. The camera of the view is lent to
 * the picture, because the lamps travel with it: the small picture is lit as
 * the large one is.
 */
function drawSnapshot(
  request: SnapshotRequest,
  view: {
    readonly model: Model;
    readonly shown: Shown;
    readonly renderer: WebGLRenderer;
    readonly scene: ThreeScene;
    readonly camera: PerspectiveCamera;
    readonly controller: CameraController;
    readonly from: ViewPose;
    readonly painter: Painter;
    readonly mover: Mover;
    /** The paint the view itself shows, which is put back afterwards. */
    readonly paint: StagePaint | null;
    /** What stands beside the model or lies on it: no part of a small picture. */
    readonly extras: readonly Object3D[];
  },
): boolean {
  const { model, renderer, scene, camera } = view;
  const { into } = request;
  if (!(into instanceof HTMLCanvasElement)) return false;
  const context = into.getContext('2d');
  const still = model.boundsOf(request.meshIds);
  const buffer = renderer.getDrawingBufferSize(new Vector2());
  const { width, height } = into;
  if (!context || !still || width === 0 || height === 0) return false;
  // The picture is drawn in a corner of the canvas of the view and copied from there.
  if (buffer.x < width || buffer.y < height) return false;

  // A joint in another position reaches elsewhere: the picture is fitted to that.
  const moved = view.mover.shown;
  if (moved || request.motion) {
    view.mover.apply(request.motion?.motion ?? null, request.motion?.angle, true);
  }
  const box = request.motion ? (model.placedBounds(request.meshIds) ?? still) : still;
  const framing = frameBox(
    box,
    { width, height, tanHalfFov: Math.tan((camera.fov * Math.PI) / 360) },
    // No least size: a small structure fills its small picture too.
    { side: request.direction, from: view.from, minHeight: 0 },
  );
  const ratio = renderer.getPixelRatio();
  const viewport = renderer.getViewport(new Vector4());
  const scissor = renderer.getScissor(new Vector4());
  const scissorTest = renderer.getScissorTest();
  const clearAlpha = renderer.getClearAlpha();
  const { background } = scene;
  const { near } = camera;

  model.apply(model.statesShowingOnly(request.meshIds), NO_MESHES);
  // The first level of the geometry is enough for a small picture.
  view.painter.apply(request.paint ?? null, true);
  const takeBack = model.lendCoarse(request.meshIds);
  const pictured = stateOf(framing.pose);
  camera.position.copy(pictured.eye);
  orientationOf(pictured, camera.quaternion);
  camera.clearViewOffset();
  camera.aspect = width / height;
  // A bone of the ear fills its picture from a few millimetres away: nearer
  // than the view itself ever draws anything.
  camera.near = Math.min(near, pictured.distance / 10);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  // A clear background: the picture is laid on whatever the list has behind it.
  scene.background = null;
  for (const extra of view.extras) extra.visible = false;
  renderer.setClearAlpha(0);
  renderer.setViewport(0, 0, width / ratio, height / ratio);
  renderer.setScissor(0, 0, width / ratio, height / ratio);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  context.clearRect(0, 0, width, height);
  // The corner the picture was drawn in is the lower left one.
  context.drawImage(renderer.domElement, 0, buffer.y - height, width, height, 0, 0, width, height);

  renderer.setScissorTest(scissorTest);
  renderer.setScissor(scissor);
  renderer.setViewport(viewport);
  renderer.setClearAlpha(clearAlpha);
  scene.background = background;
  for (const extra of view.extras) extra.visible = true;
  camera.near = near;
  takeBack();
  if (view.shown.model === model) {
    model.apply(view.shown.states, view.shown.selected, view.shown.verdicts);
  }
  view.painter.apply(view.paint);
  if (moved || request.motion) view.mover.apply(moved?.motion ?? null, moved?.angle);
  // The camera goes back to the view, and the view is drawn again before the
  // browser shows the canvas: the corner is never seen.
  view.controller.refresh();
  return true;
}

function Scene({
  model,
  displayStates,
  selectedMeshIds,
  verdicts = NO_VERDICTS,
  pose,
  moveRequest,
  pivot,
  homePose,
  beside,
  stage,
  stageTurn,
  covered,
  paint,
  motion,
  cuts = NO_CUTS,
  strokes = NO_STROKES,
  guests = NO_GUESTS,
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
  // What the model was last told to show, and what the view was last about.
  const shownRef = useRef<Shown>({
    model: null,
    states: displayStates,
    selected: selectedMeshIds,
    verdicts,
    stageKey: undefined,
    turn: undefined,
    paintKey: undefined,
    cuts: NO_CUTS,
    free: '',
  });
  // What the main view turned about when a stage took its place (ADD-77).
  const mainPivotRef = useRef<Vec3Tuple | null>(null);
  // The painter belongs to one model; it is made when a paint is first asked for.
  const painterRef = useRef<{ model: Model; painter: Painter } | null>(null);
  const painterOf = (shown: Model): Painter => {
    if (painterRef.current?.model !== shown) {
      painterRef.current?.painter.dispose();
      painterRef.current = { model: shown, painter: new Painter(shown) };
    }
    return painterRef.current.painter;
  };
  // The same for what moves its joints.
  const moverRef = useRef<{ model: Model; mover: Mover } | null>(null);
  const moverOf = (shown: Model): Mover => {
    if (moverRef.current?.model !== shown) {
      moverRef.current?.mover.dispose();
      moverRef.current = { model: shown, mover: new Mover(shown) };
    }
    return moverRef.current.mover;
  };
  const [strokeLayer] = useState(() => new StrokeLayer());
  const [guestLayer] = useState(() => new GuestLayer());
  // Who wants to know when the view has moved, and the view they were last told about.
  const [viewListeners] = useState(() => new Set<() => void>());
  const toldView = useRef('');
  // What the long-lived callbacks below must see: always the values of the last render.
  const current = {
    model,
    pose,
    moveRequest,
    pivot,
    homePose,
    beside,
    stage,
    stageTurn,
    covered: covered ?? 0,
    paint: paint ?? null,
    reducedMotion,
    onPick,
    onPickTwice,
    onMiss,
    onGestureEnd,
    camera,
  };
  const latest = useRef(current);

  // Keeps the view in step with the props, in this order: the picture as it
  // was is kept for the fade, then the camera is told what it is about, then
  // the model is told what to show. Declared before the effect that creates
  // the controller, so on the first run only the model has something to do.
  useEffect(() => {
    const previous = latest.current;
    latest.current = current;
    const was = shownRef.current;
    const active = controllerRef.current;

    // A change of what is shown is a short fade from the picture as it was to
    // the new one (ADD-74). A change of the selection alone is not, and neither
    // is a list of states that was made anew with nothing different in it
    // (closing a selection that has "Hide others" in force).
    const overlay = keptPictureRef.current;
    const changed =
      was.model === model && (was.cuts !== cuts || !sameDisplayStates(was.states, displayStates));
    if (changed && overlay && !reducedMotion) {
      fadeRef.current ??= new CrossFade(overlay);
      // The picture as it was: drawn now, because a canvas keeps what it shows
      // only until the browser has put it on the screen.
      renderer.render(scene, camera);
      fadeRef.current.begin(renderer.domElement);
    }

    let stageKey = was.stageKey;
    const freeSize = freeSizeOf(element, current.covered);
    const free = `${freeSize.width}x${freeSize.height}`;
    const reframe = (): StageView | null =>
      stage ? viewOfStage(model, stage, stageTurn, element, camera, current.covered, pose) : null;
    if (active) {
      active.setDamping(!reducedMotion);
      // What covers the left of the canvas counts like a picture that goes on
      // at the right by as much: the middle of both is the middle of what is free.
      active.setBeside(beside?.left ?? 0, (beside?.right ?? 0) + (stage ? current.covered : 0));
      if (was.stageKey !== stage?.key) {
        // Something else is shown: the view takes its place at once, under the fade.
        if (stage) {
          if (was.stageKey === undefined) mainPivotRef.current = active.turnsAbout();
          const view = reframe();
          if (view) active.setScope(view.scope, view.pose, view.pivot);
        } else {
          // The whole model again, as it was left (ADD-77).
          active.setScope(
            { home: homePose, centre: model.centre },
            pose,
            was.model === model ? mainPivotRef.current : null,
          );
        }
        stageKey = stage?.key;
      } else if (was.model !== null && was.model !== model) {
        // Another model has taken the place of this one: its view is there at once.
        active.setScope({ home: homePose, centre: model.centre }, pose, null);
      } else if (stage) {
        if (stageTurn && stageTurn.request !== was.turn) {
          const view = reframe();
          if (view) active.moveTo(view.pose, view.centre);
        } else if (free !== was.free) {
          // The window has another shape, or the text beside the picture went
          // or came: the structure is fitted to the room there is now, unless
          // the user has chosen a view of their own.
          const view = reframe();
          if (view && active.movedByUser) active.setLimits(view.scope);
          else if (view) active.setScope(view.scope, view.pose, view.pivot);
        }
      } else if (moveRequest !== previous.moveRequest) {
        active.moveTo(pose, pivot);
      }
    }

    const cutAnew = was.cuts !== cuts || (was.model !== model && cuts.length > 0);
    if (cutAnew) model.setCuts(cuts);
    if (
      cutAnew ||
      was.model !== model ||
      was.states !== displayStates ||
      was.selected !== selectedMeshIds ||
      was.verdicts !== verdicts
    ) {
      model.apply(displayStates, selectedMeshIds, verdicts);
      invalidate();
    }
    // The places of a list are painted at once, without a fade: only colours change.
    if (was.model !== model || was.paintKey !== paint?.key) {
      if (paint || painterRef.current) painterOf(model).apply(paint ?? null);
      invalidate();
    }
    // From here on `turnJoint` says how far the joint is turned.
    const wasMoved = moverRef.current?.model === model ? moverRef.current.mover.shown : null;
    if (wasMoved?.motion.key !== motion?.key) {
      moverOf(model).apply(motion ?? null, motion?.start);
      invalidate();
    }
    shownRef.current = {
      model,
      states: displayStates,
      selected: selectedMeshIds,
      verdicts,
      stageKey,
      turn: stageTurn?.request,
      paintKey: paint?.key,
      cuts,
      free,
    };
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
    created.setBeside(
      start.beside?.left ?? 0,
      (start.beside?.right ?? 0) + (start.stage ? start.covered : 0),
    );
    // A view that begins with a stage (the page was built with one open) frames it now.
    if (start.stage) {
      const view = viewOfStage(
        start.model,
        start.stage,
        start.stageTurn,
        element,
        camera,
        start.covered,
        start.pose,
      );
      if (view) created.setScope(view.scope, view.pose, view.pivot);
      shownRef.current = { ...shownRef.current, stageKey: start.stage.key };
    }
    controllerRef.current = created;
    /** The picture the tools ask about, as it is at this moment. */
    const picture = (): Picture => ({
      camera,
      width: element.clientWidth || 1,
      height: element.clientHeight || 1,
    });
    onReady?.({
      flushGesture: () => {
        created.flushGesture();
      },
      frame: (meshIds, request) => {
        const { camera: view, beside: around } = latest.current;
        const { model: shown, home } = request.on ?? {
          model: latest.current.model,
          home: latest.current.homePose,
        };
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
            shiftX:
              request.shiftX === undefined
                ? 0
                : Math.min(request.shiftX, width * MAX_FRAME_SHIFT) - middle,
            // Never further away than the view of the whole model.
            maxDistance: stateOf(home).distance,
          },
        );
      },
      snapshot: (request) => {
        const drawn = drawSnapshot(request, {
          model: latest.current.model,
          shown: shownRef.current,
          renderer,
          scene,
          camera,
          controller: created,
          from: latest.current.pose,
          painter: painterOf(latest.current.model),
          mover: moverOf(latest.current.model),
          paint: latest.current.paint,
          extras: [strokeLayer.group, guestLayer.group],
        });
        if (drawn) invalidate();
        return drawn;
      },
      picture: (width, height) =>
        smallPicture(renderer, scene, camera, latest.current.beside, width, height),
      bounds: (meshIds) => {
        const box = latest.current.model.boundsOf(meshIds);
        return box ? { min: box.min.toArray(), max: box.max.toArray() } : null;
      },
      turnJoint: (angle) => {
        if (moverRef.current?.model !== latest.current.model) return;
        moverRef.current.mover.turn(angle);
        invalidate();
      },
      section: (level) => latest.current.model.sectionAt(level),
      setPointerTool: (tool) => {
        created.setTool(tool);
      },
      pose: () => created.pose(),
      size: () => ({ width: element.clientWidth, height: element.clientHeight }),
      onViewChange: (listener) => {
        // What the view was before anyone listened is no change.
        if (viewListeners.size === 0) toldView.current = viewKeyOf(camera, element);
        viewListeners.add(listener);
        return () => {
          viewListeners.delete(listener);
        };
      },
      project: (point, from) => projectPoint(picture(), point, from),
      surfaceAt: (at) => surfaceUnder(latest.current.model, picture(), at),
      crossedBy: (from, to) => meshesCrossed(latest.current.model, picture(), from, to),
      under: (outline) => meshesUnder(latest.current.model, picture(), outline),
      planeOf: (from, to, toward) => planeOfLine(picture(), from, to, toward),
      tubeOf: (outline) => tubeOfOutline(picture(), outline),
    });
    return () => {
      onReady?.(null);
      created.dispose();
      controllerRef.current = null;
    };
  }, [
    camera,
    element,
    invalidate,
    onReady,
    controllerRef,
    renderer,
    scene,
    strokeLayer,
    guestLayer,
    viewListeners,
  ]);

  useEffect(() => {
    strokeLayer.show(strokes);
    invalidate();
  }, [strokeLayer, strokes, invalidate]);
  useEffect(() => {
    guestLayer.show(guests);
    invalidate();
  }, [guestLayer, guests, invalidate]);
  useEffect(
    () => () => {
      strokeLayer.dispose();
      guestLayer.clear();
    },
    [strokeLayer, guestLayer],
  );

  // A fade that is still running goes with the view, and so does the paint.
  useEffect(
    () => () => {
      fadeRef.current?.end();
      fadeRef.current = null;
      painterRef.current?.painter.dispose();
      painterRef.current = null;
      moverRef.current?.mover.dispose();
      moverRef.current = null;
    },
    [fadeRef],
  );

  // The model tells the view when it has changed by itself (a detailed level
  // arrived): what is painted on it is painted on the new geometry.
  useEffect(
    () =>
      model.subscribe(() => {
        painterRef.current?.painter.refresh();
        moverRef.current?.mover.refresh();
        invalidate();
      }),
    [model, invalidate],
  );

  useFrame(() => {
    controllerRef.current?.update();
    // Structures that are looked at closely get their detailed geometry.
    if (model.updateDetail(camera, renderer.domElement.height)) invalidate();
    frames.current += 1;
    // What is laid over the view (labels, say) keeps to it in the same frame.
    if (viewListeners.size === 0) return;
    const view = viewKeyOf(camera, element);
    if (view === toldView.current) return;
    toldView.current = view;
    for (const listener of viewListeners) listener();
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
      marked: (meshId) => model.isMarked(meshId),
      verdictOf: (meshId) => model.verdictOf(meshId),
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
      stage: () => shownRef.current.stageKey ?? null,
      paint: () => painterRef.current?.painter.shown?.key ?? null,
      joint: () => {
        const moved = moverRef.current?.mover.shown;
        return moved ? { key: moved.motion.key, angle: moved.angle } : null;
      },
      tintedShare: (meshId) => tintedShare(model, meshId),
      leftOf: (meshId) => leftOf(model, meshId),
      picture: (width, height) => smallPicture(renderer, scene, camera, beside, width, height),
    });
    return () => {
      onDebugApi(null);
    };
  }, [model, camera, scene, size, beside, renderer, onDebugApi, controllerRef, fadeRef]);

  return (
    <>
      <primitive object={model.group} />
      <primitive object={strokeLayer.group} />
      <primitive object={guestLayer.group} />
    </>
  );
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
