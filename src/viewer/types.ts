import type { Box3, BufferGeometry, Object3D } from 'three';
import type { CutPlane, CutRegion, CutShape } from './cut';
import type { PaintArea } from './regions/areas';
import type { PaintPlace } from './regions/places';
import type { SectionOutline } from './section';

export type { CutPlane, CutRegion, CutShape, PaintArea, PaintPlace, SectionOutline };

/**
 * The viewer knows meshes, not anatomy. Everything it is told about a mesh is
 * in this descriptor; the mapping from anatomy nodes is done by the feature
 * layer (src/features/viewport).
 */
export type MeshRole = 'bone' | 'tooth' | 'cartilage' | FibredRole | TissueRole;
/** What has fibres: a muscle, and a tendon or band that is a mesh of its own. */
export type FibredRole = 'muscle' | 'tendon';
/** What there is besides bone, cartilage and muscle: organs, vessels, nerves, soft layers, cells. */
export type TissueRole =
  | 'membrane'
  | 'cell'
  | 'organ'
  | 'artery'
  | 'vein'
  | 'nerve'
  // The brain and the spinal cord.
  | 'grey'
  | 'white'
  | 'fluid'
  | 'plexus'
  | 'gland';

export interface MeshDescriptor {
  /** Name of the mesh. By convention it equals the ID of the structure that owns it. */
  readonly meshId: string;
  /** Visual class; picks the material. */
  readonly role: MeshRole;
  /**
   * How far out the mesh lies, 0 (default) for the skeleton. The shade that
   * neighbours cast on a mesh was baked with everything of its own rank and of
   * the ranks below, so whether a mesh further out is shown changes nothing for it.
   */
  readonly rank?: number | undefined;
  /**
   * The lowest of those ranks, 0 by default. The brain was shaded with itself alone:
   * its furrows stay dark when the skull is taken off.
   */
  readonly shadedFrom?: number | undefined;
  /** Surface patches only: the mesh the patch lies on. */
  readonly hostMeshId?: string | undefined;
  /** Surface patches only: the meshes the patch faces (its joint partners). */
  readonly towardMeshIds?: readonly string[] | undefined;
}

export type MeshDisplayState = 'visible' | 'faded' | 'hidden';

/** What an answer has turned out to be: a mesh can be marked with it in place of the selection. */
export type Verdict = 'right' | 'wrong';
/** What the colour of a mesh can say: a verdict, or that an artery feeds the muscle in view. */
export type Mark = Verdict | 'supply';

export type Vec3Tuple = readonly [number, number, number];

export interface ViewPose {
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
}

/**
 * A direction to look from, as the two angles of the camera (cameraMath.ts).
 * `theta` turns round the vertical axis: 0 looks from the front, a quarter
 * turn from the left side of the model. `phi` is measured from straight above:
 * a quarter turn is a level view.
 */
export interface ViewDirection {
  readonly theta: number;
  readonly phi: number;
}

/**
 * A part of the model that is shown by itself. The view frames it from the
 * front when it comes, turns about its middle and measures the limits of
 * zooming against it. When it goes, the view of the whole model is as it was.
 */
export interface Stage {
  /** Changes when the stage is about something else: the view then starts anew. */
  readonly key: string;
  readonly meshIds: readonly string[];
}

/** Sends the view of a stage to a direction; raise `request` to send it again. */
export interface StageTurn {
  readonly direction: ViewDirection;
  /** What the view is fitted to: some of the stage, or all of it without this. */
  readonly meshIds?: readonly string[] | undefined;
  readonly request: number;
}

/**
 * The canvas of a page, as far as this file has to know it. It is written out
 * because the file is also read by scripts, which know nothing of a page.
 */
export interface PictureCanvas {
  readonly width: number;
  readonly height: number;
}

/**
 * What is painted on the model while the places of one list of a bone are
 * shown (see regions/): areas on the mesh of the bone, surface patches in a
 * colour of their own, and single points shown as small patches.
 */
export interface StagePaint {
  /** Changes when anything of the paint changes. */
  readonly key: string;
  /** The mesh the places lie on. */
  readonly meshId: string;
  /** True for a mesh of the right side of the body (see `AreaFrame`). */
  readonly mirrored: boolean;
  /** Painted in this order: where two overlap, the first shows. */
  readonly areas: readonly {
    readonly area: PaintArea;
    readonly colour: string;
    /** The chosen place shows whole, also where a surface patch lies over it. */
    readonly chosen: boolean;
  }[];
  readonly patches: readonly { readonly meshId: string; readonly colour: string }[];
  readonly points: readonly {
    readonly place: PaintPlace;
    readonly colour: string;
    readonly chosen: boolean;
  }[];
  /** Areas on further meshes: a muscle can be attached to a dozen bones (F-52). */
  readonly also?: readonly {
    readonly meshId: string;
    readonly area: PaintArea;
    readonly colour: string;
  }[];
}

/** The line a joint turns about. A turn is positive the way a right-handed screw goes along it. */
export interface JointAxis {
  readonly point: Vec3Tuple;
  readonly direction: Vec3Tuple;
}

/** How a muscle follows the joint it passes (see motion/bend.ts). */
export interface MuscleCourse {
  /** Runs along the limb past the joint, goes round it, or is drawn after its end from the trunk. */
  readonly passes: 'hinge' | 'turn' | 'pull';
  /** Where it lies on what stays still, and on what moves: x, y, z of each place in turn. */
  readonly still: readonly number[];
  readonly moving: readonly number[];
  /** For `turn`: the part of its length, from 0 to 1, over which it goes over into the movement. */
  readonly along: readonly [number, number];
  /** How much of the turn its moving end makes: a kneecap follows the leg only in part. */
  readonly share: number;
}

/** A movement of one joint of the model (F-51). How far it is turned is said to the view directly. */
export interface StageMotion {
  /** Changes when anything of the motion changes. */
  readonly key: string;
  readonly axis: JointAxis;
  /** Where it begins, in radians from how the model stands. */
  readonly start: number;
  /** The meshes that turn as they are, and how much of the turn they make. */
  readonly turning: readonly { readonly meshIds: readonly string[]; readonly share: number }[];
  readonly muscles: readonly { readonly meshId: string; readonly course: MuscleCourse }[];
}

/** A small picture of some meshes by themselves, seen from one direction. */
export interface SnapshotRequest {
  readonly meshIds: readonly string[];
  readonly direction: ViewDirection;
  /** Places to paint for the picture; without it the meshes are drawn plain. */
  readonly paint?: StagePaint | undefined;
  /** A joint in some position: its motion, and how far it is turned in radians. */
  readonly motion?: { readonly motion: StageMotion; readonly angle: number } | undefined;
  /**
   * The canvas element the picture is drawn on, at the size that canvas has.
   * Its background stays clear.
   */
  readonly into: PictureCanvas;
}

/** A stroke that lies on the surface of the model (see strokes.ts). */
export interface SurfaceStroke {
  readonly id: string;
  readonly colour: string;
  readonly opacity: number;
  /** Half its thickness, in metres. */
  readonly radius: number;
  /** The places it runs over; it has a gap between two lines. */
  readonly lines: readonly (readonly Vec3Tuple[])[];
}

/** Something that is no part of the model and is shown beside it: a 3D file of the user's own. */
export interface GuestObject {
  readonly id: string;
  readonly object: Object3D;
  /** Where its middle is. */
  readonly position: Vec3Tuple;
  readonly scale: number;
  /** Turned round its upright axis, in radians. */
  readonly turn: number;
}

/** A place of the picture, in CSS pixels from the top left corner of the canvas. */
export interface PicturePoint {
  readonly x: number;
  readonly y: number;
}

/** What lies under a place of the picture. */
export interface SurfacePoint {
  readonly meshId: string;
  /** The mesh itself or, for a surface patch, the bone it lies on. */
  readonly hostMeshId: string;
  readonly point: Vec3Tuple;
  /** The direction the surface looks to there, always towards the eye. */
  readonly normal: Vec3Tuple;
  /** How much of the model one CSS pixel covers there, in metres. */
  readonly metresPerPixel: number;
}

/**
 * Takes the presses of the main button for itself while a tool is in use. The
 * wheel, the other buttons, two fingers and the keys still move the view: our
 * design, so that a place can be brought into view without leaving the tool.
 */
export interface PointerTool {
  down: (at: PicturePoint) => void;
  move: (at: PicturePoint) => void;
  up: (at: PicturePoint) => void;
  /** The press ended without a release: a second finger came, or the browser took it. */
  cancel: () => void;
}

export interface LoadedGeometries {
  readonly geometries: ReadonlyMap<string, BufferGeometry>;
  /**
   * Requested meshes the source had no geometry for. The placeholder source
   * gives each a marker. A model file has no mesh for them; `withStandIns`
   * then supplies their stand-in shapes.
   */
  readonly missing: readonly string[];
}

export interface LoadOptions {
  readonly signal?: AbortSignal | undefined;
  /** Called with a fraction between 0 and 1 as the work advances. */
  readonly onProgress?: ((fraction: number) => void) | undefined;
}

/**
 * Where geometry comes from: a model file (`createGlbSource`), or placeholder
 * shapes built in the browser when no model file is listed.
 */
export interface GeometrySource {
  readonly kind: string;
  load(descriptors: readonly MeshDescriptor[], options?: LoadOptions): Promise<LoadedGeometries>;
}

/** Colours the viewer needs; supplied by the design system. */
export interface ViewerTheme {
  readonly background: string;
  readonly selection: string;
  /** A selected muscle: its red part and its tendons. */
  readonly selectedFibres: Readonly<Record<FibredRole, string>>;
  readonly verdict: Readonly<Record<Verdict, string>>;
  /** The arteries that feed a muscle. */
  readonly supply: string;
  readonly bone: string;
  /** Cartilage that is a mesh of its own, such as a costal cartilage. */
  readonly cartilage: string;
  /** Cartilage that covers a joint surface (the surface patches). */
  readonly jointCartilage: string;
  readonly tooth: string;
  readonly muscle: string;
  readonly tendon: string;
  readonly tissue: Readonly<Record<TissueRole, string>>;
  /** Colour that hollows and crevices of a surface tend to. */
  readonly shade: string;
  /** The face of a cut through a bone (see viewer/cut.ts). */
  readonly cutFace: string;
  /** The inside of a muscle where it is cut open. */
  readonly cutFlesh: string;
  readonly fadedOpacity: number;
}

/** A model as far as a view of its meshes is worked out from it. */
export interface MeasuredModel {
  boundsOf(meshIds: Iterable<string>): Box3 | null;
  /** The middle of all of it. */
  readonly centre: Vec3Tuple;
}

/** How the view is to show a set of meshes (see framing.ts). */
export interface FrameRequest {
  /**
   * "front" or "behind": a level view from that side of the model. "auto": the
   * side follows from where the meshes lie in the model. "keep": the view
   * keeps the direction of `from`. Or a direction given by its angles.
   */
  readonly side: 'front' | 'behind' | 'auto' | 'keep' | ViewDirection;
  /** The view at the moment; "keep" takes its direction from it. */
  readonly from: ViewPose;
  /**
   * Where the middle of the meshes goes: CSS pixels to the right of the middle
   * of the view. Left out: where the whole model stands, which is the middle of
   * the window when a bar takes a piece of the view (ADD-20).
   */
  readonly shiftX?: number | undefined;
  /**
   * The model the meshes belong to and the view of the whole of it. Left out:
   * the model that is drawn. It is given because another model can have been
   * chosen a moment ago, and then the one before it is still the one drawn.
   */
  readonly on?: { readonly model: MeasuredModel; readonly home: ViewPose } | undefined;
}

export interface FrameResult {
  readonly pose: ViewPose;
  /** The middle of the meshes. */
  readonly centre: Vec3Tuple;
}

/** What the application can ask of a running view. */
export interface ViewerHandle {
  /** Reports a camera gesture that has ended but has not been reported yet. */
  flushGesture(): void;
  /**
   * Works out the view that shows the given meshes; null when none of them
   * has a shape. Nothing moves: the application decides what to do with it.
   */
  frame(meshIds: readonly string[], request: FrameRequest): FrameResult | null;
  /**
   * Draws a small picture of the given meshes, alone and unmarked. What the
   * view itself shows is not changed. False when the picture could not be
   * drawn (no such mesh, no size); the canvas is then left as it was.
   */
  snapshot(request: SnapshotRequest): boolean;
  /**
   * The view as it is at this moment, as the address of a small picture (a JPEG
   * in a data URL): the middle of it, in the shape that is asked for. What is
   * laid over the view (labels, texts) is not in it. Null while it has no size.
   */
  picture(width: number, height: number): string | null;
  /** The box round the given meshes, in metres; null when none of them has a shape. */
  bounds(meshIds: readonly string[]): { min: Vec3Tuple; max: Vec3Tuple } | null;
  /**
   * Turns the joint of the motion the view was given (see `StageMotion`) by so
   * many radians from how the model stands. Called for every frame of a
   * movement; it does nothing without a motion.
   */
  turnJoint(angle: number): void;
  /** The lines in which every solid mesh of the model crosses a height (see section.ts). */
  section(level: number): SectionOutline[];

  /** Hands the main button to a tool, or gives it back to the view. */
  setPointerTool(tool: PointerTool | null): void;
  /** Where the view stands at this moment, also in the middle of a move. */
  pose(): ViewPose;
  /** The size of the picture, in CSS pixels. */
  size(): { readonly width: number; readonly height: number };
  /** Called after every frame in which the view or its size has changed. Returns how to stop that. */
  onViewChange(listener: () => void): () => void;
  /** Where a point of the model is drawn, with the view as it is or as it stands in `pose`; null behind the eye. */
  project(point: Vec3Tuple, pose?: ViewPose): PicturePoint | null;
  /** What is under a place of the picture; null for nothing. */
  surfaceAt(at: PicturePoint): SurfacePoint | null;
  /** The solid meshes in view that a line on the picture crosses, also those behind others. */
  crossedBy(from: PicturePoint, to: PicturePoint): string[];
  /** The solid meshes in view of which something lies inside an outline drawn on the picture. */
  under(outline: readonly PicturePoint[]): string[];
  /** The plane that a line on the picture stands for, positive on the side of `toward`. */
  planeOf(from: PicturePoint, to: PicturePoint, toward: PicturePoint): CutPlane | null;
  /** What the eye sees inside an outline drawn on the picture. */
  tubeOf(outline: readonly PicturePoint[]): CutRegion | null;
}

/** Hooks for automated tests and debugging. Not used by the app itself. */
export interface ViewerDebugApi {
  /** A point inside the canvas (CSS pixels from its top-left corner) where the mesh is the front-most thing. */
  pointOn(meshId: string): { x: number; y: number } | null;
  pose(): ViewPose;
  /**
   * True while the view is moving or about to move (a press is held, a requested
   * move is running, a gesture has not been reported yet), and while a change of
   * what is shown is still fading. A test waits for false before it reads the
   * pose or the picture of a view that should be at rest.
   */
  moving(): boolean;
  /** How many changes of what is shown were faded so far (see crossFade.ts). */
  fadeCount(): number;
  frameCount(): number;
  /** What the last drawn frame cost; used to measure against the performance budget. */
  renderStats(): { drawCalls: number; triangles: number };
  /** True once the detailed level of the model has arrived (it follows in the background). */
  detailLoaded(): boolean;
  /** Whether the mesh is drawn with its detailed geometry at the moment. */
  usesDetail(meshId: string): boolean;
  /** The point of the model under a place of the canvas (CSS pixels from its top-left corner). */
  surfaceAt(x: number, y: number): Vec3Tuple | null;
  /** The mesh drawn at that place, exactly: without the tolerance a click has. */
  meshAt(x: number, y: number): string | null;
  /** How the mesh is drawn at the moment: plain, see-through or not at all. Null for an unknown mesh. */
  displayOf(meshId: string): MeshDisplayState | null;
  /** Whether the mesh is drawn in the colour of the selection at the moment. */
  marked(meshId: string): boolean;
  /** Whether the mesh is marked as a right or a wrong answer at the moment. */
  markOf(meshId: string): Mark | null;
  /** How much of a mesh is left after the cuts, 0 to 1, by the area of its surface. */
  leftOf(meshId: string): number | null;
  /** Where a point of the model is drawn (CSS pixels from the top-left corner of the canvas); null behind the eye. */
  project(point: Vec3Tuple): { x: number; y: number } | null;
  /** The box round the given meshes. */
  boundsOf(meshIds: readonly string[]): { min: Vec3Tuple; max: Vec3Tuple } | null;
  /** The middle of the whole model. */
  centre(): Vec3Tuple;
  /** The key of the stage the view is about, or null while it shows the whole model. */
  stage(): string | null;
  /** The key of the paint that is on the model, or null. */
  paint(): string | null;
  /** The motion the model is given, and how far its joint is turned in radians; null for none. */
  joint(): { key: string; angle: number } | null;
  /** The share of a painted mesh that carries a tint, 0 to 1; null for a mesh that is not painted. */
  tintedShare(meshId: string): number | null;
  /** The view as a small picture: `pnpm pictures` makes the ones of the picker and the library with it. */
  picture(width: number, height: number): string | null;
}
