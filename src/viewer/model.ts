import {
  Box3,
  BufferAttribute,
  type BufferGeometry,
  type Camera,
  DoubleSide,
  Group,
  type Material,
  type Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { cutField, type CutRegion, type CutShape } from './cut';
import { positionsOf } from './regions/arrays';
import { paintGeometry } from './regions/paint';
import { closeOutline, cutAtLevel, type SectionOutline } from './section';
import { createSurfaceMaterial, FIBRE_STEPS } from './surfaceMaterial';
import type {
  FibredRole,
  LoadedGeometries,
  MeshDescriptor,
  MeshDisplayState,
  MeshRole,
  ViewerTheme,
  TissueRole,
  Mark,
} from './types';

/** Layer the camera and the ray caster look at, and a layer that neither of them sees. */
const SHOWN_LAYER = 0;
const HIDDEN_LAYER = 1;

/**
 * A mesh switches to its detailed geometry when one pixel covers less than
 * this much of its surface (metres), and back when a pixel covers more than
 * the second value. The first model file is accurate to about 0.14 mm, so
 * the switch happens before its triangles could show. The gap keeps a mesh
 * near the limit from switching back and forth.
 */
const DETAIL_ON = 0.0003;
const DETAIL_OFF = 0.0004;

/**
 * The shade that neighbours cast on a mesh was baked with every structure in
 * place. A mesh keeps it while everything within this distance of it (metres,
 * between bounding boxes) is shown. Once something that near is hidden or
 * faded, the shade would have no cause, and the mesh is drawn with only the
 * shade it casts on itself. Structures further away are not affected: hiding
 * a toe does not change the look of the skull.
 */
const NEIGHBOUR_REACH = 0.12;

/**
 * A click that misses everything by a hair still selects: rays are tried on
 * two circles round the place, the nearer circle first. `PICK_RING` is how
 * many rays a circle gets.
 */
const PICK_RING = 8;

const NO_MARKS: ReadonlyMap<string, Mark> = new Map();

/** Where a ray met the model. */
export interface Hit {
  readonly meshId: string;
  /** The point of the surface that was hit. */
  readonly point: Vector3;
  /** The direction the triangle there looks to, if it is known. */
  readonly normal: Vector3 | undefined;
  /** How far that point is from the eye. */
  readonly distance: number;
}

/** How much of the baked shade joint cartilage shows (see `occlusion` in surfaceMaterial.ts). */
const PATCH_OCCLUSION = 0.55;

/**
 * Material classes: the roles, and surface patches that lie on a bone.
 * A patch is joint cartilage and has its own colour: the reference draws its
 * joint surfaces blue-grey and its costal cartilages pale, close to bone
 * (research screenshot `03_05`, ADD-15 and ADD-16).
 */
type Surface = MeshRole | 'patch';

/** Everything but bone, cartilage and muscle: how rough and how patchy each of them is. */
const TISSUES: Readonly<Record<TissueRole, { roughness: number; variation: number }>> = {
  membrane: { roughness: 0.5, variation: 0.6 },
  cell: { roughness: 0.7, variation: 0 },
  organ: { roughness: 0.42, variation: 1 },
  artery: { roughness: 0.35, variation: 0.2 },
  vein: { roughness: 0.35, variation: 0.2 },
  nerve: { roughness: 0.45, variation: 0.2 },
  grey: { roughness: 0.42, variation: 0.7 },
  white: { roughness: 0.48, variation: 0.5 },
  fluid: { roughness: 0.3, variation: 0 },
  plexus: { roughness: 0.45, variation: 0.6 },
  gland: { roughness: 0.42, variation: 0.6 },
};
const TISSUE_ROLES = Object.keys(TISSUES) as TissueRole[];
/** One material for every tissue. */
const forTissues = (make: (role: TissueRole) => Material): Record<TissueRole, Material> =>
  Object.fromEntries(TISSUE_ROLES.map((role) => [role, make(role)])) as Record<
    TissueRole,
    Material
  >;

const isFibred = (role: MeshRole): role is FibredRole => role === 'muscle' || role === 'tendon';

/** The solid materials, once for each way of using the baked shade. */
interface LitMaterials {
  readonly base: Readonly<Record<Surface, Material>>;
  readonly selected: Material;
  readonly selectedPatch: Material;
  /** A selected muscle or tendon: orange and yellow instead of one colour (INT-159). */
  readonly selectedFibres: Material;
}

/** A marked mesh and a marked surface patch, in the colour of an answer. */
type MarkMaterials = Readonly<Record<Mark, { mesh: Material; patch: Material }>>;

interface MaterialSet {
  /** For a mesh whose neighbours are all shown: with the shade they cast. */
  readonly among: LitMaterials;
  /** For a mesh that has lost a neighbour: with the shade it casts on itself only. */
  readonly alone: LitMaterials;
  readonly faded: Readonly<Record<Surface, Material>>;
  readonly selectedFaded: Material;
  readonly selectedFibresFaded: Readonly<Record<FibredRole, Material>>;
  /** For a bone with places painted on it (see regions/paint.ts). It stands alone then. */
  readonly painted: Material;
  /** The same for a surface patch, which lies a hair above its bone. */
  readonly paintedPatch: Material;
  /** For a mesh that was cut open: it stands alone then, and its inside is the face of the cut. */
  readonly cut: LitMaterials;
  /** For the answers of a quiz. */
  readonly mark: MarkMaterials;
}

function createMaterials(theme: ViewerTheme): MaterialSet {
  const ghost = (color: string, opacity: number, lifted = false): Material =>
    new MeshStandardMaterial({
      color,
      roughness: 1,
      metalness: 0,
      side: DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false,
      // As in surfaceMaterial.ts: a patch is drawn slightly in front of its bone.
      polygonOffset: lifted,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: -8,
    });
  const shade = theme.shade;
  const selection = {
    color: theme.selection,
    roughness: 0.5,
    shade,
    variation: 0.4,
    emissive: theme.selection,
    emissiveIntensity: 0.16,
  };
  const marked = (color: string): MarkMaterials[Mark] => {
    const colour = {
      ...selection,
      color,
      emissive: color,
    };
    return {
      mesh: createSurfaceMaterial({ ...colour, sceneLight: false }),
      patch: createSurfaceMaterial({
        ...colour,
        lifted: true,
        occlusion: PATCH_OCCLUSION,
        sceneLight: false,
      }),
    };
  };
  const lit = (sceneLight: boolean, cutOpen = false): LitMaterials => {
    const inside = cutOpen ? { cutColour: theme.cutFace } : {};
    const fibred = {
      roughness: 0.5,
      shade,
      variation: 0.35,
      relief: 0.6,
      sceneLight,
      ...(cutOpen ? { cutColour: theme.cutFlesh } : {}),
    };
    const fibres = createSurfaceMaterial({
      ...fibred,
      color: theme.muscle,
      tendonColour: theme.tendon,
    });
    return {
      base: {
        bone: createSurfaceMaterial({
          color: theme.bone,
          roughness: 0.58,
          shade,
          variation: 1,
          sceneLight,
          ...inside,
        }),
        tooth: createSurfaceMaterial({
          color: theme.tooth,
          roughness: 0.3,
          shade,
          variation: 0.25,
          clearcoat: 0.5,
          sceneLight,
          ...inside,
        }),
        cartilage: createSurfaceMaterial({
          color: theme.cartilage,
          roughness: 0.42,
          shade,
          variation: 0.45,
          sceneLight,
          ...inside,
        }),
        patch: createSurfaceMaterial({
          color: theme.jointCartilage,
          roughness: 0.38,
          shade,
          variation: 0.3,
          lifted: true,
          occlusion: PATCH_OCCLUSION,
          sceneLight,
          ...inside,
        }),
        muscle: fibres,
        // A band that is all tendon says so in its file; the material is the same.
        tendon: fibres,
        ...forTissues((role) =>
          createSurfaceMaterial({
            color: theme.tissue[role],
            ...TISSUES[role],
            shade,
            sceneLight,
            ...inside,
          }),
        ),
      },
      selected: createSurfaceMaterial({ ...selection, sceneLight, ...inside }),
      selectedPatch: createSurfaceMaterial({
        ...selection,
        lifted: true,
        occlusion: PATCH_OCCLUSION,
        sceneLight,
        ...inside,
      }),
      selectedFibres: createSurfaceMaterial({
        ...fibred,
        color: theme.selectedFibres.muscle,
        tendonColour: theme.selectedFibres.tendon,
        emissive: theme.selectedFibres.muscle,
        emissiveIntensity: 0.12,
      }),
    };
  };
  return {
    among: lit(true),
    alone: lit(false),
    cut: lit(false, true),
    mark: {
      right: marked(theme.verdict.right),
      wrong: marked(theme.verdict.wrong),
      supply: marked(theme.supply),
    },
    faded: {
      bone: ghost(theme.bone, theme.fadedOpacity),
      tooth: ghost(theme.tooth, theme.fadedOpacity),
      cartilage: ghost(theme.cartilage, theme.fadedOpacity),
      patch: ghost(theme.jointCartilage, theme.fadedOpacity, true),
      muscle: ghost(theme.muscle, theme.fadedOpacity),
      tendon: ghost(theme.tendon, theme.fadedOpacity),
      ...forTissues((role) => ghost(theme.tissue[role], theme.fadedOpacity)),
    },
    selectedFaded: ghost(theme.selection, Math.min(1, theme.fadedOpacity * 2.5), true),
    selectedFibresFaded: {
      muscle: ghost(theme.selectedFibres.muscle, Math.min(1, theme.fadedOpacity * 2.5), true),
      tendon: ghost(theme.selectedFibres.tendon, Math.min(1, theme.fadedOpacity * 2.5), true),
    },
    painted: createSurfaceMaterial({
      color: theme.bone,
      roughness: 0.58,
      shade,
      variation: 1,
      sceneLight: false,
      tinted: true,
    }),
    paintedPatch: createSurfaceMaterial({
      color: theme.jointCartilage,
      roughness: 0.38,
      shade,
      variation: 0.3,
      lifted: true,
      occlusion: PATCH_OCCLUSION,
      sceneLight: false,
      tinted: true,
    }),
  };
}

/** The distance between two boxes; 0 when they touch or overlap. */
function distanceBetween(a: Box3, b: Box3): number {
  return Math.hypot(
    Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
    Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y),
    Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z),
  );
}

/**
 * The surface materials read light values from the colour attribute
 * (surfaceMaterial.ts). A mesh without one is fully lit and has neither ridge
 * nor groove: red and green full, blue in the middle.
 */
function withLight(geometry: BufferGeometry, role: MeshRole = 'bone'): BufferGeometry {
  // A muscle without fibres, such as a stand-in shape, is plain red; a tendon plain pale.
  if (isFibred(role) && !geometry.getAttribute('fibre')) {
    const values = new Float32Array(geometry.getAttribute('position').count * 4);
    for (let i = 3; i < values.length; i += 4)
      values[i] = (role === 'tendon' ? 2 : -2) * FIBRE_STEPS;
    geometry.setAttribute('fibre', new BufferAttribute(values, 4));
  }
  if (!geometry.getAttribute('color')) {
    const count = geometry.getAttribute('position').count;
    const values = new Uint8Array(count * 4).fill(255);
    for (let i = 2; i < values.length; i += 4) values[i] = 128;
    geometry.setAttribute('color', new BufferAttribute(values, 4, true));
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry;
}

/** What the cuts have left of one mesh. */
interface CutMesh {
  readonly regions: readonly CutRegion[];
  readonly shapes: Map<BufferGeometry, BufferGeometry>;
}

/** A mesh drawn as a copy of itself: painted (regions/paint.ts), or in another shape. */
interface Copy {
  readonly painted: BufferGeometry;
  /** The level it was made from. */
  readonly from: BufferGeometry;
  /** It keeps the colours of the mesh. */
  readonly plain?: boolean;
}

/**
 * The 3D model: one mesh per mesh ID, all in one group. It is created outside
 * React and changed through `apply`, so a change of selection or visibility
 * touches only the meshes concerned and never rebuilds the scene.
 */
export class Model {
  readonly group = new Group();
  /** Meshes the geometry source could not supply (nothing is drawn for them). */
  readonly missing: readonly string[];
  /** The box round every mesh the model began with. */
  readonly bounds = new Box3();
  /** Told when the model has changed by itself and the view must be drawn again. */
  private readonly listeners = new Set<() => void>();
  private readonly meshes = new Map<string, Mesh>();
  private readonly roles = new Map<string, MeshRole>();
  /** How far out each mesh lies; one that is not listed belongs to the skeleton (rank 0). */
  private readonly ranks = new Map<string, number>();
  /** The lowest rank that had a part in the shade of a mesh; one that is not listed: 0. */
  private readonly shadedFrom = new Map<string, number>();
  /** Surface patches, and the mesh each one lies on. */
  private readonly patches = new Map<string, string | undefined>();
  private readonly coarse = new Map<string, BufferGeometry>();
  private readonly detailed = new Map<string, BufferGeometry>();
  private readonly materials: MaterialSet;
  private readonly theme: ViewerTheme;
  /** Meshes drawn as a painted copy, with the geometry each copy was made from. */
  private readonly paints = new Map<string, Copy>();
  /** Surface patches drawn in a colour of their own, and the materials for those colours. */
  private readonly patchColours = new Map<string, string>();
  private readonly colourMaterials = new Map<string, Material>();
  /** What was cut away from each mesh, with the shape it has left at each level, made when it is needed. */
  private cuts = new Map<string, CutMesh>();
  private shownStates: ReadonlyMap<string, MeshDisplayState> = new Map();
  private shownSelection: ReadonlySet<string> = new Set();
  private shownMarks: ReadonlyMap<string, Mark> = NO_MARKS;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly scratch = new Vector3();

  constructor(
    descriptors: readonly MeshDescriptor[],
    loaded: LoadedGeometries,
    theme: ViewerTheme,
  ) {
    this.materials = createMaterials(theme);
    this.theme = theme;
    this.missing = loaded.missing;
    this.add(descriptors, loaded);
    for (const { boundingBox } of this.coarse.values()) {
      if (boundingBox) this.bounds.union(boundingBox);
    }
  }

  /** Makes a mesh of every geometry that has arrived. */
  private add(descriptors: readonly MeshDescriptor[], loaded: LoadedGeometries): void {
    for (const descriptor of descriptors) {
      const geometry = loaded.geometries.get(descriptor.meshId);
      if (!geometry || this.meshes.has(descriptor.meshId)) continue;
      const isPatch = descriptor.hostMeshId !== undefined;
      const mesh = new Mesh(
        withLight(geometry, descriptor.role),
        this.materials.among.base[isPatch ? 'patch' : descriptor.role],
      );
      mesh.name = descriptor.meshId;
      mesh.userData.meshId = descriptor.meshId;
      // Nothing moves: skip the per-frame matrix work for several hundred meshes.
      mesh.matrixAutoUpdate = false;
      this.meshes.set(descriptor.meshId, mesh);
      this.roles.set(descriptor.meshId, descriptor.role);
      if (descriptor.rank) this.ranks.set(descriptor.meshId, descriptor.rank);
      if (descriptor.shadedFrom) this.shadedFrom.set(descriptor.meshId, descriptor.shadedFrom);
      this.coarse.set(descriptor.meshId, geometry);
      if (isPatch) this.patches.set(descriptor.meshId, descriptor.hostMeshId);
      this.group.add(mesh);
    }
  }

  /**
   * Adds the meshes of one more system to the running model: the muscles come
   * in a file of their own, which is fetched when they are first shown (D-93).
   * They are drawn at once as the model was last told to show them. The middle
   * of the model stays where it is, so the view does not move.
   */
  addMeshes(descriptors: readonly MeshDescriptor[], loaded: LoadedGeometries): void {
    this.add(descriptors, loaded);
    this.repaint();
    for (const listener of this.listeners) listener();
  }

  /** The triangles of every mesh at its first level. */
  get triangleCount(): number {
    let triangles = 0;
    for (const geometry of this.coarse.values()) triangles += triangleCountOf(geometry);
    return triangles;
  }

  /** The middle of the model: what the view turns about while the whole model is in view. */
  get centre(): readonly [number, number, number] {
    if (this.bounds.isEmpty()) return [0, 0, 0];
    const middle = this.bounds.getCenter(new Vector3());
    return [middle.x, middle.y, middle.z];
  }

  /**
   * The box round the given meshes, or null when none of them has a shape.
   * Meshes do not move, so the box of the first level of detail will do.
   */
  boundsOf(meshIds: Iterable<string>): Box3 | null {
    const box = new Box3();
    for (const meshId of meshIds) {
      const own = this.coarse.get(meshId)?.boundingBox;
      if (own) box.union(own);
    }
    return box.isEmpty() ? null : box;
  }

  /**
   * Adds a more detailed version of the meshes. It is used only for meshes
   * that are large on screen (see `updateDetail`), so a view of the whole
   * model stays as fast as before.
   */
  addDetail(loaded: LoadedGeometries): void {
    for (const [meshId, geometry] of loaded.geometries) {
      const role = this.roles.get(meshId);
      if (role !== undefined) this.detailed.set(meshId, withLight(geometry, role));
      else geometry.dispose();
    }
    for (const listener of this.listeners) listener();
  }

  /**
   * Calls `listener` whenever the model has changed by itself (a detailed
   * level arrived) and has to be drawn again. Returns how to stop that.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** True once a detailed level has been added. */
  get hasDetail(): boolean {
    return this.detailed.size > 0;
  }

  /** Whether a mesh is drawn with its detailed geometry at the moment. */
  usesDetail(meshId: string): boolean {
    const detailed = this.detailed.get(meshId);
    if (detailed === undefined) return false;
    // A painted or cut copy counts as the level it was made from.
    const paint = this.paints.get(meshId);
    if (paint) return paint.from === detailed;
    const shown = this.meshes.get(meshId)?.geometry;
    return shown === detailed || shown === this.cuts.get(meshId)?.shapes.get(detailed);
  }

  /** A level of a mesh as it is to be drawn: with what was cut away left out. */
  private cutShape(meshId: string, level: BufferGeometry): BufferGeometry {
    const cut = this.cuts.get(meshId);
    if (!cut) return level;
    let shape = cut.shapes.get(level);
    if (!shape) {
      const positions = positionsOf(level);
      shape = paintGeometry(
        level,
        cut.regions.map((region) => ({ field: cutField(region, positions), colour: null })),
      );
      cut.shapes.set(level, shape);
    }
    return shape;
  }

  /**
   * Takes pieces away from meshes (the Cut tool, viewer/cut.ts), in place of
   * what was taken away before. A surface patch goes with the bone it lies on.
   * Call `repaint` or `apply` afterwards.
   */
  setCuts(cuts: readonly CutShape[]): void {
    const regions = new Map<string, CutRegion[]>();
    for (const { region, meshIds } of cuts) {
      for (const meshId of meshIds) {
        const list = regions.get(meshId);
        if (list) list.push(region);
        else regions.set(meshId, [region]);
      }
    }
    for (const [meshId, host] of this.patches) {
      const list = host === undefined ? undefined : regions.get(host);
      if (list) regions.set(meshId, list);
    }
    const before = this.cuts;
    this.cuts = new Map();
    const touched = new Set([...before.keys(), ...regions.keys()]);
    for (const meshId of touched) {
      const mesh = this.meshes.get(meshId);
      if (!mesh) continue;
      const wasDetailed = this.levelIn(before, meshId) === this.detailed.get(meshId);
      const old = before.get(meshId);
      const wanted = regions.get(meshId);
      if (wanted) {
        const isSame =
          old?.regions.length === wanted.length &&
          old.regions.every((region, i) => region === wanted[i]);
        this.cuts.set(meshId, isSame ? old : { regions: wanted, shapes: new Map() });
        if (isSame) continue;
      }
      if (!this.paints.has(meshId)) {
        const level = (wasDetailed ? this.detailed : this.coarse).get(meshId);
        if (level) mesh.geometry = this.cutShape(meshId, level);
      }
      if (old) for (const shape of old.shapes.values()) shape.dispose();
    }
  }

  /** The level a mesh is drawn at, looked up among the given cuts. */
  private levelIn(cuts: ReadonlyMap<string, CutMesh>, meshId: string): BufferGeometry | undefined {
    const shown = this.meshes.get(meshId)?.geometry;
    for (const [level, shape] of cuts.get(meshId)?.shapes ?? []) if (shape === shown) return level;
    return shown;
  }

  /** The level a mesh is drawn at, as it is without paint and without cuts. */
  levelOf(meshId: string): BufferGeometry | undefined {
    return this.paints.get(meshId)?.from ?? this.levelIn(this.cuts, meshId);
  }

  /** The solid meshes that are in view, faded ones among them. */
  *solidMeshes(): Generator<readonly [string, Mesh]> {
    for (const [meshId, mesh] of this.meshes) {
      if (mesh.visible && !this.patches.has(meshId)) yield [meshId, mesh];
    }
  }

  /** The bone a surface patch lies on; a solid mesh is its own. */
  hostOf(meshId: string): string {
    return this.patches.get(meshId) ?? meshId;
  }

  /** The geometry of a mesh at its best: the detailed one once it has arrived. */
  sourceGeometry(meshId: string): BufferGeometry | undefined {
    return this.detailed.get(meshId) ?? this.coarse.get(meshId);
  }

  /** The geometry of a mesh at its first level: enough for a small picture. */
  coarseGeometry(meshId: string): BufferGeometry | undefined {
    return this.coarse.get(meshId);
  }

  /**
   * Draws a mesh as a painted copy of itself (see regions/paint.ts), made
   * from `from`; null gives the mesh its own geometry back. The copy belongs
   * to the caller. Call `repaint` when everything is set.
   */
  paintMesh(meshId: string, painted: BufferGeometry | null, from?: BufferGeometry): void {
    const mesh = this.meshes.get(meshId);
    if (!mesh) return;
    const before = this.paints.get(meshId);
    if (painted && from) {
      this.paints.set(meshId, { painted, from });
    } else if (before) {
      this.paints.delete(meshId);
      // The level it was painted at is the level it was looked at with.
      mesh.geometry = this.cutShape(meshId, before.from);
    }
  }

  /**
   * Draws a mesh in another shape, made from `from`, in its own colours: a
   * muscle beside a joint that is bent. `paintMesh` with null ends it.
   */
  shapeMesh(meshId: string, shape: BufferGeometry, from: BufferGeometry): void {
    if (this.meshes.has(meshId)) this.paints.set(meshId, { painted: shape, from, plain: true });
  }

  /** Moves a mesh as it is; the matrix of nothing puts it back. */
  placeMesh(meshId: string, matrix: Matrix4): void {
    const mesh = this.meshes.get(meshId);
    if (!mesh) return;
    mesh.matrix.copy(matrix);
    mesh.matrixWorldNeedsUpdate = true;
  }

  /** The box round the given meshes as they stand at the moment, moved and bent. */
  placedBounds(meshIds: Iterable<string>): Box3 | null {
    const box = new Box3();
    for (const meshId of meshIds) {
      const mesh = this.meshes.get(meshId);
      if (!mesh) continue;
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i += 1) {
        box.expandByPoint(this.scratch.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix));
      }
    }
    return box.isEmpty() ? null : box;
  }

  /** Whether a painted copy is on the model at the moment. */
  isPaintedWith(painted: BufferGeometry): boolean {
    for (const paint of this.paints.values()) if (paint.painted === painted) return true;
    return false;
  }

  /** Draws a surface patch in a colour of its own; null gives it back the colour of joint cartilage. */
  colourPatch(meshId: string, colour: string | null): void {
    if (colour === null) this.patchColours.delete(meshId);
    else if (this.patches.has(meshId)) this.patchColours.set(meshId, colour);
  }

  /**
   * Draws the given meshes at their first level, for a small picture. A bone
   * and the surface patches on it were cut from the same level and must be
   * drawn at the same one. A painted copy stays as it is. Returns how to give
   * every mesh its own level back.
   */
  lendCoarse(meshIds: Iterable<string>): () => void {
    const lent: { mesh: Mesh; geometry: BufferGeometry }[] = [];
    for (const meshId of meshIds) {
      const mesh = this.meshes.get(meshId);
      const coarse = this.coarse.get(meshId);
      if (!mesh || !coarse || this.paints.has(meshId) || mesh.geometry === coarse) continue;
      lent.push({ mesh, geometry: mesh.geometry });
      mesh.geometry = coarse;
    }
    return () => {
      for (const { mesh, geometry } of lent) mesh.geometry = geometry;
    };
  }

  /** Draws the model again as it was last told to, with the paint as it is now. */
  repaint(): void {
    this.apply(this.shownStates, this.shownSelection, this.shownMarks);
  }

  /**
   * The lines in which every solid mesh crosses a level (see section.ts).
   * Surface patches lie on their bones and are left out: they enclose nothing.
   */
  sectionAt(level: number): SectionOutline[] {
    const outlines: SectionOutline[] = [];
    for (const meshId of this.meshes.keys()) {
      if (this.patches.has(meshId)) continue;
      const geometry = this.sourceGeometry(meshId);
      const box = geometry?.boundingBox;
      if (!geometry || !box || level < box.min.y || level > box.max.y) continue;
      const segments = closeOutline(
        cutAtLevel(positionsOf(geometry), geometry.getIndex()?.array ?? null, level),
      );
      if (segments.length > 0) outlines.push({ meshId, segments });
    }
    return outlines;
  }

  /**
   * Gives every mesh the geometry that suits how closely it is looked at.
   * `viewHeight` is the height of the picture in pixels. Returns true when a
   * mesh changed, so that the caller can draw the view again.
   */
  updateDetail(camera: PerspectiveCamera, viewHeight: number): boolean {
    if (this.detailed.size === 0 || viewHeight <= 0) return false;
    let changed = false;
    // Metres that one pixel covers at a distance of one metre.
    const spread = (2 * Math.tan((camera.fov * Math.PI) / 360)) / (camera.zoom * viewHeight);
    for (const [meshId, detailed] of this.detailed) {
      const mesh = this.meshes.get(meshId);
      const sphere = this.coarse.get(meshId)?.boundingSphere;
      // A painted mesh keeps the copy it was given (see `paintMesh`).
      if (!mesh || !sphere || this.patches.has(meshId) || this.paints.has(meshId)) continue;
      // Distance to the nearest point the mesh can have.
      const distance = Math.max(
        0,
        this.scratch.copy(sphere.center).distanceTo(camera.position) - sphere.radius,
      );
      const footprint = distance * spread;
      const usesDetail = this.usesDetail(meshId);
      if (!usesDetail && footprint < DETAIL_ON) {
        mesh.geometry = this.cutShape(meshId, detailed);
        changed = true;
      } else if (usesDetail && footprint > DETAIL_OFF) {
        const coarse = this.coarse.get(meshId);
        if (coarse) mesh.geometry = this.cutShape(meshId, coarse);
        changed = true;
      }
    }
    // A patch lies a hair above its bone and was cut from the same level of
    // detail, so it must always be drawn at the level its bone is drawn at.
    for (const [meshId, hostMeshId] of this.patches) {
      const mesh = this.meshes.get(meshId);
      const detailed = this.detailed.get(meshId);
      const coarse = this.coarse.get(meshId);
      if (!mesh || !detailed || !coarse || this.paints.has(meshId)) continue;
      const wanted = this.cutShape(
        meshId,
        hostMeshId !== undefined && this.usesDetail(hostMeshId) ? detailed : coarse,
      );
      if (mesh.geometry !== wanted) {
        mesh.geometry = wanted;
        changed = true;
      }
    }
    return changed;
  }

  get meshCount(): number {
    return this.meshes.size;
  }

  mesh(meshId: string): Mesh | undefined {
    return this.meshes.get(meshId);
  }

  /** How a mesh is drawn at the moment, read from the mesh itself and not from what was asked for. */
  displayOf(meshId: string): MeshDisplayState | undefined {
    const mesh = this.meshes.get(meshId);
    if (!mesh) return undefined;
    if (!mesh.visible) return 'hidden';
    const { material } = mesh;
    return !Array.isArray(material) && material.transparent ? 'faded' : 'visible';
  }

  /** Whether a mesh is drawn in the colour of the selection at the moment. */
  isMarked(meshId: string): boolean {
    const material = this.meshes.get(meshId)?.material;
    const { selectedFaded, selectedFibresFaded, among, alone, cut } = this.materials;
    return (
      material === selectedFaded ||
      material === selectedFibresFaded.muscle ||
      material === selectedFibresFaded.tendon ||
      [among, alone, cut].some(
        (lit) =>
          material === lit.selected ||
          material === lit.selectedPatch ||
          material === lit.selectedFibres,
      )
    );
  }

  /** What the colour of a mesh says at the moment: a right or a wrong answer, or a supplying artery. */
  markOf(meshId: string): Mark | null {
    const material = this.meshes.get(meshId)?.material;
    for (const mark of ['right', 'wrong', 'supply'] as const) {
      const { mesh, patch } = this.materials.mark[mark];
      if (material === mesh || material === patch) return mark;
    }
    return null;
  }

  /** The mesh ID of something a ray hit, if it belongs to this model. */
  meshIdOf(object: Object3D): string | undefined {
    const meshId: unknown = object.userData.meshId;
    return typeof meshId === 'string' && this.meshes.has(meshId) ? meshId : undefined;
  }

  /**
   * What lies front-most under a point of the view, if anything. `x` and `y`
   * are in normalised device coordinates: -1 to 1, with +y up. Hidden meshes
   * are never hit; faded ones are.
   */
  hit(camera: Camera, x: number, y: number): Hit | undefined {
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer.set(x, y), camera);
    const [first] = this.raycaster.intersectObject(this.group, true);
    const meshId = first ? this.meshIdOf(first.object) : undefined;
    return first && meshId !== undefined
      ? { meshId, point: first.point, normal: first.face?.normal, distance: first.distance }
      : undefined;
  }

  /**
   * The mesh a click at a point of the view selects, if any (coordinates as
   * for `hit`). The mesh under the point wins. When nothing is under it,
   * `reach` gives a click a little tolerance, so that a thin bone can be hit
   * in a view of the whole body (DR-22): the nearest mesh within that
   * distance of the point, measured in the same coordinates along each axis,
   * is taken. Our design: the reference showed no tolerance that could be
   * noticed (ADD-29), so the tolerance is kept to a few pixels.
   */
  pick(
    camera: Camera,
    x: number,
    y: number,
    reach?: { readonly x: number; readonly y: number },
  ): string | undefined {
    const exact = this.hit(camera, x, y);
    if (exact || !reach || (reach.x <= 0 && reach.y <= 0)) return exact?.meshId;
    for (const share of [0.5, 1]) {
      let nearest: Hit | undefined;
      for (let i = 0; i < PICK_RING; i += 1) {
        // The outer circle is turned by half a step, to look between the rays of the inner one.
        const angle = ((i + (share === 1 ? 0.5 : 0)) / PICK_RING) * Math.PI * 2;
        const found = this.hit(
          camera,
          x + Math.cos(angle) * reach.x * share,
          y + Math.sin(angle) * reach.y * share,
        );
        if (found && (!nearest || found.distance < nearest.distance)) nearest = found;
      }
      if (nearest) return nearest.meshId;
    }
    return undefined;
  }

  /** The display states that show the given meshes and nothing else. */
  statesShowingOnly(meshIds: Iterable<string>): Map<string, MeshDisplayState> {
    const shown = new Set(meshIds);
    const states = new Map<string, MeshDisplayState>();
    for (const meshId of this.meshes.keys()) if (!shown.has(meshId)) states.set(meshId, 'hidden');
    return states;
  }

  /**
   * Shows the given display states and selection. Meshes without an entry are
   * visible. A mesh with a mark has the colour of it in place of the selection's.
   */
  apply(
    states: ReadonlyMap<string, MeshDisplayState>,
    selected: ReadonlySet<string>,
    marks: ReadonlyMap<string, Mark> = NO_MARKS,
  ): void {
    this.shownStates = states;
    this.shownSelection = selected;
    this.shownMarks = marks;
    // The places of everything that is hidden or faded (see NEIGHBOUR_REACH).
    const gone: { box: Box3; rank: number }[] = [];
    const leave = (meshId: string): void => {
      const box = this.coarse.get(meshId)?.boundingBox;
      if (box) gone.push({ box, rank: this.ranks.get(meshId) ?? 0 });
    };
    for (const [meshId, state] of states) if (state !== 'visible') leave(meshId);
    // What was cut open no longer shades its neighbours as it did when it was whole.
    for (const meshId of this.cuts.keys()) leave(meshId);
    for (const [meshId, mesh] of this.meshes) {
      const state = states.get(meshId) ?? 'visible';
      const role = this.roles.get(meshId) ?? 'bone';
      const isSelected = selected.has(meshId);
      mesh.visible = state !== 'hidden';
      // three.js ray casts hit invisible objects too. Moving a hidden mesh to
      // another layer keeps it from catching clicks meant for what lies behind it.
      mesh.layers.set(state === 'hidden' ? HIDDEN_LAYER : SHOWN_LAYER);
      const isPatch = this.patches.has(meshId);
      if (state === 'faded') {
        mesh.material = isSelected
          ? isFibred(role)
            ? this.materials.selectedFibresFaded[role]
            : this.materials.selectedFaded
          : this.materials.faded[isPatch ? 'patch' : role];
        mesh.renderOrder = 1;
        continue;
      }
      const own = this.coarse.get(meshId)?.boundingBox;
      const rank = this.ranks.get(meshId) ?? 0;
      const from = this.shadedFrom.get(meshId) ?? 0;
      const lit = this.cuts.has(meshId)
        ? this.materials.cut
        : own &&
            gone.some(
              (other) =>
                other.rank <= rank &&
                other.rank >= from &&
                distanceBetween(other.box, own) < NEIGHBOUR_REACH,
            )
          ? this.materials.alone
          : this.materials.among;
      mesh.material = isSelected
        ? isPatch
          ? lit.selectedPatch
          : isFibred(role)
            ? lit.selectedFibres
            : lit.selected
        : lit.base[isPatch ? 'patch' : role];
      mesh.renderOrder = 0;
      const mark = marks.get(meshId);
      if (mark) mesh.material = this.materials.mark[mark][isPatch ? 'patch' : 'mesh'];
      // Places painted on a mesh, and a patch in a colour of its own, come last.
      const paint = this.paints.get(meshId);
      const colour = this.patchColours.get(meshId);
      if (paint) {
        mesh.geometry = paint.painted;
        if (paint.plain) continue;
        mesh.material = isPatch ? this.materials.paintedPatch : this.materials.painted;
      } else if (colour !== undefined) {
        mesh.material = this.colourMaterial(colour);
      }
    }
  }

  /** The material of a surface patch that is drawn in a colour of its own. */
  private colourMaterial(colour: string): Material {
    let material = this.colourMaterials.get(colour);
    if (!material) {
      material = createSurfaceMaterial({
        color: colour,
        roughness: 0.38,
        shade: this.theme.shade,
        variation: 0.3,
        lifted: true,
        occlusion: PATCH_OCCLUSION,
        sceneLight: false,
      });
      this.colourMaterials.set(colour, material);
    }
    return material;
  }

  dispose(): void {
    this.listeners.clear();
    for (const geometry of this.coarse.values()) geometry.dispose();
    for (const geometry of this.detailed.values()) geometry.dispose();
    for (const cut of this.cuts.values()) for (const shape of cut.shapes.values()) shape.dispose();
    this.cuts.clear();
    for (const lit of [this.materials.among, this.materials.alone, this.materials.cut]) {
      for (const material of [
        ...Object.values(lit.base),
        lit.selected,
        lit.selectedPatch,
        lit.selectedFibres,
      ]) {
        material.dispose();
      }
    }
    for (const material of [
      ...Object.values(this.materials.faded),
      this.materials.selectedFaded,
      ...Object.values(this.materials.selectedFibresFaded),
    ]) {
      material.dispose();
    }
    for (const { mesh, patch } of Object.values(this.materials.mark)) {
      mesh.dispose();
      patch.dispose();
    }
    this.materials.painted.dispose();
    this.materials.paintedPatch.dispose();
    for (const material of this.colourMaterials.values()) material.dispose();
    this.colourMaterials.clear();
    this.paints.clear();
    this.patchColours.clear();
    this.group.clear();
    this.meshes.clear();
    this.coarse.clear();
    this.detailed.clear();
  }
}

function triangleCountOf(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return (index ? index.count : geometry.getAttribute('position').count) / 3;
}
