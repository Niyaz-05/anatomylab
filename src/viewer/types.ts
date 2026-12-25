import type { BufferGeometry } from 'three';

/**
 * The viewer knows meshes, not anatomy. Everything it is told about a mesh is
 * in this descriptor; the mapping from anatomy nodes is done by the feature
 * layer (src/features/viewport).
 */
export type MeshRole = 'bone' | 'tooth' | 'cartilage';

export interface MeshDescriptor {
  /** Name of the mesh. By convention it equals the ID of the structure that owns it. */
  readonly meshId: string;
  /** Visual class; picks the material. */
  readonly role: MeshRole;
  /** Surface patches only: the mesh the patch lies on. */
  readonly hostMeshId?: string | undefined;
  /** Surface patches only: the meshes the patch faces (its joint partners). */
  readonly towardMeshIds?: readonly string[] | undefined;
}

export type MeshDisplayState = 'visible' | 'faded' | 'hidden';

export type Vec3Tuple = readonly [number, number, number];

export interface ViewPose {
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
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
  readonly bone: string;
  /** Cartilage that is a mesh of its own, such as a costal cartilage. */
  readonly cartilage: string;
  /** Cartilage that covers a joint surface (the surface patches). */
  readonly jointCartilage: string;
  readonly tooth: string;
  /** Colour that hollows and crevices of a surface tend to. */
  readonly shade: string;
  readonly fadedOpacity: number;
}

/** How the view is to show a set of meshes (see framing.ts). */
export interface FrameRequest {
  /**
   * "front" or "behind": a level view from that side of the model. "auto": the
   * side follows from where the meshes lie in the model. "keep": the view
   * keeps the direction of `from`.
   */
  readonly side: 'front' | 'behind' | 'auto' | 'keep';
  /** The view at the moment; "keep" takes its direction from it. */
  readonly from: ViewPose;
  /** Where the middle of the meshes goes: CSS pixels to the right of the middle of the view. */
  readonly shiftX?: number | undefined;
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
  /** Where a point of the model is drawn (CSS pixels from the top-left corner of the canvas); null behind the eye. */
  project(point: Vec3Tuple): { x: number; y: number } | null;
  /** The box round the given meshes. */
  boundsOf(meshIds: readonly string[]): { min: Vec3Tuple; max: Vec3Tuple } | null;
  /** The middle of the whole model. */
  centre(): Vec3Tuple;
}
