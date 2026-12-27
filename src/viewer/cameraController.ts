import { type PerspectiveCamera, Vector3 } from 'three';
import {
  blend,
  depthOf,
  orientationOf,
  pointAtFocusDepth,
  poseOf,
  project,
  slide,
  stateOf,
  targetOf,
  turnAbout,
  type ViewState,
  zoomAbout,
} from './cameraMath';
import type { PicturePoint, PointerTool, Vec3Tuple, ViewPose } from './types';

/** A gesture counts as finished when the view has been still for this long. */
const SETTLE_MS = 220;
/**
 * Duration of a requested move: Home, undo, redo and the framing of a
 * structure. The reference glides for 0.6 to 1 second (ADD-34).
 */
export const MOVE_MS = 650;
/** The view turns by this much for every CSS pixel the pointer travels: 0.45 degrees (ADD-21). */
export const TURN_RATE = (0.45 * Math.PI) / 180;
/** One step of the wheel multiplies the distance by this: in, and out (ADD-23). */
export const ZOOM_IN = 0.7;
export const ZOOM_OUT = 1.3;
/**
 * The zoom glides to where a wheel step sends it. This is how fast (the time
 * in which about two thirds of the way are covered). Not measured in the
 * reference; chosen so that five steps sent at once enlarge by about 1.7, as
 * they did there (ADD-24).
 */
const ZOOM_GLIDE_MS = 90;
/**
 * Zooming out stops this many wheel steps beyond the view of the whole model
 * (ADD-25). The limit is how far the eye is from the middle of the model, so
 * the farthest view is the same whatever was zoomed at on the way.
 */
const FAR_STEPS = 2;
/**
 * A step out is not begun when less than this is left to the limit: the last
 * sliver of a step would only look like a twitch. It also makes the number of
 * steps from the opening view the same wherever the pointer is: two (ADD-25).
 */
const FAR_SLACK = 1.04;
/**
 * Our design (not observed): the camera stays this far, in metres, from the
 * point it zooms towards. The reference has no such limit and its camera goes
 * through the bone (ADD-25). At this distance the view is about 4 cm high.
 */
export const NEAR_LIMIT = 0.08;
/**
 * While the whole model is in view, the view turns about the middle of the
 * model; closer than this (as a magnification of the home view) it turns
 * about the point that was pressed. The reference changed between 2.9 and 4.1
 * (ADD-26, ADD-27).
 */
const WHOLE_VIEW_ZOOM = 3.5;
/**
 * After a quick release the view coasts on and slows down; this is the time in
 * which it loses about two thirds of its speed. The reference coasts as well
 * (INT-039), by an amount that could not be measured (ADD-33).
 */
const COAST_MS = 160;
/** The speed at release is taken from the last moves within this time... */
const COAST_SAMPLE_MS = 100;
/** ...and a pointer that has rested this long before release does not coast (INT-039). */
const COAST_HOLD_MS = 60;
/**
 * Speeds in CSS pixels per millisecond: slower does not coast; faster is
 * capped; coasting ends here. The cap keeps the hardest flick to half a turn.
 */
const COAST_START = 0.1;
const COAST_MAX = 2.5;
const COAST_STOP = 0.01;
/**
 * A press that travels no further than this, in CSS pixels, is a click; beyond
 * it the press is a drag. A click never moves the view and a drag never
 * selects, so the two cannot be confused. Fingers wander more than a mouse.
 */
const CLICK_SLOP_PX: Readonly<Record<string, number>> = { mouse: 3, pen: 5, touch: 8 };
/** Two clicks this close in time, at the same place, are a double-click. */
const DOUBLE_CLICK_MS = 400;
/** What one notch of a mouse wheel reports, by unit of the event: pixels, lines, pages. */
const WHEEL_NOTCH = [100, 3, 1] as const;
/** A pinch on a touchpad arrives as a wheel event with the Ctrl key; its numbers are small. */
const PINCH_NOTCH = 25;

/** Where a click landed, in client (viewport) coordinates, and what made it. */
export interface ClickPoint {
  readonly clientX: number;
  readonly clientY: number;
  /** "mouse", "pen" or "touch". */
  readonly pointerType: string;
}

export interface CameraSetup {
  /** The view of the whole model. The limits of zooming are measured against its distance. */
  readonly home: ViewPose;
  /** The middle of the whole model: the view turns about it while the whole model is in view. */
  readonly centre: Vec3Tuple;
}

interface Pointer {
  readonly id: number;
  readonly type: string;
  readonly button: number;
  readonly startX: number;
  readonly startY: number;
  readonly slop: number;
  /** Where the pointer was at its last event. */
  x: number;
  y: number;
  dragged: boolean;
}

interface Sample {
  readonly time: number;
  readonly x: number;
  readonly y: number;
}

type Drag =
  | { readonly kind: 'turn'; readonly pivot: Vector3; readonly samples: Sample[] }
  | { readonly kind: 'slide'; readonly metresPerPixel: number }
  | { readonly kind: 'pinch'; readonly focus: Vector3; span: number; x: number; y: number }
  /** The press belongs to a tool; the view stays where it is. */
  | { readonly kind: 'tool'; readonly tool: PointerTool; readonly id: number }
  /** Left over from a two-finger gesture: nothing moves until every finger is up. */
  | { readonly kind: 'spent' };

interface Move {
  readonly from: ViewState;
  readonly to: ViewState;
  /** When the first frame of the move was drawn; null until then. */
  startedAt: number | null;
}

interface Coast {
  readonly pivot: Vector3;
  vx: number;
  vy: number;
}

interface Zoom {
  focus: Vector3;
  /** What is left to do, as the logarithm of the ratio. */
  remaining: number;
  /** Where the pointer was when the focus was found. */
  x: number;
  y: number;
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Moves the main camera the way the reference does (ADD-20 to ADD-33).
 *
 * - A drag with the main button turns the view about a pivot: the middle of
 *   the model while the whole model is in view, otherwise the point that was
 *   pressed. A sideways drag always turns about the vertical axis; the tilt
 *   stops at the top and the bottom view.
 * - The wheel zooms towards the point under the pointer, in steps, with a
 *   short glide. Two fingers zoom and slide.
 * - The right or the middle button slides the view. Our design (D-20): how
 *   the reference does it could not be recorded.
 * - When the view has come to rest after a gesture, its pose is reported
 *   once, so that one gesture is one undo step however many events it took.
 *   Gestures that follow each other without a pause are reported together.
 * - `moveTo` brings the view to a pose on request (Home, undo, redo, framing).
 *   It swings round the model rather than cutting through it. Nothing the
 *   user does disturbs it; a drag that is held meanwhile begins when it is over.
 * - A press with the main button that stays in place is reported as a click,
 *   two of them in quick succession as a double-click.
 */
export class CameraController {
  onGestureEnd: (pose: ViewPose) => void = () => undefined;
  onClick: (point: ClickPoint) => void = () => undefined;
  onDoubleClick: (point: ClickPoint) => void = () => undefined;
  /**
   * The point of the model under a place of the picture (-1 to 1 each way, +y
   * up), if there is one. The view turns about such points and zooms towards
   * them. Set by whoever owns the model.
   */
  surfaceAt: (ndcX: number, ndcY: number) => Vector3 | undefined = () => undefined;

  /** Takes the presses of the main button while it is set (see `PointerTool`). */
  private tool: PointerTool | null = null;
  private readonly camera: PerspectiveCamera;
  private readonly element: HTMLElement;
  private readonly invalidate: () => void;
  private readonly centre: Vector3;
  private homeDistance: number;
  /** The eye never goes further than this from the middle of the model. */
  private farLimit: number;
  private state: ViewState;
  private readonly pointers = new Map<number, Pointer>();
  private drag: Drag | null = null;
  private move: Move | null = null;
  private coast: Coast | null = null;
  private zoom: Zoom | null = null;
  /** The place last zoomed at, pressed or framed: what the view turns about when nothing is pressed. */
  private pivot: Vector3 | null = null;
  private lastClick: { time: number; x: number; y: number } | null = null;
  /** The user has moved the view since the last report. */
  private dirty = false;
  /** The user has moved the view since it was last sent somewhere (`setScope`, `moveTo`). */
  private moved = false;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private damping = true;
  /** How far the picture goes on beside the canvas, in CSS pixels (see `setBeside`). */
  private beside = { left: 0, right: 0 };
  private lastFrame = 0;

  constructor(
    camera: PerspectiveCamera,
    element: HTMLElement,
    invalidate: () => void,
    pose: ViewPose,
    setup: CameraSetup,
  ) {
    this.camera = camera;
    this.element = element;
    this.invalidate = invalidate;
    this.centre = new Vector3(...setup.centre);
    const home = stateOf(setup.home);
    this.homeDistance = home.distance;
    this.farLimit = home.eye.distanceTo(this.centre) * ZOOM_OUT ** FAR_STEPS;
    this.state = stateOf(pose);
    element.addEventListener('pointerdown', this.handlePointerDown);
    element.addEventListener('pointermove', this.handlePointerMove);
    element.addEventListener('pointerup', this.handlePointerUp);
    element.addEventListener('pointercancel', this.handlePointerUp);
    element.addEventListener('lostpointercapture', this.handleLostCapture);
    element.addEventListener('wheel', this.handleWheel, { passive: false });
    element.addEventListener('contextmenu', this.handleContextMenu);
    this.shape();
    this.show();
  }

  /**
   * The reference draws its 3D view under the side bar as well, so the body
   * stands in the middle of the window and not of what the bar leaves free
   * (ADD-20). For the same picture the canvas is treated as a part of a wider
   * one, which goes on to its left and right by this many CSS pixels. The
   * camera then looks at the middle of the wider picture.
   */
  setBeside(left: number, right: number): void {
    if (left === this.beside.left && right === this.beside.right) return;
    this.beside = { left, right };
    this.shape();
    this.invalidate();
  }

  /**
   * Makes the view about something else: the whole model, or one part of it
   * shown by itself. The limits of zooming and the point the view turns about
   * are measured against `setup` from now on, and the view takes `pose` at
   * once, without a glide: what is shown changes with it. A gesture that was
   * not reported yet belongs to what was shown before and is dropped. `pivot`
   * is what `turnsAbout` gave when this scope was left the last time.
   */
  setScope(setup: CameraSetup, pose: ViewPose, pivot: Vec3Tuple | null = null): void {
    this.setLimits(setup);
    this.moved = false;
    this.cancelSettle();
    this.move = null;
    this.coast = null;
    this.zoom = null;
    this.dirty = false;
    if (this.drag?.kind !== 'spent') this.drag = null;
    this.pivot = pivot ? new Vector3(...pivot) : null;
    this.state = stateOf(pose);
    this.show();
  }

  /** Measures zooming and turning against `setup` from now on, and leaves the view where it is. */
  setLimits(setup: CameraSetup): void {
    this.centre.set(...setup.centre);
    const home = stateOf(setup.home);
    this.homeDistance = home.distance;
    this.farLimit = home.eye.distanceTo(this.centre) * ZOOM_OUT ** FAR_STEPS;
  }

  /** The place the view turns about while nothing is pressed, if one was chosen (see `pivotFor`). */
  turnsAbout(): Vec3Tuple | null {
    return this.pivot ? [this.pivot.x, this.pivot.y, this.pivot.z] : null;
  }

  /** Whether the user has moved the view since it was last sent somewhere. */
  get movedByUser(): boolean {
    return this.moved;
  }

  /** Hands the main button to a tool, or gives it back to the view. */
  setTool(tool: PointerTool | null): void {
    if (this.drag?.kind === 'tool') this.dropTool();
    this.tool = tool;
  }

  /** Takes a press away from the tool that has it. */
  private dropTool(): void {
    const { drag } = this;
    if (drag?.kind !== 'tool') return;
    this.drag = null;
    drag.tool.cancel();
  }

  /** A place of the page as a place of the canvas, in CSS pixels from its top left corner. */
  private canvasPlace(event: PointerEvent): PicturePoint {
    const { left, top } = this.metrics();
    return { x: event.clientX - left, y: event.clientY - top };
  }

  /**
   * Puts the camera back as this view has it. For a caller that borrowed the
   * camera for a picture of its own (a small picture of one structure).
   */
  refresh(): void {
    this.shape();
    this.show();
  }

  /** With reduced motion nothing coasts or glides: every move is made at once. */
  setDamping(enabled: boolean): void {
    this.damping = enabled;
    if (!enabled) this.coast = null;
  }

  pose(): ViewPose {
    return poseOf(this.state);
  }

  /**
   * True while the view is moving or is about to: a press is held, a requested
   * move is running, the view is coasting or gliding, or a gesture has not yet
   * been reported. The pose only changes when a frame is drawn, so two equal
   * readings of it do not show that the view is at rest; this does.
   */
  isBusy(): boolean {
    return (
      this.pointers.size > 0 ||
      this.move !== null ||
      this.coast !== null ||
      this.zoom !== null ||
      this.dirty ||
      this.settleTimer !== undefined
    );
  }

  /**
   * Reports, now, a gesture whose end has not been reported yet. The view may
   * still be coasting or gliding; it is stopped where it is, so that the pose
   * reported is the pose the view rests in. Call it before acting on the pose:
   * otherwise a command issued within a moment of a gesture would start from
   * the pose before that gesture, and the gesture would be lost for Undo.
   */
  flushGesture(): void {
    this.coast = null;
    this.zoom = null;
    this.report();
  }

  /**
   * Brings the view to `pose`. `pivot` is what the view turns about afterwards
   * while nothing else is pressed: the middle of a framed structure (INT-141).
   */
  moveTo(pose: ViewPose, pivot: Vec3Tuple | null = null): void {
    this.cancelSettle();
    this.coast = null;
    this.zoom = null;
    // Whatever was not reported by now is overridden by this move.
    this.dirty = false;
    this.moved = false;
    // A drag that is held was set up for the view as it was: what it turns
    // about, how far a pixel slides. It begins anew when the move is over.
    if (this.drag?.kind !== 'spent') this.drag = null;
    this.pivot = pivot ? new Vector3(...pivot) : null;
    const to = stateOf(pose);
    if (!this.damping) {
      this.move = null;
      this.state = to;
      this.show();
      return;
    }
    this.move = { from: this.state, to, startedAt: null };
    this.invalidate();
  }

  /**
   * Turns the view by the given angles (radians; positive turns the front of
   * the model to the right, or down). For the arrow keys.
   */
  turnBy(right: number, down: number): void {
    if (this.move) return;
    this.coast = null;
    this.state = turnAbout(this.state, this.pivotFor(null), -right, -down);
    this.touched();
  }

  /**
   * Zooms by wheel steps towards what the camera looks at: positive is in. For
   * the keyboard. That is the middle of the whole picture, which is not the
   * middle of the canvas when the picture goes on beside it (see `setBeside`).
   */
  zoomBy(steps: number): void {
    if (this.move || steps === 0) return;
    this.coast = null;
    const { width, wholeWidth, offset } = this.metrics();
    const middle = { x: ((wholeWidth / 2 - offset) / width) * 2 - 1, y: 0 };
    const amount = Math.log(steps > 0 ? ZOOM_IN : ZOOM_OUT) * Math.abs(steps);
    this.pushZoom(this.pointUnder(middle), amount, NaN, NaN);
  }

  /** Call once per rendered frame. */
  update(): void {
    // The canvas may have changed its size since the last frame.
    this.shape();
    const now = performance.now();
    // A frame that comes late must not make the view leap.
    const elapsed = Math.min(Math.max(now - this.lastFrame, 0), 100);
    this.lastFrame = now;

    const move = this.move;
    if (move) {
      // The move begins with the first frame that shows it. Whatever the page
      // was busy with since the request (a new selection, say) is not skipped.
      move.startedAt ??= now;
      const t = Math.min(1, (now - move.startedAt) / MOVE_MS);
      this.state = t >= 1 ? move.to : blend(move.from, move.to, easeInOut(t));
      if (t >= 1) this.move = null;
      this.show();
      return;
    }
    if (this.zoom) this.advanceZoom(elapsed);
    if (this.coast) this.advanceCoast(elapsed);
  }

  dispose(): void {
    // What the user did last is not lost with the view: it is reported now.
    this.flushGesture();
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerUp);
    this.element.removeEventListener('lostpointercapture', this.handleLostCapture);
    this.element.removeEventListener('wheel', this.handleWheel);
    this.element.removeEventListener('contextmenu', this.handleContextMenu);
  }

  /** Puts the camera where the view is and asks for a frame. */
  private show(): void {
    this.camera.position.copy(this.state.eye);
    orientationOf(this.state, this.camera.quaternion);
    this.camera.updateMatrixWorld();
    this.invalidate();
  }

  /** The user has changed the view. */
  private touched(): void {
    this.dirty = true;
    this.moved = true;
    this.show();
    // While a button or a finger is down the gesture is not over.
    if (this.pointers.size === 0) this.armSettle();
  }

  /** Tells the application where the user has moved the view to, once per move. */
  private report(): void {
    this.cancelSettle();
    if (!this.dirty) return;
    this.dirty = false;
    this.onGestureEnd(this.pose());
  }

  private cancelSettle(): void {
    if (this.settleTimer !== undefined) clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
  }

  private armSettle(): void {
    this.cancelSettle();
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined;
      if (this.coast || this.zoom) {
        // Still coasting or gliding, and no frame has come for a while (a page
        // in the background draws none): carry on from here, so that the
        // gesture comes to an end all the same.
        this.update();
        this.armSettle();
      } else {
        this.report();
      }
    }, SETTLE_MS);
  }

  private metrics(): {
    left: number;
    top: number;
    width: number;
    height: number;
    /** Width of the whole picture, of which the canvas shows a part (see `setBeside`). */
    wholeWidth: number;
    /** Where the canvas begins in the whole picture, from its left edge. */
    offset: number;
    /** Width to height of the whole picture. */
    aspect: number;
    tanHalfFov: number;
  } {
    const box = this.element.getBoundingClientRect();
    const width = this.element.clientWidth || box.width || 1;
    const height = this.element.clientHeight || box.height || 1;
    const wholeWidth = width + this.beside.left + this.beside.right;
    return {
      left: box.left,
      top: box.top,
      width,
      height,
      wholeWidth,
      offset: this.beside.left,
      aspect: wholeWidth / height,
      tanHalfFov: Math.tan((this.camera.fov * Math.PI) / 360),
    };
  }

  /** Gives the camera the shape of the picture: the canvas, or the wider picture it is a part of. */
  private shape(): void {
    const { width, height, wholeWidth, offset } = this.metrics();
    this.camera.aspect = wholeWidth / height;
    // Both calls work out the projection anew.
    if (wholeWidth === width) this.camera.clearViewOffset();
    else this.camera.setViewOffset(wholeWidth, height, offset, 0, width, height);
  }

  /** A place of the page as a place of the canvas: -1 to 1 each way, +y up. */
  private pictureAt(clientX: number, clientY: number): { x: number; y: number } {
    const { left, top, width, height } = this.metrics();
    return { x: ((clientX - left) / width) * 2 - 1, y: 1 - ((clientY - top) / height) * 2 };
  }

  /** The point of the model under a place of the canvas, or else the point there at the depth looked at. */
  private pointUnder(place: { x: number; y: number }): Vector3 {
    const { aspect, tanHalfFov, width, wholeWidth, offset } = this.metrics();
    // The geometry of the view counts across the whole picture, not across the canvas.
    const across = ((((place.x + 1) / 2) * width + offset) / wholeWidth) * 2 - 1;
    return (
      this.surfaceAt(place.x, place.y) ??
      pointAtFocusDepth(this.state, across, place.y, tanHalfFov, aspect)
    );
  }

  /** Whether a point is drawn on the canvas. */
  private inView(point: Vector3): boolean {
    const { aspect, tanHalfFov, width, wholeWidth, offset } = this.metrics();
    const seen = project(this.state, point, tanHalfFov, aspect);
    const x = ((((seen.x + 1) / 2) * wholeWidth - offset) / width) * 2 - 1;
    return seen.depth > 0 && Math.abs(x) <= 1 && Math.abs(seen.y) <= 1;
  }

  /**
   * What the view turns about (ADD-26, ADD-27). With the whole model in view:
   * the middle of the model, wherever the pointer is. Closer: the point of the
   * model that was pressed; or, when empty space was pressed, the place last
   * zoomed at or framed. The last rule is an approximation: no rule was found
   * that explains everything the reference did (ADD-39).
   */
  private pivotFor(pressed: { x: number; y: number } | null): Vector3 {
    if (this.state.distance >= this.homeDistance / WHOLE_VIEW_ZOOM) return this.centre;
    const surface = pressed ? this.surfaceAt(pressed.x, pressed.y) : undefined;
    if (surface) {
      this.pivot = surface.clone();
      return surface;
    }
    if (this.pivot && this.inView(this.pivot)) return this.pivot;
    return targetOf(this.state);
  }

  /**
   * By how much the view may still zoom out about `focus`, as a ratio: until
   * the eye is as far from the middle of the model as it may go. 1 when it
   * may not move away at all.
   */
  private roomOut(focus: Vector3): number {
    // The eye is at focus + fromFocus * ratio. Where does that leave the far limit?
    const fromFocus = this.state.eye.clone().sub(focus);
    const fromCentre = focus.clone().sub(this.centre);
    const a = fromFocus.lengthSq();
    const b = fromFocus.dot(fromCentre);
    const c = fromCentre.lengthSq() - this.farLimit ** 2;
    const inside = b * b - a * c;
    if (a < 1e-18 || inside < 0) return 1;
    return Math.max(1, (-b + Math.sqrt(inside)) / a);
  }

  /** Keeps a zoom ratio within the limits; 1 when the view may not move that way at all. */
  private allowed(ratio: number, focus: Vector3): number {
    if (ratio > 1) return Math.min(ratio, this.roomOut(focus));
    const reach = this.state.eye.distanceTo(focus);
    return Math.min(1, Math.max(ratio, NEAR_LIMIT / Math.max(reach, 1e-9)));
  }

  /** Whether a step towards `focus` (amount below 0) or away from it would move the view at all. */
  private hasRoom(focus: Vector3, amount: number): boolean {
    if (amount > 0) return this.roomOut(focus) >= FAR_SLACK;
    return this.state.eye.distanceTo(focus) > NEAR_LIMIT * (1 + 1e-6);
  }

  /** Adds to the zoom that is under way. `amount` is the logarithm of the ratio asked for. */
  private pushZoom(focus: Vector3, amount: number, x: number, y: number): void {
    const zoom = this.zoom;
    const pending = zoom ? zoom.remaining : 0;
    // At a limit a step does nothing at all: there is no gesture to report.
    // (A step that takes back one the other way, still under way, has room.)
    if (pending * amount >= 0 && !this.hasRoom(focus, amount)) return;
    // Steps that arrive while the view is still gliding do not pile up: the
    // glide is never more than one step ahead of the picture (ADD-24, INT-035).
    const remaining = Math.min(Math.log(ZOOM_OUT), Math.max(Math.log(ZOOM_IN), pending + amount));
    // A glide that is under way keeps its clock; a new one starts it.
    if (!zoom) this.lastFrame = performance.now();
    this.zoom = { focus, remaining, x, y };
    // The place zoomed at is what the view turns about afterwards (ADD-27).
    this.pivot = focus.clone();
    if (this.damping) {
      this.dirty = true;
      this.cancelSettle();
      this.invalidate();
    } else {
      this.advanceZoom(0);
    }
  }

  private advanceZoom(elapsed: number): void {
    const zoom = this.zoom;
    if (!zoom) return;
    const part = this.damping ? 1 - Math.exp(-elapsed / ZOOM_GLIDE_MS) : 1;
    let step = zoom.remaining * part;
    if (Math.abs(zoom.remaining - step) < 0.002) step = zoom.remaining;
    const ratio = this.allowed(Math.exp(step), zoom.focus);
    zoom.remaining -= step;
    // At a limit, or all done: the glide ends.
    if (zoom.remaining === 0 || (ratio === 1 && step !== 0)) this.zoom = null;
    if (ratio !== 1) this.state = zoomAbout(this.state, zoom.focus, ratio);
    this.touched();
  }

  private advanceCoast(elapsed: number): void {
    const coast = this.coast;
    if (!coast) return;
    const decay = Math.exp(-elapsed / COAST_MS);
    // The pixels a pointer at this fading speed would have travelled meanwhile.
    const travelled = COAST_MS * (1 - decay);
    this.state = turnAbout(
      this.state,
      coast.pivot,
      -coast.vx * travelled * TURN_RATE,
      -coast.vy * travelled * TURN_RATE,
    );
    coast.vx *= decay;
    coast.vy *= decay;
    if (Math.hypot(coast.vx, coast.vy) < COAST_STOP) this.coast = null;
    this.touched();
  }

  /** Lets the view coast on after a drag, at the speed the pointer had when it let go. */
  private release(drag: Drag, now: number): void {
    if (drag.kind !== 'turn' || !this.damping || this.move) return;
    const last = drag.samples.at(-1);
    const first = drag.samples.find((sample) => now - sample.time <= COAST_SAMPLE_MS);
    if (!last || !first || now - last.time > COAST_HOLD_MS) return;
    const time = last.time - first.time;
    if (time < 8) return;
    let vx = (last.x - first.x) / time;
    let vy = (last.y - first.y) / time;
    const speed = Math.hypot(vx, vy);
    if (speed < COAST_START) return;
    if (speed > COAST_MAX) {
      vx *= COAST_MAX / speed;
      vy *= COAST_MAX / speed;
    }
    this.coast = { pivot: drag.pivot, vx, vy };
    this.lastFrame = performance.now();
    this.invalidate();
  }

  /** The two fingers of a pinch: where their middle is and how far apart they are. */
  private fingers(): { x: number; y: number; span: number } | null {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return null;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    // Main, middle and right button only; the others belong to the browser.
    if (event.button > 2) return;
    // The middle button would otherwise start the scrolling of the browser.
    if (event.button === 1) event.preventDefault();
    // Keep receiving the pointer when it leaves the view, so the press always ends.
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone, or the environment has no pointer capture.
    }
    // A press stops whatever the view was still doing by itself.
    this.coast = null;
    this.cancelSettle();
    this.pointers.set(event.pointerId, {
      id: event.pointerId,
      type: event.pointerType,
      button: event.button,
      startX: event.clientX,
      startY: event.clientY,
      slop: CLICK_SLOP_PX[event.pointerType] ?? CLICK_SLOP_PX.mouse ?? 3,
      x: event.clientX,
      y: event.clientY,
      dragged: false,
    });
    if (this.pointers.size < 2) {
      if (this.tool && event.button === 0 && !this.move) {
        // The tool is told at once: a pen makes a dot where it is pressed.
        this.report();
        this.drag = { kind: 'tool', tool: this.tool, id: event.pointerId };
        this.tool.down(this.canvasPlace(event));
      }
      return;
    }
    // A second finger takes the press away from a tool: two fingers move the view.
    this.dropTool();
    // A second finger makes it a gesture of two fingers, never a click.
    for (const pointer of this.pointers.values()) pointer.dragged = true;
    // Two fingers zoom and slide; a third ends that. While a requested move is
    // running nothing begins: the two fingers start when it is over.
    if (this.pointers.size > 2) this.drag = { kind: 'spent' };
    else this.drag = this.move ? null : this.beginPinch();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    if (event.buttons === 0) {
      // Nothing is held any more: the release went somewhere else (to another
      // window, say). Without this the view would follow a pointer that only hovers.
      this.lift(event, pointer, false);
      return;
    }
    const before = { x: pointer.x, y: pointer.y };
    const dx = event.clientX - before.x;
    const dy = event.clientY - before.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (this.drag?.kind === 'spent') return;
    if (this.drag?.kind === 'tool') {
      if (this.drag.id === event.pointerId) this.drag.tool.move(this.canvasPlace(event));
      return;
    }

    // The place a drag holds: where it was pressed, or, for a drag that only
    // begins now because a requested move was in its way, where the pointer just was.
    let held = before;
    if (!pointer.dragged) {
      const travel = Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY);
      if (travel <= pointer.slop) return;
      // From here on it is a drag. Only the last move counts: the view does not jump.
      pointer.dragged = true;
      held = { x: pointer.startX, y: pointer.startY };
    }
    // A requested move is not to be disturbed. The drag begins when it is over,
    // from the view as it is then.
    if (this.move) return;

    if (this.pointers.size > 1) {
      if (this.drag?.kind === 'pinch') this.pinch(this.drag);
      else this.drag = this.beginPinch();
      return;
    }
    const drag = this.drag ?? this.begin(pointer, held);
    this.drag = drag;
    if (drag.kind === 'turn') {
      this.state = turnAbout(this.state, drag.pivot, -dx * TURN_RATE, -dy * TURN_RATE);
      this.sample(drag.samples, event);
      this.touched();
    } else if (drag.kind === 'slide') {
      // The model follows the pointer, so the eye goes the other way.
      this.state = slide(this.state, -dx * drag.metresPerPixel, dy * drag.metresPerPixel);
      this.touched();
    }
  };

  /**
   * Notes where the pointer was and when, for the speed at release. A browser
   * hands over the movements of a whole frame as one event; the single
   * movements are asked for, so that a slow page measures the speed as well as
   * a fast one.
   */
  private sample(samples: Sample[], event: PointerEvent): void {
    // Not every browser has this, and an event made by a script has no parts.
    const parts = (event as Partial<PointerEvent>).getCoalescedEvents?.call(event) ?? [];
    for (const part of parts.length > 0 ? parts : [event]) {
      samples.push({ time: part.timeStamp, x: part.clientX, y: part.clientY });
    }
    // Only the last moments count (see `release`).
    while (samples.length > 2 && event.timeStamp - (samples[0]?.time ?? 0) > COAST_SAMPLE_MS) {
      samples.shift();
    }
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId);
    if (pointer) this.lift(event, pointer, event.type === 'pointerup');
  };

  private readonly handleLostCapture = (event: PointerEvent): void => {
    // As a rule the release has been heard by now and the pointer is forgotten.
    // If not, the press has ended without one: the browser took the pointer away.
    const pointer = this.pointers.get(event.pointerId);
    if (pointer) this.lift(event, pointer, false);
  };

  /**
   * A button or a finger is up. `released` says that it was let go in the
   * ordinary way: only then can the press have been a click, and only then
   * does the view coast on.
   */
  private lift(event: PointerEvent, pointer: Pointer, released: boolean): void {
    this.pointers.delete(pointer.id);
    const drag = this.drag;
    // When the button was let go, not when the page got round to hearing of it:
    // a busy page hears of several movements at once, long after they were made.
    const now = event.timeStamp;
    if (drag?.kind === 'tool' && drag.id === pointer.id) {
      this.drag = null;
      if (released) drag.tool.up(this.canvasPlace(event));
      else drag.tool.cancel();
      return;
    }
    if (this.pointers.size > 0) {
      // One finger of two was lifted: the other one must not start turning the view.
      this.drag = { kind: 'spent' };
      return;
    }
    this.drag = null;
    if (drag && released) this.release(drag, now);
    if (released && !pointer.dragged && pointer.button === 0) this.click(event, pointer, now);
    if (this.dirty || this.coast) this.armSettle();
  }

  private click(event: PointerEvent, pointer: Pointer, now: number): void {
    const point: ClickPoint = {
      clientX: event.clientX,
      clientY: event.clientY,
      pointerType: pointer.type,
    };
    const last = this.lastClick;
    const near = Math.max(pointer.slop * 2, 6);
    if (
      last &&
      now - last.time <= DOUBLE_CLICK_MS &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <= near
    ) {
      this.lastClick = null;
      this.onDoubleClick(point);
      return;
    }
    this.lastClick = { time: now, x: event.clientX, y: event.clientY };
    this.onClick(point);
  }

  /** Decides what a drag does, from the button and from what is under the place it holds. */
  private begin(pointer: Pointer, held: { x: number; y: number }): Drag {
    const pressed = this.pictureAt(held.x, held.y);
    if (pointer.button === 0) {
      return { kind: 'turn', pivot: this.pivotFor(pressed).clone(), samples: [] };
    }
    // Sliding: the point that was pressed stays under the pointer.
    const { height, tanHalfFov } = this.metrics();
    const depth = Math.max(depthOf(this.state, this.pointUnder(pressed)), 1e-6);
    return { kind: 'slide', metresPerPixel: (2 * depth * tanHalfFov) / height };
  }

  /** Two fingers have come down, or are free to act at last: what they hold. */
  private beginPinch(): Drag | null {
    const fingers = this.fingers();
    if (!fingers) return null;
    const focus = this.pointUnder(this.pictureAt(fingers.x, fingers.y));
    return { kind: 'pinch', focus, ...fingers };
  }

  /** Two fingers: spreading them zooms, moving them together slides. */
  private pinch(drag: Extract<Drag, { kind: 'pinch' }>): void {
    const fingers = this.fingers();
    if (!fingers) return;
    const { height, tanHalfFov } = this.metrics();
    const ratio = this.allowed(drag.span / fingers.span, drag.focus);
    let state = ratio === 1 ? this.state : zoomAbout(this.state, drag.focus, ratio);
    const depth = Math.max(depthOf(state, drag.focus), 1e-6);
    const metresPerPixel = (2 * depth * tanHalfFov) / height;
    state = slide(
      state,
      -(fingers.x - drag.x) * metresPerPixel,
      (fingers.y - drag.y) * metresPerPixel,
    );
    drag.span = fingers.span;
    drag.x = fingers.x;
    drag.y = fingers.y;
    this.state = state;
    this.pivot = drag.focus.clone();
    this.touched();
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    // The page must not scroll, and the browser must not zoom the page on a pinch.
    event.preventDefault();
    if (this.move || event.deltaY === 0) return;
    this.coast = null;
    const notch = event.ctrlKey ? PINCH_NOTCH : (WHEEL_NOTCH[event.deltaMode] ?? 100);
    // A full notch is one step; the small numbers of a touchpad add up to one.
    const part = Math.min(1, Math.abs(event.deltaY) / notch);
    const amount = Math.log(event.deltaY < 0 ? ZOOM_IN : ZOOM_OUT) * part;
    const zoom = this.zoom;
    const samePlace =
      zoom !== null && Math.hypot(event.clientX - zoom.x, event.clientY - zoom.y) < 2;
    const focus = samePlace
      ? zoom.focus
      : this.pointUnder(this.pictureAt(event.clientX, event.clientY));
    this.pushZoom(focus, amount, event.clientX, event.clientY);
  };

  private readonly handleContextMenu = (event: Event): void => {
    // The right button slides the view; the menu of the browser would get in the way.
    event.preventDefault();
  };
}
