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
  /** Requested meshes the source had no real geometry for; they got a stand-in marker. */
  readonly missing: readonly string[];
}

export interface LoadOptions {
  readonly signal?: AbortSignal | undefined;
  /** Called with a fraction between 0 and 1 as the work advances. */
  readonly onProgress?: ((fraction: number) => void) | undefined;
}

/**
 * Where geometry comes from. Today the only source builds placeholder shapes
 * in the browser; a source that streams GLB files (meshopt / Draco, KTX2, LODs)
 * implements the same interface, so nothing above the viewer changes.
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
  readonly cartilage: string;
  readonly tooth: string;
  readonly fadedOpacity: number;
}

/** What the application can ask of a running view. */
export interface ViewerHandle {
  /** Reports a camera gesture that has ended but has not been reported yet. */
  flushGesture(): void;
}

/** Hooks for automated tests and debugging. Not used by the app itself. */
export interface ViewerDebugApi {
  /** A point inside the canvas (CSS pixels from its top-left corner) where the mesh is the front-most thing. */
  pointOn(meshId: string): { x: number; y: number } | null;
  pose(): ViewPose;
  /**
   * True while the view is moving or about to move (a press is held, a requested
   * move is running, a gesture has not been reported yet). A test waits for
   * false before it reads the pose of a view that should be at rest.
   */
  moving(): boolean;
  frameCount(): number;
  /** What the last drawn frame cost; used to measure against the performance budget. */
  renderStats(): { drawCalls: number; triangles: number };
}
